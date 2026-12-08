import {
  ARROW_HEADS,
  TASK_STATUSES,
  TREE_LAYOUTS,
  FRAGMENT_OPS,
  LIFELINE_HEADS,
  MESSAGE_KINDS,
  type FragmentOp,
  type LifelineHead,
  type MessageKind,
  type ArrowHead,
  type Bend,
  type Connector,
  type Endpoint,
  type Item,
  type ItemType,
  type Side,
  type TextRun,
  type Vec,
  type ShapeKind,
  type TreeInfo,
  type TreeLayout,
  type TaskStatus,
} from './types';
import { SHAPE_KINDS } from './shapes';
import { sanitizeTable } from './tables';
import { remapTrees } from './trees';
import { remapGroups } from './arrange';
import { normalizeRuns } from './richText';
import { MIN_ITEM_SIZE, boundsOf, uid } from './geometry';
import { CONNECTOR_DEFAULTS, LABEL_DEFAULTS } from './connectors';
import { ITEM_DEFAULTS } from './defaults';

/**
 * JSON file format for exporting/importing a board.
 *
 *   { "format": "niro-board", "version": 1, "exportedAt": "...",
 *     "items": [...in z-order...], "connectors": [...],
 *     "assets": { "<image file id>": "data:image/..." } }   (pictures of image items, if any)
 *
 * Import also accepts the app's localStorage shape ({ items: {id: item}, order }).
 */
export const FILE_FORMAT = 'niro-board';
export const FILE_VERSION = 1;
/** Files can carry pictures, so they may be large. */
const MAX_FILE_BYTES = 100 * 1024 * 1024;
/** Upper bound on numbers in one pen stroke (x/y pairs). */
const MAX_PATH_VALUES = 200_000;

export interface BoardFile {
  format: typeof FILE_FORMAT;
  version: number;
  exportedAt: string;
  items: Item[];
  connectors: Connector[];
  /** Pictures of image items as data URLs, by file id. */
  assets?: Record<string, string>;
}

export interface BoardContent {
  items: Item[];
  connectors: Connector[];
}

// ---------- export ----------

export function serializeBoard(
  items: Record<string, Item>,
  order: string[],
  connectors: Record<string, Connector>,
  assets?: Record<string, string>,
): string {
  const file: BoardFile = {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    exportedAt: new Date().toISOString(),
    items: order.map((id) => items[id]).filter(Boolean),
    connectors: Object.values(connectors),
    ...(assets && Object.keys(assets).length ? { assets } : {}),
  };
  return JSON.stringify(file, null, 2);
}

/** Save `json` as a .json file through the browser's download flow. */
export function downloadJson(json: string, name: string) {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser a moment to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportFileName = () => `niro-board-${new Date().toISOString().slice(0, 10)}.json`;

// ---------- import ----------

const ITEM_TYPES = Object.keys(ITEM_DEFAULTS) as ItemType[];
const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
const isVec = (v: unknown): v is Raw => isObj(v) && Number.isFinite(v.x) && Number.isFinite(v.y);
const color = (v: unknown, fallback: string) =>
  typeof v === 'string' && /^(#[0-9a-f]{3,8}|transparent)$/i.test(v) ? v : fallback;

/** Valid rich text runs from a file (absent if none have their own style). */
function sanitizeRuns(raw: unknown[]): TextRun[] | undefined {
  const runs: TextRun[] = raw
    .filter(isObj)
    .filter((r) => typeof r.text === 'string')
    .slice(0, 10_000)
    .map((r) => ({
      text: (r.text as string).slice(0, 100_000),
      ...(typeof r.bold === 'boolean' ? { bold: r.bold } : {}),
      ...(typeof r.italic === 'boolean' ? { italic: r.italic } : {}),
      ...(typeof r.underline === 'boolean' ? { underline: r.underline } : {}),
      ...(Number.isFinite(r.size) ? { size: Math.min(Math.max(r.size as number, 1), 2000) } : {}),
      ...(typeof r.color === 'string' ? { color: color(r.color, '#1a1a1a') } : {}),
    }));
  return normalizeRuns(runs);
}

function sanitizeItem(raw: unknown): Item | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const type = raw.type as ItemType;
  if (!ITEM_TYPES.includes(type)) return null;
  const d = ITEM_DEFAULTS[type];
  if (!Number.isFinite(raw.x) || !Number.isFinite(raw.y)) return null;

  // Pen strokes need a valid list of normalized points.
  let pen: Pick<Item, 'points' | 'strokeWidth' | 'highlight'> = {};
  if (type === 'path') {
    const pts = raw.points;
    if (
      !Array.isArray(pts) ||
      pts.length < 2 ||
      pts.length % 2 !== 0 ||
      pts.length > MAX_PATH_VALUES ||
      !pts.every((n) => typeof n === 'number' && Number.isFinite(n))
    ) {
      return null;
    }
    pen = {
      points: pts as number[],
      strokeWidth: Math.min(Math.max(num(raw.strokeWidth, d.strokeWidth ?? 3), 0.05), 1000),
      ...(raw.highlight === true ? { highlight: true } : {}),
    };
  }
  // Frames: slide order and whether the presentation skips them.
  const slide: Pick<Item, 'slide' | 'skipSlide' | 'deck'> =
    type === 'frame'
      ? {
          ...(Number.isFinite(raw.slide) ? { slide: raw.slide as number } : {}),
          ...(raw.skipSlide === true ? { skipSlide: true } : {}),
          ...(raw.deck === true ? { deck: true } : {}),
        }
      : {};
  // Text style on stickies, shapes and text items.
  const styled = type === 'sticky' || type === 'rect' || type === 'ellipse' || type === 'text';
  const textLook: Pick<Item, 'bold' | 'italic' | 'underline' | 'align' | 'valign' | 'textColor' | 'rich'> = styled
    ? {
        ...(raw.bold === true ? { bold: true } : {}),
        ...(raw.italic === true ? { italic: true } : {}),
        ...(raw.underline === true ? { underline: true } : {}),
        ...(raw.align === 'left' || raw.align === 'center' || raw.align === 'right' ? { align: raw.align } : {}),
        ...(raw.valign === 'top' || raw.valign === 'middle' || raw.valign === 'bottom' ? { valign: raw.valign } : {}),
        ...(typeof raw.textColor === 'string' ? { textColor: color(raw.textColor, '#1a1a1a') } : {}),
        ...(Array.isArray(raw.rich) ? { rich: sanitizeRuns(raw.rich) } : {}),
      }
    : {};
  // Rectangles: their shape; rectangles and ellipses: their border.
  const shapeLook: Pick<Item, 'shape' | 'border' | 'borderWidth' | 'borderDash'> =
    type === 'rect' || type === 'ellipse'
      ? {
          ...(type === 'rect' && typeof raw.shape === 'string' && (SHAPE_KINDS as string[]).includes(raw.shape) && raw.shape !== 'rect'
            ? { shape: raw.shape as ShapeKind }
            : {}),
          ...(typeof raw.border === 'string' ? { border: color(raw.border, '#1a1a1a') } : {}),
          ...(Number.isFinite(raw.borderWidth) ? { borderWidth: Math.min(Math.max(raw.borderWidth as number, 0), 100) } : {}),
          ...(raw.borderDash === 'dashed' || raw.borderDash === 'dotted' ? { borderDash: raw.borderDash } : {}),
        }
      : {};
  // Lock (any item); frames: clip and hidden; emoji, link cards and comment pins.
  // Mind map / tree node info (a parent pointing at a missing item is dropped in parseBoard).
  const rawTree = isObj(raw.tree) ? raw.tree : null;
  const tree: TreeInfo | undefined = rawTree
    ? {
        ...(typeof rawTree.parent === 'string' && rawTree.parent ? { parent: rawTree.parent } : {}),
        ...(typeof rawTree.layout === 'string' && (TREE_LAYOUTS as string[]).includes(rawTree.layout)
          ? { layout: rawTree.layout as TreeLayout }
          : {}),
        ...(rawTree.collapsed === true ? { collapsed: true } : {}),
      }
    : undefined;
  const extras: Partial<Item> = {
    ...(raw.locked === true ? { locked: true } : {}),
    ...(typeof raw.group === 'string' && raw.group ? { group: raw.group.slice(0, 64) } : {}),
    ...(typeof raw.privateBy === 'string' && raw.privateBy ? { privateBy: raw.privateBy.slice(0, 100) } : {}),
    // Tags (any item), link previews / embeds, task fields, code language.
    ...(Array.isArray(raw.tags)
      ? { tags: [...new Set(raw.tags.filter((t): t is string => typeof t === 'string' && !!t.trim()).map((t) => t.trim().slice(0, 24)))].slice(0, 20) }
      : {}),
    ...(type === 'link' && isObj(raw.preview)
      ? {
          preview: {
            ...(typeof raw.preview.image === 'string' && raw.preview.image.startsWith('https://') ? { image: raw.preview.image.slice(0, 1024) } : {}),
            ...(typeof raw.preview.description === 'string' ? { description: raw.preview.description.slice(0, 300) } : {}),
          },
        }
      : {}),
    ...(type === 'link' && raw.embed === true ? { embed: true } : {}),
    ...(type === 'task' && typeof raw.status === 'string' && (TASK_STATUSES as string[]).includes(raw.status) ? { status: raw.status as TaskStatus } : {}),
    ...(type === 'task' && typeof raw.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.due) ? { due: raw.due } : {}),
    ...(type === 'task' && typeof raw.assignee === 'string' && raw.assignee.trim() ? { assignee: raw.assignee.trim().slice(0, 60) } : {}),
    ...(type === 'code' && typeof raw.lang === 'string' && /^[a-z]{1,20}$/.test(raw.lang) ? { lang: raw.lang } : {}),
    ...(tree ? { tree } : {}),
    ...(type === 'frame' && raw.stack === true ? { stack: true } : {}),
    ...(type === 'frame' && raw.clip === true ? { clip: true } : {}),
    ...(type === 'frame' && typeof raw.hiddenBy === 'string' && raw.hiddenBy ? { hiddenBy: raw.hiddenBy.slice(0, 100) } : {}),
  };
  if (type === 'emoji' && (typeof raw.text !== 'string' || !raw.text.trim() || raw.text.length > 16)) return null;
  if (type === 'link') {
    let ok = false;
    try {
      const u = new URL(String(raw.url ?? ''));
      ok = (u.protocol === 'http:' || u.protocol === 'https:') && String(raw.url).length <= 2048;
    } catch {
      ok = false;
    }
    if (!ok) return null;
    extras.url = String(raw.url);
  }
  if (type === 'comment') {
    const msgs = Array.isArray(raw.thread) ? raw.thread : [];
    extras.thread = msgs
      .filter((m): m is Record<string, unknown> => isObj(m) && typeof m.text === 'string')
      .slice(0, 500)
      .map((m) => ({
        id: typeof m.id === 'string' ? m.id : uid(),
        author: typeof m.author === 'string' ? m.author.slice(0, 100) : '',
        authorName: typeof m.authorName === 'string' ? m.authorName.slice(0, 80) : 'Someone',
        text: (m.text as string).slice(0, 5000),
        at: Number.isFinite(m.at) ? (m.at as number) : Date.now(),
        ...(Array.isArray(m.mentions)
          ? { mentions: m.mentions.filter((n): n is string => typeof n === 'string' && !!n.trim()).slice(0, 20).map((n) => n.slice(0, 60)) }
          : {}),
      }));
    if (!extras.thread.length) return null;
    if (raw.resolved === true) extras.resolved = true;
  }
  // Images need the id of their picture file.
  let image: Pick<Item, 'src'> = {};
  if (type === 'image') {
    if (typeof raw.src !== 'string' || !/^[a-f0-9]{32}$/.test(raw.src)) return null;
    image = { src: raw.src };
  }
  // Tables: rows, columns, sizes and cells (their text is rebuilt from the cells).
  const table = type === 'table' ? sanitizeTable(raw) : null;
  if (type === 'table' && !table) return null;
  // Sequence diagrams: lifeline head and activation bars; fragment operator and sections.
  if (type === 'lifeline') {
    if (typeof raw.head === 'string' && (LIFELINE_HEADS as string[]).includes(raw.head) && raw.head !== 'box') extras.head = raw.head as LifelineHead;
    if (Array.isArray(raw.bars)) {
      const bars = raw.bars
        .filter((b): b is Raw => isObj(b) && Number.isFinite(b.y) && Number.isFinite(b.h) && (b.h as number) > 0)
        .slice(0, 100)
        .map((b) => ({ y: b.y as number, h: b.h as number }));
      if (bars.length) extras.bars = bars;
    }
  }
  if (type === 'fragment') {
    extras.operator = typeof raw.operator === 'string' && (FRAGMENT_OPS as string[]).includes(raw.operator) ? (raw.operator as FragmentOp) : 'alt';
    if (Array.isArray(raw.dividers)) {
      const dividers = raw.dividers.filter((d): d is number => typeof d === 'number' && d > 0 && d < 1).slice(0, 20);
      if (dividers.length) extras.dividers = dividers;
    }
  }
  if (type === 'icon') extras.icon = typeof raw.icon === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.icon) ? raw.icon : 'star';
  // Thin strokes (e.g. a straight line) may legitimately be narrower than shapes.
  const minSize = type === 'path' ? 0.5 : MIN_ITEM_SIZE;

  const item: Item = {
    ...pen,
    ...image,
    ...shapeLook,
    ...extras,
    ...slide,
    ...textLook,
    id: raw.id,
    type,
    x: raw.x as number,
    y: raw.y as number,
    w: Math.max(num(raw.w, d.w), minSize),
    h: Math.max(num(raw.h, d.h), minSize),
    fill: color(raw.fill, d.fill),
    color: color(raw.color, d.color),
    text: str(raw.text, d.text).slice(0, 100_000),
    fontSize: Math.min(Math.max(num(raw.fontSize, d.fontSize), 1), 2000),
  };
  return table ? { ...item, ...table } : item;
}

function sanitizeEndpoint(raw: unknown, itemIds: Set<string>): Endpoint | null {
  if (!isObj(raw)) return null;
  if (raw.kind === 'point') {
    if (!Number.isFinite(raw.x) || !Number.isFinite(raw.y)) return null;
    return { kind: 'point', x: raw.x as number, y: raw.y as number };
  }
  if (raw.kind === 'item' && typeof raw.itemId === 'string' && itemIds.has(raw.itemId)) {
    const side = SIDES.includes(raw.side as Side) ? (raw.side as Side) : null;
    // Pinned to a lifeline (sequence messages).
    return { kind: 'item', itemId: raw.itemId, side, ...(Number.isFinite(raw.at) ? { at: raw.at as number } : {}) };
  }
  return null;
}

function sanitizeConnector(raw: unknown, itemIds: Set<string>): Connector | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const from = sanitizeEndpoint(raw.from, itemIds);
  const to = sanitizeEndpoint(raw.to, itemIds);
  if (!from || !to) return null;
  const d = CONNECTOR_DEFAULTS;
  const toBend = (b: unknown): Bend | null =>
    isObj(b) && Number.isFinite(b.along) && Number.isFinite(b.offset) ? { along: b.along as number, offset: b.offset as number } : null;
  const bend = toBend(raw.bend);
  const bends = Array.isArray(raw.bends) ? raw.bends.slice(0, 200).map(toBend).filter((b): b is Bend => !!b) : [];
  const head = (h: unknown, fallback: ArrowHead): ArrowHead =>
    typeof h === 'string' && (ARROW_HEADS as string[]).includes(h) ? (h as ArrowHead) : fallback;
  const channel =
    isObj(raw.channel) && (raw.channel.axis === 'x' || raw.channel.axis === 'y') && Number.isFinite(raw.channel.offset)
      ? { axis: raw.channel.axis as 'x' | 'y', offset: raw.channel.offset as number }
      : null;
  return {
    id: raw.id,
    from,
    to,
    style: raw.style === 'straight' || raw.style === 'elbow' || raw.style === 'curved' ? raw.style : d.style,
    stroke: color(raw.stroke, d.stroke),
    strokeWidth: Math.min(Math.max(num(raw.strokeWidth, d.strokeWidth), 0.5), 50),
    startArrow: head(raw.startArrow, 'none'),
    endArrow: head(raw.endArrow, 'arrow'),
    bend,
    ...(bends.length ? { bends } : {}),
    ...(channel ? { channel } : {}),
    ...(raw.dash === 'dashed' || raw.dash === 'dotted' ? { dash: raw.dash } : {}),
    ...(typeof raw.label === 'string' && raw.label.trim() ? { label: raw.label.slice(0, 10_000) } : {}),
    ...(Number.isFinite(raw.labelAt) ? { labelAt: Math.min(Math.max(raw.labelAt as number, 0), 1) } : {}),
    ...(Number.isFinite(raw.labelSize) ? { labelSize: Math.min(Math.max(raw.labelSize as number, 4), 400) } : {}),
    ...(typeof raw.labelColor === 'string' ? { labelColor: color(raw.labelColor, LABEL_DEFAULTS.color) } : {}),
    ...(raw.branch === true ? { branch: true } : {}),
    ...(typeof raw.startLabel === 'string' && raw.startLabel.trim() ? { startLabel: raw.startLabel.slice(0, 40) } : {}),
    ...(typeof raw.endLabel === 'string' && raw.endLabel.trim() ? { endLabel: raw.endLabel.slice(0, 40) } : {}),
    ...(isVec(raw.startLabelAt) ? { startLabelAt: { x: raw.startLabelAt.x as number, y: raw.startLabelAt.y as number } } : {}),
    ...(isVec(raw.endLabelAt) ? { endLabelAt: { x: raw.endLabelAt.x as number, y: raw.endLabelAt.y as number } } : {}),
    ...(typeof raw.seq === 'string' && (MESSAGE_KINDS as string[]).includes(raw.seq) ? { seq: raw.seq as MessageKind } : {}),
    ...(raw.numbered === true ? { numbered: true } : {}),
  };
}

export interface ParseResult extends BoardContent {
  /** Entries that were invalid and left out. */
  skipped: number;
  /** Pictures that came with the file (data URLs by file id). */
  assets: Record<string, string>;
}

/** Parse and validate a board file. Throws an Error with a user-facing message. */
export function parseBoard(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!isObj(data)) throw new Error('This file does not contain a board.');
  if (data.format !== undefined && data.format !== FILE_FORMAT) {
    throw new Error('This JSON file is not a niro board.');
  }
  if (typeof data.version === 'number' && data.version > FILE_VERSION) {
    throw new Error('This board was saved by a newer version of niro.');
  }

  // Items: an array in z-order, or the localStorage record + order shape.
  let rawItems: unknown[];
  if (Array.isArray(data.items)) {
    rawItems = data.items;
  } else if (isObj(data.items)) {
    const record = data.items;
    const order = Array.isArray(data.order) ? (data.order as unknown[]) : Object.keys(record);
    rawItems = order.map((id) => (typeof id === 'string' ? record[id] : undefined));
  } else {
    throw new Error('This file does not contain a board.');
  }
  const rawConnectors = Array.isArray(data.connectors)
    ? data.connectors
    : isObj(data.connectors)
      ? Object.values(data.connectors)
      : [];

  const items: Item[] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    const it = sanitizeItem(raw);
    if (it && !seen.has(it.id)) {
      seen.add(it.id);
      items.push(it);
    }
  }
  // A tree node whose parent isn't in the file becomes the root of its own map; a node
  // with neither a parent nor a layout is no tree node at all.
  for (let i = 0; i < items.length; i++) {
    const t = items[i].tree;
    if (!t) continue;
    if (t.parent && !seen.has(t.parent)) items[i] = { ...items[i], tree: { layout: t.layout ?? 'mind', ...(t.collapsed ? { collapsed: true } : {}) } };
    else if (!t.parent && !t.layout) items[i] = { ...items[i], tree: { ...t, layout: 'mind' } };
  }
  const connectors: Connector[] = [];
  for (const raw of rawConnectors) {
    const c = sanitizeConnector(raw, seen);
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      connectors.push(c);
    }
  }
  const skipped = rawItems.length + rawConnectors.length - items.length - connectors.length;
  if (!items.length && !connectors.length) throw new Error('This board file is empty.');
  // Pictures: only image data URLs under well-formed ids.
  const assets: Record<string, string> = {};
  if (isObj(data.assets)) {
    for (const [id, url] of Object.entries(data.assets)) {
      if (/^[a-f0-9]{32}$/.test(id) && typeof url === 'string' && url.startsWith('data:image/')) assets[id] = url;
    }
  }
  return { items, connectors, skipped, assets };
}

export async function readBoardFile(file: File): Promise<ParseResult> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is too large (over 100 MB).');
  return parseBoard(await file.text());
}

/**
 * Give imported content fresh ids (so it can sit next to existing items) and
 * move it so its bounds are centered on `center`.
 */
export function prepareForInsert(content: BoardContent, center: Vec): BoardContent {
  const freePoints = content.connectors
    .flatMap((c) => [c.from, c.to])
    .filter((e): e is Extract<Endpoint, { kind: 'point' }> => e.kind === 'point')
    .map((e) => ({ x: e.x, y: e.y, w: 0, h: 0 }));
  const b = boundsOf([...content.items, ...freePoints]) ?? { x: 0, y: 0, w: 0, h: 0 };
  const dx = center.x - (b.x + b.w / 2);
  const dy = center.y - (b.y + b.h / 2);
  const idMap = new Map<string, string>();
  const placed = content.items.map((it) => {
    const id = uid();
    idMap.set(it.id, id);
    return { ...it, id, x: it.x + dx, y: it.y + dy };
  });
  // Mind map nodes point at their parents' new ids; groups get new ids.
  const items = remapGroups(remapTrees(placed, idMap));
  const move = (e: Endpoint): Endpoint =>
    e.kind === 'item'
      ? { ...e, itemId: idMap.get(e.itemId) ?? e.itemId }
      : { kind: 'point', x: e.x + dx, y: e.y + dy };
  const connectors = content.connectors.map((c) => ({ ...c, id: uid(), from: move(c.from), to: move(c.to) }));
  return { items, connectors };
}
