import { useEffect, useMemo, useRef, useState } from 'react';
import { useBoard } from '../store';
import { ICON_CATEGORIES, iconDef, searchIcons, type IconCategory, type IconDef } from '../iconLibrary';
import { ICON_DRAG_TYPE, addIcon, recentIcons, replaceIcons, selectedIcons, useIconPanel } from '../iconActions';

/** One icon drawn for a button. */
function Glyph({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/**
 * The icon library (W or the toolbar button), next to the toolbar: search,
 * categories, recently used, and the icons. Click one to place it in the middle
 * of the view (or, with icons selected, to swap theirs); drag one onto the
 * board to drop it there. It stays open for the next one; Esc closes it.
 */
export function IconPanel() {
  const open = useIconPanel((s) => s.open);
  if (!open) return null;
  return <Panel />;
}

function Panel() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<IconCategory | null>(null);
  const [recent, setRecent] = useState(recentIcons);
  const input = useRef<HTMLInputElement>(null);
  // With only icons selected, a click swaps their icon.
  const replacing = useBoard((s) => s.selected.length > 0 && s.selected.every((id) => s.items[id]?.type === 'icon'));
  const list = useMemo(() => searchIcons(query, cat), [query, cat]);

  useEffect(() => {
    input.current?.focus();
    // Esc on the board closes it (the search box handles its own Esc).
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useIconPanel.setState({ open: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pick = (icon: IconDef) => {
    if (selectedIcons().length) replaceIcons(icon.id);
    else addIcon(icon.id);
    setRecent(recentIcons());
  };

  const button = (icon: IconDef) => (
    <button
      key={icon.id}
      className="icon-panel__btn"
      title={`${icon.label}${replacing ? ' (replace the selected icon)' : ' · click to add, or drag onto the board'}`}
      aria-label={icon.label}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(ICON_DRAG_TYPE, icon.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => pick(icon)}
    >
      <Glyph d={icon.d} />
    </button>
  );

  const searching = query.trim().length > 0;
  const shown = searching ? list : cat ? list : null;
  return (
    <div className="frame-options icon-panel" data-ui aria-label="Icons" onPointerDown={(e) => e.stopPropagation()}>
      <div className="frame-options__title">{replacing ? 'Replace icon' : 'Icons'}</div>
      <input
        ref={input}
        className="icon-panel__search"
        placeholder="Search icons (server, chart, user…)"
        aria-label="Search icons"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          // Esc clears the search first, then closes the panel.
          if (e.key === 'Escape') {
            if (query) setQuery('');
            else useIconPanel.setState({ open: false });
          }
          // Enter places the first match.
          if (e.key === 'Enter' && list[0]) pick(list[0]);
        }}
      />
      {!searching && (
        <div className="icon-panel__cats" role="tablist">
          <button className={`icon-panel__cat${cat === null ? ' is-active' : ''}`} role="tab" aria-selected={cat === null} onClick={() => setCat(null)}>
            All
          </button>
          {ICON_CATEGORIES.map((c) => (
            <button key={c.id} className={`icon-panel__cat${cat === c.id ? ' is-active' : ''}`} role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="icon-panel__body">
        {shown ? (
          shown.length ? (
            <div className="icon-panel__grid">{shown.map(button)}</div>
          ) : (
            <div className="icon-panel__empty">No icon matches “{query.trim()}”.</div>
          )
        ) : (
          <>
            {recent.length > 0 && (
              <>
                <div className="emoji-picker__label">Recently used</div>
                <div className="icon-panel__grid">{recent.map((id) => iconDef(id)).filter((i): i is IconDef => !!i).map(button)}</div>
              </>
            )}
            {ICON_CATEGORIES.map((c) => (
              <div key={c.id}>
                <div className="emoji-picker__label">{c.label}</div>
                <div className="icon-panel__grid">{list.filter((i) => i.cat === c.id).map(button)}</div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
