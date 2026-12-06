import type { Item, ItemType } from './types';
import { uid } from './geometry';

type Template = Omit<Item, 'id' | 'x' | 'y'>;

export const ITEM_DEFAULTS: Record<ItemType, Template> = {
  sticky: { type: 'sticky', w: 200, h: 200, fill: '#FFF9B1', color: '#1a1a1a', text: '', fontSize: 20 },
  rect: { type: 'rect', w: 200, h: 120, fill: '#FFFFFF', color: '#1a1a1a', text: '', fontSize: 18 },
  ellipse: { type: 'ellipse', w: 160, h: 160, fill: '#FFFFFF', color: '#1a1a1a', text: '', fontSize: 18 },
  text: { type: 'text', w: 240, h: 34, fill: 'transparent', color: '#1a1a1a', text: '', fontSize: 24 },
  frame: { type: 'frame', w: 640, h: 360, fill: '#FFFFFF', color: '#1a1a1a', text: 'Frame', fontSize: 14 },
  // Pen strokes are built from the drawn points (see pen.ts); these are fallbacks.
  // Images are sized from the picture (images.ts); these are fallbacks.
  image: { type: 'image', w: 320, h: 240, fill: 'transparent', color: '#1a1a1a', text: '', fontSize: 14 },
  emoji: { type: 'emoji', w: 96, h: 96, fill: 'transparent', color: '#1a1a1a', text: '👍', fontSize: 80 },
  link: { type: 'link', w: 320, h: 96, fill: '#FFFFFF', color: '#1a1a1a', text: '', fontSize: 16 },
  // Task cards: the title is the text; status, due date and assignee are fields.
  task: { type: 'task', w: 260, h: 120, fill: '#FFFFFF', color: '#1a1a1a', text: '', fontSize: 16, status: 'todo' },
  // Code blocks: dark, monospace, colored by language.
  code: { type: 'code', w: 420, h: 220, fill: '#1E1E2E', color: '#E6E6F0', text: '', fontSize: 14, lang: 'javascript' },
  // Tables: 3 × 3 with a header row (tables.ts). Row / column ids only need to be unique within one table.
  table: {
    type: 'table',
    w: 384,
    h: 120,
    fill: '#E8ECF7',
    color: '#1a1a1a',
    text: '',
    fontSize: 16,
    rows: ['r1', 'r2', 'r3'],
    cols: ['c1', 'c2', 'c3'],
    rowH: [40, 40, 40],
    colW: [128, 128, 128],
    cells: {},
    header: true,
  },
  // Icons: line drawings from iconLibrary.ts in `color`; `text` is an optional label under the icon.
  icon: { type: 'icon', w: 64, h: 64, fill: 'transparent', color: '#1a1a1a', text: '', fontSize: 12, icon: 'star' },
  // Sequence diagrams (sequence.ts): a lifeline (head + dashed line down) and a fragment (alt / loop… box).
  lifeline: { type: 'lifeline', w: 140, h: 380, fill: '#E8ECF7', color: '#1a1a1a', text: 'Participant', fontSize: 16 },
  fragment: { type: 'fragment', w: 420, h: 220, fill: 'transparent', color: '#6B6B76', text: '', fontSize: 14, operator: 'alt' },
  // Comment pins are drawn in screen space (Comments.tsx); their box is just the pin's spot.
  comment: { type: 'comment', w: 1, h: 1, fill: 'transparent', color: '#1a1a1a', text: '', fontSize: 14 },
  path: { type: 'path', w: 1, h: 1, fill: 'transparent', color: '#1a1a1a', text: '', fontSize: 14, points: [0, 0, 1, 1], strokeWidth: 3 },
};

/** Create an item of `type` centered on world point (cx, cy). */
export function makeItem(type: ItemType, cx: number, cy: number): Item {
  const t = ITEM_DEFAULTS[type];
  return { ...t, id: uid(), x: cx - t.w / 2, y: cy - t.h / 2 };
}
