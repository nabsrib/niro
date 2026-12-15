import { create } from 'zustand';
import type { KV } from './kv';
import type { VersionChange, VersionDiff, VersionMeta } from './versions';

/**
 * Board history state shared by boards.ts (which opens versions) and
 * versionActions.ts (everything else), plus where boards kept only in this browser
 * store their versions:
 * - `versions:<board id>`: the list (`VersionMeta[]`, newest first)
 * - `version:<board id>:<version id>`: that version's content (Yjs update bytes, or
 *   base64 text in the localStorage fallback)
 * Account boards keep theirs on the server (server/versions.mjs).
 */

export interface VersionsState {
  /** The history panel is showing. */
  open: boolean;
  /** Versions of the open board, newest first. */
  list: VersionMeta[];
  /** The list belongs to this board (a list from another board is never shown). */
  listFor: string | null;
  loading: boolean;
  /** Why the list couldn't be loaded (e.g. the server is unreachable). */
  error: string | null;
  /** Counts against the board now, by version id (worked out a few at a time). */
  diffs: Record<string, VersionDiff>;
  /** Saving (or restoring) is under way: buttons wait. */
  busy: boolean;
  /** Bumped to put the cursor in the message box (Ctrl+Shift+S). */
  focusSave: number;
  /** The version shown read-only instead of the live board, or null. */
  viewing: { boardId: string; meta: VersionMeta } | null;
  /** Whose versions the list shows ('all', 'mine', or an author id) and whether automatic ones are hidden. */
  filter: { who: string; hideAuto: boolean };
  /** A version the list just jumped to (from a restore marker): it flashes briefly. */
  flash: string | null;
  /**
   * Marking changes on an opened version: `on` (the bar's switch, on by default), `onlyChanges` (fade the
   * rest), `index` (the change the arrows went to, -1 = none yet).
   */
  compare: { on: boolean; onlyChanges: boolean; index: number };
  /** What differs between the opened version and the board when it was opened (empty when no version is open). */
  changes: VersionChange[];
  /** With "Only changes": the opened version's items that stay clear (everything else fades); null = fade nothing. */
  keepClear: Record<string, true> | null;
}

export const useVersions = create<VersionsState>(() => ({
  open: false,
  list: [],
  listFor: null,
  loading: false,
  error: null,
  diffs: {},
  busy: false,
  focusSave: 0,
  viewing: null,
  filter: { who: 'all', hideAuto: false },
  flash: null,
  compare: { on: true, onlyChanges: false, index: -1 },
  changes: [],
  keepClear: null,
}));

export const listKey = (boardId: string) => `versions:${boardId}`;
export const versionKey = (boardId: string, id: string) => `version:${boardId}:${id}`;

/** Remove every version of a board kept in this browser. */
export async function forgetVersions(kv: KV, boardId: string) {
  const list = (await kv.get<VersionMeta[]>(listKey(boardId)).catch(() => undefined)) ?? [];
  for (const v of list) await kv.del(versionKey(boardId, v.id));
  await kv.del(listKey(boardId));
}

/** How many versions a board keeps in this browser. */
export async function browserVersionCount(kv: KV, boardId: string): Promise<number> {
  const list = await kv.get<VersionMeta[]>(listKey(boardId)).catch(() => undefined);
  return Array.isArray(list) ? list.length : 0;
}
