import type { Box, Item, Vec } from './types';
import { boundsOf, uid } from './geometry';

/**
 * Groups, aligning and distributing. Pure: no React, no store.
 *
 * A group is just a shared `group` id on items (one level, no groups inside
 * groups). Clicking one member selects them all; clicking again picks just
 * that one (Canvas). Aligning and distributing treat a group as one block.
 */

type Items = Record<string, Item | undefined>;

/** Every item in the same group as `id` (just `id` if it isn't grouped). */
export function groupMembers(items: Items, order: string[], id: string): string[] {
  const g = items[id]?.group;
  if (!g) return [id];
  return order.filter((k) => items[k]?.group === g);
}

/** `ids` plus every other member of the groups they belong to (connector ids pass through). */
export function expandGroups(ids: string[], items: Items, order: string[]): string[] {
  const groups = new Set(ids.map((id) => items[id]?.group).filter((g): g is string => !!g));
  if (!groups.size) return ids;
  const extra = order.filter((k) => {
    const g = items[k]?.group;
    return !!g && groups.has(g) && !ids.includes(k);
  });
  return [...ids, ...extra];
}

/** Whether `ids` (items only) are exactly one whole group. */
export function isWholeGroup(ids: string[], items: Items, order: string[]): boolean {
  const its = ids.map((id) => items[id]).filter((it): it is Item => !!it);
  const g = its[0]?.group;
  return !!g && its.length === ids.length && its.every((it) => it.group === g) && groupMembers(items, order, its[0].id).length === its.length;
}

/**
 * Copies (paste, duplicate, templates): each copied group gets a new id, so
 * copies don't join the original group; a group left with one member is dropped.
 */
export function remapGroups(items: Item[]): Item[] {
  const count = new Map<string, number>();
  for (const it of items) if (it.group) count.set(it.group, (count.get(it.group) ?? 0) + 1);
  if (!count.size) return items;
  const fresh = new Map<string, string>();
  return items.map((it) => {
    if (!it.group) return it;
    if ((count.get(it.group) ?? 0) < 2) {
      const copy = { ...it };
      delete copy.group;
      return copy;
    }
    let g = fresh.get(it.group);
    if (!g) fresh.set(it.group, (g = uid()));
    return { ...it, group: g };
  });
}

export type AlignHow = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** A block to align: one item, or a whole group, with the ids that move with it. */
export interface Unit {
  ids: string[];
  box: Box;
}

/** The selected items as blocks: each group is one block, every other item its own. */
export function unitsOf(ids: string[], items: Items): Unit[] {
  const byGroup = new Map<string, string[]>();
  const units: Unit[] = [];
  for (const id of ids) {
    const it = items[id];
    if (!it) continue;
    if (it.group) {
      const list = byGroup.get(it.group);
      if (list) list.push(id);
      else byGroup.set(it.group, [id]);
    } else {
      units.push({ ids: [id], box: it });
    }
  }
  for (const list of byGroup.values()) {
    const box = boundsOf(list.map((id) => items[id]!));
    if (box) units.push({ ids: list, box });
  }
  return units;
}

/**
 * The blocks to align or distribute: groups as single blocks, except when the
 * selection is one group on its own; then its members line up with each other
 * (otherwise there would be nothing to align against).
 */
export function arrangeUnits(ids: string[], items: Items): Unit[] {
  const units = unitsOf(ids, items);
  if (units.length !== 1 || units[0].ids.length < 2) return units;
  return units[0].ids.map((id) => ({ ids: [id], box: items[id]! }));
}

/** How far each block moves to line up with the others' outer edge or centre (like Miro's align). */
export function alignDeltas(units: Unit[], how: AlignHow): Vec[] {
  const all = boundsOf(units.map((u) => u.box));
  if (!all || units.length < 2) return units.map(() => ({ x: 0, y: 0 }));
  return units.map(({ box: b }) => {
    switch (how) {
      case 'left':
        return { x: all.x - b.x, y: 0 };
      case 'center':
        return { x: all.x + all.w / 2 - (b.x + b.w / 2), y: 0 };
      case 'right':
        return { x: all.x + all.w - (b.x + b.w), y: 0 };
      case 'top':
        return { x: 0, y: all.y - b.y };
      case 'middle':
        return { x: 0, y: all.y + all.h / 2 - (b.y + b.h / 2) };
      case 'bottom':
        return { x: 0, y: all.y + all.h - (b.y + b.h) };
    }
  });
}

/**
 * How far each block moves so the gaps between them are equal along `axis`
 * (the first and last stay put). Needs three or more blocks.
 */
export function distributeDeltas(units: Unit[], axis: 'x' | 'y'): Vec[] {
  const out = units.map(() => ({ x: 0, y: 0 }));
  if (units.length < 3) return out;
  const size = (b: Box) => (axis === 'x' ? b.w : b.h);
  const start = (b: Box) => (axis === 'x' ? b.x : b.y);
  const sorted = units.map((u, i) => ({ i, b: u.box })).sort((a, b) => start(a.b) - start(b.b));
  const first = sorted[0].b;
  const last = sorted[sorted.length - 1].b;
  const span = start(last) + size(last) - start(first);
  const used = sorted.reduce((s, u) => s + size(u.b), 0);
  const gap = (span - used) / (sorted.length - 1);
  let pos = start(first);
  for (const { i, b } of sorted) {
    const d = pos - start(b);
    out[i] = axis === 'x' ? { x: d, y: 0 } : { x: 0, y: d };
    pos += size(b) + gap;
  }
  return out;
}
