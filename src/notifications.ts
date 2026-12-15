import { create } from 'zustand';
import { api } from './api';
import { useAccount } from './account';
import { useBoard } from './store';
import { deleteBoard, refreshBoards, switchBoard } from './boards';
import { onServerMessage, usePresence } from './collab/connection';

/**
 * Notifications: a popup for each new one (bottom right, with buttons) and the bell
 * (top right) with an unread count and the recent ones.
 *
 * Two sources:
 * - The server (server/notifications.mjs), for things that happen to your account
 *   wherever you are: a board shared with you, your role changed, removed from a
 *   board, a board deleted, and (owners) someone opening your board via its link.
 *   Asked for every 30 s, on window focus and when the boards menu opens.
 * - The page itself, for the board you have open: people joining / leaving (popup
 *   only), versions saved or restored by others, @mentions in comments. These live
 *   in this tab only.
 */

export type NoteKind = 'shared' | 'role' | 'removed' | 'deleted' | 'link-open' | 'version' | 'restore' | 'mention' | 'joined' | 'left';

export interface NoteAction {
  label: string;
  run: () => void;
  /** The main button (drawn filled). */
  primary?: boolean;
}

export interface Note {
  id: string;
  kind: NoteKind;
  text: string;
  at: number;
  read: boolean;
  /** Kept on the server (marking it read goes there too). */
  server?: boolean;
  /** Who it is about (their color for the dot, when known). */
  color?: string;
  actions?: NoteAction[];
}

interface NotesState {
  /** The bell's list, newest first. */
  list: Note[];
  /** Showing as popups right now. */
  popups: Note[];
  /** The bell's list is open. */
  open: boolean;
}

export const useNotes = create<NotesState>(() => ({ list: [], popups: [], open: false }));

/** Popups go away by themselves after this long (pointing at one keeps it). */
export const POPUP_MS = 7000;
const MAX_POPUPS = 3;
const MAX_LOCAL = 50;
const POLL_MS = 20_000;

let localSeq = 0;
const timers = new Map<string, number>();

/** Close a popup now. */
export function dismissPopup(id: string) {
  window.clearTimeout(timers.get(id));
  timers.delete(id);
  useNotes.setState((s) => ({ popups: s.popups.filter((p) => p.id !== id) }));
}

/** (Re)start a popup's timer; `hold` stops it while the pointer is on it. */
export function holdPopup(id: string, hold: boolean) {
  window.clearTimeout(timers.get(id));
  if (!hold) timers.set(id, window.setTimeout(() => dismissPopup(id), POPUP_MS));
}

function popup(note: Note) {
  useNotes.setState((s) => {
    const popups = [note, ...s.popups.filter((p) => p.id !== note.id)];
    for (const old of popups.slice(MAX_POPUPS)) window.clearTimeout(timers.get(old.id));
    return { popups: popups.slice(0, MAX_POPUPS) };
  });
  holdPopup(note.id, false);
}

/**
 * Show a notification from this page. `bell: false` = popup only (people joining /
 * leaving), else it also goes into the bell's list.
 */
export function pushNote(note: Omit<Note, 'id' | 'at' | 'read'>, bell = true) {
  const full: Note = { ...note, id: `local:${++localSeq}`, at: Date.now(), read: useNotes.getState().open };
  if (bell) useNotes.setState((s) => ({ list: [full, ...s.list].slice(0, MAX_LOCAL + 50) }));
  popup(full);
}

export const unreadCount = (list: Note[]) => list.filter((n) => !n.read).length;

// ---------- from the server ----------

interface ServerNote {
  id: string;
  kind: NoteKind;
  boardId: string | null;
  boardName: string;
  from: string;
  role: string | null;
  at: number;
  read: boolean;
}

const roleText = (role: string | null) => (role === 'viewer' ? 'can view' : 'can edit');

function serverText(n: ServerNote): string {
  const who = n.from || 'Someone';
  const board = `“${n.boardName || 'a board'}”`;
  switch (n.kind) {
    case 'shared':
      return `${who} shared ${board} with you (${roleText(n.role)}).`;
    case 'role':
      return `${who} changed what you can do on ${board}: you ${roleText(n.role)} now.`;
    case 'removed':
      return `${who} removed you from ${board}.`;
    case 'deleted':
      return `${who} deleted ${board}.`;
    case 'link-open':
      return `${who} opened ${board} through its link.`;
    default:
      return `${who}: ${board}`;
  }
}

/** Open a board from a notification (after the boards list has it). */
async function openBoard(id: string) {
  useNotes.setState({ open: false });
  if (!useBoard.getState().boards.some((b) => b.id === id)) await refreshBoards();
  if (useBoard.getState().boards.some((b) => b.id === id)) await switchBoard(id);
  else useBoard.getState().showNotice('That board isn’t available to you any more.', 'error');
}

/** Turn down a board shared with you: it leaves your list (the owner can share it again). */
async function decline(id: string, name: string) {
  const meta = useBoard.getState().boards.find((b) => b.id === id);
  if (!meta) return;
  if (!window.confirm(`Decline “${name}”?\n\nIt leaves your boards list. The owner can share it with you again.`)) return;
  await deleteBoard(id);
  useBoard.getState().showNotice(`Declined “${name}”.`);
}

function fromServer(n: ServerNote): Note {
  const actions: NoteAction[] = [];
  const id = n.boardId;
  if (id && (n.kind === 'shared' || n.kind === 'role' || n.kind === 'link-open')) {
    actions.push({ label: 'Open', primary: true, run: () => void openBoard(id) });
  }
  if (id && n.kind === 'shared') actions.push({ label: 'Decline', run: () => void decline(id, n.boardName) });
  return { id: n.id, kind: n.kind, text: serverText(n), at: n.at, read: n.read, server: true, actions };
}

/** The account the server notes belong to, and the notes already seen (no popup twice). */
let account: string | null = null;
const known = new Set<string>();
let polling = false;
/** A check was asked for while one was running: run once more after it. */
let again = false;

/** Ask the server for notifications; new unread ones pop up (none on the first ask after signing in). */
export async function pollNotes() {
  const user = useAccount.getState().user;
  if (!user || user.guest) return;
  if (polling) {
    again = true;
    return;
  }
  polling = true;
  try {
    const res = await api<{ list: ServerNote[]; unread: number }>('GET', '/notifications').catch(() => null);
    if (!res || useAccount.getState().user?.id !== user.id) return;
    // The first answer for this account only fills the list (old ones don't pop up); later answers pop up what is new.
    const first = account !== user.id;
    if (first) {
      account = user.id;
      known.clear();
    }
    const notes = res.list.map(fromServer);
    const fresh = first ? [] : notes.filter((n) => !n.read && !known.has(n.id));
    notes.forEach((n) => known.add(n.id));
    useNotes.setState((s) => ({
      list: [...s.list.filter((n) => !n.server), ...notes].sort((a, b) => b.at - a.at),
    }));
    for (const n of [...fresh].reverse()) popup(n);
    // Shared with you, removed, deleted: the boards list changes too.
    if (fresh.some((n) => n.kind !== 'link-open')) void refreshBoards();
  } finally {
    polling = false;
    if (again) {
      again = false;
      void pollNotes();
    }
  }
}

/** Open or close the bell's list; opening marks everything read. */
export function toggleBell() {
  const open = !useNotes.getState().open;
  useNotes.setState({ open });
  if (open) markAllRead();
}

export function markAllRead() {
  const s = useNotes.getState();
  if (!unreadCount(s.list)) return;
  const anyServer = s.list.some((n) => n.server && !n.read);
  useNotes.setState({ list: s.list.map((n) => (n.read ? n : { ...n, read: true })) });
  if (anyServer) void api('POST', '/notifications', { read: 'all' }).catch(() => {});
}

/** Start asking the server (App calls this once). Returns a function that stops. */
export function startNotifications(): () => void {
  void pollNotes();
  const timer = window.setInterval(() => void pollNotes(), POLL_MS);
  const onFocus = () => void pollNotes();
  window.addEventListener('focus', onFocus);
  const onVisible = () => document.visibilityState === 'visible' && void pollNotes();
  document.addEventListener('visibilitychange', onVisible);
  // The server says a notification is waiting (over the open board's live connection): fetch it now.
  const stopPush = onServerMessage((payload) => payload === 'notify' && void pollNotes());
  // A connection refused (removed from the board, board deleted) or back: check too.
  const stopPresence = usePresence.subscribe((p, prev) => {
    if (p.status !== prev.status && (p.status === 'denied' || p.status === 'online')) void pollNotes();
  });
  // Signing in or out: the server's notes belong to the account.
  const unsubscribe = useAccount.subscribe((a, prev) => {
    if (a.user?.id === prev.user?.id) return;
    account = null;
    known.clear();
    useNotes.setState((s) => ({ list: s.list.filter((n) => !n.server), popups: s.popups.filter((n) => !n.server) }));
    void pollNotes();
  });
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisible);
    stopPush();
    stopPresence();
    unsubscribe();
  };
}
