import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useBoard } from '../store';
import { useAccount } from '../account';
import { useVersions } from '../versionState';
import {
  clockTime,
  dayLabel,
  diffText,
  fullTime,
  initials,
  isSame,
  MAX_MESSAGE,
  restoreCounts,
  versionTime,
  type VersionChange,
  type VersionDiff,
  type VersionMeta,
} from '../versions';
import {
  AUTO_DIFFS,
  backToBoard,
  canChange,
  closeHistory,
  copyVersion,
  deleteVersion,
  jumpToVersion,
  renameVersion,
  restoreVersion,
  saveVersion,
  setCompare,
  showDiff,
  stepChange,
  versionPicture,
  versionRights,
  viewVersion,
} from '../versionActions';
import { comboText } from '../shortcuts';
import { Icons } from './Icons';

/** Wait this long on a row before showing its picture. */
const PEEK_DELAY = 300;

/**
 * Board history panel, a timeline like a git log: the live board ("Now") on top,
 * then every version, newest first, grouped by day. Hand-saved versions have a
 * solid dot, automatic "Before restoring" ones a hollow amber dot, and each
 * restore shows as a ↺ marker linked to the version it brought back. The version
 * that matches the board now is marked CURRENT; the one on show, VIEWING. Filters:
 * everyone / mine / one person, and hide automatic ones. Pointing at a row shows a
 * picture of that version and its buttons.
 */
export function HistoryPanel() {
  const open = useVersions((s) => s.open);
  const list = useVersions((s) => s.list);
  const listFor = useVersions((s) => s.listFor);
  const loading = useVersions((s) => s.loading);
  const error = useVersions((s) => s.error);
  const diffs = useVersions((s) => s.diffs);
  const busy = useVersions((s) => s.busy);
  const focusSave = useVersions((s) => s.focusSave);
  const viewing = useVersions((s) => s.viewing);
  const filter = useVersions((s) => s.filter);
  const flash = useVersions((s) => s.flash);
  const boardId = useBoard((s) => s.boardId);
  const readOnly = useBoard((s) => s.readOnly);
  // Re-read rights when the board, its role or the account changes.
  useBoard((s) => s.boards);
  useAccount((s) => s.user);
  const [message, setMessage] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [peek, setPeek] = useState<{ id: string; top: number; pic: string | null | undefined } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const peekTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (open && focusSave) input.current?.focus();
  }, [open, focusSave]);

  // A restore marker's link: bring the restored version into view.
  useEffect(() => {
    if (flash) panel.current?.querySelector(`[data-version="${flash}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [flash]);

  useEffect(() => () => window.clearTimeout(peekTimer.current), []);

  const shown = listFor === boardId ? list : [];
  const rights = versionRights();
  const counts = useMemo(() => restoreCounts(shown), [shown]);
  const byId = useMemo(() => new Map(shown.map((v) => [v.id, v])), [shown]);
  // The newest version that matches the board now.
  const currentId = viewing ? null : (shown.find((v) => diffs[v.id] && isSame(diffs[v.id]))?.id ?? null);
  const authors = useMemo(() => {
    const seen = new Map<string, { name: string; color?: string }>();
    for (const v of shown) if (!seen.has(v.authorId)) seen.set(v.authorId, { name: v.authorName || 'Someone', color: v.authorColor });
    return [...seen.entries()];
  }, [shown]);
  const hasAuto = shown.some((v) => v.kind === 'before-restore');

  if (!open) return null;
  const canSave = rights.canSave && !readOnly && !viewing;
  // Filtered by person; with "Hide auto", automatic versions keep only their restore marker.
  const visible = shown.filter((v) => filter.who === 'all' || (filter.who === 'mine' ? v.authorId === rights.me : v.authorId === filter.who));
  const hideRow = (v: VersionMeta) => filter.hideAuto && v.kind === 'before-restore';
  const setFilter = (patch: Partial<typeof filter>) => useVersions.setState({ filter: { ...filter, ...patch } });

  const submit = async () => {
    if (await saveVersion(message)) setMessage('');
  };

  const startPeek = (v: VersionMeta, row: HTMLElement) => {
    window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => {
      const box = panel.current?.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      if (!box) return;
      setPeek({ id: v.id, top: Math.max(8, Math.min(r.top - box.top, box.height - 190)), pic: undefined });
      versionPicture(v)
        .then((pic) => setPeek((p) => (p?.id === v.id ? { ...p, pic } : p)))
        .catch(() => setPeek((p) => (p?.id === v.id ? { ...p, pic: null } : p)));
    }, PEEK_DELAY);
  };
  const endPeek = () => {
    window.clearTimeout(peekTimer.current);
    setPeek(null);
  };

  const newest = shown[0];
  const nowDiff = newest ? diffs[newest.id] : undefined;
  const current = currentId ? byId.get(currentId) : undefined;

  let lastDay = '';
  return (
    <aside className="history-panel" data-ui aria-label="Version history" ref={panel}>
      <div className="frames-panel__header">
        <span>Version history</span>
        <span className="frames-panel__count">{shown.length || ''}</span>
        <button className="icon-btn icon-btn--sm" aria-label="Close version history" onClick={closeHistory}>
          ×
        </button>
      </div>

      {canSave && (
        <form
          className="history-panel__save"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            ref={input}
            value={message}
            maxLength={MAX_MESSAGE}
            placeholder="What changed? (e.g. Before workshop)"
            aria-label="Version message"
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') e.currentTarget.blur();
            }}
          />
          <button className="btn btn--primary" type="submit" disabled={busy} title={`Save the board as it is now (${comboText(['Mod', 'Shift', 'S'])})`}>
            Save version
          </button>
        </form>
      )}
      {!canSave && !viewing && rights.server && (
        <p className="history-panel__note">You can look at versions and copy them. Saving and restoring is for the owner and editors.</p>
      )}

      {(authors.length > 1 || hasAuto) && (
        <div className="history-filter" role="group" aria-label="Show versions">
          {authors.length > 1 && (
            <>
              <button className={`chip${filter.who === 'all' ? ' chip--on' : ''}`} onClick={() => setFilter({ who: 'all' })}>
                All
              </button>
              {authors.some(([id]) => id === rights.me) && (
                <button className={`chip${filter.who === 'mine' ? ' chip--on' : ''}`} onClick={() => setFilter({ who: 'mine' })}>
                  Mine
                </button>
              )}
              <select
                className={`chip chip--select${filter.who !== 'all' && filter.who !== 'mine' ? ' chip--on' : ''}`}
                aria-label="Versions saved by"
                value={filter.who !== 'all' && filter.who !== 'mine' ? filter.who : ''}
                onChange={(e) => setFilter({ who: e.target.value || 'all' })}
              >
                <option value="">Person…</option>
                {authors.map(([id, a]) => (
                  <option key={id} value={id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </>
          )}
          {hasAuto && (
            <label className="history-filter__auto">
              <input type="checkbox" checked={filter.hideAuto} onChange={(e) => setFilter({ hideAuto: e.target.checked })} />
              Hide auto
            </label>
          )}
        </div>
      )}

      <div className="frames-panel__list history-list" onScroll={endPeek}>
        {/* The live board: where you are now. */}
        <div className={`tl-row tl-row--now${viewing ? '' : ' tl-row--here'}`}>
          <span className="tl-dot tl-dot--now" aria-hidden="true" />
          <div className="tl-body">
            <div className="tl-title">
              <span className="tl-badge tl-badge--now">NOW</span>
              <span>Live board</span>
            </div>
            <div className="tl-sub">
              {viewing ? (
                <>
                  You are looking at an older version.{' '}
                  <button className="link-btn" onClick={() => void backToBoard()}>
                    Back to board
                  </button>
                </>
              ) : !newest ? (
                'Not saved as a version yet.'
              ) : current ? (
                <>Matches “{current.message}”</>
              ) : nowDiff ? (
                <>
                  {diffText(nowDiff)} since “{newest.message}”
                </>
              ) : (
                'Comparing…'
              )}
            </div>
          </div>
        </div>

        {error && <p className="frames-panel__empty history-panel__error">{error}</p>}
        {!error && loading && !shown.length && <p className="frames-panel__empty">Loading…</p>}
        {!error && !loading && !shown.length && (
          <p className="frames-panel__empty">
            No versions yet. Save one to keep the board as it is now; you can open, restore or copy it any time.
            {rights.server ? ' Everyone on the board sees the same history.' : ' Kept in this browser with the board.'}
          </p>
        )}
        {!!shown.length && !visible.length && <p className="frames-panel__empty">No versions match this filter.</p>}

        {visible.map((v) => {
          if (hideRow(v) && !v.restoreOf) return null;
          const day = dayLabel(v.createdAt);
          const header = day !== lastDay;
          lastDay = day;
          const index = shown.indexOf(v);
          const restored = v.restoreOf ? byId.get(v.restoreOf) : undefined;
          return (
            <Fragment key={v.id}>
              {header && <div className="tl-day">{day}</div>}
              {v.kind === 'before-restore' && v.restoreOf && <RestoreMarker v={v} restored={restored} />}
              {!hideRow(v) && (
              <VersionRow
                v={v}
                current={v.id === currentId}
                viewing={viewing?.meta.id === v.id}
                flash={flash === v.id}
                restoredTimes={counts[v.id] ?? 0}
                diff={diffs[v.id]}
                autoDiff={index < AUTO_DIFFS}
                canRestore={rights.canSave && !busy}
                canEdit={canChange(v, rights)}
                renaming={renaming === v.id}
                setRenaming={(on) => setRenaming(on ? v.id : null)}
                onPeek={(row) => startPeek(v, row)}
                onPeekEnd={endPeek}
              />
              )}
            </Fragment>
          );
        })}
      </div>

      <div className="history-legend" aria-label="Legend">
        <span>
          <i className="tl-dot tl-dot--manual" /> saved
        </span>
        <span>
          <i className="tl-dot tl-dot--auto" /> auto
        </span>
        <span>
          <b className="tl-restore-icon">↺</b> restore
        </span>
        <span>
          <span className="tl-badge tl-badge--current">CURRENT</span> = board now
        </span>
      </div>

      {peek && (
        <div className="version-peek" style={{ top: peek.top }} aria-hidden="true">
          {peek.pic === undefined ? <span>Drawing…</span> : peek.pic ? <img src={peek.pic} alt="" /> : <span>Empty board</span>}
        </div>
      )}
    </aside>
  );
}

/** A restore, on the timeline at the moment it happened (just above the automatic copy made before it). */
function RestoreMarker({ v, restored }: { v: VersionMeta; restored: VersionMeta | undefined }) {
  return (
    <div className="tl-row tl-row--restore">
      <span className="tl-restore-icon" aria-hidden="true">
        ↺
      </span>
      <div className="tl-body">
        <div className="tl-title">
          Restored{' '}
          {restored ? (
            <button className="link-btn" title="Show that version in the list" onClick={() => jumpToVersion(restored.id)}>
              “{restored.message}”
            </button>
          ) : (
            <em>a version that was deleted</em>
          )}
        </div>
        <div className="tl-sub">
          <Author v={v} /> · <time title={fullTime(v.createdAt)}>{clockTime(v.createdAt)}</time>
        </div>
      </div>
    </div>
  );
}

function Author({ v }: { v: VersionMeta }) {
  return (
    <span className="tl-author">
      <span className="tl-avatar" style={v.authorColor ? { background: v.authorColor } : undefined} aria-hidden="true">
        {initials(v.authorName || '?')}
      </span>
      {v.authorName || 'Someone'}
    </span>
  );
}

function VersionRow({
  v,
  current,
  viewing,
  flash,
  restoredTimes,
  diff,
  autoDiff,
  canRestore,
  canEdit,
  renaming,
  setRenaming,
  onPeek,
  onPeekEnd,
}: {
  v: VersionMeta;
  current: boolean;
  viewing: boolean;
  flash: boolean;
  restoredTimes: number;
  diff: VersionDiff | undefined;
  autoDiff: boolean;
  canRestore: boolean;
  canEdit: boolean;
  renaming: boolean;
  setRenaming: (on: boolean) => void;
  onPeek: (row: HTMLElement) => void;
  onPeekEnd: () => void;
}) {
  const auto = v.kind === 'before-restore';
  const finish = (text: string) => {
    setRenaming(false);
    void renameVersion(v, text);
  };
  const toggleOpen = () => void (viewing ? backToBoard() : viewVersion(v));
  return (
    <div
      data-version={v.id}
      className={['tl-row', auto ? 'tl-row--auto' : 'tl-row--manual', current && 'tl-row--current', viewing && 'tl-row--viewing', flash && 'tl-row--flash']
        .filter(Boolean)
        .join(' ')}
      onMouseEnter={(e) => onPeek(e.currentTarget)}
      onMouseLeave={onPeekEnd}
    >
      <span className={`tl-dot ${auto ? 'tl-dot--auto' : 'tl-dot--manual'}`} aria-hidden="true" />
      <div className="tl-body">
        <div className="tl-title">
          {renaming ? (
            <input
              className="frame-card__rename"
              defaultValue={v.message}
              maxLength={MAX_MESSAGE}
              autoFocus
              aria-label="Version message"
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') finish(e.currentTarget.value);
                if (e.key === 'Escape') setRenaming(false);
              }}
              onBlur={(e) => finish(e.currentTarget.value)}
            />
          ) : (
            <button
              className="tl-message"
              title={viewing ? 'Showing this version · click to go back to the board' : 'Open this version (view only)'}
              onClick={toggleOpen}
              onDoubleClick={() => canEdit && setRenaming(true)}
            >
              {v.message}
            </button>
          )}
        </div>
        <div className="tl-tags">
          {auto && <span className="tl-badge tl-badge--auto">AUTO</span>}
          {current && <span className="tl-badge tl-badge--current">CURRENT</span>}
          {viewing && <span className="tl-badge tl-badge--viewing">VIEWING</span>}
          {restoredTimes > 0 && <span className="tl-badge tl-badge--restored">↺ restored {restoredTimes}×</span>}
        </div>
        <div className="tl-sub">
          <Author v={v} /> · <time title={fullTime(v.createdAt)}>{clockTime(v.createdAt)}</time> · {v.itemCount} item{v.itemCount === 1 ? '' : 's'}
        </div>
        <div className="tl-diff">
          {diff ? (
            isSame(diff) ? (
              'Same as the board now'
            ) : (
              <>{diffText(diff)} since</>
            )
          ) : autoDiff ? (
            '…'
          ) : (
            <button className="link-btn" onClick={() => void showDiff(v)}>
              Show changes since
            </button>
          )}
        </div>
      </div>
      <div className="tl-actions">
        <button className="icon-btn icon-btn--sm" title={viewing ? 'Back to the board' : 'Open (view only)'} aria-label="Open version" onClick={toggleOpen}>
          {viewing ? <Icons.eyeOff /> : <Icons.eye />}
        </button>
        {canRestore && (
          <button className="icon-btn icon-btn--sm" title="Restore: the board becomes this version" aria-label="Restore version" onClick={() => void restoreVersion(v)}>
            <Icons.restore />
          </button>
        )}
        <button className="icon-btn icon-btn--sm" title="Make a copy as a new board" aria-label="Copy version as a new board" onClick={() => void copyVersion(v)}>
          <Icons.copy />
        </button>
        {canEdit && (
          <>
            <button className="icon-btn icon-btn--sm" title="Rename" aria-label="Rename version" onClick={() => setRenaming(true)}>
              <Icons.pencil />
            </button>
            <button className="icon-btn icon-btn--sm" title="Delete this version" aria-label="Delete version" onClick={() => void deleteVersion(v)}>
              <Icons.trash />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** At most this many changes are outlined at once. */
const MAX_MARKS = 400;
const MARK_LABEL: Record<VersionChange['kind'], string> = { removed: 'removed since', changed: 'changed since', new: 'new since' };

/**
 * Changes marked on an opened version (screen space, like search outlines): red dashed = in this
 * version but gone from the board now, amber = changed since, a faded green dashed ghost = on the
 * board now but not in this version. The change the arrows went to is highlighted.
 */
export function VersionChanges() {
  const on = useVersions((s) => s.viewing !== null && s.compare.on);
  const changes = useVersions((s) => s.changes);
  const index = useVersions((s) => s.compare.index);
  const camera = useBoard((s) => s.camera);
  if (!on || !changes.length) return null;
  return (
    <div className="version-marks" aria-hidden="true">
      {changes.slice(0, MAX_MARKS).map((c, i) => {
        const w = c.box.w * camera.z;
        const h = c.box.h * camera.z;
        return (
          <div
            key={`${c.kind}:${c.id}`}
            className={`version-mark version-mark--${c.kind}${i === index ? ' version-mark--current' : ''}`}
            style={{ left: c.box.x * camera.z + camera.x - 4, top: c.box.y * camera.z + camera.y - 4, width: w + 8, height: h + 8 }}
          >
            <span className="version-mark__tag">{MARK_LABEL[c.kind]}</span>
            {c.kind === 'new' && w > 60 && h > 24 && <span className="version-mark__ghost">{c.label}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** The bar shown while a saved version is on the board instead of the live board. */
export function VersionBanner() {
  const viewing = useVersions((s) => s.viewing);
  const busy = useVersions((s) => s.busy);
  const compare = useVersions((s) => s.compare);
  const changes = useVersions((s) => s.changes);
  useBoard((s) => s.boards);
  if (!viewing) return null;
  const v = viewing.meta;
  const rights = versionRights();
  const auto = v.kind === 'before-restore';
  const count = (k: VersionChange['kind']) => changes.filter((c) => c.kind === k).length;
  const counts = [
    [count('new'), 'new', 'version-key--new'],
    [count('changed'), 'changed', 'version-key--changed'],
    [count('removed'), 'removed', 'version-key--removed'],
  ] as const;
  return (
    <div className={`version-banner${auto ? ' version-banner--auto' : ''}`} data-ui role="status">
      <Icons.history />
      <span className="version-banner__text">
        <strong>
          {auto && <span className="tl-badge tl-badge--auto">AUTO</span>} {v.message}
        </strong>
        <span title={fullTime(v.createdAt)}>
          {v.authorName || 'Someone'} · {versionTime(v.createdAt)} · {v.itemCount} item{v.itemCount === 1 ? '' : 's'} · view only
        </span>
      </span>
      <span className="version-compare" title="Compared with the board as it was when you opened this version">
        <label className="version-compare__switch">
          <input type="checkbox" checked={compare.on} onChange={(e) => setCompare({ on: e.target.checked })} />
          Show changes
        </label>
        {compare.on && (
          <>
            {changes.length ? (
              <span className="version-compare__counts">
                {counts.map(([n, label, cls]) => (n ? <span key={label} className={`version-key ${cls}`}>{n} {label}</span> : null))}
              </span>
            ) : (
              <span className="version-compare__counts">Same as the board now</span>
            )}
            {changes.length > 0 && (
              <>
                <button className="icon-btn icon-btn--sm" title="Previous change" aria-label="Previous change" onClick={() => stepChange(-1)}>
                  <Icons.chevronLeft />
                </button>
                <span className="version-compare__pos">{compare.index >= 0 ? `${compare.index + 1}/${changes.length}` : `${changes.length}`}</span>
                <button className="icon-btn icon-btn--sm" title="Next change" aria-label="Next change" onClick={() => stepChange(1)}>
                  <Icons.chevronRight />
                </button>
                <label className="version-compare__switch">
                  <input type="checkbox" checked={compare.onlyChanges} onChange={(e) => setCompare({ onlyChanges: e.target.checked })} />
                  Only changes
                </label>
              </>
            )}
          </>
        )}
      </span>
      {rights.canSave && (
        <button className="btn btn--primary" disabled={busy} onClick={() => void restoreVersion(v)}>
          Restore
        </button>
      )}
      <button className="btn" onClick={() => void copyVersion(v)}>
        Make a copy
      </button>
      <button className="btn" onClick={() => void backToBoard()}>
        Back to board
      </button>
    </div>
  );
}
