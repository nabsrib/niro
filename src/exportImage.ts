import type { Box, Connector, Item, RunStyle, TextRun } from './types';
import { boundsOf, intersects } from './geometry';
import { LABEL_DEFAULTS, connectorGeometry, dashArray, endLabels, pointAlong, type ConnectorGeometry } from './connectors';
import { isDeck, isFrame, renderOrder, withFrameChildren } from './frames';
import { pathPoints, smoothPath } from './pen';
import { collapsedHidden } from './trees';
import { TOKEN_COLORS, highlight } from './codeHighlight';
import {
  borderColor,
  borderDash,
  borderWidth,
  compartmentColor,
  compartmentLayout,
  isCompartmentShape,
  shapeOf,
  shapePath,
  stateDotPath,
  textInset,
} from './shapes';
import { TABLE_LINE, cellKey, tableLayout } from './tables';
import { iconLabelH, iconPath } from './iconLibrary';
import { barWidth, fragmentSections, fragmentTab, guardText, headHeight, messageNumbers, numberedLabel } from './sequence';
import { textOn } from './colors';
import { FLEX_V, FONT_FAMILY, fontCss, textAlign, textColor, textVAlign, type HAlign, type VAlign } from './textStyle';

/**
 * Image export: draws board content as an SVG string from board data (not the
 * DOM, which viewport culling leaves incomplete). Pure: text measuring is
 * passed in, so the browser-specific part stays in `exportActions.ts`.
 *
 * Two ways to write text:
 * - `html`: text in small HTML boxes (`foreignObject`), wrapped by the browser
 *   exactly like the board. Used for PNG, which the browser draws.
 * - `lines`: niro splits text into lines itself (plain SVG `<text>`), so the
 *   SVG works in Figma, Illustrator, Inkscape... Used for SVG files.
 */

type ItemMap = Record<string, Item | undefined>;

export type TextMode = 'html' | 'lines';
/** Width of `text` in pixels for a CSS font shorthand like `20px Inter`. */
export type Measure = (text: string, font: string) => number;

/**
 * What to export: everything, the selection, one frame (cropped to it), what
 * is on screen now (`view`, turned into a region by the caller), or a custom
 * region picked on the board (cropped to it).
 */
export type ExportArea =
  | { kind: 'board' }
  | { kind: 'selection' }
  | { kind: 'frame'; frameId: string }
  | { kind: 'view' }
  | { kind: 'region'; box: Box };

const LINE_HEIGHT = 1.3;
const LABEL_LINE_HEIGHT = 1.35;
/** Space around the content when exporting the board or a selection. */
const MARGIN = 40;
/**
 * Frame titles sit above the frame. Like on the board, they keep a constant
 * size in the final image (pixels), whatever the export scale.
 */
const TITLE_SIZE = 14;
/** Room reserved above frames for their titles, in image pixels. */
export const TITLE_SPACE = 28;
/** Frame outline width in image pixels (kept at any scale). */
const FRAME_STROKE = 1.5;

export interface ExportContent {
  /** Items in render order (frames first). */
  items: Item[];
  connectors: Connector[];
  /** World area the image covers. */
  bounds: Box;
  /** Frame export: crop to the frame and leave out its title. */
  cropped: boolean;
}

/**
 * Pick what an export area contains. Frames bring their contents along;
 * connectors come along when both ends are included (or they are selected).
 * Returns null when there is nothing to export.
 */
export function collectExport(
  area: Exclude<ExportArea, { kind: 'view' }>,
  items: ItemMap,
  order: string[],
  connectors: Record<string, Connector>,
  selected: string[],
  /** Image pixels per board unit; titles and margins keep their pixel size. */
  pxPerUnit = 1,
): ExportContent | null {
  // Folded mind map branches stay folded in pictures too (their nodes and lines are left out).
  const hidden = collapsedHidden(items as Record<string, Item>);
  if (hidden.size) {
    order = order.filter((id) => !hidden.has(id));
    connectors = Object.fromEntries(
      Object.entries(connectors).filter(([, c]) => ![c.from, c.to].some((e) => e.kind === 'item' && hidden.has(e.itemId))),
    );
  }
  // A region: everything that touches it, cropped to it.
  if (area.kind === 'region') {
    const box = area.box;
    const inside = renderOrder(order, items)
      .map((id) => items[id])
      .filter((it): it is Item => !!it && intersects(it, box));
    const conns = Object.values(connectors).filter((c) => {
      const g = connectorGeometry(c, items);
      return !!g && intersects(g.bounds, box);
    });
    if (!inside.length && !conns.length) return null;
    return { items: inside, connectors: conns, bounds: box, cropped: false };
  }
  let ids: string[];
  let extraConnectors: string[] = [];
  if (area.kind === 'board') ids = order;
  else if (area.kind === 'selection') {
    ids = withFrameChildren(selected.filter((id) => items[id]), items, order);
    extraConnectors = selected.filter((id) => connectors[id]);
  } else {
    if (!isFrame(items[area.frameId])) return null;
    ids = withFrameChildren([area.frameId], items, order);
  }
  const idSet = new Set(ids);
  const included = renderOrder(order, items).filter((id) => idSet.has(id)).map((id) => items[id]!);
  const attachedIn = (c: Connector) =>
    [c.from, c.to].every((e) => e.kind === 'point' || idSet.has(e.itemId));
  const conns = Object.values(connectors).filter(
    (c) => area.kind === 'board' || extraConnectors.includes(c.id) || (attachedIn(c) && (c.from.kind === 'item' || c.to.kind === 'item')),
  );
  if (!included.length && !conns.length) return null;

  if (area.kind === 'frame') {
    const f = items[area.frameId]!;
    return { items: included, connectors: conns, bounds: { x: f.x, y: f.y, w: f.w, h: f.h }, cropped: true };
  }
  const titleSpace = TITLE_SPACE / pxPerUnit;
  const boxes: Box[] = included.map((it) =>
    isFrame(it) ? { x: it.x, y: it.y - titleSpace, w: it.w, h: it.h + titleSpace } : it,
  );
  for (const c of conns) {
    const g = connectorGeometry(c, items);
    if (g) boxes.push(g.bounds);
  }
  const b = boundsOf(boxes)!;
  const margin = MARGIN / Math.min(pxPerUnit, 1);
  return {
    items: included,
    connectors: conns,
    bounds: { x: b.x - margin, y: b.y - margin, w: b.w + margin * 2, h: b.h + margin * 2 },
    cropped: false,
  };
}

// ---------- text ----------

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const font = (size: number, weight = 400) => `${weight} ${size}px ${FONT_FAMILY}`;

/**
 * Split `text` into lines no wider than `maxWidth`, like the board's CSS
 * (`white-space: pre-wrap; overflow-wrap: anywhere`): typed line breaks are
 * kept, lines break between words, and a word too long for a line is split.
 */
export function wrapLines(text: string, maxWidth: number, fontCss: string, measure: Measure): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    const push = () => {
      out.push(line.trimEnd());
      line = '';
    };
    for (const token of para.split(/(\s+)/).filter((t) => t.length)) {
      // Trailing spaces never push a line over (CSS lets them hang).
      if (measure((line + token).trimEnd(), fontCss) <= maxWidth) {
        line += token;
        continue;
      }
      if (line.trim()) push();
      line = '';
      if (measure(token, fontCss) <= maxWidth) {
        line = token;
        continue;
      }
      // A word too long for a whole line: split it by characters.
      for (const ch of token) {
        if (line && measure(line + ch, fontCss) > maxWidth) push();
        line += ch;
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** How a piece of text looks: size, color, alignment and style. */
interface TextLook {
  size: number;
  color: string;
  align: HAlign;
  valign: VAlign;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const lookOf = (it: Item, valign: VAlign): TextLook => ({
  size: it.fontSize,
  color: textColor(it),
  align: textAlign(it),
  valign,
  bold: it.bold,
  italic: it.italic,
  underline: it.underline,
});

/** Inline CSS for a rich text run's overrides. */
function runStyleCss(r: RunStyle): string {
  return [
    r.bold !== undefined ? `font-weight:${r.bold ? 700 : 400}` : '',
    r.italic !== undefined ? `font-style:${r.italic ? 'italic' : 'normal'}` : '',
    r.underline !== undefined ? `text-decoration:${r.underline ? 'underline' : 'none'}` : '',
    r.size !== undefined ? `font-size:${r.size}px` : '',
    r.color !== undefined ? `color:${r.color}` : '',
  ]
    .filter(Boolean)
    .join(';');
}

/** HTML text box (for PNG): the browser wraps and aligns it like the board. */
function htmlText(box: Box, text: string, look: TextLook, clip: boolean, runs?: TextRun[]): string {
  const style = [
    'width:100%',
    'height:100%',
    'box-sizing:border-box',
    'display:flex',
    'flex-direction:column',
    `justify-content:${FLEX_V[look.valign]}`,
    `text-align:${look.align}`,
    `font:${look.italic ? 'italic ' : ''}${look.bold ? 700 : 400} ${look.size}px/${LINE_HEIGHT} ${FONT_FAMILY}`,
    `color:${look.color}`,
    look.underline ? 'text-decoration:underline' : '',
    'white-space:pre-wrap',
    'overflow-wrap:anywhere',
    `overflow:${clip ? 'hidden' : 'visible'}`,
    'margin:0',
  ]
    .filter(Boolean)
    .join(';');
  const content = runs
    ? runs.map((r) => `<span style="${esc(runStyleCss(r))}">${esc(r.text)}</span>`).join('')
    : esc(text);
  return (
    `<foreignObject x="${box.x}" y="${box.y}" width="${Math.max(box.w, 1)}" height="${Math.max(box.h, 1)}"${clip ? '' : ' overflow="visible"'}>` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="${esc(style)}"><div style="width:100%">${content}</div></div></foreignObject>`
  );
}

/**
 * Rich text as SVG (for SVG files): words keep their run's style; lines wrap
 * by measuring each word in its own font, and each line is as tall as its
 * biggest text.
 */
function richSvgText(box: Box, runs: TextRun[], look: TextLook, measure: Measure, lineHeight: number): string {
  type Token = { text: string; look: TextLook; width: number; space: boolean };
  type Line = { tokens: Token[]; size: number };
  const lines: Line[] = [{ tokens: [], size: look.size }];
  const width = (t: string, l: TextLook) => measure(t, fontCss(l, l.size));
  const lineWidth = (line: Line) => {
    let end = line.tokens.length;
    while (end > 0 && line.tokens[end - 1].space) end--; // trailing spaces hang
    return line.tokens.slice(0, end).reduce((w, t) => w + t.width, 0);
  };
  const add = (t: Token) => {
    const line = lines[lines.length - 1];
    line.tokens.push(t);
    line.size = Math.max(line.size, t.look.size);
  };
  const newLine = (size: number) => lines.push({ tokens: [], size });

  for (const run of runs) {
    const l: TextLook = {
      ...look,
      size: run.size ?? look.size,
      color: run.color ?? look.color,
      bold: run.bold ?? look.bold,
      italic: run.italic ?? look.italic,
      underline: run.underline ?? look.underline,
    };
    run.text.split('\n').forEach((para, pi) => {
      if (pi > 0) newLine(l.size);
      for (const piece of para.split(/(\s+)/).filter((p) => p.length)) {
        const w = width(piece, l);
        // Spaces never start a wrap: they hang at the end of the line, like CSS.
        if (!piece.trim()) {
          add({ text: piece, look: l, width: w, space: true });
          continue;
        }
        const line = lines[lines.length - 1];
        const used = line.tokens.reduce((sum, t) => sum + t.width, 0);
        if (line.tokens.some((t) => !t.space) && used + w > box.w) newLine(l.size);
        if (w <= box.w) {
          add({ text: piece, look: l, width: w, space: false });
          continue;
        }
        // A word too long for a whole line: split it by characters.
        let chunk = '';
        for (const ch of piece) {
          if (chunk && width(chunk + ch, l) > box.w) {
            add({ text: chunk, look: l, width: width(chunk, l), space: false });
            newLine(l.size);
            chunk = '';
          }
          chunk += ch;
        }
        if (chunk) add({ text: chunk, look: l, width: width(chunk, l), space: false });
      }
    });
  }

  const heights = lines.map((ln) => ln.size * lineHeight);
  const total = heights.reduce((a, b) => a + b, 0);
  let y = look.valign === 'top' ? box.y : look.valign === 'bottom' ? box.y + box.h - total : box.y + (box.h - total) / 2;
  const out: string[] = [];
  lines.forEach((ln, i) => {
    const w = lineWidth(ln);
    const x = look.align === 'left' ? box.x : look.align === 'right' ? box.x + box.w - w : box.x + (box.w - w) / 2;
    // Baseline: half the line's extra space plus ~0.8em of its biggest text.
    const baseline = y + (heights[i] - ln.size) / 2 + ln.size * 0.8;
    ln.tokens.forEach((t, ti) => {
      const pos = ti === 0 ? ` x="${x}" y="${baseline}"` : '';
      out.push(
        `<tspan${pos} font-size="${t.look.size}" fill="${t.look.color}"` +
          `${t.look.bold ? ' font-weight="700"' : ''}${t.look.italic ? ' font-style="italic"' : ''}` +
          `${t.look.underline ? ' text-decoration="underline"' : ''}>${esc(t.text)}</tspan>`,
      );
    });
    y += heights[i];
  });
  return `<text font-family="${esc(FONT_FAMILY)}" xml:space="preserve">${out.join('')}</text>`;
}

/** Plain SVG text (for SVG files): lines measured and placed by niro. */
function svgText(box: Box, text: string, look: TextLook, measure: Measure, lineHeight = LINE_HEIGHT, runs?: TextRun[]): string {
  if (runs) return richSvgText(box, runs, look, measure, lineHeight);
  const { size } = look;
  const lines = wrapLines(text, Math.max(box.w, 1), fontCss(look, size), measure);
  const lh = size * lineHeight;
  const total = lines.length * lh;
  const top =
    look.valign === 'top' ? box.y : look.valign === 'bottom' ? box.y + box.h - total : box.y + (box.h - total) / 2;
  const x = look.align === 'left' ? box.x : look.align === 'right' ? box.x + box.w : box.x + box.w / 2;
  const anchor = look.align === 'left' ? '' : ` text-anchor="${look.align === 'right' ? 'end' : 'middle'}"`;
  // Baseline: half the line's extra space plus ~0.8em from the line top.
  const tspans = lines
    .map((l, i) => `<tspan x="${x}" y="${top + i * lh + (lh - size) / 2 + size * 0.8}">${esc(l) || ' '}</tspan>`)
    .join('');
  return (
    `<text font-family="${esc(FONT_FAMILY)}" font-size="${size}" fill="${look.color}"` +
    `${look.bold ? ' font-weight="700"' : ''}${look.italic ? ' font-style="italic"' : ''}` +
    `${look.underline ? ' text-decoration="underline"' : ''}${anchor} xml:space="preserve">${tspans}</text>`
  );
}

// ---------- items and connectors ----------

function renderItem(it: Item, opts: SvgOptions, cropped: boolean, idx: number): string {
  // Made in private mode: exported as a covered card until private mode ends.
  if (it.privateBy) {
    return `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="8" fill="#e9e9ee" stroke="#c4c4cc" stroke-dasharray="6 4"/>`;
  }
  const { textMode, measure, pxPerUnit } = opts;
  // Lines never get thinner than one image pixel, even when a big board is shrunk.
  const line = (w: number) => Math.max(w, 1 / pxPerUnit);
  const text = (box: Box, look: TextLook, clip: boolean) =>
    !it.text
      ? ''
      : textMode === 'html'
        ? htmlText(box, it.text, look, clip, it.rich)
        : svgText(box, it.text, look, measure, LINE_HEIGHT, it.rich);

  switch (it.type) {
    case 'comment':
      // Comment pins are notes for people on the board, not part of the picture.
      return '';
    case 'emoji': {
      const size = Math.min(it.w, it.h) * 0.8;
      return `<text x="${it.x + it.w / 2}" y="${it.y + it.h / 2 + size * 0.35}" font-size="${size}" text-anchor="middle">${esc(it.text)}</text>`;
    }
    case 'link': {
      // Card, title (or the site), and the site in small grey text.
      let site = it.url ?? '';
      try {
        site = new URL(site).hostname.replace(/^www\./, '');
      } catch {
        // keep the address as it is
      }
      const pad = it.fontSize * 0.8;
      // An embed or a card with a picture: a grey picture area on top (other sites' pictures and players
      // can't be drawn into an image), with a ▶ for embeds.
      const pic = it.embed || it.preview?.image ? it.h * (it.embed ? 0.82 : 0.55) : 0;
      const card = `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${it.fontSize * 0.6}" fill="${it.fill}" stroke="#e3e3e8" stroke-width="${line(1)}"/>`;
      const picture = pic
        ? `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${pic}" rx="${it.fontSize * 0.6}" fill="${it.embed ? '#1A1A1A' : '#e9e9ee'}"/>` +
          (it.embed
            ? `<text x="${it.x + it.w / 2}" y="${it.y + pic / 2 + it.fontSize}" font-size="${it.fontSize * 2.5}" text-anchor="middle" fill="#ffffff">▶</text>`
            : '')
        : '';
      const titleBox = { x: it.x + pad, y: it.y + pic + pad * 0.8, w: it.w - pad * 2, h: Math.max(it.h - pic - pad * 2.4, it.fontSize * 1.3) };
      const look: TextLook = { size: it.fontSize, color: '#1A1A1A', align: 'left', valign: 'top', bold: true };
      const title = textMode === 'html' ? htmlText(titleBox, it.text || site, look, true) : svgText(titleBox, it.text || site, look, measure);
      return (
        card +
        picture +
        title +
        `<text x="${it.x + pad}" y="${it.y + it.h - pad * 0.7}" font-family="${esc(FONT_FAMILY)}" font-size="${it.fontSize * 0.8}" fill="#6b6b76">${esc(site)}</text>`
      );
    }
    case 'task': {
      // Card, a status-colored bar on the left, the title, then status / due date / assignee in small text.
      const status = it.status ?? 'todo';
      const bar = status === 'done' ? '#2BA84A' : status === 'doing' ? '#2F6FED' : '#C4C4CC';
      const pad = it.fontSize * 0.8;
      const titleBox = { x: it.x + pad + 6, y: it.y + pad, w: it.w - pad * 2 - 6, h: it.h - pad * 3.2 };
      const look: TextLook = { size: it.fontSize, color: '#1A1A1A', align: 'left', valign: 'top', bold: true };
      const title = it.text ? (textMode === 'html' ? htmlText(titleBox, it.text, look, true) : svgText(titleBox, it.text, look, measure)) : '';
      const meta = [{ todo: 'To do', doing: 'Doing', done: 'Done' }[status], it.due, it.assignee].filter(Boolean).join(' · ');
      return (
        `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="8" fill="${it.fill}" stroke="#e3e3e8" stroke-width="${line(1)}"/>` +
        `<rect x="${it.x}" y="${it.y}" width="6" height="${it.h}" rx="3" fill="${bar}"/>` +
        title +
        `<text x="${it.x + pad + 6}" y="${it.y + it.h - pad}" font-family="${esc(FONT_FAMILY)}" font-size="${it.fontSize * 0.8}" fill="#6b6b76">${esc(meta)}</text>`
      );
    }
    case 'code': {
      // Dark box with the code in a monospace font, colored like on the board; long lines are cut off.
      const pad = it.fontSize;
      const lh = it.fontSize * 1.45;
      const clipId = `niro-clip-${idx}`;
      const rows: string[] = [];
      let row = '';
      for (const t of highlight(it.text, it.lang ?? 'plain')) {
        const parts = t.text.split('\n');
        parts.forEach((part, i) => {
          if (i > 0) {
            rows.push(row);
            row = '';
          }
          if (part) row += `<tspan fill="${t.kind ? TOKEN_COLORS[t.kind] : it.color}">${esc(part)}</tspan>`;
        });
      }
      rows.push(row);
      const top = it.y + pad * 2.2;
      const text = rows
        .map((r, i) => (r ? `<text x="${it.x + pad}" y="${top + i * lh}" font-family="ui-monospace, Menlo, Consolas, monospace" font-size="${it.fontSize}" xml:space="preserve">${r}</text>` : ''))
        .join('');
      return (
        `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="10" fill="${it.fill}"/>` +
        `<clipPath id="${clipId}"><rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="10"/></clipPath>` +
        `<g clip-path="url(#${clipId})">${text}</g>`
      );
    }
    case 'table': {
      // Cells (header row in the table's color), their text, then grid lines and the outline, like the board.
      const L = tableLayout(it);
      const rows = it.rows ?? [];
      const cols = it.cols ?? [];
      const padX = it.fontSize * 0.6;
      const padY = it.fontSize * 0.35;
      let fills = '';
      let texts = '';
      rows.forEach((row, r) =>
        cols.forEach((col, c) => {
          const cell = it.cells?.[cellKey(row, col)];
          const head = !!it.header && r === 0;
          const bg = cell?.fill ?? (head ? it.fill : '#FFFFFF');
          const x = it.x + L.xs[c];
          const y = it.y + L.ys[r];
          fills += `<rect x="${x}" y="${y}" width="${L.colW[c]}" height="${L.rowH[r]}" fill="${bg}"/>`;
          if (!cell?.text) return;
          const box = { x: x + padX, y: y + padY, w: Math.max(L.colW[c] - padX * 2, 1), h: Math.max(L.rowH[r] - padY * 2, 1) };
          const look: TextLook = { size: it.fontSize, color: textOn(bg), align: cell.align ?? (head ? 'center' : 'left'), valign: 'middle', bold: cell.bold || head };
          texts += textMode === 'html' ? htmlText(box, cell.text, look, true) : svgText(box, cell.text, look, measure);
        }),
      );
      const lw = line(1);
      const grid =
        L.xs.slice(1, -1).map((x) => `<line x1="${it.x + x}" x2="${it.x + x}" y1="${it.y}" y2="${it.y + it.h}"/>`).join('') +
        L.ys.slice(1, -1).map((y) => `<line x1="${it.x}" x2="${it.x + it.w}" y1="${it.y + y}" y2="${it.y + y}"/>`).join('');
      const clipId = `niro-clip-${idx}`;
      return (
        `<clipPath id="${clipId}"><rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}"/></clipPath>` +
        `<g clip-path="url(#${clipId})">${fills}${texts}</g>` +
        `<g stroke="${TABLE_LINE}" stroke-width="${lw}">${grid}</g>` +
        `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="none" stroke="${TABLE_LINE}" stroke-width="${lw}"/>`
      );
    }
    case 'icon': {
      // The line drawing scaled from its 24-unit grid, and the label under it.
      const labelH = iconLabelH(it.fontSize);
      const size = Math.max(Math.min(it.w, it.h - (it.text ? labelH : 0)), 1);
      const k = size / 24;
      const icon =
        `<g transform="translate(${it.x + (it.w - size) / 2} ${it.y}) scale(${k})"><path d="${iconPath(it.icon)}" fill="none" stroke="${it.color}"` +
        ` stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>`;
      if (!it.text) return icon;
      const box = { x: it.x, y: it.y + size, w: it.w, h: labelH };
      const look: TextLook = { size: it.fontSize, color: it.color, align: 'center', valign: 'middle' };
      return icon + (textMode === 'html' ? htmlText(box, it.text, look, true) : svgText(box, it.text, look, measure));
    }
    case 'lifeline': {
      // Head (box, actor or database) with the name, the dashed line, then the activation bars.
      const hh = headHeight(it);
      const lx = it.x + it.w / 2;
      const ink = '#1A1A1A';
      let out = `<line x1="${lx}" x2="${lx}" y1="${it.y + hh}" y2="${it.y + it.h}" stroke="#6B6B76" stroke-width="${line(1.5)}" stroke-dasharray="${dashArray('dashed', 1.5)}"/>`;
      const bw = barWidth(it);
      for (const b of it.bars ?? []) {
        out += `<rect x="${lx - bw / 2}" y="${it.y + b.y}" width="${bw}" height="${b.h}" fill="#FFFFFF" stroke="${ink}" stroke-width="${line(1.5)}"/>`;
      }
      const head = it.head ?? 'box';
      let nameBox: Box;
      let nameColor = textOn(it.fill);
      if (head === 'actor') {
        const fig = Math.min(it.w * 0.45, 60);
        out += `<path transform="translate(${lx - fig * 0.35} ${it.y})" d="${shapePath('actor', fig * 0.7, fig / 0.7, 1)}" fill="${it.fill}" stroke="${ink}" stroke-width="${line(1.5)}" stroke-linecap="round"/>`;
        nameBox = { x: it.x, y: it.y + fig, w: it.w, h: hh - fig };
        nameColor = ink;
      } else if (head === 'database') {
        out += `<path transform="translate(${it.x} ${it.y})" d="${shapePath('cylinder', it.w, hh, 1)}" fill="${it.fill}" stroke="${ink}" stroke-width="${line(1.5)}"/>`;
        nameBox = { x: it.x + it.fontSize * 0.4, y: it.y + hh * 0.18, w: it.w - it.fontSize * 0.8, h: hh * 0.82 };
      } else {
        out += `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${hh}" rx="4" fill="${it.fill}" stroke="${ink}" stroke-width="${line(1.5)}"/>`;
        nameBox = { x: it.x + it.fontSize * 0.5, y: it.y, w: it.w - it.fontSize, h: hh };
      }
      if (it.text) {
        const look: TextLook = { size: it.fontSize, color: nameColor, align: 'center', valign: 'middle', bold: head === 'actor' };
        out += textMode === 'html' ? htmlText(nameBox, it.text, look, false) : svgText(nameBox, it.text, look, measure);
      }
      return out;
    }
    case 'fragment': {
      // Outline, the operator tag, dashed section lines and the conditions in brackets.
      const tab = fragmentTab(it);
      const sw = line(1.5);
      const notch = it.fontSize * 0.6;
      let out =
        `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="none" stroke="${it.color}" stroke-width="${sw}"/>` +
        `<path d="M ${it.x} ${it.y} H ${it.x + tab.w} V ${it.y + tab.h - notch} L ${it.x + tab.w - notch} ${it.y + tab.h} H ${it.x} Z" fill="#FFFFFF" stroke="${it.color}" stroke-width="${sw}"/>` +
        `<text x="${it.x + (tab.w - it.fontSize * 0.4) / 2}" y="${it.y + tab.h / 2}" text-anchor="middle" dominant-baseline="central" font-family="${esc(FONT_FAMILY)}" font-size="${it.fontSize}" font-weight="700" fill="${it.color}">${esc(it.operator ?? 'alt')}</text>`;
      fragmentSections(it).forEach((sec, i) => {
        if (i > 0) out += `<line x1="${it.x}" x2="${it.x + it.w}" y1="${it.y + sec.top}" y2="${it.y + sec.top}" stroke="${it.color}" stroke-width="${sw}" stroke-dasharray="${dashArray('dashed', 1.5)}"/>`;
        if (!sec.guard) return;
        const gx = it.x + (i === 0 ? tab.w + 8 : 8);
        const gy = it.y + (i === 0 ? tab.h / 2 : sec.top + 4 + it.fontSize * 0.7);
        out += `<text x="${gx}" y="${gy}" dominant-baseline="central" font-family="${esc(FONT_FAMILY)}" font-size="${it.fontSize}" font-style="italic" fill="${it.color}" xml:space="preserve">${esc(guardText(sec.guard))}</text>`;
      });
      return out;
    }
    case 'image': {
      // The picture comes in as a data URL (the export loads them first); missing ones show as a grey box.
      const href = it.src ? opts.images?.[it.src] : undefined;
      return href
        ? `<image href="${href}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" preserveAspectRatio="none"/>`
        : `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="#ececf0" stroke="#c4c4cc"/>`;
    }
    case 'frame': {
      const deck = isDeck(it);
      // Title and outline keep their pixel size in the image, like on the board.
      const title =
        cropped || !it.text
          ? ''
          : `<text x="${it.x}" y="${it.y - 8 / pxPerUnit}" font-family="${esc(FONT_FAMILY)}" font-size="${TITLE_SIZE / pxPerUnit}" fill="#6b6b76">${esc(it.text)}</text>`;
      return (
        `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${deck ? 12 : 2}" fill="${it.fill}"` +
        `${deck ? '' : ` stroke="#c4c4cc" stroke-width="${FRAME_STROKE}" vector-effect="non-scaling-stroke"`}/>${title}`
      );
    }
    case 'path': {
      const d = smoothPath(pathPoints(it));
      const hl = it.highlight ? ' opacity="0.5" style="mix-blend-mode:multiply"' : '';
      return (
        `<path transform="translate(${it.x} ${it.y})" d="${d}" fill="none" stroke="${it.color}" stroke-width="${line(it.strokeWidth ?? 3)}"` +
        ` stroke-linecap="round" stroke-linejoin="round"${hl}/>`
      );
    }
    case 'text':
      // Text items: no padding, from the top, height fits the text.
      return text({ x: it.x, y: it.y, w: it.w, h: it.h }, lookOf(it, 'top'), false);
    default: {
      // Sticky / rect / ellipse: text inside 0.6em padding (+ the border on shapes), clipped.
      const bw = it.type === 'sticky' ? 0 : borderWidth(it);
      const kind = shapeOf(it);
      const ins = textInset(kind);
      const pad = it.fontSize * 0.6 + bw;
      const inner = {
        x: it.x + pad + ins.x * it.w,
        y: it.y + pad + ins.y * it.h,
        w: it.w - pad * 2 - ins.x * it.w * 2,
        h: it.h - pad * 2 - (ins.y + (ins.bottom ?? ins.y)) * it.h,
      };
      // Border: color, width (0 = none) and pattern, like the board.
      const dash = dashArray(borderDash(it), bw);
      const stroke =
        bw > 0
          ? ` stroke="${borderColor(it)}" stroke-width="${line(bw)}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round" stroke-linejoin="round"`
          : '';
      let shape: string;
      if (it.type === 'ellipse') {
        shape = `<ellipse cx="${it.x + it.w / 2}" cy="${it.y + it.h / 2}" rx="${it.w / 2 - bw / 2}" ry="${it.h / 2 - bw / 2}" fill="${it.fill}"${stroke}/>`;
      } else if (it.type === 'rect' && isCompartmentShape(kind)) {
        return compartmentSvg(it, bw, stroke, idx);
      } else if (it.type === 'rect' && kind !== 'rect') {
        shape = `<path transform="translate(${it.x} ${it.y})" d="${shapePath(kind, it.w, it.h, bw / 2)}" fill="${it.fill}"${stroke}/>`;
        // UML end state: the dot inside the ring.
        const dot = stateDotPath(kind, it.w, it.h);
        if (dot) shape += `<path transform="translate(${it.x} ${it.y})" d="${dot}" fill="${borderColor(it)}"/>`;
      } else if (it.type === 'rect') {
        shape = `<rect x="${it.x + bw / 2}" y="${it.y + bw / 2}" width="${it.w - bw}" height="${it.h - bw}" rx="2" fill="${it.fill}"${stroke}/>`;
      } else {
        shape = `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="${it.fill}" filter="url(#niro-shadow)"/>`;
      }
      if (!it.text) return shape;
      // Clip the text to the item, like the board's `overflow: hidden`.
      const clipId = `niro-clip-${idx}`;
      return (
        `${shape}<clipPath id="${clipId}"><rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}"/></clipPath>` +
        `<g clip-path="url(#${clipId})">${text(inner, lookOf(it, textVAlign(it)), true)}</g>`
      );
    }
  }
}

/**
 * A UML class box or database table: body, header band (tables), dividers and
 * one text row per line, laid out like the board (`compartmentLayout`).
 */
function compartmentSvg(it: Item, bw: number, stroke: string, idx: number): string {
  const kind = shapeOf(it);
  const L = compartmentLayout(kind, it.text, it.fontSize, bw, { w: it.w, h: it.h });
  const w = Math.max(it.w - bw, 0);
  const h = Math.max(it.h - bw, 0);
  let out = `<rect x="${it.x + bw / 2}" y="${it.y + bw / 2}" width="${w}" height="${h}" fill="${kind === 'entity' ? '#FFFFFF' : it.fill}"/>`;
  if (kind === 'entity') {
    out += `<rect x="${it.x + bw / 2}" y="${it.y + bw / 2}" width="${w}" height="${Math.max(Math.min(L.headerH, it.h - bw) - bw / 2, 0)}" fill="${it.fill}"/>`;
  }
  for (const y of L.dividers) {
    if (y < it.h) out += `<line x1="${it.x}" x2="${it.x + it.w}" y1="${it.y + y}" y2="${it.y + y}" stroke="${borderColor(it)}" stroke-width="${Math.max(bw, 1)}"/>`;
  }
  if (stroke) out += `<rect x="${it.x + bw / 2}" y="${it.y + bw / 2}" width="${w}" height="${h}" fill="none"${stroke}/>`;
  const clipId = `niro-clip-${idx}`;
  const rows = L.lines
    .filter((l) => l.text && l.y < it.h)
    .map((l) => {
      const x = l.header ? it.x + it.w / 2 : it.x + L.padX;
      return (
        `<text x="${x}" y="${it.y + l.y + L.lineH / 2}" dominant-baseline="central" text-anchor="${l.header ? 'middle' : 'start'}"` +
        ` font-family="${esc(FONT_FAMILY)}" font-size="${L.fontSize}"${l.header ? ' font-weight="700"' : ''}` +
        ` fill="${compartmentColor(it, l.header)}" xml:space="preserve">${esc(l.text)}</text>`
      );
    })
    .join('');
  return (
    `${out}<clipPath id="${clipId}"><rect x="${it.x + L.padX * 0.5}" y="${it.y}" width="${Math.max(it.w - L.padX, 0)}" height="${it.h}"/></clipPath>` +
    `<g clip-path="url(#${clipId})">${rows}</g>`
  );
}

/** Line pattern as an SVG attribute (empty for solid lines). */
function dashAttr(c: Connector, width: number): string {
  const dash = dashArray(c.dash, width);
  return dash ? ` stroke-dasharray="${dash}"` : '';
}

/** The connector's end shapes (filled ones, or drawn as lines). */
function endShapes(g: ConnectorGeometry, c: Connector, width: number): string {
  const heads = [g.startHead, g.endHead]
    .map((h) =>
      h
        ? `<path d="${h.d}" fill="${h.fill ? c.stroke : 'none'}" stroke="${c.stroke}" stroke-width="${h.fill ? 1 : width}" stroke-linecap="round" stroke-linejoin="round"/>` +
          (h.hollow ? `<path d="${h.hollow}" fill="#FFFFFF" stroke="${c.stroke}" stroke-width="${width}"/>` : '')
        : '',
    )
    .join('');
  // Small labels at the ends (UML multiplicity like 1 or *), as plain SVG text like on the board.
  const labels = endLabels(g, c)
    .map(
      (e) =>
        `<text x="${e.p.x}" y="${e.p.y}" text-anchor="middle" dominant-baseline="central" font-family="${esc(FONT_FAMILY)}"` +
        ` font-size="${e.size}" font-weight="600" fill="${c.labelColor ?? LABEL_DEFAULTS.color}" xml:space="preserve">${esc(e.text)}</text>`,
    )
    .join('');
  return heads + labels;
}

function renderConnector(c: Connector, items: ItemMap, opts: SvgOptions, idx: number, num?: number): string {
  const g = connectorGeometry(c, items);
  if (!g) return '';
  const width = Math.max(c.strokeWidth, 1 / opts.pxPerUnit);
  let out = '';
  let mask = '';
  const text = numberedLabel(c.label, num);
  if (text && c.seq) {
    // A sequence message: its text just above the line, which isn't cut.
    const size = c.labelSize ?? LABEL_DEFAULTS.size;
    const at = pointAlong(g.samples, c.labelAt ?? 0.5);
    const look: TextLook = { size, color: c.labelColor ?? LABEL_DEFAULTS.color, align: 'center', valign: 'bottom' };
    const box = { x: at.x - size * 14, y: at.y - size * 1.5 - c.strokeWidth - 2, w: size * 28, h: size * 1.5 };
    out += `<path d="${g.d}" fill="none" stroke="${c.stroke}" stroke-width="${width}"${dashAttr(c, width)} stroke-linecap="round" stroke-linejoin="round"/>`;
    out += endShapes(g, c, width);
    return out + (opts.textMode === 'html' ? htmlText(box, text, look, false) : svgText(box, text, look, opts.measure, LABEL_LINE_HEIGHT));
  }
  if (c.label) {
    const size = c.labelSize ?? LABEL_DEFAULTS.size;
    const color = c.labelColor ?? LABEL_DEFAULTS.color;
    const labelLook: TextLook = { size, color, align: 'center', valign: 'middle' };
    const at = pointAlong(g.samples, c.labelAt ?? 0.5);
    const lines = wrapLines(c.label, size * 14 - size * 0.4, font(size), opts.measure);
    const w = Math.max(...lines.map((l) => opts.measure(l, font(size))), size * 0.5);
    const h = lines.length * size * LABEL_LINE_HEIGHT;
    const box = { x: at.x - w / 2, y: at.y - h / 2, w, h };
    // Cut the line where the label sits, like the board does.
    const maskId = `niro-label-${idx}`;
    const m = c.strokeWidth * 2 + 20;
    const bb = g.bounds;
    out +=
      `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="${bb.x - m}" y="${bb.y - m}" width="${bb.w + m * 2}" height="${bb.h + m * 2}">` +
      `<rect x="${bb.x - m}" y="${bb.y - m}" width="${bb.w + m * 2}" height="${bb.h + m * 2}" fill="white"/>` +
      `<rect x="${box.x - 4}" y="${box.y - 2}" width="${w + 8}" height="${h + 4}" rx="4" fill="black"/></mask>`;
    mask = ` mask="url(#${maskId})"`;
    const label =
      opts.textMode === 'html'
        ? htmlText({ x: box.x - size, y: box.y, w: w + size * 2, h }, c.label, labelLook, false)
        : svgText(box, c.label, labelLook, opts.measure, LABEL_LINE_HEIGHT);
    out += `<path d="${g.d}" fill="none" stroke="${c.stroke}" stroke-width="${width}"${dashAttr(c, width)} stroke-linecap="round" stroke-linejoin="round"${mask}/>`;
    out += endShapes(g, c, width);
    return out + label;
  }
  out += `<path d="${g.d}" fill="none" stroke="${c.stroke}" stroke-width="${width}"${dashAttr(c, width)} stroke-linecap="round" stroke-linejoin="round"/>`;
  out += endShapes(g, c, width);
  return out;
}

export interface SvgOptions {
  textMode: TextMode;
  measure: Measure;
  /** Background color, or null for transparent. */
  background: string | null;
  /** Image pixels per board unit (SVG files: 1). Keeps titles, outlines and thin lines visible. */
  pxPerUnit: number;
  /** Pictures of image items, as data URLs by file id (loaded before exporting). */
  images?: Record<string, string>;
}

/**
 * The SVG document for `content`, in world units (1 unit = 1 px at 1×).
 * `allItems` resolves connector ends attached to items outside the content.
 */
export function contentToSvg(content: ExportContent, allItems: ItemMap, opts: SvgOptions): string {
  const b = content.bounds;
  // Message numbers of sequence diagrams in the picture.
  const numbers = messageNumbers(Object.fromEntries(content.connectors.map((c) => [c.id, c])), allItems);
  const body = [
    ...content.items.map((it, i) => renderItem(it, opts, content.cropped, i)),
    ...content.connectors.map((c, i) => renderConnector(c, allItems, opts, i, numbers.get(c.id))),
  ].join('\n');
  const bg = opts.background ? `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${opts.background}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${b.w}" height="${b.h}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}">\n` +
    `<defs><filter id="niro-shadow" x="-10%" y="-10%" width="120%" height="130%">` +
    `<feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity="0.16"/></filter></defs>\n` +
    `${bg}\n${body}\n</svg>`
  );
}
