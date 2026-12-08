import { BP_COLORS } from './blueprint';
import { fragmentSections, isPinned } from './sequence';
import { shapeOf } from './shapes';
import { cellKey } from './tables';
import type { ArrowHead, Connector, Item, ShapeKind } from './types';

/**
 * Board items → blueprint ("Copy as blueprint"): the opposite direction of
 * blueprintBuild.ts, so an AI can read a diagram that is already on the board
 * and change it. It recognises what niro's own structures are (lifelines and
 * messages, mind maps, kanban columns, tables, class / database shapes, icon
 * diagrams, flowcharts, sticky notes, text) and writes each as a block,
 * without positions. Images, drawings, emoji, link cards, code blocks and
 * comments have no block and are counted as left out. Pure.
 *
 * A new block type in blueprint.ts needs its way back here: see CONTRIBUTING.md.
 */

type Block = Record<string, unknown>;

const COLOR_WORDS = new Map(Object.entries(BP_COLORS).map(([word, hex]) => [hex.toUpperCase(), word]));
const colorWord = (hex: string) => COLOR_WORDS.get(hex.toUpperCase()) ?? (/^#[0-9a-f]{6}$/i.test(hex) ? hex : undefined);

/** niro's shapes as the prompt's shape words (pills are start / end, decided by their arrows). */
const SHAPE_WORDS: Partial<Record<ShapeKind | 'ellipse', string>> = {
  rect: 'step',
  round: 'step',
  diamond: 'decision',
  parallelogram: 'input',
  document: 'document',
  cylinder: 'database',
  hexagon: 'hexagon',
  ellipse: 'circle',
  bubble: 'note',
};

const centre = (it: Item) => ({ x: it.x + it.w / 2, y: it.y + it.h / 2 });
const inside = (frame: Item, it: Item) => {
  const c = centre(it);
  return c.x >= frame.x && c.x <= frame.x + frame.w && c.y >= frame.y && c.y <= frame.y + frame.h;
};
const reading = (a: Item, b: Item) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x;
const MANY: ArrowHead[] = ['many', 'oneMany', 'zeroMany'];

export interface ExportedBlueprint {
  /** The blueprint as plain data, or null when nothing in the selection has a block. */
  blueprint: { niro: number; title: string; blocks: Block[] } | null;
  /** Items that have no block (images, drawings…). */
  leftOut: number;
}

/**
 * A blueprint for these items and the connectors between them (as `collect`
 * gathers a selection: frames bring their contents, mind map nodes their branch).
 */
export function contentToBlueprint(items: Item[], connectors: Connector[]): ExportedBlueprint {
  const byId = new Map(items.map((it) => [it.id, it]));
  const used = new Set<string>();
  const blocks: Block[] = [];
  let n = 0;
  const short = new Map<string, string>();
  const sid = (id: string) => {
    if (!short.has(id)) short.set(id, `n${++n}`);
    return short.get(id)!;
  };
  /** Connectors with both ends on items of `set`. */
  const between = (set: Set<string>) =>
    connectors.filter((c) => c.from.kind === 'item' && c.to.kind === 'item' && set.has(c.from.itemId) && set.has(c.to.itemId) && !c.branch);
  const ends = (c: Connector) => [(c.from as { itemId: string }).itemId, (c.to as { itemId: string }).itemId] as const;

  // Sequence diagrams: lifelines left to right, messages top to bottom.
  const lifelines = items.filter((it) => it.type === 'lifeline').sort((a, b) => a.x - b.x);
  if (lifelines.length) {
    const set = new Set(lifelines.map((l) => l.id));
    const msgs = between(set)
      .filter((c) => isPinned(c.from))
      .sort((a, b) => {
        const y = (c: Connector) => (isPinned(c.from) ? (byId.get(c.from.itemId)?.y ?? 0) + c.from.at : 0);
        return y(a) - y(b);
      });
    const yOf = (c: Connector) => (isPinned(c.from) ? (byId.get(c.from.itemId)?.y ?? 0) + c.from.at : 0);
    const message = (m: Connector) => ({ from: sid(ends(m)[0]), to: sid(ends(m)[1]), text: m.label ?? '', kind: m.seq ?? 'call' });
    // Fragments (alt, loop…) hold the messages inside their box, section by section; a fragment
    // inside another goes into the section it is in.
    const holds = (outer: Item, inner: Item) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
    const group = (ms: Connector[], frs: Item[]): unknown[] => {
      const out: unknown[] = [];
      const top = frs.filter((f) => !frs.some((g) => g !== f && holds(g, f)));
      const done = new Set<string>();
      for (const m of ms) {
        const f = top.find((x) => yOf(m) >= x.y && yOf(m) <= x.y + x.h);
        if (!f) {
          out.push(message(m));
          continue;
        }
        if (done.has(f.id)) continue;
        done.add(f.id);
        used.add(f.id);
        const mine = ms.filter((x) => yOf(x) >= f.y && yOf(x) <= f.y + f.h);
        const inner = frs.filter((g) => g !== f && holds(f, g));
        const secs = fragmentSections(f);
        out.push({
          fragment: f.operator ?? 'alt',
          sections: secs
            .map((s, k) => ({
              condition: s.guard,
              messages: group(
                mine.filter((x) => yOf(x) - f.y >= s.top && (k === secs.length - 1 || yOf(x) - f.y < secs[k + 1].top)),
                inner,
              ),
            }))
            .filter((s) => s.messages.length),
        });
      }
      return out;
    };
    blocks.push({
      type: 'sequence',
      ...(msgs.some((m) => m.numbered) ? { numbered: true } : {}),
      participants: lifelines.map((l) => ({ id: sid(l.id), name: l.text, kind: l.head ?? 'box' })),
      messages: group(msgs, items.filter((it) => it.type === 'fragment')),
    });
    lifelines.forEach((l) => used.add(l.id));
  }

  // Mind maps and org charts: each root with its branch (children in their order on the board).
  const kids = new Map<string, Item[]>();
  for (const it of items) {
    const p = it.tree?.parent;
    if (p && byId.has(p)) kids.set(p, [...(kids.get(p) ?? []), it]);
  }
  for (const root of items.filter((it) => it.tree && !(it.tree.parent && byId.has(it.tree.parent)))) {
    const org = root.tree?.layout === 'org';
    const node = (it: Item, depth: number): Block => {
      used.add(it.id);
      const list = depth > 12 ? [] : [...(kids.get(it.id) ?? [])].sort((a, b) => (org ? a.x - b.x : a.y - b.y));
      return { text: it.text, children: list.map((k) => node(k, depth + 1)) };
    };
    blocks.push({ type: org ? 'orgchart' : 'mindmap', root: node(root, 0) });
  }

  // Kanban: stacked frames left to right, their cards top to bottom.
  const columns = items.filter((it) => it.type === 'frame' && it.stack).sort((a, b) => a.x - b.x);
  if (columns.length) {
    blocks.push({
      type: 'kanban',
      columns: columns.map((f) => {
        used.add(f.id);
        const cards = items.filter((it) => !used.has(it.id) && (it.type === 'task' || it.type === 'sticky') && inside(f, it)).sort((a, b) => a.y - b.y);
        cards.forEach((c) => used.add(c.id));
        return {
          title: f.text,
          cards: cards.map((c) => ({ text: c.text, ...(c.assignee ? { assignee: c.assignee } : {}), ...(c.due ? { due: c.due } : {}), ...(c.status ? { status: c.status } : {}) })),
        };
      }),
    });
  }
  // Task cards outside a column: one column of their own.
  const loose = items.filter((it) => it.type === 'task' && !used.has(it.id)).sort(reading);
  if (loose.length) {
    loose.forEach((c) => used.add(c.id));
    blocks.push({ type: 'kanban', columns: [{ title: 'Tasks', cards: loose.map((c) => ({ text: c.text, ...(c.assignee ? { assignee: c.assignee } : {}), ...(c.due ? { due: c.due } : {}), status: c.status ?? 'todo' })) }] });
  }

  // Tables.
  for (const t of items.filter((it) => it.type === 'table')) {
    used.add(t.id);
    const grid = (t.rows ?? []).map((r) => (t.cols ?? []).map((c) => t.cells?.[cellKey(r, c)]?.text ?? ''));
    blocks.push(t.header ? { type: 'table', columns: grid[0] ?? [], rows: grid.slice(1) } : { type: 'table', columns: [], rows: grid });
  }

  // UML classes and database tables, with the relations between them.
  const sections = (text: string) => {
    const out: string[][] = [[]];
    for (const l of text.split('\n')) {
      if (/^\s*-{2,}\s*$/.test(l) || !l.trim()) out.push([]);
      else out[out.length - 1].push(l.trim());
    }
    return out.filter((s, i) => i === 0 || s.length);
  };
  const classItems = items.filter((it) => !used.has(it.id) && shapeOf(it) === 'class');
  if (classItems.length) {
    const set = new Set(classItems.map((c) => c.id));
    blocks.push({
      type: 'classes',
      classes: classItems.map((c) => {
        used.add(c.id);
        const s = sections(c.text);
        return { id: sid(c.id), name: s[0]?.[0] ?? '', fields: [...(s[0]?.slice(1) ?? []), ...(s[1] ?? [])], methods: s.slice(2).flat() };
      }),
      relations: between(set).map((c) => {
        const [a, b] = ends(c);
        // The mark decides the kind and, for a mark at the start, the direction.
        const flip = c.startArrow === 'triangle';
        const kind =
          c.endArrow === 'triangle' || c.startArrow === 'triangle'
            ? 'inherits'
            : c.startArrow === 'diamond'
              ? 'owns'
              : c.startArrow === 'hollowDiamond'
                ? 'has'
                : c.dash
                  ? 'uses'
                  : 'association';
        return {
          from: sid(flip ? b : a),
          to: sid(flip ? a : b),
          kind,
          ...(c.label ? { label: c.label } : {}),
          ...(c.startLabel ? { fromLabel: c.startLabel } : {}),
          ...(c.endLabel ? { toLabel: c.endLabel } : {}),
        };
      }),
    });
  }
  const entities = items.filter((it) => !used.has(it.id) && shapeOf(it) === 'entity');
  if (entities.length) {
    const set = new Set(entities.map((e) => e.id));
    blocks.push({
      type: 'er',
      tables: entities.map((e) => {
        used.add(e.id);
        const lines = e.text.split('\n').map((l) => l.trim()).filter((l) => l && !/^-{2,}$/.test(l));
        return { id: sid(e.id), name: lines[0] ?? '', columns: lines.slice(1) };
      }),
      relations: between(set).map((c) => {
        const [a, b] = ends(c);
        const fromMany = MANY.includes(c.startArrow);
        const toMany = MANY.includes(c.endArrow);
        return {
          from: sid(a),
          to: sid(b),
          kind: fromMany && toMany ? 'many-to-many' : fromMany ? 'many-to-one' : toMany ? 'one-to-many' : 'one-to-one',
          ...(c.label ? { label: c.label } : {}),
        };
      }),
    });
  }

  /** Arrows of a boxes-and-arrows block, and whether they mostly run sideways. */
  const arrows = (set: Set<string>) => {
    const list = between(set);
    let across = 0;
    for (const c of list) {
      const [a, b] = ends(c).map((id) => centre(byId.get(id)!));
      across += Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? 1 : -1;
    }
    return {
      direction: across > 0 ? 'right' : 'down',
      edges: list.map((c) => ({ from: sid(ends(c)[0]), to: sid(ends(c)[1]), ...(c.label ? { label: c.label } : {}), ...(c.dash ? { dashed: true } : {}) })),
      list,
    };
  };

  // Architecture: icons and the lines between them.
  const icons = items.filter((it) => it.type === 'icon').sort(reading);
  if (icons.length) {
    const a = arrows(new Set(icons.map((i) => i.id)));
    icons.forEach((i) => used.add(i.id));
    blocks.push({ type: 'architecture', direction: a.direction, nodes: icons.map((i) => ({ id: sid(i.id), text: i.text, icon: i.icon ?? 'package' })), edges: a.edges });
  }

  // Flowchart: the remaining shapes, and the lines between them.
  const shapes = items.filter((it) => !used.has(it.id) && (it.type === 'rect' || it.type === 'ellipse')).sort(reading);
  if (shapes.length) {
    const a = arrows(new Set(shapes.map((s) => s.id)));
    const pointedAt = new Set(a.list.map((c) => ends(c)[1]));
    blocks.push({
      type: 'flowchart',
      direction: a.direction,
      nodes: shapes.map((s) => {
        used.add(s.id);
        const kind = s.type === 'ellipse' ? 'ellipse' : shapeOf(s);
        // A pill is a start when nothing points at it, else an end.
        const shape = kind === 'pill' ? (pointedAt.has(s.id) ? 'end' : 'start') : (SHAPE_WORDS[kind] ?? 'step');
        const color = s.fill.toUpperCase() !== '#FFFFFF' ? colorWord(s.fill) : undefined;
        return { id: sid(s.id), text: s.text, shape, ...(color ? { color } : {}) };
      }),
      edges: a.edges,
    });
  }

  // Sticky notes: those inside a (plain) frame as a titled list, the rest as one list.
  const frames = items.filter((it) => it.type === 'frame' && !it.stack && !it.deck);
  const notes = (list: Item[]) => {
    const fills = new Set(list.map((s) => s.fill.toUpperCase()));
    const color = fills.size === 1 ? colorWord([...fills][0]) : undefined;
    list.forEach((s) => used.add(s.id));
    return { ...(color ? { color } : {}), notes: [...list].sort(reading).map((s) => s.text) };
  };
  for (const f of [...frames].sort((a, b) => a.w * a.h - b.w * b.h)) {
    const list = items.filter((it) => it.type === 'sticky' && !used.has(it.id) && inside(f, it));
    if (list.length) blocks.push({ type: 'stickies', title: f.text, ...notes(list) });
    used.add(f.id);
  }
  const rest = items.filter((it) => it.type === 'sticky' && !used.has(it.id));
  if (rest.length) blocks.push({ type: 'stickies', ...notes(rest) });

  // Text.
  for (const t of items.filter((it) => it.type === 'text' && it.text.trim()).sort(reading)) {
    used.add(t.id);
    blocks.push({ type: 'text', text: t.text, size: t.fontSize >= 30 ? 'large' : t.fontSize <= 18 ? 'small' : 'medium' });
  }

  const leftOut = items.filter((it) => !used.has(it.id) && it.type !== 'frame').length;
  return { blueprint: blocks.length ? { niro: 1, title: 'My board', blocks } : null, leftOut };
}
