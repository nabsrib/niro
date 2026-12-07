import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { useBoard } from '../store';
import { useShared, type VoteScope, type VotingState } from '../collab/sharedState';
import { sendReaction, useReactions } from '../collab/connection';
import { myIdentity } from '../identity';
import { glideToBox } from '../cameraGlide';
import {
  COPY_DRAG_TYPE,
  addIdea,
  addMinute,
  addVoteMinute,
  castVote,
  canControl,
  closeVoting,
  endPrivate,
  endVoting,
  isVotable,
  pauseTimer,
  removeVote,
  resumeTimer,
  seesResults,
  selectionForVote,
  setTimerMuted,
  shareResults,
  startPrivate,
  startTimer,
  startVoting,
  stopTimer,
  timeLeft,
  voteCandidates,
  timerMuted,
  voteProgress,
  voteTotals,
  votersByItem,
} from '../workshop';

/** Whether the workshop panel (toolbar button) is open. */
export const useWorkshopPanel = create<{ open: boolean }>(() => ({ open: false }));
export const toggleWorkshop = () => useWorkshopPanel.setState((s) => ({ open: !s.open }));
const closePanel = () => useWorkshopPanel.setState({ open: false });

/** Whether the vote setup dialog is open. */
const useVoteSetup = create<{ open: boolean }>(() => ({ open: false }));
export const openVoteSetup = () => useVoteSetup.setState({ open: true });

export const REACTIONS = ['👍', '❤️', '😂', '🎉', '👏', '🤔', '🔥', '✅'];
const TIMER_MINUTES = [1, 3, 5, 10, 15];

const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** A short two-note chime when a timer runs out (no sound file needed). */
function chime() {
  if (timerMuted()) return;
  try {
    const ctx = new AudioContext();
    [880, 660].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.25);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.25 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.25 + 0.4);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.25);
      o.stop(ctx.currentTime + i * 0.25 + 0.45);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    // no sound available
  }
}

/** The current time, updated every 250 ms while `on` (for countdowns). */
function useNow(on: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [on]);
  return now;
}

/** Workshop panel next to the toolbar: reactions, timer, dot voting and private mode. */
export function WorkshopPanel() {
  const open = useWorkshopPanel((s) => s.open);
  const readOnly = useBoard((s) => s.readOnly);
  const bound = useShared((s) => s.bound);
  const timer = useShared((s) => s.timer);
  const voting = useShared((s) => s.voting);
  const priv = useShared((s) => s.private);
  const [custom, setCustom] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closePanel();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!ref.current?.contains(t) && !t.closest('[data-workshop-button]')) closePanel();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [open]);

  if (!open) return null;
  const editable = bound && !readOnly;
  const customMinutes = Number(custom.replace(',', '.'));
  return (
    <div ref={ref} className="frame-options workshop-panel" data-ui aria-label="Workshop tools">
      <div className="frame-options__title">Reactions</div>
      <div className="workshop-panel__reactions">
        {REACTIONS.map((r) => (
          <button key={r} className="emoji-picker__btn" title="Send to everyone on the board" onClick={() => sendReaction(r)}>
            {r}
          </button>
        ))}
      </div>

      <div className="frame-options__title">Timer</div>
      {timer ? (
        <p className="workshop-panel__note">
          {timer.byName ? `${timer.byName}'s` : 'A'} timer is running (top of the screen).
          {canControl(timer.by) ? ' You can pause, add time or stop it there.' : ' Only they or the board owner can change it.'}
        </p>
      ) : (
        <>
          <div className="workshop-panel__row">
            {TIMER_MINUTES.map((m) => (
              <button key={m} className="btn" disabled={!editable} onClick={() => startTimer(m)}>
                {m} min
              </button>
            ))}
          </div>
          <div className="workshop-panel__row">
            <input
              className="workshop-panel__minutes"
              inputMode="decimal"
              placeholder="Other"
              aria-label="Minutes"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
            <span className="workshop-panel__note">minutes</span>
            <button
              className="btn"
              disabled={!editable || !(customMinutes > 0)}
              onClick={() => {
                startTimer(customMinutes);
                setCustom('');
              }}
            >
              Start
            </button>
          </div>
        </>
      )}

      <div className="frame-options__title">Dot voting</div>
      {voting ? (
        <p className="workshop-panel__note">
          {voting.open ? `"${voting.title}" is on (top of the screen).` : `"${voting.title}" has ended.`} Started by {voting.byName}.
        </p>
      ) : (
        <>
          <p className="workshop-panel__note">Everyone gets a few votes to put on the ideas they like most.</p>
          <div className="workshop-panel__row">
            <button
              className="btn btn--primary"
              disabled={!editable}
              onClick={() => {
                openVoteSetup();
                closePanel();
              }}
            >
              Set up a vote…
            </button>
          </div>
        </>
      )}

      <div className="frame-options__title">Private mode</div>
      <p className="workshop-panel__note">While it is on, what anyone adds is covered for the others until it is revealed.</p>
      <div className="workshop-panel__row">
        {priv ? (
          <button className="btn btn--primary" disabled={!editable || !canControl(priv.by)} onClick={endPrivate}>
            End and reveal everything
          </button>
        ) : (
          <button className="btn" disabled={!editable} onClick={startPrivate}>
            Turn on private mode
          </button>
        )}
      </div>
      {priv && !canControl(priv.by) && <p className="workshop-panel__note">Only {priv.byName} or the board owner can reveal.</p>}
      {!bound && <p className="workshop-panel__note">Open a board first.</p>}
    </div>
  );
}

/** Vote setup (like Miro's): title, what to vote on, votes per person, repeats, time limit, who sees results. */
export function VoteSetupDialog() {
  const open = useVoteSetup((s) => s.open);
  if (!open) return null;
  return <VoteSetupForm />;
}

function VoteSetupForm() {
  const selectedCount = useBoard((s) => s.selected.length);
  const pickable = useMemo(() => selectionForVote().length, [selectedCount]);
  const [title, setTitle] = useState('Which ideas should we do first?');
  const [scope, setScope] = useState<VoteScope>(pickable ? 'selection' : 'stickies');
  const [perPerson, setPerPerson] = useState(3);
  const [repeat, setRepeat] = useState(false);
  const [minutes, setMinutes] = useState(3);
  const [resultsFor, setResultsFor] = useState<'everyone' | 'facilitator'>('everyone');
  const [showVoters, setShowVoters] = useState(false);
  const close = () => useVoteSetup.setState({ open: false });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const start = () => {
    if (startVoting({ title, scope, perPerson, repeat, minutes, resultsFor, showVoters })) close();
  };

  return (
    <div className="modal-backdrop" data-ui onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="export-dialog" role="dialog" aria-label="Set up a vote">
        <div className="export-dialog__header">
          <span>Set up a vote</span>
          <button className="icon-btn icon-btn--sm" aria-label="Close" onClick={close}>
            ×
          </button>
        </div>
        <div className="export-dialog__row">
          <span className="export-dialog__label">Question</span>
          <input className="help-guide__filter vote-setup__title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="export-dialog__row export-dialog__row--top">
          <span className="export-dialog__label">Vote on</span>
          <div className="export-dialog__options">
            <label className="radio">
              <input type="radio" name="vote-scope" checked={scope === 'stickies'} onChange={() => setScope('stickies')} />
              <span>Sticky notes</span>
            </label>
            <label className="radio">
              <input type="radio" name="vote-scope" checked={scope === 'all'} onChange={() => setScope('all')} />
              <span>Everything (not frames or lines)</span>
            </label>
            <label className={`radio${pickable ? '' : ' radio--disabled'}`}>
              <input type="radio" name="vote-scope" disabled={!pickable} checked={scope === 'selection'} onChange={() => setScope('selection')} />
              <span>{pickable ? `Only the selected items / frames (${pickable})` : 'Only the selected items (select some first)'}</span>
            </label>
          </div>
        </div>
        <div className="export-dialog__row">
          <span className="export-dialog__label">Votes each</span>
          <select className="font-size" value={perPerson} onChange={(e) => setPerPerson(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 8, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <label className="radio">
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            <span>Several votes on one item</span>
          </label>
        </div>
        <div className="export-dialog__row">
          <span className="export-dialog__label">Time limit</span>
          <select className="font-size" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            <option value={0}>None (I end it)</option>
            {[1, 2, 3, 5, 10, 15].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </div>
        <div className="export-dialog__row">
          <span className="export-dialog__label">Results</span>
          <div className="segmented">
            <button className={resultsFor === 'everyone' ? 'is-active' : ''} onClick={() => setResultsFor('everyone')}>
              Everyone
            </button>
            <button className={resultsFor === 'facilitator' ? 'is-active' : ''} onClick={() => setResultsFor('facilitator')}>
              Me first
            </button>
          </div>
        </div>
        <div className="export-dialog__row">
          <span className="export-dialog__label">Names</span>
          <div className="segmented">
            <button className={!showVoters ? 'is-active' : ''} aria-pressed={!showVoters} onClick={() => setShowVoters(false)}>
              Anonymous
            </button>
            <button className={showVoters ? 'is-active' : ''} aria-pressed={showVoters} onClick={() => setShowVoters(true)}>
              Show who voted
            </button>
          </div>
        </div>
        <p className="export-dialog__help">
          Everyone on the board gets a notice. Votes stay hidden until the vote ends; then the results show
          {resultsFor === 'everyone' ? ' to everyone' : ' to you, and you choose when to share them'}
          {showVoters ? ', with the names of who voted for what (people are told before they vote).' : '. Nobody sees who voted for what.'}
        </p>
        <div className="export-dialog__footer">
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn btn--primary" onClick={start}>
            Start voting
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * What everyone sees while a timer, a vote or private mode is on: status pills
 * at the top (controls only for whoever started it, or the board owner), a
 * notice when a vote starts, outlines on what can get votes, vote badges and
 * the results.
 */
export function WorkshopStatus() {
  const timer = useShared((s) => s.timer);
  const voting = useShared((s) => s.voting);
  const votes = useShared((s) => s.votes);
  const priv = useShared((s) => s.private);
  const now = useNow((!!timer && timer.endsAt !== null) || (!!voting?.open && voting.endsAt !== null));
  const rang = useRef<number | null>(null);
  const [muted, setMuted] = useState(timerMuted);
  const [seenVote, setSeenVote] = useState<string | null>(null);

  const left = timer ? timeLeft(timer, now) : 0;
  useEffect(() => {
    if (!timer || timer.endsAt === null) return;
    if (left === 0 && rang.current !== timer.endsAt) {
      rang.current = timer.endsAt;
      chime();
      useBoard.getState().showNotice("Time's up!");
    }
  }, [left, timer]);

  // A vote whose time limit passed ends: the facilitator's page does it right away, anyone else's a
  // few seconds later (in case the facilitator left).
  useEffect(() => {
    if (!voting?.open || voting.endsAt === null) return;
    const mine = canControl(voting.by);
    if (now >= voting.endsAt + (mine ? 0 : 3000)) endVoting(true);
  }, [now, voting]);

  const me = myIdentity();
  if (!timer && !voting && !priv) return null;
  // A plain true / false (not the type guard), so `voting` keeps its type when the vote has ended.
  const isOpen: boolean = !!voting && voting.open && (voting.endsAt === null || now < voting.endsAt);
  const mineLeft = voting ? Math.max(voting.perPerson - (votes[me]?.length ?? 0), 0) : 0;
  const progress = voting ? voteProgress(votes, voting.perPerson) : null;
  const runVote = voting ? canControl(voting.by) : false;
  const showNotice = voting && isOpen && voting.by !== me && seenVote !== voting.id;

  return (
    <>
      <div className="workshop-status" data-ui>
        {timer && (
          <div className={`workshop-pill${left === 0 ? ' workshop-pill--alert' : ''}`}>
            <span className="workshop-pill__big">⏱ {left === 0 ? "Time's up" : mmss(left)}</span>
            {canControl(timer.by) ? (
              <>
                {timer.endsAt === null ? (
                  left > 0 && (
                    <button className="link-btn" onClick={resumeTimer}>
                      Resume
                    </button>
                  )
                ) : (
                  <button className="link-btn" onClick={pauseTimer}>
                    Pause
                  </button>
                )}
                <button className="link-btn" onClick={addMinute}>
                  +1 min
                </button>
                <button className="link-btn" onClick={stopTimer}>
                  Stop
                </button>
              </>
            ) : (
              <span className="workshop-pill__by">by {timer.byName}</span>
            )}
            <button
              className="link-btn"
              title={muted ? 'Sound off (just for you)' : 'Sound on at the end (just for you)'}
              aria-label={muted ? 'Turn the timer sound on' : 'Mute the timer sound'}
              onClick={() => {
                setTimerMuted(!muted);
                setMuted(!muted);
              }}
            >
              {muted ? '🔕' : '🔔'}
            </button>
          </div>
        )}
        {voting && isOpen && (
          <div className="workshop-pill">
            <span>
              🗳 <strong>{voting.title}</strong> · {mineLeft} of {voting.perPerson} votes left
              {voting.endsAt !== null && ` · ${mmss(Math.max(0, voting.endsAt - now))}`}
              {runVote && progress && ` · ${progress.voted} voted, ${progress.done} done`}
            </span>
            {runVote && (
              <>
                {voting.endsAt !== null && (
                  <button className="link-btn" onClick={addVoteMinute}>
                    +1 min
                  </button>
                )}
                <button className="link-btn" onClick={() => endVoting()}>
                  End now
                </button>
              </>
            )}
          </div>
        )}
        {voting && !isOpen && !seesResults(voting) && (
          <div className="workshop-pill">
            <span>
              🗳 Voting has ended. Waiting for {voting.byName} to share the results.
            </span>
          </div>
        )}
        {priv && (
          <div className="workshop-pill">
            <span>🔒 Private mode ({priv.byName}): what you add now is hidden from others</span>
            {canControl(priv.by) && (
              <button className="link-btn" onClick={endPrivate}>
                Reveal everything
              </button>
            )}
          </div>
        )}
      </div>
      {showNotice && voting && <VoteNotice voting={voting} onDone={() => setSeenVote(voting.id)} />}
      {voting && isOpen && <VotableOutlines voting={voting} />}
      {voting && isOpen && <VoteBox voting={voting} votes={votes} me={me} />}
      {voting && !isOpen && seesResults(voting) && <VoteResults voting={voting} votes={votes} />}
      {voting && (isOpen || seesResults(voting)) && <VoteBadges votes={votes} me={me} open={isOpen} />}
    </>
  );
}

const SCOPE_TEXT: Record<VoteScope, string> = {
  stickies: 'sticky notes',
  all: 'items on the board',
  selection: 'the outlined items',
};

/** The card everyone (but the facilitator) gets when a vote starts. */
function VoteNotice({ voting, onDone }: { voting: VotingState; onDone: () => void }) {
  return (
    <div className="vote-notice" data-ui role="dialog" aria-label="A vote started">
      <div className="vote-notice__emoji">🗳</div>
      <strong>{voting.byName} started a vote</strong>
      <p className="vote-notice__title">{voting.title}</p>
      <p className="workshop-panel__note">
        You have {voting.perPerson} {voting.perPerson === 1 ? 'vote' : 'votes'}
        {voting.perItem > 1 ? ' (several on one item allowed)' : ' (one per item)'}. Click {SCOPE_TEXT[voting.scope]} to vote (Shift+click takes
        a vote back), or use + and − in the voting box on the right. Your votes stay hidden until the vote ends.
        {voting.showVoters ? ' Then the results show who voted for what, by name.' : ' Nobody sees who voted for what.'}
      </p>
      <button className="btn btn--primary" onClick={onDone}>
        Start voting
      </button>
    </div>
  );
}

/** Dashed outlines on what can get votes, on screen (so it's clear what to click). */
function VotableOutlines({ voting }: { voting: VotingState }) {
  const items = useBoard((s) => s.items);
  const order = useBoard((s) => s.order);
  const camera = useBoard((s) => s.camera);
  const viewport = useBoard((s) => s.viewport);
  const view = { x: -camera.x / camera.z, y: -camera.y / camera.z, w: viewport.w / camera.z, h: viewport.h / camera.z };
  const shown = order
    .map((id) => items[id])
    .filter(
      (it) =>
        isVotable(it, voting) && it.x < view.x + view.w && it.x + it.w > view.x && it.y < view.y + view.h && it.y + it.h > view.y,
    )
    .slice(0, 400);
  return (
    <div className="search-outlines" aria-hidden="true">
      {shown.map((it) => (
        <div
          key={it.id}
          className="votable-outline"
          style={{
            left: it.x * camera.z + camera.x - 3,
            top: it.y * camera.z + camera.y - 3,
            width: it.w * camera.z + 6,
            height: it.h * camera.z + 6,
          }}
        />
      ))}
    </div>
  );
}

/**
 * The voting box (right side, while a vote is open): every item up for the vote
 * as a card, so nobody has to hunt for them. − / + takes back or adds your
 * votes; clicking a card's text goes to it on the board; dragging a card onto
 * the board drops a copy; the blank field at the bottom adds a new idea as a
 * sticky note (editors). Viewers vote here too.
 */
function VoteBox({ voting, votes, me }: { voting: VotingState; votes: Record<string, string[]>; me: string }) {
  const items = useBoard((s) => s.items);
  const order = useBoard((s) => s.order);
  const readOnly = useBoard((s) => s.readOnly);
  const [folded, setFolded] = useState(false);
  const [idea, setIdea] = useState('');
  const cards = useMemo(() => voteCandidates(items, order, voting), [items, order, voting]);
  const mine = useMemo(() => voteTotals(votes, me), [votes, me]);
  const used = votes[me]?.length ?? 0;
  const add = () => {
    if (addIdea(idea)) setIdea('');
  };

  return (
    <div className={`vote-box${folded ? ' vote-box--folded' : ''}`} data-ui aria-label="Voting box">
      <div className="vote-box__head">
        <button className="vote-box__fold" aria-expanded={!folded} title={folded ? 'Show the voting box' : 'Fold the voting box'} onClick={() => setFolded(!folded)}>
          {folded ? '▸' : '▾'}
        </button>
        <span className="vote-box__title">
          <strong>{voting.title}</strong>
          <span>
            {Math.max(voting.perPerson - used, 0)} of {voting.perPerson} votes left · {cards.length} {cards.length === 1 ? 'idea' : 'ideas'}
          </span>
        </span>
      </div>
      {!folded && (
        <>
          <div className="vote-box__list">
            {!cards.length && <p className="workshop-panel__note">Nothing to vote on yet{readOnly ? '.' : ': add an idea below.'}</p>}
            {cards.map((it) => {
              const n = mine.get(it.id) ?? 0;
              const label = it.text.trim().split('\n')[0] || (it.type === 'image' ? 'Image' : 'Untitled');
              return (
                <div
                  key={it.id}
                  className={`vote-card${n ? ' vote-card--voted' : ''}`}
                  draggable={!readOnly}
                  title={readOnly ? undefined : 'Drag onto the board to drop a copy'}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(COPY_DRAG_TYPE, it.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                >
                  <span className="vote-card__color" style={{ background: it.fill && it.fill !== 'transparent' ? it.fill : '#e3e3e8' }} />
                  <button
                    className="vote-card__text"
                    title="Show it on the board"
                    onClick={() => {
                      if (!readOnly) useBoard.getState().setSelected([it.id]);
                      glideToBox(it, 160, Math.max(useBoard.getState().camera.z, 1));
                    }}
                  >
                    {label}
                  </button>
                  <button className="vote-card__btn" aria-label="Take a vote back" disabled={!n} onClick={() => removeVote(it.id)}>
                    −
                  </button>
                  <span className="vote-card__count" aria-label={`${n} of your votes`}>
                    {n}
                  </span>
                  <button className="vote-card__btn vote-card__btn--add" aria-label="Vote for this" onClick={() => castVote(it.id)}>
                    +
                  </button>
                </div>
              );
            })}
          </div>
          {!readOnly && (
            <div className="vote-box__add">
              <input
                value={idea}
                placeholder="Add an idea…"
                aria-label="Add an idea"
                maxLength={2000}
                onChange={(e) => setIdea(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    add();
                  }
                }}
              />
              <button className="btn" disabled={!idea.trim()} onClick={add}>
                Add
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Vote counts on items, in screen space: your own while voting, everyone's once it ended. */
function VoteBadges({ votes, me, open }: { votes: Record<string, string[]>; me: string; open: boolean }) {
  const items = useBoard((s) => s.items);
  const camera = useBoard((s) => s.camera);
  const totals = useMemo(() => voteTotals(votes, open ? me : undefined), [votes, me, open]);
  return (
    <div className="search-outlines" aria-hidden="true">
      {[...totals].map(([id, n]) => {
        const it = items[id];
        if (!it) return null;
        return (
          <div
            key={id}
            className={`vote-badge${open ? '' : ' vote-badge--result'}`}
            style={{ left: (it.x + it.w) * camera.z + camera.x - 14, top: it.y * camera.z + camera.y - 12 }}
          >
            {n}
          </div>
        );
      })}
    </div>
  );
}

/** The results of a finished vote: items by votes (click to go there), share / close for the facilitator. */
function VoteResults({ voting, votes }: { voting: VotingState; votes: Record<string, string[]> }) {
  const items = useBoard((s) => s.items);
  const ranked = useMemo(
    () =>
      [...voteTotals(votes)]
        .filter(([id]) => items[id])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15),
    [votes, items],
  );
  const run = canControl(voting.by);
  const { voted } = voteProgress(votes, voting.perPerson);
  const voterNames = useShared((s) => s.voters);
  const who = useMemo(() => (voting.showVoters ? votersByItem(votes, voterNames) : null), [voting.showVoters, votes, voterNames]);
  return (
    <div className="vote-results" data-ui>
      <div className="export-dialog__header">
        <span>
          Results: {voting.title} · {voted} {voted === 1 ? 'person' : 'people'} voted
        </span>
      </div>
      {!ranked.length && <p className="workshop-panel__note vote-results__empty">No votes were placed.</p>}
      <ol>
        {ranked.map(([id, n]) => {
          const it = items[id];
          const label = it.text.trim().split('\n')[0] || (it.type === 'image' ? 'Image' : it.type);
          return (
            <li key={id}>
              <button
                className="vote-results__row"
                onClick={() => {
                  useBoard.getState().setSelected([id]);
                  glideToBox(it, 160, Math.max(useBoard.getState().camera.z, 1));
                }}
              >
                <span className="vote-results__label">{label}</span>
                <strong>{n}</strong>
              </button>
              {who?.get(id) && <span className="vote-results__voters">{who.get(id)}</span>}
            </li>
          );
        })}
      </ol>
      {run && (
        <div className="vote-results__actions">
          {voting.resultsFor === 'facilitator' && !voting.shared && (
            <button className="btn btn--primary" onClick={shareResults}>
              Share with everyone
            </button>
          )}
          <button className="btn" onClick={closeVoting}>
            Close results
          </button>
        </div>
      )}
    </div>
  );
}

/** Reactions floating up the right side of the screen (yours and everyone else's). */
export function FloatingReactions() {
  const list = useReactions((s) => s.list);
  return (
    <div className="reactions" aria-hidden="true">
      {list.map((r) => (
        <div key={r.key} className="reaction" style={{ left: `${r.x * 100}%` }}>
          <span className="reaction__emoji">{r.emoji}</span>
          <span className="reaction__name" style={{ background: r.color }}>
            {r.name}
          </span>
        </div>
      ))}
    </div>
  );
}
