import { useBoard } from './store';
import { openKV, type KV } from './kv';
import { loadLegacyBoard, sanitizeBoard } from './persistence';
import { commitActiveEdit } from './editing';
import { readBoardFile } from './boardFile';
import { uid } from './geometry';
import type { BoardMeta, Camera, Item } from './types';
import {
  createBoardDoc,
  decodeIntoBoardDoc,
  encodeBoardDoc,
  fillBoardDoc,
  isFilled,
  readBoard,
  type BoardDoc,
} from './collab/boardDoc';
import { bindBoard } from './collab/bridge';
import { bindTabSync } from './collab/tabSync';
import { connectBoard, noConnection, uploadBoard, usePresence } from './collab/connection';
import { bindShared } from './collab/sharedState';
import { collectExport, contentToSvg } from './exportImage';
import { measureText } from './exportActions';
import { openAccountDialog, useAccount } from './account';
import { ApiError, api, boardsApi, type ServerBoard } from './api';
import { ensureOnServer, saveDataUrls } from './assets';
import { glideToBox } from './cameraGlide';
import { docOf, lookOf, snapshotOf } from './collab/versionDoc';
import { setShared, useShared } from './collab/sharedState';
import { browserVersionCount, forgetVersions, listKey, useVersions, versionKey } from './versionState';
import { toBase64 } from './collab/boardDoc';
import type { VersionMeta } from './versions';

/**
 * Multiple boards. Storage keys (IndexedDB, or localStorage as a fallback):
 * - `boards`: the list of boards (`BoardMeta[]`)
 * - `current`: id of the board that was open last
 * - `ydoc:<id>`: one board's content, as a Yjs document (collab/boardDoc.ts)
 * - `camera:<id>`: your view of that board (not part of the shared content)
 * - `board:<id>`: the board as saved before Yjs (`SavedBoard`). Read once, the
 *   first time the board opens, to fill its document; then kept as a backup.
 * The open board's document is bound to the store (collab/bridge.ts) and
 * autosaves 300 ms after each change. The URL hash (`#board=<id>`) keeps the
 * same board open across reloads. Tabs of this browser stay in step: the open
 * board's changes through collab/tabSync.ts, the boards list through the
 * `niro:boards` BroadcastChannel.
 *
 * Accounts: signed in, the list is your account's boards from the server
 * (`role` set; they sync live) plus boards still only in this browser (no
 * `role`; offered to move into the account on sign-in, or from the menu). New
 * boards are created on the server. Signing out removes the account's boards
 * from this browser (they stay on the server). A link to a board you don't have
 * asks the server whether you may open it; signed out, it offers to continue as
 * a guest. Guests list the boards they opened via links, and their own new
 * boards stay in this browser.
 */

let kv: KV;
const docKey = (id: string) => `ydoc:${id}`;
const cameraKey = (id: string) => `camera:${id}`;
const boardKey = (id: string) => `board:${id}`;
/** A small SVG picture of the board (data URL) for the boards dashboard. */
const thumbKey = (id: string) => `thumb:${id}`;
const SAVE_DELAY = 300;
const BOARD_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The open board: its document and how to stop syncing it with the store.
 * `version` is set while a saved version is shown instead (board history): a
 * throwaway document, view only, never saved or connected.
 */
let current: { id: string; bd: BoardDoc; stop: () => void; version?: string } | null = null;

/** Above 0 while a board or version is being shown (its content arriving is not an edit). */
let showing = 0;

const newMeta = (name: string): BoardMeta => {
  const now = Date.now();
  return { id: uid(), name, createdAt: now, updatedAt: now };
};

const fromServer = (b: ServerBoard, account: string): BoardMeta => ({
  id: b.id,
  name: b.name,
  createdAt: b.createdAt,
  updatedAt: b.updatedAt,
  role: b.role,
  account,
  linkAccess: b.linkAccess,
  guestAccess: b.guestAccess,
  ownerName: b.ownerName,
  ...(b.starred ? { starred: true } : {}),
  ...(b.folder ? { folder: b.folder } : {}),
});

const signedInUser = () => {
  const a = useAccount.getState();
  return a.status === 'signed-in' ? a.user : null;
};

const notice = (text: string, kind: 'info' | 'error' = 'info') => useBoard.getState().showNotice(text, kind);
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

const hashId = () => /(?:^#|&)board=([^&]+)/.exec(window.location.hash)?.[1];
/** Frame links (`#board=<id>&frame=<id>`): the frame to zoom to. */
const frameHash = () => /(?:^#|&)frame=([^&]+)/.exec(window.location.hash)?.[1];

/** A frame from a link, waiting until its board is open and the view has a size. */
let pendingFrame: string | null = null;

/** Zoom to the frame from a frame link, once it can be shown. */
function tryFocusFrame() {
  if (!pendingFrame) return;
  const s = useBoard.getState();
  const frame = s.items[pendingFrame];
  if (!frame || s.viewport.w <= 0) return;
  pendingFrame = null;
  s.setSelected([frame.id]);
  glideToBox(frame, 60);
}
const setHash = (id: string) => {
  if (hashId() !== id) history.replaceState(null, '', `#board=${id}`);
};

/** Tells other tabs when the boards list changes (null where BroadcastChannel is missing). */
let boardsChannel: BroadcastChannel | null = null;

async function saveIndex(boards: BoardMeta[]) {
  useBoard.getState().setBoards(boards);
  await kv.set('boards', boards);
  boardsChannel?.postMessage(boards);
}

/** Picture file ids used by a board's image items. */
const imageIds = (items: Record<string, Item> | undefined) =>
  Object.values(items ?? {}).flatMap((it) => (it.type === 'image' && it.src ? [it.src] : []));

/** Drop a board's data from this browser. */
async function forget(id: string) {
  for (const key of [docKey, cameraKey, boardKey, thumbKey]) await kv.del(key(id));
  // Its saved versions kept in this browser (account boards keep theirs on the server).
  await forgetVersions(kv, id);
}

/**
 * Another tab changed the boards list (new, renamed, deleted, last edited). If it
 * deleted the board open here, open another one, without saving the deleted one.
 */
function onBoardsChanged(boards: BoardMeta[]) {
  const s = useBoard.getState();
  s.setBoards(boards);
  if (!s.boardId || boards.some((b) => b.id === s.boardId) || !boards.length) return;
  close();
  void open(boards[0].id, boards).then(() => notice('That board was removed in another tab.', 'error'));
}

/**
 * Read a board's document from storage. A board that has none yet (saved by an
 * older version, or new) gets one, filled from its old save; returns that old
 * save's camera too, and whether the new document still needs saving.
 */
async function loadDoc(id: string): Promise<{ bd: BoardDoc; camera?: Camera; fresh: boolean }> {
  const bd = createBoardDoc();
  const raw = await kv.get<unknown>(docKey(id));
  try {
    if (decodeIntoBoardDoc(bd, raw) && isFilled(bd)) return { bd, fresh: false };
  } catch {
    // Broken data: keep it aside for inspection and fall back to the old save.
    await kv.set(`${docKey(id)}:broken`, raw);
    notice('This board was damaged in storage; it was restored from an older copy.', 'error');
  }
  const old = sanitizeBoard(await kv.get(boardKey(id)));
  const fresh = createBoardDoc();
  bd.doc.destroy();
  fillBoardDoc(fresh, old);
  return { bd: fresh, camera: old?.camera, fresh: true };
}

/** Stop syncing the open board and drop its document (save it first with flushSave). */
function close() {
  window.clearTimeout(saveTimer);
  saveTimer = undefined;
  docDirty = false;
  cameraDirty = false;
  current?.stop();
  current = null;
}

/**
 * Load a board from storage into the store and remember it as the open one.
 * Boards kept with an account connect to the server (which also decides whether
 * you may edit); boards only in this browser don't.
 */
async function open(id: string, boards: BoardMeta[]) {
  close();
  // Opening a board (also going back from a saved version) shows the live board.
  if (useVersions.getState().viewing) useVersions.setState({ viewing: null });
  const meta = boards.find((b) => b.id === id);
  const { bd, camera: oldCamera, fresh } = await loadDoc(id);
  const camera = (await kv.get<Camera>(cameraKey(id))) ?? oldCamera;
  const data = sanitizeBoard({ ...readBoard(bd), camera });
  useBoard.setState(meta?.role === 'viewer' ? { readOnly: true, tool: 'select' } : { readOnly: false });
  const linkedFrame = frameHash();
  if (linkedFrame) pendingFrame = linkedFrame;
  useBoard.getState().loadBoardData(data, id, boards);
  const unbind = bindBoard(bd);
  // Board-wide settings and sessions (background, timer, voting, private mode).
  const unbindShared = bindShared(bd);
  // Every change saves, also those from other tabs: whichever tab closes first,
  // nothing is lost (both tabs hold the same merged document).
  const onUpdate = () => {
    docDirty = true;
    scheduleSave();
  };
  bd.doc.on('update', onUpdate);
  const stopTabs = bindTabSync(id, bd);
  let stopServer = () => {};
  if (meta?.role) {
    stopServer = connectBoard(id, bd);
    // Pictures added here while offline, or before the board moved to the server.
    if (meta.role !== 'viewer') void ensureOnServer(imageIds(data?.items));
  }
  else noConnection();
  current = {
    id,
    bd,
    stop: () => {
      stopServer();
      stopTabs();
      unbind();
      unbindShared();
      bd.doc.off('update', onUpdate);
      bd.doc.destroy();
    },
  };
  if (fresh) onUpdate();
  // A picture for the boards dashboard, also for boards only opened (not edited) here.
  saveThumbSoon(id);
  setHash(id);
  tryFocusFrame();
  await kv.set('current', id);
}

/** Open a board again (after its role changed, or it moved into the account). */
async function reopen(id: string) {
  commitActiveEdit();
  await flushSave();
  await open(id, useBoard.getState().boards);
}

/**
 * Called once before the app renders: opens storage, moves the old single
 * board (localStorage) into the boards list on first run, and opens the board
 * from the URL, the last open one, or the first.
 */
export async function initBoards(): Promise<void> {
  kv = await openKV();
  if (typeof BroadcastChannel !== 'undefined') {
    boardsChannel = new BroadcastChannel('niro:boards');
    boardsChannel.onmessage = (e: MessageEvent<BoardMeta[]>) => onBoardsChanged(e.data);
  }
  let boards = (await kv.get<BoardMeta[]>('boards')) ?? [];
  if (!boards.length) {
    const meta = newMeta('My board');
    const legacy = loadLegacyBoard();
    if (legacy) await kv.set(boardKey(meta.id), legacy);
    boards = [meta];
    await kv.set('boards', boards);
  }
  const fromLink = hashId();
  // A link to a board not in this browser: ask the server once we know who is signed in.
  if (fromLink && !boards.some((b) => b.id === fromLink)) pendingLink = fromLink;
  const last = await kv.get<string>('current');
  const id = [fromLink, last].find((x) => x && boards.some((b) => b.id === x)) ?? boards[0].id;
  await open(id, boards);
  startAutosave();
  // A frame from a link shows once the view has a size and the frame has arrived (shared boards sync in).
  useBoard.subscribe((st, prev) => {
    if (pendingFrame && (st.viewport !== prev.viewport || st.items !== prev.items)) tryFocusFrame();
  });
  // Editing the URL hash by hand (or back/forward, or pasting a shared link) switches boards.
  window.addEventListener('hashchange', () => {
    const target = hashId();
    // A frame link to the open board: just zoom to the frame.
    if (target && target === useBoard.getState().boardId && frameHash()) {
      pendingFrame = frameHash()!;
      tryFocusFrame();
      setHash(target);
      return;
    }
    if (target && target !== useBoard.getState().boardId) void openLink(target);
  });
  watchAccount();
  if (kv.kind === 'localstorage') {
    notice('This browser blocked the board database, so boards are kept in smaller storage.', 'error');
  }
  // Handy for debugging in the browser console during development.
  if (import.meta.env.DEV) (window as unknown as { boardDoc: () => BoardDoc | undefined }).boardDoc = () => current?.bd;
}

// ---------- autosave ----------

let saveTimer: number | undefined;
let docDirty = false;
let cameraDirty = false;
let warnedFull = false;

function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = undefined;
    void saveCurrent();
  }, SAVE_DELAY);
}

// ---------- thumbnails (boards dashboard) ----------

const THUMB_W = 320;
const THUMB_H = 200;
/** Redraw a board's thumbnail at most this often while it is being edited. */
const THUMB_EVERY = 8000;
let thumbTimer: number | undefined;
let thumbAt = 0;

/** The open board as a small SVG picture (data URL), drawn from store data like an image export; null when empty. */
function boardThumbnail(): string | null {
  const s = useBoard.getState();
  const first = collectExport({ kind: 'board' }, s.items, s.order, s.connectors, []);
  if (!first) return null;
  const k = Math.min(THUMB_W / first.bounds.w, THUMB_H / first.bounds.h, 1);
  const content = collectExport({ kind: 'board' }, s.items, s.order, s.connectors, [], k) ?? first;
  const svg = contentToSvg(content, s.items, { textMode: 'lines', measure: measureText, background: null, pxPerUnit: k });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Save the open board's thumbnail soon (not more than every few seconds). */
let thumbFor: string | null = null;
function saveThumbSoon(id: string) {
  if (thumbTimer !== undefined && thumbFor === id) return;
  window.clearTimeout(thumbTimer);
  thumbFor = id;
  const wait = Math.max(500, thumbAt + THUMB_EVERY - Date.now());
  thumbTimer = window.setTimeout(() => {
    thumbTimer = undefined;
    thumbAt = Date.now();
    if (current?.id !== id) return;
    const pic = boardThumbnail();
    void (pic ? kv.set(thumbKey(id), pic) : kv.del(thumbKey(id))).catch(() => {});
  }, wait);
}

/** Saved thumbnails of these boards (data URLs by board id; boards never opened here have none). */
export async function loadThumbs(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const pic = await kv.get<string>(thumbKey(id)).catch(() => undefined);
    if (typeof pic === 'string') out[id] = pic;
  }
  return out;
}

/** Save what changed on the open board now: its document and/or your camera. */
async function saveCurrent() {
  const cur = current;
  // A saved version on show is never saved over the board.
  if (!cur || cur.version) return;
  const s = useBoard.getState();
  const saveDoc = docDirty;
  const saveCamera = cameraDirty;
  docDirty = false;
  cameraDirty = false;
  try {
    if (saveDoc) {
      await kv.set(docKey(cur.id), encodeBoardDoc(cur.bd, kv.kind === 'localstorage'));
      const boards = useBoard.getState().boards.map((b) => (b.id === cur.id ? { ...b, updatedAt: Date.now() } : b));
      await saveIndex(boards);
      saveThumbSoon(cur.id);
    }
    if (saveCamera) await kv.set(cameraKey(cur.id), s.camera);
    warnedFull = false;
  } catch {
    // Try again with the next change; a failed save is never silent.
    if (current === cur) {
      docDirty ||= saveDoc;
      cameraDirty ||= saveCamera;
    }
    if (!warnedFull) {
      warnedFull = true;
      s.showNotice('Could not save the board: browser storage is full or blocked. Export it as JSON to keep a copy.', 'error');
    }
  }
}

/** Save right away if a save is waiting (before switching boards or leaving). */
async function flushSave() {
  if (saveTimer === undefined) return;
  window.clearTimeout(saveTimer);
  saveTimer = undefined;
  await saveCurrent();
}

function startAutosave() {
  // Content saves through the document's updates (see open); the camera through the store.
  useBoard.subscribe((s, prev) => {
    if (s.boardId !== prev.boardId || s.camera === prev.camera) return;
    cameraDirty = true;
    scheduleSave();
  });
  // New image items on a board kept with an account (pasted, duplicated, imported,
  // undone back): make sure the server has their pictures. Items only come and go
  // with an `order` change, so other changes cost nothing here.
  useBoard.subscribe((s, prev) => {
    if (s.order === prev.order || s.boardId !== prev.boardId || s.readOnly) return;
    if (!s.boards.find((b) => b.id === s.boardId)?.role) return;
    const fresh = s.order.flatMap((id) => {
      const it = s.items[id];
      return it?.type === 'image' && it.src && !prev.items[id] ? [it.src] : [];
    });
    if (fresh.length) void ensureOnServer(fresh);
  });
  // Don't lose the last change when the tab is closed or hidden.
  const onHide = () => void flushSave();
  window.addEventListener('pagehide', onHide);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && onHide());
}

// ---------- accounts ----------

/** A board link waiting until we know who is signed in. */
let pendingLink: string | null = null;
/** The account the list was last set up for (undefined until the session is known). */
let knownUser: string | null | undefined;
/** Whether that account was a guest. */
let knownGuest = false;
let lastRefresh = 0;

function watchAccount() {
  useAccount.subscribe((a, prev) => {
    if (a.status !== prev.status || a.user?.id !== prev.user?.id) void onAccountChanged();
  });
  void onAccountChanged();
  watchLocalEdits();
  // Pick up boards shared with you, renames and removals made elsewhere.
  window.addEventListener('focus', () => {
    if (Date.now() - lastRefresh > 10_000) void refreshBoards();
  });
  // Refused by the server (access removed, board deleted): update the list.
  usePresence.subscribe((p, prev) => {
    if (p.status === 'denied' && prev.status !== 'denied' && p.deniedReason !== 'signed-out') void refreshBoards();
  });
}

async function onAccountChanged() {
  const a = useAccount.getState();
  // Unknown who is signed in (still loading, or server unreachable): change nothing.
  if (a.status === 'loading' || a.status === 'offline') return;
  const userId = a.user?.id ?? null;
  if (userId === knownUser) return;
  const before = knownUser;
  const wasGuest = knownGuest;
  knownUser = userId;
  knownGuest = !!a.user?.guest;
  if (userId) {
    // Offer to move local boards only right after signing in (or a guest making an
    // account), not on every page load; guests can't keep boards on the server.
    await syncAccountBoards(!knownGuest && (before === null || wasGuest));
    if (pendingLink) {
      const id = pendingLink;
      pendingLink = null;
      await openLink(id);
    }
  } else {
    await dropServerBoards();
    if (pendingLink) askToJoin();
  }
}

/** Someone opened a board link while signed out: continue as a guest, or sign in. */
function askToJoin() {
  notice('Continue as a guest or sign in to open the board you were sent.');
  openAccountDialog('guest');
}

/** Load your account's boards from the server again (names, new shares, removals). */
export async function refreshBoards() {
  if (signedInUser()) await syncAccountBoards(false);
}

/**
 * Make the list your account's boards plus the boards only in this browser.
 * Boards of another account (signed in as someone else here before) and boards
 * you no longer have are removed from this browser.
 */
async function syncAccountBoards(offerMove: boolean) {
  const user = signedInUser();
  if (!user) return;
  lastRefresh = Date.now();
  let list: ServerBoard[];
  try {
    list = await boardsApi.list();
  } catch {
    return; // server unreachable: keep what this browser has
  }
  const s = useBoard.getState();
  const serverIds = new Set(list.map((b) => b.id));
  const removed = s.boards.filter((b) => b.role && (b.account !== user.id || !serverIds.has(b.id)));
  for (const b of removed) await forget(b.id);
  let next = [
    ...list.map((b) => fromServer(b, user.id)),
    ...s.boards.filter((b) => !b.role && !serverIds.has(b.id)),
  ];
  // Right after signing in: empty boards that are only in this browser (like the
  // starter "My board") are dropped, so they don't sit next to the account's boards.
  if (offerMove && !user.guest) {
    const kept: BoardMeta[] = [];
    for (const b of next) {
      if (!b.role && (await isEmptyBoard(b.id))) await forget(b.id);
      else kept.push(b);
    }
    next = kept;
  }
  if (!next.length) next = [await newBoardMeta('My board', [])];
  const openBefore = s.boards.find((b) => b.id === s.boardId);
  const openNow = next.find((b) => b.id === s.boardId);
  if (!openNow) close(); // removed: don't save it again
  await saveIndex(next);
  if (!openNow) {
    await open(next[0].id, next);
    if (openBefore?.role) notice('That board is no longer available to you.', 'error');
  } else if (openBefore?.role !== openNow.role) {
    await reopen(openNow.id);
  }
  if (offerMove) {
    const local = next.filter((b) => !b.role);
    const names = local.map((b) => `"${b.name}"`).join(', ');
    if (local.length && window.confirm(`Move ${local.length} board(s) from this browser into your account?\n\n${names}\n\nThey will sync and can be shared. Cancel keeps them only in this browser (you can move them later from the boards menu).`)) {
      await moveLocalBoards(local.map((b) => b.id));
    }
  }
}

/** Whether a board has nothing on it (no items, no connectors). */
async function isEmptyBoard(id: string): Promise<boolean> {
  // A board with saved versions is kept, even when it is empty right now.
  if (await browserVersionCount(kv, id)) return false;
  const s = useBoard.getState();
  if (id === s.boardId) return !s.order.length && !Object.keys(s.connectors).length;
  const { bd } = await loadDoc(id);
  const content = readBoard(bd);
  bd.doc.destroy();
  return !content.order.length && !Object.keys(content.connectors).length;
}

// ---------- saving browser boards into the account as you work ----------

/** Wait this long after the last change (and for drags / typing to end) before moving the board. */
const AUTO_MOVE_DELAY = 1200;
let autoMoveTimer: number | undefined;
let autoMoving = false;
/** After a failed move, wait before trying again (and before saying so again). */
let autoMoveBlockedUntil = 0;

/**
 * Signed in with an account and working on a board that is only in this
 * browser: move it into the account once you pause, so it is saved there.
 */
function watchLocalEdits() {
  useBoard.subscribe((s, prev) => {
    if (s.boardId !== prev.boardId) return; // a board was just opened
    if (s.items === prev.items && s.connectors === prev.connectors) return;
    // A saved version being shown, or the board coming back after it: not an edit.
    if (showing > 0 || current?.version) return;
    const user = signedInUser();
    if (!user || user.guest) return;
    const meta = s.boards.find((b) => b.id === s.boardId);
    if (meta && !meta.role) scheduleAutoMove(meta.id);
  });
}

function scheduleAutoMove(id: string) {
  window.clearTimeout(autoMoveTimer);
  autoMoveTimer = window.setTimeout(async () => {
    const s = useBoard.getState();
    if (s.boardId !== id || autoMoving || Date.now() < autoMoveBlockedUntil || current?.version) return;
    // Never interrupt a drag or typing: moving reopens the board.
    if (s.interacting || s.editingId) return scheduleAutoMove(id);
    autoMoving = true;
    try {
      if (!(await moveLocalBoards([id], true))) autoMoveBlockedUntil = Date.now() + 60_000;
    } finally {
      autoMoving = false;
    }
  }, AUTO_MOVE_DELAY);
}

/** Signed out: remove the account's boards from this browser (they stay on the server). */
async function dropServerBoards() {
  const s = useBoard.getState();
  const server = s.boards.filter((b) => b.role);
  if (!server.length) return;
  for (const b of server) await forget(b.id);
  let next = s.boards.filter((b) => !b.role);
  const openRemoved = server.some((b) => b.id === s.boardId);
  if (openRemoved) close();
  if (!next.length) next = [newMeta('My board')];
  await saveIndex(next);
  if (openRemoved) await open(next[0].id, next);
  notice('Signed out: your account’s boards were removed from this browser. They are safe on the server.');
}

/**
 * Move boards from this browser into your account: each is created on the server
 * (same id) and its content sent. The open one reconnects.
 */
export async function moveLocalBoards(ids: string[], auto = false): Promise<boolean> {
  const user = signedInUser();
  if (!user || user.guest) {
    if (auto) return false;
    if (user?.guest) notice('Guests can’t keep boards on the server. Create an account to move boards into it.');
    openAccountDialog(user?.guest ? 'sign-up' : 'sign-in');
    return false;
  }
  commitActiveEdit();
  await flushSave();
  const openId = useBoard.getState().boardId;
  const failed: string[] = [];
  let moved = 0;
  for (const id of ids) {
    const meta = useBoard.getState().boards.find((b) => b.id === id);
    if (!meta || meta.role) continue;
    let srv: ServerBoard;
    try {
      srv = await boardsApi.create(id, meta.name);
    } catch (err) {
      failed.push(`"${meta.name}" (${errorText(err)})`);
      continue;
    }
    if (id !== openId) {
      // Not open: send its content now. If that fails, it goes up the next time it's opened.
      const { bd } = await loadDoc(id);
      await uploadBoard(id, bd.doc);
      await ensureOnServer(imageIds(readBoard(bd).items));
      bd.doc.destroy();
    }
    // Its saved versions (board history) go to the server with it.
    if (!(await moveVersions(id))) failed.push(`the saved versions of "${meta.name}" (they stay in this browser)`);
    // Its star and folder go to the account with it.
    if (meta.starred || meta.folder) {
      const created = srv;
      srv = await boardsApi.update(id, { starred: !!meta.starred, folder: meta.folder ?? null }).catch(() => created);
    }
    await saveIndex(useBoard.getState().boards.map((b) => (b.id === id ? fromServer(srv, user.id) : b)));
    moved++;
  }
  if (openId && ids.includes(openId) && useBoard.getState().boards.find((b) => b.id === openId)?.role) await reopen(openId);
  if (failed.length) {
    notice(auto ? `Could not save ${failed.join(', ')} to your account yet; it stays in this browser.` : `Could not move ${failed.join(', ')}.`, 'error');
  } else if (moved) {
    const name = useBoard.getState().boards.find((b) => b.id === ids[0])?.name ?? 'the board';
    notice(auto ? `Saved "${name}" to your account.` : `Moved ${moved} board(s) into your account.`);
  }
  return moved > 0 && !failed.length;
}

/**
 * Open a board from a link. Boards not in this browser are asked from the server
 * (you need to be signed in and allowed on it).
 */
async function openLink(id: string) {
  const s = useBoard.getState();
  if (s.boards.some((b) => b.id === id)) return switchBoard(id);
  if (!BOARD_ID.test(id)) return;
  const a = useAccount.getState();
  if (a.status === 'loading' || a.status === 'offline' || !a.user) {
    pendingLink = id;
    if (s.boardId) setHash(s.boardId);
    if (a.status === 'signed-out') askToJoin();
    else if (a.status === 'offline') notice('Can’t reach the niro server to open that board.', 'error');
    return;
  }
  try {
    const srv = await boardsApi.get(id);
    await saveIndex([...useBoard.getState().boards, fromServer(srv, a.user.id)]);
    await switchBoard(id);
  } catch (err) {
    notice(errorText(err), 'error');
    const openId = useBoard.getState().boardId;
    if (openId) setHash(openId);
  }
}

// ---------- board actions ----------

/** Open another board (saves the current one first). */
export async function switchBoard(id: string) {
  const s = useBoard.getState();
  if (id === s.boardId || !s.boards.some((b) => b.id === id)) return;
  commitActiveEdit();
  await flushSave();
  await open(id, useBoard.getState().boards);
}

/** Next free "Board N" style name. */
function nextName(base: string, boards: BoardMeta[]) {
  const names = new Set(boards.map((b) => b.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/**
 * A new board's entry: on the server when signed in with an account (falls back
 * to this browser); guests and signed-out people get a board in this browser.
 */
async function newBoardMeta(name: string, boards: BoardMeta[]): Promise<BoardMeta> {
  const meta = newMeta(name.trim() || nextName('Untitled board', boards));
  const user = signedInUser();
  if (!user || user.guest) return meta;
  try {
    return fromServer(await boardsApi.create(meta.id, meta.name), user.id);
  } catch (err) {
    notice(`Could not create it on the server (${errorText(err)}); it is in this browser only for now.`, 'error');
    return meta;
  }
}

/** Create an empty board and open it (its document is created on opening). */
export async function createBoard(name?: string): Promise<string> {
  commitActiveEdit();
  await flushSave();
  const boards = useBoard.getState().boards;
  const meta = await newBoardMeta(name ?? '', boards);
  const next = [...useBoard.getState().boards, meta];
  await saveIndex(next);
  await open(meta.id, next);
  return meta.id;
}

export async function renameBoard(id: string, name: string) {
  const clean = name.trim();
  if (!clean) return;
  const meta = useBoard.getState().boards.find((b) => b.id === id);
  if (meta?.role) {
    if (meta.role === 'viewer') return notice('Only the owner and editors can rename this board.', 'error');
    try {
      await boardsApi.update(id, { name: clean });
    } catch (err) {
      return notice(errorText(err), 'error');
    }
  }
  const boards = useBoard.getState().boards.map((b) => (b.id === id ? { ...b, name: clean } : b));
  await saveIndex(boards);
}

/**
 * Star a board or put it in a folder (the boards dashboard): your own, nobody
 * else sees it. Boards kept with an account remember it there (every device);
 * boards in this browser remember it here. `folder: ''` takes it out of its folder.
 */
export async function setBoardPrefs(id: string, patch: { starred?: boolean; folder?: string }) {
  const meta = useBoard.getState().boards.find((b) => b.id === id);
  if (!meta) return;
  const folder = patch.folder !== undefined ? patch.folder.trim().slice(0, 60) : meta.folder;
  const next: BoardMeta = { ...meta, starred: (patch.starred ?? meta.starred) || undefined, folder: folder || undefined };
  await saveIndex(useBoard.getState().boards.map((b) => (b.id === id ? next : b)));
  if (meta.role) {
    try {
      await boardsApi.update(id, { ...(patch.starred !== undefined ? { starred: patch.starred } : {}), ...(patch.folder !== undefined ? { folder: folder || null } : {}) });
    } catch (err) {
      notice(`Saved in this browser only for now: ${errorText(err)}`, 'error');
    }
  }
}

/** Copy a board (content and camera) under a new name and open the copy (yours, on the server when signed in). */
export async function duplicateBoard(id: string) {
  commitActiveEdit();
  await flushSave();
  const boards = useBoard.getState().boards;
  const src = boards.find((b) => b.id === id);
  if (!src) return;
  const meta = await newBoardMeta(nextName(`${src.name} copy`, boards), boards);
  // A board never opened since the Yjs update only has its old save: copy whatever exists.
  for (const key of [docKey, cameraKey, boardKey]) {
    const value = await kv.get<unknown>(key(id));
    if (value !== undefined) await kv.set(key(meta.id), value);
  }
  const next = [...useBoard.getState().boards, meta];
  await saveIndex(next);
  await open(meta.id, next);
}

/**
 * Delete a board for good (the owner: also on the server), or, for a board
 * shared with you, take it out of your list. If it was open, another board
 * opens; removing the last board leaves a new empty one.
 */
export async function deleteBoard(id: string) {
  const meta = useBoard.getState().boards.find((b) => b.id === id);
  if (meta?.role) {
    try {
      await boardsApi.remove(id);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 404)) return notice(errorText(err), 'error');
    }
  }
  const s = useBoard.getState();
  const rest = s.boards.filter((b) => b.id !== id);
  if (id === s.boardId) close();
  await forget(id);
  if (!rest.length) {
    const fresh = await newBoardMeta('Untitled board', []);
    await saveIndex([fresh]);
    await open(fresh.id, [fresh]);
    return;
  }
  await saveIndex(rest);
  if (id === s.boardId) await open(rest[0].id, rest);
}

/** Import a JSON board file as a new board named after the file. */
export async function importAsNewBoard(file: File) {
  const s = useBoard.getState();
  let content;
  try {
    content = await readBoardFile(file);
  } catch (err) {
    s.showNotice(`Could not import "${file.name}": ${(err as Error).message}`, 'error');
    return;
  }
  await saveDataUrls(content.assets);
  await createBoard(file.name.replace(/\.json$/i, ''));
  // The new board's document is bound to the store, so this content is written into it.
  const st = useBoard.getState();
  st.loadBoardData(
    {
      items: Object.fromEntries(content.items.map((it) => [it.id, it])),
      order: content.items.map((it) => it.id),
      connectors: Object.fromEntries(content.connectors.map((c) => [c.id, c])),
      camera: st.camera,
    },
    st.boardId!,
    st.boards,
  );
  useBoard.getState().zoomToFit();
  s.showNotice(`Opened "${file.name}" as a new board.`);
}

// ---------- board history (saved versions; the rest is in versionActions.ts) ----------

/** The browser's key-value store, for versions of boards kept only in this browser. */
export const boardStorage = () => kv;

/** The open live board as version bytes and its item count (null while a version is shown). */
export function liveSnapshot(): { bytes: Uint8Array; itemCount: number } | null {
  if (!current || current.version) return null;
  return { bytes: snapshotOf(current.bd), itemCount: current.bd.items.size };
}

/** Request bodies stay well under the server's limit for one request. */
const MOVE_BATCH_BYTES = 8 * 1024 * 1024;

/**
 * A board moved from this browser into the account: send its saved versions to the
 * server (times and messages kept), then drop them here. False if some couldn't go;
 * those stay here and are tried again the next time its history opens.
 */
export async function moveVersions(id: string): Promise<boolean> {
  const list = (await kv.get<VersionMeta[]>(listKey(id)).catch(() => undefined)) ?? [];
  if (!list.length) return true;
  // Oldest first, so they keep their order on the server.
  const pending = [...list].reverse();
  const moved = new Set<string>();
  /** Browser version id → its new id on the server (restore links in later batches use them). */
  const serverIds = new Map<string, string>();
  try {
    while (pending.length) {
      const batch: { v: VersionMeta; data: string }[] = [];
      let size = 0;
      while (pending.length && (batch.length === 0 || size < MOVE_BATCH_BYTES)) {
        const v = pending.shift()!;
        const raw = await kv.get<unknown>(versionKey(id, v.id));
        const data = raw instanceof Uint8Array ? toBase64(raw) : typeof raw === 'string' ? raw : null;
        if (!data) continue;
        batch.push({ v, data });
        size += data.length;
      }
      if (!batch.length) continue;
      const res = await api<{ ids?: Record<string, string> }>('POST', `/boards/${id}/versions/import`, {
        versions: batch.map(({ v, data }) => ({
          id: v.id,
          message: v.message,
          kind: v.kind,
          createdAt: v.createdAt,
          itemCount: v.itemCount,
          authorName: v.authorName,
          restoreOf: v.restoreOf ? (serverIds.get(v.restoreOf) ?? v.restoreOf) : undefined,
          data,
        })),
      });
      for (const [from, to] of Object.entries(res.ids ?? {})) serverIds.set(from, to);
      for (const { v } of batch) moved.add(v.id);
    }
  } catch {
    // Keep what didn't go (the list keeps only those).
  }
  for (const v of list) if (moved.has(v.id)) await kv.del(versionKey(id, v.id));
  const left = list.filter((v) => !moved.has(v.id));
  if (left.length) await kv.set(listKey(id), left);
  else await kv.del(listKey(id));
  return left.length === 0;
}

/**
 * Show a saved version instead of the live board: view only, in a throwaway document
 * that is never saved and never connects (others don't see you meanwhile). The view
 * stays where it is. `closeVersion` goes back.
 */
export async function openVersion(id: string, meta: VersionMeta, bytes: Uint8Array) {
  commitActiveEdit();
  await flushSave();
  const s0 = useBoard.getState();
  if (s0.boardId !== id) return;
  const camera = s0.camera;
  const bd = docOf(bytes);
  showing++;
  try {
    close();
    const data = sanitizeBoard({ ...readBoard(bd), camera });
    useBoard.setState({ readOnly: true, tool: 'select' });
    useBoard.getState().loadBoardData(data, id, useBoard.getState().boards);
    const unbind = bindBoard(bd);
    noConnection();
    // The version's board look shows too; nothing can be written to it.
    useShared.setState({ ...lookOf(bd), votes: {}, voters: {}, bound: false }, true);
    current = {
      id,
      bd,
      version: meta.id,
      stop: () => {
        unbind();
        bd.doc.destroy();
        useShared.setState({ votes: {}, voters: {}, bound: false }, true);
      },
    };
    useVersions.setState({ viewing: { boardId: id, meta } });
  } finally {
    showing--;
  }
}

/** Back from a saved version to the live board, keeping the view where it is. */
export async function closeVersion() {
  if (!current?.version) return;
  const id = current.id;
  const camera = useBoard.getState().camera;
  showing++;
  try {
    close();
    await open(id, useBoard.getState().boards);
  } finally {
    showing--;
  }
  useBoard.getState().setCamera(camera);
}

/** Whether a saved version is on show instead of the live board. */
export const viewingVersion = () => !!current?.version;

/**
 * Make a new board from a saved version (content and board look; no history of its
 * own) and open it. Yours: on the server when signed in with an account.
 */
export async function copyVersionAsBoard(bytes: Uint8Array, name: string) {
  const bd = docOf(bytes);
  const content = sanitizeBoard(readBoard(bd));
  const look = lookOf(bd);
  bd.doc.destroy();
  await createBoard(name);
  // The new board's document is bound to the store, so this content is written into it.
  const st = useBoard.getState();
  st.loadBoardData({ items: content?.items ?? {}, order: content?.order ?? [], connectors: content?.connectors ?? {}, camera: st.camera }, st.boardId!, st.boards);
  setShared({ bg: look.bg, grid: look.grid });
  if (st.boards.find((b) => b.id === st.boardId)?.role) void ensureOnServer(imageIds(content?.items));
  useBoard.getState().zoomToFit();
  notice(`Opened the copy "${name}".`);
}

/** Let the user pick a .json file and open it as a new board. */
export function pickNewBoardFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void importAsNewBoard(file);
  };
  input.click();
}
