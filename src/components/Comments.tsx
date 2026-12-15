import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { create } from 'zustand';
import { useBoard } from '../store';
import { screenToWorld, uid, worldToScreen } from '../geometry';
import { useAccount } from '../account';
import { usePresence } from '../collab/connection';
import { myIdentity, useMyIdentity } from '../identity';
import { boardsApi } from '../api';
import { isSeen, markSeen, matchNames, mentionQuery, mentionsIn, mentionsOf, splitMentions } from '../mentions';
import type { CommentMessage, Item, Vec } from '../types';
import { pushNote } from '../notifications';
import { glideToBox } from '../cameraGlide';

/**
 * Comments (like Miro): the Comment tool (C) starts a thread where you click;
 * a pin marks it. Click a pin to read and reply, resolve or delete it; drag a pin
 * to move it. A thread is a `comment` item (its spot + `thread` messages), so it
 * syncs, saves and undoes like any item, and moves with the frame it is in.
 * Pins are drawn here in screen space, so they keep their size at any zoom.
 */

interface CommentsState {
  /** The thread that is open. */
  openId: string | null;
  /** A new thread being written at this world point (not on the board until posted). */
  draft: Vec | null;
}

export const useComments = create<CommentsState>(() => ({ openId: null, draft: null }));

/** Start a new comment at a world point (the Comment tool's click). */
export const startComment = (at: Vec) => useComments.setState({ draft: at, openId: null });

const myName = () => useAccount.getState().user?.name ?? usePresence.getState().me.name;

function newMessage(text: string, names: string[]): CommentMessage {
  const body = text.trim().slice(0, 5000);
  const mentions = mentionsIn(body, names);
  return { id: uid(), author: myIdentity(), authorName: myName(), text: body, at: Date.now(), ...(mentions.length ? { mentions } : {}) };
}

/**
 * Names that "@" suggests: people on the board now, the board's members (for a
 * board kept with an account) and everyone who commented; not this person.
 */
function useMentionNames(): string[] {
  const peers = usePresence((p) => p.peers);
  const items = useBoard((s) => s.items);
  const boardId = useBoard((s) => s.boardId);
  const role = useBoard((s) => s.boards.find((b) => b.id === s.boardId)?.role);
  const [members, setMembers] = useState<string[]>([]);
  useEffect(() => {
    setMembers([]);
    if (!boardId || !role) return;
    let alive = true;
    boardsApi
      .members(boardId)
      .then((list) => {
        if (alive) setMembers(list.map((m) => m.name).filter(Boolean));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [boardId, role]);
  const mine = myName();
  return useMemo(() => {
    const set = new Set<string>([...peers.map((p) => p.user.name.replace(/ \(guest\)$/, '')), ...members]);
    for (const id in items) for (const m of items[id].thread ?? []) set.add(m.authorName);
    set.delete(mine);
    return [...set].filter((n) => n && n.length <= 60).sort((a, b) => a.localeCompare(b));
  }, [peers, members, items, mine]);
}

function ago(at: number): string {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(at).toLocaleDateString();
}

const initial = (name: string) => (name.trim()[0] ?? '?').toUpperCase();

/** Post a message: a new thread from the draft, or a reply. One undo step. */
function post(text: string, threadId: string | null, draft: Vec | null, names: string[]) {
  const s = useBoard.getState();
  if (!text.trim() || s.readOnly) return;
  s.checkpoint();
  if (threadId) {
    const it = s.items[threadId];
    if (it) s.updateItems({ [threadId]: { thread: [...(it.thread ?? []), newMessage(text, names)], resolved: undefined } });
    return;
  }
  if (!draft) return;
  const item: Item = {
    id: uid(),
    type: 'comment',
    x: draft.x,
    y: draft.y,
    w: 1,
    h: 1,
    fill: 'transparent',
    color: '#1a1a1a',
    text: '',
    fontSize: 14,
    thread: [newMessage(text, names)],
  };
  useBoard.setState((cur) => ({ items: { ...cur.items, [item.id]: item }, order: [...cur.order, item.id] }));
  useComments.setState({ draft: null, openId: item.id });
}

/** Pins for every comment thread, and the open thread (or draft). */
export function Comments() {
  const items = useBoard((s) => s.items);
  const order = useBoard((s) => s.order);
  const camera = useBoard((s) => s.camera);
  const readOnly = useBoard((s) => s.readOnly);
  const presenting = useBoard((s) => s.presenting !== null);
  const { openId, draft } = useComments();
  const drag = useRef<{ id: string; start: Vec; moved: boolean } | null>(null);
  const threads = order.map((id) => items[id]).filter((it): it is Item => it?.type === 'comment');
  const names = useMentionNames();
  const me = useMyIdentity();
  const accountName = useAccount((a) => a.user?.name);
  const presenceName = usePresence((p) => p.me.name);
  const myNameNow = accountName ?? presenceName;
  // Mentions of this person they haven't opened yet: a notice once each, and a dot on the pin.
  const unseen = useMemo(
    () => mentionsOf(items, myNameNow, me).filter((m) => !isSeen(m.msg.id)),
    // openId: opening a thread marks its mentions seen, so recount then.
    [items, myNameNow, me, openId],
  );
  const notified = useRef(new Set<string>());
  useEffect(() => {
    const fresh = unseen.filter((m) => !notified.current.has(m.msg.id));
    if (!fresh.length) return;
    fresh.forEach((m) => notified.current.add(m.msg.id));
    const last = fresh[fresh.length - 1];
    // A notification (popup and bell) that takes you to the comment.
    const goThere = () => {
      const pin = useBoard.getState().items[last.thread];
      if (!pin) return;
      glideToBox({ x: pin.x - 160, y: pin.y - 120, w: 320, h: 240 }, 60, 1);
      useComments.setState({ openId: last.thread, draft: null });
    };
    pushNote({
      kind: 'mention',
      text:
        fresh.length === 1
          ? `${last.msg.authorName} mentioned you in a comment: “${last.msg.text.slice(0, 80)}”`
          : `You were mentioned in ${fresh.length} comments (pins with a red dot).`,
      actions: [{ label: 'Go there', primary: true, run: goThere }],
    });
  }, [unseen]);
  const mentionedThreads = new Set(unseen.map((m) => m.thread));
  // Opening a thread counts its mentions as seen.
  useEffect(() => {
    if (!openId) return;
    const ids = mentionsOf(items, myNameNow, me)
      .filter((m) => m.thread === openId)
      .map((m) => m.msg.id);
    if (ids.length) markSeen(ids);
  }, [openId, items, myNameNow, me]);

  // Esc closes the thread.
  useEffect(() => {
    if (!openId && !draft) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useComments.setState({ openId: null, draft: null });
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, draft]);
  // A deleted thread closes.
  useEffect(() => {
    if (openId && !items[openId]) useComments.setState({ openId: null });
  }, [openId, items]);

  const onPinDown = (e: ReactPointerEvent<HTMLButtonElement>, it: Item) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: it.id, start: { x: e.clientX, y: e.clientY }, moved: false };
  };
  const onPinMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || readOnly) return;
    if (!d.moved && Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 4) return;
    const s = useBoard.getState();
    if (!d.moved) {
      d.moved = true;
      s.checkpoint();
    }
    const rect = (document.querySelector('.viewport') as HTMLElement | null)?.getBoundingClientRect();
    if (!rect) return;
    const p = screenToWorld({ x: e.clientX - rect.left, y: e.clientY - rect.top }, s.camera);
    s.updateItems({ [d.id]: { x: p.x, y: p.y } });
  };
  const onPinUp = (it: Item) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) useComments.setState({ openId: openId === it.id ? null : it.id, draft: null });
  };

  if (presenting) return null;
  const open = openId ? items[openId] : undefined;
  const at = open ? { x: open.x, y: open.y } : draft;
  return (
    <div className="comments" aria-label="Comments">
      {threads.map((it) => {
        const p = worldToScreen(it, camera);
        const first = it.thread?.[0];
        return (
          <button
            key={it.id}
            className={`comment-pin${it.resolved ? ' comment-pin--resolved' : ''}${openId === it.id ? ' comment-pin--open' : ''}${
              mentionedThreads.has(it.id) && openId !== it.id ? ' comment-pin--mention' : ''
            }`}
            data-ui
            style={{ left: p.x, top: p.y }}
            title={`${first?.authorName ?? 'Comment'}: ${first?.text ?? ''}`}
            onPointerDown={(e) => onPinDown(e, it)}
            onPointerMove={onPinMove}
            onPointerUp={() => onPinUp(it)}
          >
            <span>{initial(first?.authorName ?? '?')}</span>
            {(it.thread?.length ?? 0) > 1 && <em>{it.thread!.length}</em>}
          </button>
        );
      })}
      {at && <Thread key={openId ?? 'draft'} item={open} at={worldToScreen(at, camera)} readOnly={readOnly} draft={draft} names={names} />}
    </div>
  );
}

function Thread({ item, at, readOnly, draft, names }: { item?: Item; at: Vec; readOnly: boolean; draft: Vec | null; names: string[] }) {
  const [text, setText] = useState('');
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const typing = mentionQuery(text, caret);
  const suggestions = typing ? matchNames(names, typing.query) : [];
  /** Put the picked name in place of the "@…" being typed. */
  const choose = (name: string) => {
    if (!typing) return;
    const next = `${text.slice(0, typing.start)}@${name} ${text.slice(caret)}`;
    const pos = typing.start + name.length + 2;
    setText(next);
    setCaret(pos);
    setPick(0);
    requestAnimationFrame(() => area.current?.setSelectionRange(pos, pos));
  };
  const s = useBoard.getState();
  const close = () => useComments.setState({ openId: null, draft: null });
  const send = () => {
    post(text, item?.id ?? null, draft, names);
    setText('');
  };
  return (
    <div className="comment-thread" data-ui style={{ left: at.x + 20, top: at.y - 10 }} onPointerDown={(e) => e.stopPropagation()}>
      <div className="comment-thread__header">
        <span>{item ? (item.resolved ? 'Resolved' : 'Comment') : 'New comment'}</span>
        {item && !readOnly && (
          <>
            <button
              className="link-btn"
              onClick={() => {
                s.checkpoint();
                s.updateItems({ [item.id]: { resolved: item.resolved ? undefined : true } });
              }}
            >
              {item.resolved ? 'Reopen' : 'Resolve'}
            </button>
            <button
              className="link-btn comment-thread__delete"
              onClick={() => {
                if (window.confirm('Delete this comment thread?')) s.deleteItems([item.id]);
              }}
            >
              Delete
            </button>
          </>
        )}
        <button className="icon-btn icon-btn--sm" aria-label="Close" onClick={close}>
          ×
        </button>
      </div>
      <div className="comment-thread__list">
        {item?.thread?.map((m) => (
          <div key={m.id} className="comment-msg">
            <div className="comment-msg__who">
              <strong>{m.authorName}</strong>
              <span>{ago(m.at)}</span>
            </div>
            <div className="comment-msg__text">
              {splitMentions(m.text, m.mentions).map((part, i) =>
                part.mention ? (
                  <span key={i} className="comment-mention">
                    {part.text}
                  </span>
                ) : (
                  part.text
                ),
              )}
            </div>
          </div>
        ))}
      </div>
      {readOnly ? (
        <p className="comment-thread__note">View only: you can read comments but not add them.</p>
      ) : (
        <div className="comment-thread__reply">
          {suggestions.length > 0 && (
            <div className="mention-list" role="listbox" aria-label="People">
              {suggestions.map((n, i) => (
                <button
                  key={n}
                  role="option"
                  aria-selected={i === pick}
                  className={`mention-list__item${i === pick ? ' is-active' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(n);
                  }}
                >
                  @{n}
                </button>
              ))}
            </div>
          )}
          <textarea
            ref={area}
            value={text}
            autoFocus
            placeholder={item ? 'Reply… (type @ to mention someone)' : 'Write a comment… (type @ to mention someone)'}
            onChange={(e) => {
              setText(e.target.value);
              setCaret(e.target.selectionStart ?? e.target.value.length);
              setPick(0);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onKeyDown={(e) => {
              e.stopPropagation();
              // While names are suggested: arrows pick, Enter / Tab take the name.
              if (suggestions.length) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setPick((p) => (p + (e.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length);
                  return;
                }
                if ((e.key === 'Enter' && !e.ctrlKey && !e.metaKey) || e.key === 'Tab') {
                  e.preventDefault();
                  choose(suggestions[Math.min(pick, suggestions.length - 1)]);
                  return;
                }
              }
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send();
              if (e.key === 'Escape') close();
            }}
          />
          <button className="btn btn--primary" disabled={!text.trim()} onClick={send} title="Post (Ctrl+Enter)">
            {item ? 'Reply' : 'Post'}
          </button>
        </div>
      )}
    </div>
  );
}
