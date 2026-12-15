import { useEffect, useRef } from 'react';
import { dismissPopup, holdPopup, markAllRead, toggleBell, unreadCount, useNotes, type Note, type NoteKind } from '../notifications';
import { useAccount } from '../account';
import { versionTime } from '../versions';
import { Icons } from './Icons';

/** A small mark for each kind of notification. */
const MARK: Record<NoteKind, string> = {
  shared: '🤝',
  role: '🔑',
  removed: '🚪',
  deleted: '🗑️',
  'link-open': '🔗',
  version: '🕘',
  restore: '↺',
  mention: '@',
  joined: '👋',
  left: '👋',
};

function NoteBody({ n, after }: { n: Note; after?: () => void }) {
  return (
    <>
      <span className={`note__mark note__mark--${n.kind}`} style={n.color ? { borderColor: n.color } : undefined} aria-hidden="true">
        {MARK[n.kind]}
      </span>
      <span className="note__main">
        <span className="note__text">{n.text}</span>
        <span className="note__time">{versionTime(n.at)}</span>
        {!!n.actions?.length && (
          <span className="note__actions">
            {n.actions.map((a) => (
              <button
                key={a.label}
                className={`btn${a.primary ? ' btn--primary' : ''}`}
                onClick={() => {
                  a.run();
                  after?.();
                }}
              >
                {a.label}
              </button>
            ))}
          </span>
        )}
      </span>
    </>
  );
}

/** The bell (top right): unread count, and the list of recent notifications. */
export function NotificationBell() {
  const list = useNotes((s) => s.list);
  const open = useNotes((s) => s.open);
  const signedIn = useAccount((s) => !!s.user && !s.user.guest);
  const ref = useRef<HTMLDivElement>(null);
  const unread = unreadCount(list);

  // Close on an outside click or Esc; new notes arriving while open count as read.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) useNotes.setState({ open: false });
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && useNotes.setState({ open: false });
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);
  useEffect(() => {
    if (open && unread) markAllRead();
  }, [open, unread]);

  return (
    <div className="bell" ref={ref} data-ui>
      <button
        className={`people-btn bell__btn${open ? ' bell__btn--open' : ''}`}
        title={unread ? `${unread} new notification${unread === 1 ? '' : 's'}` : 'Notifications'}
        aria-label={`Notifications${unread ? `, ${unread} new` : ''}`}
        aria-expanded={open}
        onClick={toggleBell}
      >
        <Icons.bell />
        {unread > 0 && <span className="bell__count">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="bell__panel" role="dialog" aria-label="Notifications">
          <div className="bell__head">Notifications</div>
          {!list.length && (
            <p className="bell__empty">
              Nothing yet. You’ll see boards shared with you, versions saved by others, @mentions and more here.
              {signedIn ? '' : ' Sign in to also get notices about your account’s boards.'}
            </p>
          )}
          <div className="bell__list">
            {list.map((n) => (
              <div key={n.id} className={`note note--row${n.read ? '' : ' note--unread'}`}>
                <NoteBody n={n} after={() => useNotes.setState({ open: false })} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** New notifications as popups (bottom right); pointing at one keeps it, × closes it. */
export function NotificationPopups() {
  const popups = useNotes((s) => s.popups);
  if (!popups.length) return null;
  return (
    <div className="note-popups" data-ui aria-live="polite">
      {popups.map((n) => (
        <div key={n.id} className={`note note--popup note--${n.kind}`} onMouseEnter={() => holdPopup(n.id, true)} onMouseLeave={() => holdPopup(n.id, false)}>
          <NoteBody n={n} after={() => dismissPopup(n.id)} />
          <button className="icon-btn icon-btn--sm note__close" aria-label="Close" onClick={() => dismissPopup(n.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
