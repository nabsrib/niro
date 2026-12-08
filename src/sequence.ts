import type { ArrowHead, Connector, Endpoint, Item, LineDash, MessageKind, Vec } from './types';

/**
 * Sequence diagrams (pure): lifelines (`type: 'lifeline'`: a head and a
 * dashed line down, with activation bars), messages (connectors with `seq`
 * whose ends are pinned to lifelines at a height, `Endpoint.at`) and fragments
 * (`type: 'fragment'`: a box with an operator tag and dashed sections).
 * The board, export and connectors all use these.
 */

/** How far right a message to its own lifeline loops out. */
export const SELF_LOOP = 36;

/** Height of a lifeline's head (box, actor with the name under it, or database). */
export function headHeight(it: Pick<Item, 'head' | 'fontSize' | 'w'>): number {
  const fs = it.fontSize;
  switch (it.head) {
    case 'actor':
      return Math.min(it.w * 0.45, 60) + fs * 1.7;
    case 'database':
      return Math.max(fs * 3.6, 56);
    default:
      return Math.max(fs * 2.6, 40);
  }
}

/** The x of a lifeline's dashed line. */
export const lineX = (it: Pick<Item, 'x' | 'w'>) => it.x + it.w / 2;

/** Width of an activation bar. */
export const barWidth = (it: Pick<Item, 'fontSize'>) => Math.max(it.fontSize * 0.9, 10);

/** A pinned height kept on the line: below the head, not past the bottom. */
export const clampAt = (it: Item, at: number) => Math.min(Math.max(at, headHeight(it) + 6), Math.max(it.h, headHeight(it) + 6));

/** The activation bar covering height `at` (from the lifeline's top), if any. */
export function barAt(it: Item, at: number): { y: number; h: number } | undefined {
  return it.bars?.find((b) => at >= b.y - 0.5 && at <= b.y + b.h + 0.5);
}

/** An end pinned to a lifeline. */
export const isPinned = (e: Endpoint): e is Extract<Endpoint, { kind: 'item' }> & { at: number } =>
  e.kind === 'item' && typeof e.at === 'number';

/**
 * Where an end pinned at height `at` meets lifeline `it`: on the dashed line, or
 * on the side of an activation bar there (the side facing `towardX`).
 */
export function pinnedPoint(it: Item, at: number, towardX: number): Vec {
  const a = clampAt(it, at);
  const x = lineX(it);
  const off = barAt(it, a) ? barWidth(it) / 2 : 0;
  return { x: towardX >= x ? x + off : x - off, y: it.y + a };
}

/** How each message kind looks. */
export const MESSAGE_STYLE: Record<MessageKind, { endArrow: ArrowHead; dash: LineDash | null; label: string }> = {
  call: { endArrow: 'arrow', dash: null, label: 'Call' },
  async: { endArrow: 'open', dash: null, label: 'Async' },
  reply: { endArrow: 'open', dash: 'dashed', label: 'Reply' },
};

/** A message as a patch for a connector: straight, the kind's end and pattern. */
export const messagePatch = (kind: MessageKind): Partial<Connector> => ({
  seq: kind,
  style: 'straight',
  startArrow: 'none',
  endArrow: MESSAGE_STYLE[kind].endArrow,
  dash: MESSAGE_STYLE[kind].dash,
  bends: null,
  bend: null,
  channel: null,
});

/** A message's height on the board (where it starts), or null if its start isn't on a lifeline. */
export function messageY(c: Connector, items: Record<string, Item | undefined>): number | null {
  if (!isPinned(c.from)) return null;
  const it = items[c.from.itemId];
  return it ? it.y + clampAt(it, c.from.at) : null;
}

/** The messages of the same diagram as `id` (lifelines joined by messages). */
export function diagramMessages(id: string, connectors: Record<string, Connector>): string[] {
  const groups = diagramGroups(connectors);
  const g = groups.get(id);
  return g === undefined ? [] : [...groups].filter(([, k]) => k === g).map(([cid]) => cid);
}

/** Each message's diagram (an id shared by every message joined through lifelines). */
function diagramGroups(connectors: Record<string, Connector>): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r) ?? r;
    parent.set(x, r);
    return r;
  };
  const join = (a: string, b: string) => {
    for (const x of [a, b]) if (!parent.has(x)) parent.set(x, x);
    parent.set(find(a), find(b));
  };
  const msgs = Object.values(connectors).filter((c) => c.seq && isPinned(c.from));
  for (const c of msgs) {
    const a = (c.from as { itemId: string }).itemId;
    join(a, isPinned(c.to) ? c.to.itemId : a);
  }
  return new Map(msgs.map((c) => [c.id, find((c.from as { itemId: string }).itemId)]));
}

const numberCache = new WeakMap<object, { items: object; result: Map<string, number> }>();

/**
 * Message numbers: in each diagram where numbering is on (any of its messages
 * has `numbered`), its messages count 1, 2, 3… from top to bottom.
 */
export function messageNumbers(connectors: Record<string, Connector>, items: Record<string, Item | undefined>): Map<string, number> {
  const hit = numberCache.get(connectors);
  if (hit && hit.items === items) return hit.result;
  const result = new Map<string, number>();
  const groups = diagramGroups(connectors);
  const byGroup = new Map<string, string[]>();
  for (const [id, g] of groups) byGroup.set(g, [...(byGroup.get(g) ?? []), id]);
  for (const ids of byGroup.values()) {
    if (!ids.some((id) => connectors[id].numbered)) continue;
    const ys = new Map(ids.map((id) => [id, messageY(connectors[id], items) ?? 0]));
    ids.sort((a, b) => ys.get(a)! - ys.get(b)!).forEach((id, i) => result.set(id, i + 1));
  }
  numberCache.set(connectors, { items, result });
  return result;
}

/** A message's label with its number in front ("3. login"), when numbered. */
export const numberedLabel = (label: string | undefined, n: number | undefined) =>
  n === undefined ? (label ?? '') : `${n}.${label ? ` ${label}` : ''}`;

// ---------- fragments ----------

/** Size of a fragment's operator tag. */
export function fragmentTab(it: Pick<Item, 'fontSize' | 'operator'>): { w: number; h: number } {
  const op = it.operator ?? 'alt';
  return { w: it.fontSize * (op.length * 0.62 + 1.8), h: it.fontSize * 1.8 };
}

/** A fragment's sections: their tops (world units from the item's top) and conditions (one text line each). */
export function fragmentSections(it: Item): { top: number; guard: string }[] {
  const lines = it.text ? it.text.split('\n') : [];
  const tops = [0, ...(it.dividers ?? []).filter((d) => d > 0.02 && d < 0.98).sort((a, b) => a - b).map((d) => d * it.h)];
  return tops.map((top, i) => ({ top, guard: lines[i]?.trim() ?? '' }));
}

/** A guard condition as shown: in brackets, like UML ("[valid]"). */
export const guardText = (g: string) => (!g ? '' : g.startsWith('[') ? g : `[${g}]`);

/** Dividers spread evenly for `n` sections. */
export const evenDividers = (n: number) => Array.from({ length: Math.max(n - 1, 0) }, (_, i) => (i + 1) / n);
