import * as Y from 'yjs';
import { create } from 'zustand';
import type { BoardDoc } from './boardDoc';
import { useBoard } from '../store';
import { isApplyingRemote } from './bridge';
import { myIdentity } from '../identity';

/**
 * Board-wide shared settings and sessions, in the open board's Yjs document
 * (map `shared`, next to `items` / `connectors`), so they reach other tabs and
 * people and are saved with the board, but are never undo steps (the undo
 * manager only tracks items and connectors). Each key is written whole; keys
 * one person writes for themselves (`vote:<identity>`) never clash.
 *
 * Keys: `bg` (board color), `grid` (dots / lines / none), `timer`, `voting`,
 * `vote:<identity>` (that person's votes: item ids, repeats allowed), `private`.
 */

export type GridStyle = 'dots' | 'lines' | 'none';

/** A countdown everyone on the board sees. Running: `endsAt` (ms, the starter's clock); paused: `left`. */
export interface TimerState {
  total: number;
  endsAt: number | null;
  left: number;
  /** Who started it (identity and name): only they, or the board's owner, can pause, change or stop it. */
  by: string;
  byName: string;
}

/** What a vote is on: sticky notes, everything (not frames or lines), or the items picked when it started. */
export type VoteScope = 'stickies' | 'all' | 'selection';

/** A dot-voting session (like Miro's voting). */
export interface VotingState {
  id: string;
  /** What the group is voting about, e.g. "Which ideas first?". */
  title: string;
  scope: VoteScope;
  /** `scope: 'selection'`: the items that can get votes (frames picked bring what is inside them). */
  ids?: string[];
  /** Votes each person may place. */
  perPerson: number;
  /** Most votes one person may put on one item (1, or as many as they have). */
  perItem: number;
  /** When voting ends by itself (ms, the starter's clock); null = when the facilitator ends it. */
  endsAt: number | null;
  /** Who sees the results when it ends: everyone, or only the facilitator until they share them. */
  resultsFor: 'everyone' | 'facilitator';
  /** The facilitator shared the results with everyone. */
  shared: boolean;
  /** The results also show who voted for each item (people are told when the vote starts). */
  showVoters?: boolean;
  /** Who started it (identity and name): the facilitator. */
  by: string;
  byName: string;
  /** false = ended: nobody can vote; results show (to whom `resultsFor` / `shared` say). */
  open: boolean;
}

/** Private mode: while on, new items stay hidden from everyone but their author. */
export interface PrivateState {
  by: string;
  byName: string;
}

/** Board history: the last restore, so everyone on the board is told who restored what. */
export interface RestoreNote {
  by: string;
  byName: string;
  message: string;
  at: number;
}

export interface SharedState {
  bg?: string;
  grid?: GridStyle;
  /** Board history: when someone last saved, renamed or deleted a version (open history panels reload). */
  versionsAt?: number;
  lastRestore?: RestoreNote;
  /** Board history: the last version saved (others get a notification). `message` is the version's. */
  lastVersion?: RestoreNote;
  timer?: TimerState;
  voting?: VotingState;
  /** identity → item ids voted for. */
  votes: Record<string, string[]>;
  /** identity → name, for votes that show who voted (`voter:<identity>` keys). */
  voters: Record<string, string>;
  private?: PrivateState;
  /** False when no board is open (nothing can be written). */
  bound: boolean;
}

export const useShared = create<SharedState>(() => ({ votes: {}, voters: {}, bound: false }));

/** Origin for shared writes (not undo steps, not the bridge's business). */
const SHARED = Symbol('shared');
let map: Y.Map<unknown> | null = null;

function read(m: Y.Map<unknown>): SharedState {
  const votes: Record<string, string[]> = {};
  const voters: Record<string, string> = {};
  m.forEach((v, k) => {
    if (k.startsWith('vote:') && Array.isArray(v)) votes[k.slice(5)] = v.filter((x): x is string => typeof x === 'string');
    else if (k.startsWith('voter:') && typeof v === 'string') voters[k.slice(6)] = v;
  });
  const obj = <T,>(k: string) => {
    const v = m.get(k);
    return v && typeof v === 'object' ? (v as T) : undefined;
  };
  const grid = m.get('grid');
  return {
    bg: typeof m.get('bg') === 'string' ? (m.get('bg') as string) : undefined,
    grid: grid === 'dots' || grid === 'lines' || grid === 'none' ? grid : undefined,
    versionsAt: typeof m.get('versionsAt') === 'number' ? (m.get('versionsAt') as number) : undefined,
    lastRestore: obj<RestoreNote>('lastRestore'),
    lastVersion: obj<RestoreNote>('lastVersion'),
    timer: obj<TimerState>('timer'),
    voting: obj<VotingState>('voting'),
    votes,
    voters,
    private: obj<PrivateState>('private'),
    bound: true,
  };
}

/** Follow the open board's shared map (boards.ts `open`); returns the function that stops. */
export function bindShared(bd: BoardDoc): () => void {
  const m = bd.doc.getMap<unknown>('shared');
  map = m;
  useShared.setState(read(m), true);
  const onChange = () => useShared.setState(read(m), true);
  m.observe(onChange);
  // Private mode: items this person adds get marked as theirs and hidden from the others. This
  // listener is added after the bridge's (boards.ts binds the bridge first), so the bridge has
  // already sent the new item when the mark follows, in the same moment.
  const unsubscribe = useBoard.subscribe((s, prev) => {
    if (!useShared.getState().private || s.order === prev.order || s.readOnly || isApplyingRemote() || unmarked > 0) return;
    const before = new Set(prev.order);
    const fresh = s.order.filter((id) => !before.has(id) && s.items[id] && !s.items[id].privateBy && s.items[id].type !== 'comment');
    if (!fresh.length) return;
    const me = myIdentity();
    s.updateItems(Object.fromEntries(fresh.map((id) => [id, { privateBy: me }])));
  });
  return () => {
    unsubscribe();
    m.unobserve(onChange);
    if (map === m) map = null;
    useShared.setState({ votes: {}, voters: {}, bound: false }, true);
  };
}

/** Above 0 while a change runs that must not mark items as private (restoring a version). */
let unmarked = 0;

/** Run a store change whose new items are not this person's new work (a restore brings old items back). */
export function withoutPrivateMarking(fn: () => void) {
  unmarked++;
  try {
    fn();
  } finally {
    unmarked--;
  }
}

/** Write shared keys (undefined removes one), all in one change. */
export function setShared(entries: Record<string, unknown>) {
  const m = map;
  if (!m) return;
  m.doc?.transact(() => {
    for (const [k, v] of Object.entries(entries)) {
      if (v === undefined) m.delete(k);
      else m.set(k, v);
    }
  }, SHARED);
}

/** Every `vote:` and `voter:` key (to clear them when a vote starts or is closed). */
export function voteKeys(): string[] {
  const m = map;
  if (!m) return [];
  return [...m.keys()].filter((k) => k.startsWith('vote:') || k.startsWith('voter:'));
}
