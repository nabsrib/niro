import { create } from 'zustand';
import type { Item } from './types';

/**
 * Tags on items (short words like "urgent" or "idea"), shown as colored chips
 * on the item. The search bar can filter the board by tags: everything without
 * one of the picked tags fades back (a per-person view, never saved).
 */

const TAG_COLORS = ['#2F6FED', '#2BA84A', '#8E44D9', '#F28C28', '#E5383B', '#0FA3B1', '#C2185B', '#6D4C41'];

/** A tag's color, always the same for the same word. */
export function tagColor(tag: string): string {
  let h = 0;
  for (const ch of tag.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TAG_COLORS[h % TAG_COLORS.length];
}

/** A typed tag cleaned up: trimmed, no leading "#", single spaces, at most 24 characters; '' if empty. */
export const normalizeTag = (raw: string) => raw.replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 24);

/** Every tag on the board with how many items carry it, most used first. */
export function boardTags(items: Record<string, Item>): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const id in items) for (const t of items[id].tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** The tags the board is filtered by (empty = no filter). */
export const useTagFilter = create<{ tags: string[] }>(() => ({ tags: [] }));
export const toggleTagFilter = (tag: string) =>
  useTagFilter.setState((s) => ({ tags: s.tags.includes(tag) ? s.tags.filter((t) => t !== tag) : [...s.tags, tag] }));
export const clearTagFilter = () => useTagFilter.setState({ tags: [] });
/** A tag was renamed (`to`) or deleted (`to` null) board-wide: keep the filter in step. */
export const retagFilter = (from: string, to: string | null) =>
  useTagFilter.setState((s) => ({ tags: [...new Set(s.tags.flatMap((t) => (t === from ? (to ? [to] : []) : [t])))] }));

/** Whether an item fades back under the tag filter (frames never do). */
export const dimmedBy = (filter: string[], it: Pick<Item, 'type' | 'tags'> | undefined) =>
  filter.length > 0 && !!it && it.type !== 'frame' && !(it.tags ?? []).some((t) => filter.includes(t));
