import { useBoard } from './store';
import { useAccount } from './account';
import { api, ApiError } from './api';
import { commitActiveEdit } from './editing';
import { uid } from './geometry';
import { myIdentity } from './identity';
import { fromBase64, toBase64 } from './collab/boardDoc';
import { contentOf, type VersionLook } from './collab/versionDoc';
import { setShared, useShared, withoutPrivateMarking, type RestoreNote } from './collab/sharedState';
import { pushNote } from './notifications';
import { usePresence, waitForSync } from './collab/connection';
import { boardStorage, closeVersion, copyVersionAsBoard, liveSnapshot, moveVersions, openVersion, viewingVersion } from './boards';
import { browserVersionCount, listKey, useVersions, versionKey } from './versionState';
import { useFramesPanel } from './components/FramesPanel';
import { collectExport, contentToSvg } from './exportImage';
import { measureText } from './exportActions';
import { glideToBox } from './cameraGlide';
import {
  MAX_VERSIONS,
  changeList,
  cleanMessage,
  defaultMessage,
  diffCounts,
  isSame,
  restoredContent,
  type VersionContent,
  type VersionKind,
  type VersionMeta,
} from './versions';

/**
 * Board history (like git commits): "Save version" keeps the whole board as it is
 * now with a message; the history panel lists versions with what changed since,
 * opens one read-only, restores it (after saving "Before restoring …") or copies it
 * into a new board. Nothing is saved on a timer.
 *
 * Where versions live: account boards on the server (server/versions.mjs; the
 * server takes the snapshot from the live board), boards only in this browser in
 * the browser (versionState.ts keys). Who may do what:
 * - save, restore: owner and editors (not guests); anyone on a browser board
 * - rename, delete: the board's owner, or whoever saved that version
 * - look, copy: everyone who can open the board
 */

const notice = (text: string, kind: 'info' | 'error' = 'info') => useBoard.getState().showNotice(text, kind);
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Versions whose changes are worked out by themselves; older rows have a button. */
export const AUTO_DIFFS = 30;

// ---------- who may do what ----------

export interface VersionRights {
  /** The open board is kept with an account (versions on the server). */
  server: boolean;
  /** Save versions and restore them. */
  canSave: boolean;
  /** Rename / delete any version (the board's owner, or anyone on a browser board). */
  owner: boolean;
  /** This person's id as versions record it. */
  me: string;
}

export function versionRights(): VersionRights {
  const s = useBoard.getState();
  const meta = s.boards.find((b) => b.id === s.boardId);
  const user = useAccount.getState().user;
  if (!meta?.role) return { server: false, canSave: true, owner: true, me: myIdentity() };
  const editor = meta.role === 'owner' || meta.role === 'editor';
  return { server: true, canSave: editor && !user?.guest, owner: meta.role === 'owner' && !user?.guest, me: user?.id ?? '' };
}

/** Rename / delete this version. */
export function canChange(v: VersionMeta, r = versionRights()): boolean {
  return r.canSave && (r.owner || v.authorId === r.me);
}

// ---------- storage: server or this browser ----------

const isServerBoard = (boardId: string) => !!useBoard.getState().boards.find((b) => b.id === boardId)?.role;

async function browserList(boardId: string): Promise<VersionMeta[]> {
  const list = await boardStorage().get<VersionMeta[]>(listKey(boardId));
  return Array.isArray(list) ? list : [];
}

async function fetchList(boardId: string): Promise<VersionMeta[]> {
  if (!isServerBoard(boardId)) return browserList(boardId);
  // Versions left behind when this board moved into the account: try to send them again.
  if (versionRights().owner && (await browserVersionCount(boardStorage(), boardId))) await moveVersions(boardId);
  return api<VersionMeta[]>('GET', `/boards/${boardId}/versions`);
}

/** Version contents never change, so they are kept once loaded (a few dozen, newest use first). */
const cache = new Map<string, { content: VersionContent; look: VersionLook; bytes: Uint8Array }>();
const CACHE_SIZE = 40;

async function versionData(boardId: string, id: string) {
  const key = `${boardId}:${id}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  let bytes: Uint8Array;
  if (isServerBoard(boardId)) {
    const res = await api<{ data: string }>('GET', `/boards/${boardId}/versions/${id}`);
    bytes = fromBase64(res.data);
  } else {
    const raw = await boardStorage().get<unknown>(versionKey(boardId, id));
    if (raw instanceof Uint8Array) bytes = raw;
    else if (typeof raw === 'string') bytes = fromBase64(raw);
    else throw new Error('This version is missing from this browser.');
  }
  const entry = { ...contentOf(bytes), bytes };
  cache.set(key, entry);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return entry;
}

/** The open live board as the store holds it. */
const liveContent = (): VersionContent => {
  const s = useBoard.getState();
  return { items: s.items, order: s.order, connectors: s.connectors };
};

/** Others with the history panel open reload their list (shared like any board change; never an undo step). */
function announce(extra: Record<string, unknown> = {}) {
  if (useBoard.getState().readOnly || viewingVersion()) return;
  setShared({ versionsAt: Date.now(), ...extra });
}

// ---------- the panel ----------

export function openHistory(focusSave = false) {
  useVersions.setState((st) => ({ open: true, focusSave: focusSave ? st.focusSave + 1 : st.focusSave }));
  // One side panel at a time: the frames panel sits in the same place.
  useFramesPanel.setState({ open: false });
  void loadList();
}

export function closeHistory() {
  useVersions.setState({ open: false });
}

export function toggleHistory() {
  if (useVersions.getState().open) closeHistory();
  else openHistory();
}

let listRun = 0;

/** Load the open board's versions and work out what changed since each. */
export async function loadList() {
  const boardId = useBoard.getState().boardId;
  if (!boardId) return;
  const run = ++listRun;
  const st = useVersions.getState();
  useVersions.setState({ loading: true, error: null, ...(st.listFor !== boardId ? { list: [], diffs: {}, listFor: boardId } : {}) });
  try {
    const list = await fetchList(boardId);
    if (run !== listRun || useBoard.getState().boardId !== boardId) return;
    useVersions.setState({ list, listFor: boardId, loading: false });
    void computeDiffs();
  } catch (err) {
    if (run !== listRun) return;
    const offline = err instanceof ApiError && err.status === 0;
    useVersions.setState({ loading: false, error: offline ? 'History needs the niro server, which can’t be reached right now.' : errorText(err) });
  }
}

let diffRun = 0;

/** Counts against the board now for the newest versions (one at a time; a newer run stops an older one). */
async function computeDiffs() {
  const run = ++diffRun;
  const boardId = useBoard.getState().boardId;
  const st = useVersions.getState();
  if (!boardId || !st.open || viewingVersion() || st.listFor !== boardId) return;
  for (const v of st.list.slice(0, AUTO_DIFFS)) {
    const data = await versionData(boardId, v.id).catch(() => null);
    if (run !== diffRun || viewingVersion() || useBoard.getState().boardId !== boardId) return;
    if (!data) continue;
    useVersions.setState((s) => ({ diffs: { ...s.diffs, [v.id]: diffCounts(data.content, liveContent()) } }));
  }
}

/** Work out one older version's changes (its row's button). */
export async function showDiff(v: VersionMeta) {
  const boardId = useBoard.getState().boardId;
  if (!boardId || viewingVersion()) return;
  try {
    const data = await versionData(boardId, v.id);
    useVersions.setState((s) => ({ diffs: { ...s.diffs, [v.id]: diffCounts(data.content, liveContent()) } }));
  } catch (err) {
    notice(errorText(err), 'error');
  }
}

// ---------- saving ----------

type SaveResult = 'saved' | 'same' | 'failed';

/**
 * Save the live board as a version. Unless `always`, nothing is saved when the board
 * is the same as the newest version ("nothing to commit").
 */
async function save(message: string, kind: VersionKind, always: boolean, restoreOf?: string): Promise<SaveResult> {
  const s = useBoard.getState();
  const boardId = s.boardId;
  if (!boardId || viewingVersion()) return 'failed';
  const rights = versionRights();
  if (!rights.canSave || s.readOnly) {
    notice('Only the board’s owner and editors can save versions.', 'error');
    return 'failed';
  }
  commitActiveEdit();
  try {
    if (useVersions.getState().listFor !== boardId) await loadList();
    const list = useVersions.getState().listFor === boardId ? useVersions.getState().list : await fetchList(boardId);
    if (list.length >= MAX_VERSIONS) {
      notice(`This board already has ${MAX_VERSIONS} versions. Delete some old ones first.`, 'error');
      return 'failed';
    }
    // Account boards: the server takes the snapshot, so it must have all of this page's changes first.
    if (rights.server && !(await waitForSync())) {
      notice('Can’t reach the niro server, so the version was not saved. Try again when you are back online.', 'error');
      return 'failed';
    }
    if (!always && list[0]) {
      const newest = await versionData(boardId, list[0].id);
      if (isSame(diffCounts(newest.content, liveContent()))) return 'same';
    }
    const text = cleanMessage(message);
    let saved: VersionMeta;
    if (rights.server) {
      saved = await api<VersionMeta>('POST', `/boards/${boardId}/versions`, { message: text, kind, restoreOf });
    } else {
      const snap = liveSnapshot();
      if (!snap) return 'failed';
      const kv = boardStorage();
      saved = {
        id: uid(),
        message: text || defaultMessage(list.length + 1),
        kind,
        authorId: rights.me,
        authorName: usePresence.getState().me.name,
        createdAt: Date.now(),
        itemCount: snap.itemCount,
        authorColor: usePresence.getState().me.color,
        ...(restoreOf ? { restoreOf } : {}),
      };
      await kv.set(versionKey(boardId, saved.id), kv.kind === 'localstorage' ? toBase64(snap.bytes) : snap.bytes);
      await kv.set(listKey(boardId), [saved, ...(await browserList(boardId))]);
    }
    if (useBoard.getState().boardId === boardId) {
      useVersions.setState((st) => ({ list: [saved, ...st.list.filter((v) => v.id !== saved.id)], listFor: boardId, diffs: { ...st.diffs, [saved.id]: { added: 0, changed: 0, removed: 0 } } }));
    }
    announce(kind === 'manual' ? { lastVersion: { by: myIdentity(), byName: usePresence.getState().me.name, message: saved.message, at: Date.now() } } : {});
    return 'saved';
  } catch (err) {
    notice(`Could not save the version: ${errorText(err)}`, 'error');
    return 'failed';
  }
}

/** "Save version" (the panel's box, Ctrl+Shift+S). True when saved. */
export async function saveVersion(message: string): Promise<boolean> {
  if (useVersions.getState().busy) return false;
  useVersions.setState({ busy: true });
  try {
    const result = await save(message, 'manual', false);
    if (result === 'same') {
      const newest = useVersions.getState().list[0];
      notice(`Nothing changed since "${newest?.message ?? 'the last version'}", so no new version was saved.`);
    } else if (result === 'saved') {
      notice(`Saved version "${useVersions.getState().list[0]?.message}".`);
    }
    return result === 'saved';
  } finally {
    useVersions.setState({ busy: false });
  }
}

// ---------- opening, restoring, copying ----------

/**
 * The live board as it was when a version was opened: what the version is compared with
 * (the live board itself isn't open meanwhile). Kept while stepping from version to version.
 */
let liveAtOpen: VersionContent | null = null;

/** Show a version read-only instead of the live board, with its changes marked. */
export async function viewVersion(v: VersionMeta) {
  const boardId = useBoard.getState().boardId;
  if (!boardId) return;
  try {
    const data = await versionData(boardId, v.id);
    if (!viewingVersion()) liveAtOpen = liveContent();
    await openVersion(boardId, v, data.bytes);
    useVersions.setState((s) => ({ compare: { ...s.compare, index: -1 } }));
    markChanges();
  } catch (err) {
    notice(`Could not open the version: ${errorText(err)}`, 'error');
  }
}

/** Work out the opened version's changes (and what "Only changes" keeps clear). */
function markChanges() {
  const st = useVersions.getState();
  if (!st.viewing || !liveAtOpen) {
    if (st.changes.length || st.keepClear) useVersions.setState({ changes: [], keepClear: null });
    return;
  }
  const changes = changeList(liveContent(), liveAtOpen);
  const keepClear = st.compare.on && st.compare.onlyChanges ? Object.fromEntries(changes.filter((c) => c.kind !== 'new').map((c) => [c.id, true as const])) : null;
  useVersions.setState({ changes, keepClear });
}

/** The version bar's switches: show changes, only changes. */
export function setCompare(patch: Partial<{ on: boolean; onlyChanges: boolean }>) {
  useVersions.setState((s) => ({ compare: { ...s.compare, ...patch } }));
  markChanges();
}

/** Go to the next (or previous) change on the opened version: the view glides there. */
export function stepChange(by: 1 | -1) {
  const st = useVersions.getState();
  if (!st.changes.length) return;
  const index = st.compare.index < 0 ? (by > 0 ? 0 : st.changes.length - 1) : (st.compare.index + by + st.changes.length) % st.changes.length;
  useVersions.setState({ compare: { ...st.compare, on: true, index } });
  if (!st.compare.on) markChanges();
  glideToBox(st.changes[index].box, 120);
}

/** Back to the live board. */
export async function backToBoard() {
  await closeVersion();
  void computeDiffs();
}

/**
 * Restore a version: save "Before restoring …" first (stops if that fails), then make
 * the board that version for everyone (and its board look). One Ctrl+Z undoes it.
 */
export async function restoreVersion(v: VersionMeta) {
  const boardId = useBoard.getState().boardId;
  if (!boardId || useVersions.getState().busy) return;
  if (!versionRights().canSave) return notice('Only the board’s owner and editors can restore versions.', 'error');
  const others = isServerBoard(boardId) ? ', for everyone on it' : '';
  const now = viewingVersion() ? null : Object.keys(useBoard.getState().items).length;
  const plural = (n: number) => `${n} item${n === 1 ? '' : 's'}`;
  const nowText = now === null ? '' : ` Now the board has ${plural(now)}${now === v.itemCount ? '' : now > v.itemCount ? `, ${now - v.itemCount} more than that version` : `, ${v.itemCount - now} fewer than that version`}.`;
  const ok = window.confirm(
    `Restore "${v.message}"?\n\nThe board becomes that version (${plural(v.itemCount)})${others}.${nowText}\n\nA copy of the board as it is now is saved first ("Before restoring", marked auto), and Ctrl+Z right after undoes the restore.`,
  );
  if (!ok) return;
  useVersions.setState({ busy: true });
  try {
    const data = await versionData(boardId, v.id);
    if (viewingVersion()) await closeVersion();
    // Always saved (even when nothing changed), so every restore shows in the history with what came before.
    const before = await save(`Before restoring "${v.message}"`, 'before-restore', true, v.id);
    if (before === 'failed') return;
    const s = useBoard.getState();
    if (s.boardId !== boardId || s.readOnly) return;
    const next = restoredContent(data.content, liveContent());
    withoutPrivateMarking(() => s.restoreContent(next));
    announce({
      bg: data.look.bg,
      grid: data.look.grid,
      lastRestore: { by: myIdentity(), byName: usePresence.getState().me.name, message: v.message, at: Date.now() },
    });
    notice(`Restored "${v.message}". Ctrl+Z undoes it.`);
    void computeDiffs();
  } catch (err) {
    notice(`Could not restore the version: ${errorText(err)}`, 'error');
  } finally {
    useVersions.setState({ busy: false });
  }
}

/** Make a new board from a version (anyone who can open the board). */
export async function copyVersion(v: VersionMeta) {
  const s = useBoard.getState();
  const boardId = s.boardId;
  if (!boardId) return;
  const name = `${s.boards.find((b) => b.id === boardId)?.name ?? 'Board'} (${v.message})`.slice(0, 100);
  try {
    const data = await versionData(boardId, v.id);
    await copyVersionAsBoard(data.bytes, name);
  } catch (err) {
    notice(`Could not copy the version: ${errorText(err)}`, 'error');
  }
}

// ---------- the timeline: pictures, jumping ----------

const PEEK_W = 240;
const PEEK_H = 150;
/** Pictures of versions (hover in the list), by board and version id; null = an empty board. */
const pictures = new Map<string, string | null>();

/** A small picture of a version (drawn from its own content, like the boards dashboard's pictures). */
export async function versionPicture(v: VersionMeta): Promise<string | null> {
  const boardId = useBoard.getState().boardId;
  if (!boardId) return null;
  const key = `${boardId}:${v.id}`;
  if (pictures.has(key)) return pictures.get(key) ?? null;
  const { content } = await versionData(boardId, v.id);
  const { items, order, connectors } = content;
  const first = collectExport({ kind: 'board' }, items, order, connectors, []);
  let pic: string | null = null;
  if (first) {
    const k = Math.min(PEEK_W / first.bounds.w, PEEK_H / first.bounds.h, 1);
    const scaled = collectExport({ kind: 'board' }, items, order, connectors, [], k) ?? first;
    const svg = contentToSvg(scaled, items, { textMode: 'lines', measure: measureText, background: null, pxPerUnit: k });
    pic = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
  pictures.set(key, pic);
  if (pictures.size > CACHE_SIZE) pictures.delete(pictures.keys().next().value!);
  return pic;
}

let flashTimer: number | undefined;

/** Scroll the list to a version and flash it (a restore marker's link). Filters that hide it are cleared. */
export function jumpToVersion(id: string) {
  const st = useVersions.getState();
  const v = st.list.find((x) => x.id === id);
  if (!v) return notice('That version was deleted.');
  const hidden = (st.filter.hideAuto && v.kind === 'before-restore') || (st.filter.who !== 'all' && st.filter.who !== v.authorId && !(st.filter.who === 'mine' && v.authorId === versionRights().me));
  useVersions.setState({ flash: id, ...(hidden ? { filter: { who: 'all', hideAuto: false } } : {}) });
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => useVersions.setState({ flash: null }), 1800);
}

// ---------- renaming, deleting ----------

export async function renameVersion(v: VersionMeta, message: string) {
  const boardId = useBoard.getState().boardId;
  const text = cleanMessage(message);
  if (!boardId || !text || text === v.message || !canChange(v)) return;
  try {
    if (isServerBoard(boardId)) await api('PATCH', `/boards/${boardId}/versions/${v.id}`, { message: text });
    else await boardStorage().set(listKey(boardId), (await browserList(boardId)).map((x) => (x.id === v.id ? { ...x, message: text } : x)));
    useVersions.setState((st) => ({ list: st.list.map((x) => (x.id === v.id ? { ...x, message: text } : x)) }));
    announce();
  } catch (err) {
    notice(`Could not rename the version: ${errorText(err)}`, 'error');
  }
}

export async function deleteVersion(v: VersionMeta) {
  const boardId = useBoard.getState().boardId;
  if (!boardId || !canChange(v)) return;
  if (!window.confirm(`Delete the version "${v.message}"?\n\nThis can’t be undone. The board itself doesn’t change.`)) return;
  try {
    if (isServerBoard(boardId)) await api('DELETE', `/boards/${boardId}/versions/${v.id}`);
    else {
      const kv = boardStorage();
      await kv.del(versionKey(boardId, v.id));
      await kv.set(listKey(boardId), (await browserList(boardId)).filter((x) => x.id !== v.id));
    }
    cache.delete(`${boardId}:${v.id}`);
    useVersions.setState((st) => ({ list: st.list.filter((x) => x.id !== v.id) }));
    if (useVersions.getState().viewing?.meta.id === v.id) await backToBoard();
    announce();
  } catch (err) {
    notice(`Could not delete the version: ${errorText(err)}`, 'error');
  }
}

// ---------- keeping up ----------

let diffTimer: number | undefined;
/** Wait this long after the board stops changing before working out the counts again. */
const DIFF_DELAY = 800;

// Another board opened: its own list (if the panel is open). The board changed: counts again, soon.
useBoard.subscribe((s, prev) => {
  if (s.boardId !== prev.boardId) {
    // Another board's people: the list starts unfiltered.
    useVersions.setState({ filter: { who: 'all', hideAuto: false }, flash: null });
    if (useVersions.getState().open) void loadList();
    else useVersions.setState({ list: [], diffs: {}, listFor: null, error: null });
    return;
  }
  if (s.items === prev.items && s.connectors === prev.connectors) return;
  if (!useVersions.getState().open || viewingVersion()) return;
  window.clearTimeout(diffTimer);
  diffTimer = window.setTimeout(() => void computeDiffs(), DIFF_DELAY);
});

// Back on the live board (or another board opened): nothing is marked any more.
useVersions.subscribe((s, prev) => {
  if (prev.viewing && !s.viewing) {
    liveAtOpen = null;
    markChanges();
  }
});

// Someone saved, renamed or deleted a version (another person or tab): reload an open list.
// Someone else saved or restored a version: a notification (popup and bell).
/** When the open board's shared state was bound: what arrives in the first moments is old news (syncing in). */
let boundAt = 0;
const SETTLE_MS = 4000;
useShared.subscribe((s, prev) => {
  if (s.bound && !prev.bound) boundAt = Date.now();
  if (!s.bound || !prev.bound) return; // a board was just opened: nothing new happened
  if (s.versionsAt !== prev.versionsAt && useVersions.getState().open) void loadList();
  // New since the board opened (times from other computers aren't compared: their clocks may differ).
  const fresh = (r: RestoreNote | undefined, before: RestoreNote | undefined): r is RestoreNote =>
    !!r && r.at !== before?.at && r.by !== myIdentity() && Date.now() - boundAt > SETTLE_MS;
  const show = { label: 'Show history', primary: true, run: () => openHistory() };
  if (fresh(s.lastRestore, prev.lastRestore)) {
    pushNote({ kind: 'restore', text: `${s.lastRestore.byName || 'Someone'} restored the version “${s.lastRestore.message}”. Ctrl+Z won’t undo it for you; its “Before restoring” version can.`, actions: [show] });
  }
  if (fresh(s.lastVersion, prev.lastVersion)) {
    pushNote({ kind: 'version', text: `${s.lastVersion.byName || 'Someone'} saved the version “${s.lastVersion.message}”.`, actions: [show] });
  }
});
