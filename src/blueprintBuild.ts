import type { BoardContent } from './boardFile';
import type { Blueprint, BpBlock, BpNode, BpTree } from './blueprint';
import { layeredLayout, type LayoutNode } from './blueprintLayout';
import { CONNECTOR_DEFAULTS } from './connectors';
import { ITEM_DEFAULTS } from './defaults';
import { layoutStack } from './frames';
import { boundsOf } from './geometry';
import { iconLabelH } from './iconLibrary';
import { headHeight, messagePatch } from './sequence';
import { compartmentLayout } from './shapes';
import { newTable } from './tables';
import { BRANCH_COLORS, layoutTree } from './trees';
import type { ArrowHead, Connector, Endpoint, Item, ItemType, Side, TaskStatus } from './types';

/**
 * Builds real niro items from a blueprint (blueprint.ts): every block becomes
 * ordinary items and connectors, laid out by niro (the blueprint has no
 * positions), and the blocks are set side by side. Pure: returns plain board
 * content with short local ids; placing it (placing.ts → store.insertBoard)
 * gives everything fresh ids, as one undo step.
 *
 * A new block type needs a builder here: see CONTRIBUTING.md.
 */

type Part = { items: Item[]; connectors: Connector[] };

/** Space between blocks, and the width after which blocks start a new row. */
const BLOCK_GAP = 160;
const ROW_WIDTH = 3200;

let counter = 0;
const nid = () => `b${++counter}`;

const make = (type: ItemType, x: number, y: number, w: number, h: number, patch: Partial<Item> = {}): Item => ({
  ...ITEM_DEFAULTS[type],
  id: nid(),
  x,
  y,
  w,
  h,
  ...patch,
});
const at = (id: string, side: Side | null = null): Endpoint => ({ kind: 'item', itemId: id, side });
const link = (from: Endpoint, to: Endpoint, patch: Partial<Connector> = {}): Connector => ({ ...CONNECTOR_DEFAULTS, id: nid(), from, to, ...patch });

/** Lines a text needs in a box `w` wide at font size `fs` (a rough count; boxes also grow when edited). */
const linesFor = (text: string, w: number, fs: number) =>
  Math.max(1, text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil((l.length * fs * 0.56) / Math.max(w, 1))), 0));

// ---------- boxes and arrows: flowchart, architecture ----------

function nodeSize(n: BpNode): { w: number; h: number } {
  const len = n.text.length;
  const wide = len > 34;
  switch (n.shape) {
    case 'diamond': {
      const w = wide ? 260 : 200;
      return { w, h: Math.max(130, linesFor(n.text, w * 0.5, 16) * 22 + 90) };
    }
    case 'pill':
      return { w: wide ? 240 : 180, h: Math.max(64, linesFor(n.text, (wide ? 240 : 180) - 60, 16) * 22 + 30) };
    case 'cylinder':
      return { w: 160, h: Math.max(130, linesFor(n.text, 130, 16) * 22 + 80) };
    case 'document':
      return { w: 200, h: Math.max(110, linesFor(n.text, 170, 16) * 22 + 60) };
    case 'ellipse':
      return { w: 180, h: Math.max(100, linesFor(n.text, 120, 16) * 22 + 50) };
    case 'hexagon':
    case 'parallelogram':
    case 'bubble':
      return { w: 220, h: Math.max(84, linesFor(n.text, 140, 16) * 22 + 44) };
    default: {
      const w = wide ? 240 : 190;
      return { w, h: Math.max(72, linesFor(n.text, w - 30, 16) * 22 + 32) };
    }
  }
}

const NODE_FILL: Partial<Record<string, string>> = { diamond: '#FFF9B1', cylinder: '#A6CCF5', document: '#F3F4F8' };

function boxes(block: Extract<BpBlock, { type: 'flowchart' | 'architecture' }>): Part {
  const arch = block.type === 'architecture';
  const labelH = iconLabelH(13);
  const sizes: LayoutNode[] = block.nodes.map((n) => (arch ? { id: n.id, w: 128, h: 72 + (n.text ? labelH : 0) } : { id: n.id, ...nodeSize(n) }));
  const L = layeredLayout(sizes, block.edges, block.direction, arch ? { along: 120, across: 60 } : { along: 76, across: 56 });
  const ids = new Map<string, string>();
  const items = block.nodes.map((n, i) => {
    const p = L.pos.get(n.id)!;
    const { w, h } = sizes[i];
    let it: Item;
    if (arch) it = make('icon', p.x, p.y, w, h, { icon: n.icon ?? 'package', text: n.text, fontSize: 13 });
    else {
      const fill = n.fill ?? (n.role === 'start' ? '#D5F692' : n.role === 'end' ? '#F5B6CF' : (NODE_FILL[n.shape] ?? '#FFFFFF'));
      it =
        n.shape === 'ellipse'
          ? make('ellipse', p.x, p.y, w, h, { text: n.text, fill, fontSize: 16 })
          : make('rect', p.x, p.y, w, h, { text: n.text, fill, fontSize: 16, ...(n.shape !== 'rect' ? { shape: n.shape } : {}) });
    }
    ids.set(n.id, it.id);
    return it;
  });
  const down = block.direction === 'down';
  const connectors = block.edges
    .filter((e) => e.from !== e.to)
    .map((e) => {
      const i = block.edges.indexOf(e);
      const forward = !L.back.has(i) && L.layer.get(e.to)! > L.layer.get(e.from)!;
      const loop = L.back.has(i) || L.layer.get(e.to)! < L.layer.get(e.from)!;
      // Forward arrows leave the end of one box and enter the start of the next; arrows that go
      // back loop around one side; arrows inside a layer float.
      const sides: [Side | null, Side | null] = forward ? (down ? ['bottom', 'top'] : ['right', 'left']) : loop ? (down ? ['left', 'left'] : ['top', 'top']) : [null, null];
      return link(at(ids.get(e.from)!, sides[0]), at(ids.get(e.to)!, sides[1]), {
        style: forward || loop ? 'elbow' : 'straight',
        ...(e.label ? { label: e.label, labelSize: 14 } : {}),
        ...(e.dashed ? { dash: 'dashed' as const } : {}),
      });
    });
  return { items, connectors };
}

// ---------- sequence ----------

function sequence(block: Extract<BpBlock, { type: 'sequence' }>): Part {
  const first = Math.max(...block.participants.map((p) => headHeight({ head: p.kind, fontSize: 16, w: 140 }))) + 34;
  const step = 46;
  const frags = block.fragments;
  // A message to the same participant takes a little more room; so do the top of a fragment (its
  // tag and first condition), a new section (its dashed line and condition) and a fragment's end.
  let y = first;
  const rows = block.messages.map((m, i) => {
    for (const f of frags) {
      if (f.start === i) y += 46;
      else if (f.sections.some((s, k) => k > 0 && s.start === i)) y += 42;
    }
    const row = { y, self: m.from === m.to };
    y += row.self ? step + 30 : step;
    y += frags.filter((f) => f.end === i).length * 18;
    return row;
  });
  const h = y + 30;
  const ids = new Map<string, string>();
  const items = block.participants.map((p, i) => {
    const it = make('lifeline', i * 220, 0, 140, h, { text: p.name, ...(p.kind !== 'box' ? { head: p.kind } : {}) });
    ids.set(p.id, it.id);
    return it;
  });
  // Fragments: a box around their messages, as wide as the lifelines those messages touch (a
  // fragment inside another is a little narrower), with a dashed line above each later section.
  const lineOf = new Map(block.participants.map((p, i) => [p.id, i * 220 + 70]));
  for (const f of frags) {
    const inside = block.messages.slice(f.start, f.end + 1);
    const xs = inside.flatMap((m) => [lineOf.get(m.from)!, lineOf.get(m.to)!]);
    const depth = frags.filter((g) => g !== f && g.start <= f.start && g.end >= f.end).length;
    const pad = Math.max(60 - depth * 14, 24);
    const x1 = Math.min(...xs) - pad;
    const x2 = Math.max(...xs) + pad + (inside.some((m) => m.from === m.to) ? 50 : 0);
    // Room above the first message for the tag and condition, clear of the message's own text.
    const top = rows[f.start].y - 46;
    const last = rows[f.end];
    const bottom = last.y + (last.self ? 28 : 0) + 22;
    const height = bottom - top;
    items.push(
      make('fragment', x1, top, x2 - x1, height, {
        operator: f.op,
        text: f.sections.map((s) => s.guard).join('\n'),
        ...(f.sections.length > 1 ? { dividers: f.sections.slice(1).map((s) => (rows[s.start].y - 42 - top) / height) } : {}),
      }),
    );
  }
  const connectors = block.messages.map((m, i) =>
    link(
      { kind: 'item', itemId: ids.get(m.from)!, side: null, at: rows[i].y },
      { kind: 'item', itemId: ids.get(m.to)!, side: null, at: rows[i].self ? rows[i].y + 28 : rows[i].y },
      { ...messagePatch(m.kind), ...(m.text ? { label: m.text, labelSize: 14 } : {}), ...(block.numbered ? { numbered: true } : {}) },
    ),
  );
  return { items, connectors };
}

// ---------- mind map, org chart ----------

function tree(block: Extract<BpBlock, { type: 'mindmap' | 'orgchart' }>): Part {
  const org = block.type === 'orgchart';
  const items: Item[] = [];
  const connectors: Connector[] = [];
  const node = (t: BpTree, depth: number, x: number, y: number, color: string, parent?: string): string => {
    const [w0, h0, fs] = depth === 0 ? [220, 80, 20] : depth === 1 ? [180, 56, 18] : [160, 48, 16];
    const w = Math.min(Math.max(w0, t.text.length * fs * 0.5 + 40), 320);
    const h = Math.max(h0, linesFor(t.text, w - 30, fs) * fs * 1.3 + 24);
    const it = make('rect', x, y, w, h, {
      shape: 'round',
      fill: '#FFFFFF',
      border: color,
      borderWidth: 2,
      fontSize: fs,
      text: t.text,
      ...(depth === 0 ? { bold: true } : {}),
      tree: parent ? { parent } : { layout: org ? 'org' : 'mind' },
    });
    items.push(it);
    if (parent) {
      connectors.push(link(at(parent), at(it.id), { style: org ? 'elbow' : 'curved', stroke: color, strokeWidth: depth === 1 ? 3 : 2, endArrow: 'none', branch: true }));
    }
    t.children.forEach((k, i) => {
      // Rough first places: the layout only needs the order (by y, or x in an org chart) and, for main
      // branches of a mind map, which side of the centre they are on (they alternate).
      const c = depth === 0 ? BRANCH_COLORS[i % BRANCH_COLORS.length] : color;
      const right = depth === 0 ? i % 2 === 0 : x >= 0;
      if (org) node(k, depth + 1, x + i * 10, y + 200, c, it.id);
      else node(k, depth + 1, right ? Math.abs(x) + 400 : -Math.abs(x) - 400, y + i * 10, c, it.id);
    });
    return it.id;
  };
  const rootId = node(block.root, 0, 0, 0, '#1A1A1A');
  // The same layout the board uses for mind maps.
  const map = Object.fromEntries(items.map((it) => [it.id, it]));
  const lines = Object.fromEntries(connectors.map((c) => [c.id, c]));
  const p = layoutTree(rootId, map, lines);
  return {
    items: items.map((it) => (p.items[it.id] ? { ...it, ...p.items[it.id] } : it)),
    connectors: connectors.map((c) => (p.connectors[c.id] ? { ...c, ...p.connectors[c.id] } : c)),
  };
}

// ---------- UML classes, database tables ----------

const CLASS_ENDS: Record<string, { start: ArrowHead; end: ArrowHead; dashed?: boolean }> = {
  inherits: { start: 'none', end: 'triangle' },
  owns: { start: 'diamond', end: 'none' },
  has: { start: 'hollowDiamond', end: 'none' },
  uses: { start: 'none', end: 'open', dashed: true },
  association: { start: 'none', end: 'arrow' },
};
const ER_ENDS: Record<string, { start: ArrowHead; end: ArrowHead }> = {
  'one-to-one': { start: 'one', end: 'one' },
  'one-to-many': { start: 'one', end: 'zeroMany' },
  'many-to-one': { start: 'zeroMany', end: 'one' },
  'many-to-many': { start: 'zeroMany', end: 'zeroMany' },
};

function classes(block: Extract<BpBlock, { type: 'classes' }>): Part {
  const texts = block.classes.map((c) => [c.name, '--', ...c.fields, '--', ...c.methods].join('\n'));
  const sizes: LayoutNode[] = block.classes.map((c, i) => ({
    id: c.id,
    w: Math.min(Math.max(220, Math.max(c.name.length, ...c.fields.map((f) => f.length), ...c.methods.map((m) => m.length)) * 9.5 + 30), 380),
    h: Math.ceil(compartmentLayout('class', texts[i], 16, 2).height),
  }));
  // Parents above children: an "inherits" arrow points up.
  const L = layeredLayout(sizes, block.relations.map((r) => (r.kind === 'inherits' ? { from: r.to, to: r.from } : r)), 'down', { along: 110, across: 100 });
  const ids = new Map<string, string>();
  const items = block.classes.map((c, i) => {
    const p = L.pos.get(c.id)!;
    const it = make('rect', p.x, p.y, sizes[i].w, sizes[i].h, { shape: 'class', text: texts[i], fill: '#FFFFFF', fontSize: 16 });
    ids.set(c.id, it.id);
    return it;
  });
  const connectors = block.relations
    .filter((r) => r.from !== r.to)
    .map((r) => {
      const ends = CLASS_ENDS[r.kind];
      return link(at(ids.get(r.from)!), at(ids.get(r.to)!), {
        style: 'straight',
        startArrow: ends.start,
        endArrow: ends.end,
        ...(ends.dashed ? { dash: 'dashed' as const } : {}),
        ...(r.label ? { label: r.label, labelSize: 14 } : {}),
        ...(r.fromLabel ? { startLabel: r.fromLabel } : {}),
        ...(r.toLabel ? { endLabel: r.toLabel } : {}),
      });
    });
  return { items, connectors };
}

function er(block: Extract<BpBlock, { type: 'er' }>): Part {
  const texts = block.tables.map((t) => [t.name, ...t.columns].join('\n'));
  const sizes: LayoutNode[] = block.tables.map((t, i) => ({
    id: t.id,
    w: Math.min(Math.max(200, Math.max(t.name.length, ...t.columns.map((c) => c.length)) * 9.5 + 30), 360),
    h: Math.ceil(compartmentLayout('entity', texts[i], 16, 2).height),
  }));
  const L = layeredLayout(sizes, block.relations, 'right', { along: 180, across: 70 });
  const ids = new Map<string, string>();
  const items = block.tables.map((t, i) => {
    const p = L.pos.get(t.id)!;
    const it = make('rect', p.x, p.y, sizes[i].w, sizes[i].h, { shape: 'entity', text: texts[i], fill: '#A6CCF5', fontSize: 16 });
    ids.set(t.id, it.id);
    return it;
  });
  const connectors = block.relations
    .filter((r) => r.from !== r.to)
    .map((r) => {
      const ends = ER_ENDS[r.kind];
      return link(at(ids.get(r.from)!), at(ids.get(r.to)!), { style: 'elbow', startArrow: ends.start, endArrow: ends.end, ...(r.label ? { label: r.label, labelSize: 14 } : {}) });
    });
  return { items, connectors };
}

// ---------- stickies, kanban, table, text ----------

function stickies(block: Extract<BpBlock, { type: 'stickies' }>): Part {
  const size = 180;
  const gap = 20;
  const pad = 30;
  const cols = Math.min(block.notes.length, Math.max(2, Math.ceil(Math.sqrt(block.notes.length * 1.6))));
  const rows = Math.ceil(block.notes.length / cols);
  const notes = block.notes.map((n, i) =>
    make('sticky', pad + (i % cols) * (size + gap), pad + Math.floor(i / cols) * (size + gap), size, size, { text: n, fill: block.fill, fontSize: n.length > 90 ? 14 : 16 }),
  );
  // A titled list sits in a frame named after it; an untitled one is just the notes.
  if (!block.title) return { items: notes, connectors: [] };
  const frame = make('frame', 0, 0, pad * 2 + cols * size + (cols - 1) * gap, pad * 2 + rows * size + (rows - 1) * gap, { text: block.title, fill: '#F7F8FC' });
  return { items: [frame, ...notes], connectors: [] };
}

/** A column's name as a task status, when it says so ("Done", "In progress"…). */
function statusOf(title: string): TaskStatus {
  const t = title.toLowerCase();
  if (/\b(done|finished|complete|completed|shipped|closed)\b/.test(t)) return 'done';
  if (/\b(doing|progress|ongoing|active|review|testing|wip)\b/.test(t)) return 'doing';
  return 'todo';
}

function kanban(block: Extract<BpBlock, { type: 'kanban' }>): Part {
  const w = 320;
  const card = { w: 280, h: 110 };
  let items: Item[] = [];
  block.columns.forEach((c, i) => {
    const x = i * (w + 40);
    const heights = c.cards.map((k) => Math.max(card.h, linesFor(k.text, card.w - 40, 16) * 21 + 70));
    // Tall enough to hold every card (a card belongs to the frame its centre is in); the stack layout trims it.
    const frameH = Math.max(420, 60 + heights.reduce((a, h) => a + h + 16, 0));
    items.push(make('frame', x, 0, w, frameH, { text: c.title, fill: '#F3F4F6', stack: true }));
    let cy = 24;
    c.cards.forEach((k, j) => {
      items.push(
        make('task', x + (w - card.w) / 2, cy, card.w, heights[j], {
          text: k.text,
          status: k.status ?? statusOf(c.title),
          ...(k.assignee ? { assignee: k.assignee } : {}),
          ...(k.due ? { due: k.due } : {}),
        }),
      );
      cy += heights[j] + 16;
    });
  });
  // The board's own kanban layout: cards in a tidy column, the frame as tall as needed.
  const order = items.map((it) => it.id);
  for (const f of items.filter((it) => it.type === 'frame')) {
    const map = Object.fromEntries(items.map((it) => [it.id, it]));
    const patch = layoutStack(map[f.id], map, order);
    items = items.map((it) => (patch[it.id] ? { ...it, ...patch[it.id] } : it));
  }
  return { items, connectors: [] };
}

function table(block: Extract<BpBlock, { type: 'table' }>): Part {
  const grid = [block.columns, ...block.rows];
  const t = newTable({ ...ITEM_DEFAULTS.table, id: nid(), x: 0, y: 0 }, 0, 0, grid);
  // Rows tall enough for text that wraps (the board grows them again if it measures more).
  const fs = t.fontSize;
  const rowH = grid.map((row, r) =>
    Math.max(t.rowH?.[r] ?? 40, ...row.map((cell, c) => linesFor(cell, (t.colW?.[c] ?? 128) - fs * 1.2, fs) * fs * 1.3 + fs * 0.7 + 2)),
  );
  return { items: [{ ...t, rowH, h: rowH.reduce((a, b) => a + b, 0) }], connectors: [] };
}

function textBlock(block: Extract<BpBlock, { type: 'text' }>): Part {
  const [size, w] = block.size === 'large' ? [36, 760] : block.size === 'small' ? [16, 480] : [24, 600];
  return {
    items: [make('text', 0, 0, w, linesFor(block.text, w, size) * size * 1.3, { text: block.text, fontSize: size, ...(block.size === 'large' ? { bold: true } : {}) })],
    connectors: [],
  };
}

function buildBlock(block: BpBlock): Part {
  switch (block.type) {
    case 'flowchart':
    case 'architecture':
      return boxes(block);
    case 'sequence':
      return sequence(block);
    case 'mindmap':
    case 'orgchart':
      return tree(block);
    case 'classes':
      return classes(block);
    case 'er':
      return er(block);
    case 'stickies':
      return stickies(block);
    case 'kanban':
      return kanban(block);
    case 'table':
      return table(block);
    case 'text':
      return textBlock(block);
  }
}

/** Board content for a blueprint: every block built and laid out, blocks side by side (new row when wide). */
export function buildBlueprint(bp: Blueprint): BoardContent {
  counter = 0;
  const items: Item[] = [];
  const connectors: Connector[] = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  for (const block of bp.blocks) {
    const part = buildBlock(block);
    if (!part.items.length) continue;
    // A block's title sits above it (a titled sticky list has it as its frame's name already).
    if (block.title && block.type !== 'stickies' && block.type !== 'text') {
      const b0 = boundsOf(part.items)!;
      // Kanban columns are frames with their own names above them (drawn larger when zoomed out): leave them room.
      const lift = block.type === 'kanban' ? 110 : 64;
      part.items.unshift(make('text', b0.x, b0.y - lift, Math.max(b0.w, 320), 34, { text: block.title, fontSize: 24, bold: true }));
    }
    const b = boundsOf(part.items)!;
    if (x > 0 && x + b.w > ROW_WIDTH) {
      x = 0;
      y += rowH + BLOCK_GAP;
      rowH = 0;
    }
    const dx = x - b.x;
    const dy = y - b.y;
    for (const it of part.items) items.push({ ...it, x: it.x + dx, y: it.y + dy });
    connectors.push(...part.connectors);
    x += b.w + BLOCK_GAP;
    rowH = Math.max(rowH, b.h);
  }
  return { items, connectors };
}
