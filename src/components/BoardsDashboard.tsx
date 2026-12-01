import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { useBoard } from '../store';
import { useAccount } from '../account';
import { createBoard, deleteBoard, duplicateBoard, loadThumbs, renameBoard, switchBoard } from '../boards';
import type { BoardMeta } from '../types';
import { Icons } from './Icons';

/** Whether the boards dashboard is open. */
export const useDashboard = create<{ open: boolean }>(() => ({ open: false }));
export const openDashboard = () => useDashboard.setState({ open: true });
const close = () => useDashboard.setState({ open: false });

type Sort = 'recent' | 'name';

/** Where a board lives / who it belongs to, for its card. */
function placeOf(b: BoardMeta): string {
  if (!b.role) return 'In this browser';
  if (b.role === 'owner') return b.linkAccess && b.linkAccess !== 'none' ? 'Yours · link on' : 'Yours';
  return `${b.role === 'editor' ? 'Can edit' : 'Can view'} · ${b.ownerName ?? ''}`;
}

const when = (t: number) => {
  const d = new Date(t);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? `Today ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleDateString();
};

/**
 * Boards dashboard (like Miro's home): every board as a card with a picture of
 * it, newest first or by name, with a search box; open, rename, duplicate or
 * delete from the card. Pictures are saved as boards are edited here (boards
 * never opened in this browser show a placeholder).
 */
export function BoardsDashboard() {
  const open = useDashboard((s) => s.open);
  if (!open) return null;
  return <Dashboard />;
}

function Dashboard() {
  const boards = useBoard((s) => s.boards);
  const boardId = useBoard((s) => s.boardId);
  const signedIn = useAccount((s) => s.user !== null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');

  useEffect(() => {
    let alive = true;
    void loadThumbs(boards.map((b) => b.id)).then((t) => alive && setThumbs(t));
    return () => {
      alive = false;
    };
  }, [boards]);

  // Esc closes the dashboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = boards.filter((b) => !q || b.name.toLowerCase().includes(q));
    return list.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt));
  }, [boards, query, sort]);

  const openBoard = (id: string) => {
    close();
    if (id !== boardId) void switchBoard(id);
  };
  const remove = (b: BoardMeta) => {
    const shared = b.role && b.role !== 'owner';
    const msg = shared
      ? `Remove "${b.name}" from your boards?\n\nThe board stays with its owner; you lose access unless they share it again.`
      : `Delete "${b.name}"?\n\nThis removes the board for good${b.role ? ', for everyone it is shared with,' : ''} and cannot be undone.`;
    if (window.confirm(msg)) void deleteBoard(b.id);
  };

  return (
    <div className="modal-backdrop dashboard-backdrop" data-ui onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="templates-dialog dashboard" role="dialog" aria-label="All boards">
        <div className="export-dialog__header">
          <span>All boards ({boards.length})</span>
          <button className="icon-btn icon-btn--sm" aria-label="Close" onClick={close}>
            ×
          </button>
        </div>
        <div className="dashboard__bar">
          <input className="help-guide__filter dashboard__search" value={query} placeholder="Find a board" aria-label="Find a board" onChange={(e) => setQuery(e.target.value)} />
          <div className="segmented">
            {(['recent', 'name'] as const).map((k) => (
              <button key={k} className={sort === k ? 'is-active' : ''} aria-pressed={sort === k} onClick={() => setSort(k)}>
                {k === 'recent' ? 'Recent' : 'Name'}
              </button>
            ))}
          </div>
        </div>
        <div className="templates-dialog__main">
          <div className="templates-grid">
            {!query.trim() && (
              <button
                className="template-card__pick dashboard__new"
                onClick={() => {
                  close();
                  void createBoard();
                }}
              >
                <span className="template-card__thumb">
                  <Icons.plus />
                </span>
                <span className="template-card__name">New board</span>
                <span className="template-card__desc">Start from an empty board</span>
              </button>
            )}
            {shown.map((b) => (
              <div key={b.id} className={`template-card${b.id === boardId ? ' dashboard__card--current' : ''}`}>
                <button className="template-card__pick" title="Open this board" onClick={() => openBoard(b.id)}>
                  <span className="template-card__thumb">
                    {thumbs[b.id] ? <img src={thumbs[b.id]} alt="" draggable={false} /> : <span className="dashboard__empty">No picture yet</span>}
                  </span>
                  <span className="template-card__name">
                    {b.name}
                    {b.id === boardId ? ' · open now' : ''}
                  </span>
                  <span className="template-card__desc">
                    {when(b.updatedAt)}
                    {signedIn ? ` · ${placeOf(b)}` : ''}
                  </span>
                </button>
                <div className="template-card__actions">
                  {b.role !== 'viewer' && (
                    <button
                      className="icon-btn icon-btn--sm"
                      title="Rename"
                      aria-label={`Rename ${b.name}`}
                      onClick={() => {
                        const name = window.prompt('Rename board:', b.name);
                        if (name?.trim()) void renameBoard(b.id, name.trim());
                      }}
                    >
                      <Icons.pencil />
                    </button>
                  )}
                  <button className="icon-btn icon-btn--sm" title="Duplicate" aria-label={`Duplicate ${b.name}`} onClick={() => void duplicateBoard(b.id)}>
                    <Icons.copy />
                  </button>
                  <button
                    className="icon-btn icon-btn--sm"
                    title={b.role && b.role !== 'owner' ? 'Remove from my boards' : 'Delete'}
                    aria-label={`Delete ${b.name}`}
                    onClick={() => remove(b)}
                  >
                    <Icons.trash />
                  </button>
                </div>
              </div>
            ))}
          </div>
          {!shown.length && query.trim() && <p className="templates-dialog__empty">No board is called “{query}”.</p>}
        </div>
      </div>
    </div>
  );
}
