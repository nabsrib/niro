import { useBoard } from './store';
import { uid } from './geometry';
import { myIdentity } from './identity';
import { usePresence } from './collab/connection';
import { withFrameChildren } from './frames';
import { setShared, useShared, voteKeys, type TimerState, type VoteScope, type VotingState } from './collab/sharedState';
import type { Item } from './types';
import { api } from './api';
import { ITEM_DEFAULTS } from './defaults';

/**
 * Workshop tools (like Miro's): a shared timer, dot voting and private mode.
 * Their state lives in the board's shared map (collab/sharedState.ts), so
 * everyone on the board sees the same timer, vote and mode; none of it is an
 * undo step. Reactions are presence (collab/connection.ts `sendReaction`).
 *
 * The person who starts a timer, a vote or private mode is its facilitator:
 * only they (or the board's owner) can change, end or reveal it; everyone else
 * sees it and takes part. (This is checked on the page; it is not a security
 * boundary.)
 */

const myName = () => usePresence.getState().me.name;

/** Whether this person owns the open board (a board only in this browser counts as theirs). */
export function ownsBoard(): boolean {
  const s = useBoard.getState();
  const meta = s.boards.find((b) => b.id === s.boardId);
  return !meta?.role || meta.role === 'owner';
}

/** Whether this person may change, end or reveal something started by `by` (an identity). */
export const canControl = (by: string | undefined) => !useBoard.getState().readOnly && (!by || by === myIdentity() || ownsBoard());

// ---------- timer ----------

/** Time left on a timer (ms), counting down while running. */
export const timeLeft = (t: TimerState, now = Date.now()) => (t.endsAt === null ? t.left : Math.max(0, t.endsAt - now));

export function startTimer(minutes: number) {
  const total = Math.round(Math.min(Math.max(minutes, 0.25), 180) * 60_000);
  setShared({ timer: { total, endsAt: Date.now() + total, left: total, by: myIdentity(), byName: myName() } satisfies TimerState });
}

export function pauseTimer() {
  const t = useShared.getState().timer;
  if (t && t.endsAt !== null && canControl(t.by)) setShared({ timer: { ...t, endsAt: null, left: timeLeft(t) } });
}

export function resumeTimer() {
  const t = useShared.getState().timer;
  if (t && t.endsAt === null && t.left > 0 && canControl(t.by)) setShared({ timer: { ...t, endsAt: Date.now() + t.left } });
}

/** One more minute (also brings back a timer that ran out). */
export function addMinute() {
  const t = useShared.getState().timer;
  if (!t || !canControl(t.by)) return;
  const left = timeLeft(t) + 60_000;
  setShared({ timer: { ...t, total: t.total + 60_000, left, endsAt: t.endsAt === null ? null : Date.now() + left } });
}

export function stopTimer() {
  const t = useShared.getState().timer;
  if (t && canControl(t.by)) setShared({ timer: undefined });
}

/** Timer end sound for this person only (kept in this browser). */
const MUTE_KEY = 'niro:timer-muted';
export const timerMuted = () => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
};
export const setTimerMuted = (muted: boolean) => {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // not remembered
  }
};

// ---------- voting ----------

export interface VoteSetup {
  title: string;
  scope: VoteScope;
  perPerson: number;
  /** true: an item may get several of one person's votes. */
  repeat: boolean;
  /** Minutes until voting ends by itself; 0 = the facilitator ends it. */
  minutes: number;
  resultsFor: 'everyone' | 'facilitator';
  /** Show who voted for each item in the results. */
  showVoters: boolean;
}

const clearVotes = () => Object.fromEntries(voteKeys().map((k) => [k, undefined]));

/** Whether a vote is still taking votes (open, and its time limit not passed). */
export const votingOpen = (v: VotingState | undefined, now = Date.now()): v is VotingState =>
  !!v && v.open && (v.endsAt === null || now < v.endsAt);

/** Whether an item can get votes in this session. */
export function isVotable(it: Item | undefined, v: VotingState): boolean {
  if (!it || it.type === 'comment' || it.privateBy) return false;
  if (v.scope === 'stickies') return it.type === 'sticky';
  if (v.scope === 'selection') return !!v.ids?.includes(it.id);
  return it.type !== 'frame' && it.type !== 'path';
}

/**
 * The items a "selection" vote is on: the selected items, frames bringing what
 * is inside them (the frames themselves can't get votes). Empty if nothing fits.
 */
export function selectionForVote(): string[] {
  const s = useBoard.getState();
  return withFrameChildren(s.selected.filter((id) => s.items[id]), s.items, s.order).filter((id) => {
    const it = s.items[id];
    return it && it.type !== 'frame' && it.type !== 'path' && it.type !== 'comment';
  });
}

/** Start a vote (old votes are cleared). Returns false when a "selection" vote has nothing to vote on. */
export function startVoting(setup: VoteSetup): boolean {
  const ids = setup.scope === 'selection' ? selectionForVote() : undefined;
  if (ids && !ids.length) {
    useBoard.getState().showNotice('Select the items (or frames) to vote on first.', 'error');
    return false;
  }
  const voting: VotingState = {
    id: uid(),
    title: setup.title.trim().slice(0, 120) || 'Vote',
    scope: setup.scope,
    ...(ids ? { ids } : {}),
    perPerson: setup.perPerson,
    perItem: setup.repeat ? setup.perPerson : 1,
    endsAt: setup.minutes > 0 ? Date.now() + setup.minutes * 60_000 : null,
    resultsFor: setup.resultsFor,
    shared: false,
    ...(setup.showVoters ? { showVoters: true } : {}),
    by: myIdentity(),
    byName: myName(),
    open: true,
  };
  setShared({ ...clearVotes(), voting });
  useBoard.getState().setSelected([]);
  return true;
}

/** End the vote now (the facilitator; or anyone once its time limit has passed). */
export function endVoting(force = false) {
  const v = useShared.getState().voting;
  if (v?.open && (force || canControl(v.by))) setShared({ voting: { ...v, open: false } });
}

/** One more minute on a vote with a time limit. */
export function addVoteMinute() {
  const v = useShared.getState().voting;
  if (v?.open && v.endsAt !== null && canControl(v.by)) setShared({ voting: { ...v, endsAt: Math.max(v.endsAt, Date.now()) + 60_000 } });
}

/** Show the results to everyone (results meant for the facilitator first). */
export function shareResults() {
  const v = useShared.getState().voting;
  if (v && !v.open && canControl(v.by)) setShared({ voting: { ...v, shared: true } });
}

/** Close the results and forget the votes. */
export function closeVoting() {
  const v = useShared.getState().voting;
  if (v && canControl(v.by)) setShared({ ...clearVotes(), voting: undefined });
}

/** Whether this person may see the results of an ended vote. */
export const seesResults = (v: VotingState) => !v.open && (v.resultsFor === 'everyone' || v.shared || canControl(v.by));

/** This person's votes (item ids; an item voted for twice is in it twice). */
export const myVotes = () => useShared.getState().votes[myIdentity()] ?? [];

/**
 * Save this person's votes. Editors write them into the board like any shared
 * setting; viewers can't change the board over their live connection, so their
 * page sends the votes to the server (`/api/votes/<board>`), which checks them
 * and writes just their own key; the change then arrives like anyone else's.
 */
function saveMyVotes(ids: string[]) {
  const s = useBoard.getState();
  if (!s.readOnly) {
    // In a vote that shows who voted, this person's name goes with their votes.
    const named = useShared.getState().voting?.showVoters;
    setShared({ [`vote:${myIdentity()}`]: ids, ...(named ? { [`voter:${myIdentity()}`]: myName().replace(/ \(guest\)$/, '').slice(0, 60) } : {}) });
    return;
  }
  if (!s.boardId) return;
  void api('POST', `/votes/${s.boardId}`, { ids }).catch((err: Error) => s.showNotice(`Your vote didn't count: ${err.message}`, 'error'));
}

/** Put one of your votes on an item. */
export function castVote(itemId: string) {
  const v = useShared.getState().voting;
  const s = useBoard.getState();
  if (!votingOpen(v) || !isVotable(s.items[itemId], v)) return;
  const mine = myVotes();
  if (mine.length >= v.perPerson) {
    s.showNotice(`You have used all ${v.perPerson} votes. Shift+click an item to take a vote back.`);
    return;
  }
  if (mine.filter((id) => id === itemId).length >= v.perItem) {
    s.showNotice(v.perItem === 1 ? 'One vote per item in this vote. Shift+click to take it back.' : `At most ${v.perItem} votes on one item.`);
    return;
  }
  saveMyVotes([...mine, itemId]);
}

/** Take back one of your votes from an item. */
export function removeVote(itemId: string) {
  const v = useShared.getState().voting;
  const mine = myVotes();
  const i = mine.lastIndexOf(itemId);
  if (!votingOpen(v) || i < 0) return;
  saveMyVotes([...mine.slice(0, i), ...mine.slice(i + 1)]);
}

/** Votes per item, from everyone (or only `who`). */
export function voteTotals(votes: Record<string, string[]>, who?: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const [person, ids] of Object.entries(votes)) {
    if (who && person !== who) continue;
    for (const id of ids) out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

/**
 * Who voted for each item (results with names): item id → "Ann ×2, Ben". People
 * whose name isn't known show as "Someone".
 */
export function votersByItem(votes: Record<string, string[]>, voters: Record<string, string>): Map<string, string> {
  const per = new Map<string, Map<string, number>>();
  for (const [person, ids] of Object.entries(votes)) {
    const name = voters[person] || 'Someone';
    for (const id of ids) {
      const m = per.get(id) ?? new Map<string, number>();
      m.set(name, (m.get(name) ?? 0) + 1);
      per.set(id, m);
    }
  }
  return new Map([...per].map(([id, m]) => [id, [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ')]));
}

/** How far along a vote is: people who voted, and those who used all their votes. */
export function voteProgress(votes: Record<string, string[]>, perPerson: number) {
  const lists = Object.values(votes).filter((l) => l.length);
  return { voted: lists.length, done: lists.filter((l) => l.length >= perPerson).length };
}

// ---------- private mode ----------

/** Turn private mode on: from now on, what anyone adds stays hidden from the others until it ends. */
export function startPrivate() {
  setShared({ private: { by: myIdentity(), byName: myName() } });
}

/** End private mode: everything made in it becomes visible to everyone (one undo step for this person). */
export function endPrivate() {
  const p = useShared.getState().private;
  if (p && !canControl(p.by)) return;
  const s = useBoard.getState();
  const hidden = s.order.filter((id) => s.items[id]?.privateBy);
  if (hidden.length && !s.readOnly) {
    s.checkpoint();
    s.updateItems(Object.fromEntries(hidden.map((id) => [id, { privateBy: undefined }])));
  }
  setShared({ private: undefined });
}

/** Whether an item is someone else's private item (shown covered, not selectable, not found by search). */
export const isOthersPrivate = (privateBy: string | undefined, me: string) => !!privateBy && privateBy !== me;

// ---------- voting box ----------

/** Drag-and-drop type for a card dragged out of the voting box (its data is the item id; dropping makes a copy). */
export const COPY_DRAG_TYPE = 'application/x-niro-copy';

/** The items up for this vote, in reading order (top to bottom, then left to right). */
export function voteCandidates(items: Record<string, Item>, order: string[], v: VotingState): Item[] {
  return order
    .map((id) => items[id])
    .filter((it) => isVotable(it, v))
    .sort((a, b) => Math.round(a.y / 40) - Math.round(b.y / 40) || a.x - b.x);
}

/**
 * Add an idea to the vote from the voting box: a new sticky note with `text`,
 * next to the ideas already there (to the right of them, stacked), one undo
 * step. In a vote on selected items it joins the vote too. Returns its id.
 */
export function addIdea(text: string): string | null {
  const s = useBoard.getState();
  const v = useShared.getState().voting;
  const t = text.trim();
  if (!votingOpen(v) || s.readOnly || !t) return null;
  const others = voteCandidates(s.items, s.order, v);
  const right = others.reduce((m, it) => Math.max(m, it.x + it.w), -Infinity);
  const top = others.reduce((m, it) => Math.min(m, it.y), Infinity);
  const { camera: c, viewport: vp } = s;
  const added = others.filter((it) => it.x >= right - 220).length;
  const size = 160;
  const x = Number.isFinite(right) ? right + 40 : (vp.w / 2 - c.x) / c.z - size / 2;
  const y = Number.isFinite(top) ? top + added * (size + 20) : (vp.h / 2 - c.y) / c.z - size / 2;
  const it: Item = { ...ITEM_DEFAULTS.sticky, id: uid(), x, y, w: size, h: size, text: t.slice(0, 2000), fontSize: 16 };
  s.addItem(it);
  if (v.scope === 'selection') setShared({ voting: { ...v, ids: [...(v.ids ?? []), it.id] } });
  return it.id;
}
