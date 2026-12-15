import type { Connector, Item } from './types';

/**
 * Board history (pure): saved versions of a board, like git commits, and how a
 * version differs from the board now. No React, no store, no Yjs.
 *
 * A version is the whole board document at one moment (one Yjs update, see
 * collab/versionDoc.ts) plus `VersionMeta`. Account boards keep versions on the
 * server (server/versions.mjs), boards only in this browser keep them in the
 * browser (versionActions.ts). Saving is always by hand ("Save version"); the only
 * automatic one is "Before restoring …", made right before a restore.
 */

export type VersionKind = 'manual' | 'before-restore';

/** One entry of a board's history list. */
export interface VersionMeta {
  id: string;
  /** The commit message (an empty one becomes "Version N"). */
  message: string;
  kind: VersionKind;
  /** Account id (server boards) or presence identity (browser boards) of who saved it. */
  authorId: string;
  authorName: string;
  createdAt: number;
  /** Items on the board then, shown without loading the version. */
  itemCount: number;
  /** "Before restoring" versions: the version that was restored right after (the timeline's ↺ marker). */
  restoreOf?: string;
  /** The author's cursor color (their account setting; on browser boards, yours when you saved). */
  authorColor?: string;
}

/** A board's content as the store holds it. */
export interface VersionContent {
  items: Record<string, Item>;
  order: string[];
  connectors: Record<string, Connector>;
}

/** What changed between a version and the board now (items and lines together). */
export interface VersionDiff {
  /** On the board now, not in the version. */
  added: number;
  /** In both, with some field different. */
  changed: number;
  /** In the version, gone from the board now. */
  removed: number;
}

/** Versions kept per board (the server refuses more too). */
export const MAX_VERSIONS = 200;
export const MAX_MESSAGE = 200;

/** The message a version gets when none is typed. */
export const defaultMessage = (n: number) => `Version ${n}`;

export const cleanMessage = (text: string) => text.trim().replace(/\s+/g, ' ').slice(0, MAX_MESSAGE);

/**
 * Deep equality for item / connector data (plain JSON). Key order doesn't matter, and
 * a field set to undefined counts as absent (store objects can hold undefined fields
 * that a document never does).
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => sameValue(x, bb[i]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ao), ...Object.keys(bo)]);
  for (const k of keys) if (!sameValue(ao[k], bo[k])) return false;
  return true;
}

function countMap<T>(then: Record<string, T>, now: Record<string, T>, out: VersionDiff) {
  for (const id in now) {
    if (!(id in then)) out.added++;
    else if (!sameValue(then[id], now[id])) out.changed++;
  }
  for (const id in then) if (!(id in now)) out.removed++;
}

/** How the board now differs from a version: added / changed / removed items and lines (by id). */
export function diffCounts(version: VersionContent, now: VersionContent): VersionDiff {
  const out: VersionDiff = { added: 0, changed: 0, removed: 0 };
  countMap(version.items, now.items, out);
  countMap(version.connectors, now.connectors, out);
  return out;
}

/** True when nothing differs (stacking order changes alone don't count). */
export const isSame = (d: VersionDiff) => d.added === 0 && d.changed === 0 && d.removed === 0;

/** "12 added · 3 changed · 5 removed", or "Same as now". */
export function diffText(d: VersionDiff): string {
  if (isSame(d)) return 'Same as now';
  return [d.added && `${d.added} added`, d.changed && `${d.changed} changed`, d.removed && `${d.removed} removed`].filter(Boolean).join(' · ');
}

/**
 * The content to put on the board when restoring `version`: its items and
 * connectors, reusing the board's current objects wherever nothing changed, so the
 * bridge writes only real differences to the document (collab/bridge.ts compares by
 * reference).
 */
export function restoredContent(version: VersionContent, now: VersionContent): VersionContent {
  const keep = <T,>(then: Record<string, T>, cur: Record<string, T>) => {
    const out: Record<string, T> = {};
    for (const id in then) out[id] = id in cur && sameValue(then[id], cur[id]) ? cur[id] : then[id];
    return out;
  };
  const items = keep(version.items, now.items);
  const order = version.order.filter((id) => items[id]);
  const sameOrder = order.length === now.order.length && order.every((id, i) => id === now.order[i]);
  return { items, order: sameOrder ? now.order : order, connectors: keep(version.connectors, now.connectors) };
}

/** One difference marked on an opened version (compared with the board when the version was opened). */
export interface VersionChange {
  id: string;
  /** removed: in the version, gone from the board now; changed: in both, different; new: on the board now only. */
  kind: 'removed' | 'changed' | 'new';
  /** Where to draw it (world units): the version's item, or for `new` the board's. */
  box: { x: number; y: number; w: number; h: number };
  /** A short name for it: its first line of text, or its type. */
  label: string;
}

const labelOf = (it: Item) => {
  const line = (it.text ?? '').split('\n').find((l) => l.trim())?.trim() ?? '';
  return line ? (line.length > 40 ? `${line.slice(0, 39)}…` : line) : it.type;
};

/**
 * The items that differ between a version and the board now, in reading order
 * (top to bottom, then left to right). Comment pins are left out (they aren't drawn
 * on the board itself); lines are counted by `diffCounts` but not marked.
 */
export function changeList(version: VersionContent, now: VersionContent): VersionChange[] {
  const out: VersionChange[] = [];
  const box = (it: Item) => ({ x: it.x, y: it.y, w: it.w, h: it.h });
  for (const id of version.order) {
    const it = version.items[id];
    if (!it || it.type === 'comment') continue;
    const cur = now.items[id];
    if (!cur) out.push({ id, kind: 'removed', box: box(it), label: labelOf(it) });
    else if (!sameValue(it, cur)) out.push({ id, kind: 'changed', box: box(it), label: labelOf(it) });
  }
  for (const id of now.order) {
    const it = now.items[id];
    if (!it || it.type === 'comment' || version.items[id]) continue;
    out.push({ id, kind: 'new', box: box(it), label: labelOf(it) });
  }
  return out.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
}

/** Day header of the history timeline: "Today", "Yesterday", or "Sat, 12 Dec 2026". */
export function dayLabel(at: number, now = Date.now()): string {
  const d = new Date(at);
  if (d.toDateString() === new Date(now).toDateString()) return 'Today';
  if (d.toDateString() === new Date(now - 86_400_000).toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** The time tag on a row: "10:42". */
export const clockTime = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/** Full date and time (a time tag's tooltip): "Tuesday, 15 December 2026, 10:42:05". */
export const fullTime = (at: number) =>
  new Date(at).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Initials for an author's avatar: "Salif Ahammed" → "SA". */
export function initials(name: string): string {
  const parts = name.replace(/\(guest\)/i, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** How many times each version was restored (from the "Before restoring" versions that name it). */
export function restoreCounts(list: VersionMeta[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of list) if (v.restoreOf) out[v.restoreOf] = (out[v.restoreOf] ?? 0) + 1;
  return out;
}

/** "15 Dec 2026, 10:42" (today: "Today, 10:42"). */
export function versionTime(at: number, now = Date.now()): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const today = new Date(now);
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  const yesterday = new Date(now - 86_400_000);
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`;
}
