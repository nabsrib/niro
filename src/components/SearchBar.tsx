import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { create } from 'zustand';
import { useBoard } from '../store';
import { searchBoard, type SearchHit } from '../search';
import { glideToBox } from '../cameraGlide';
import { Icons } from './Icons';
import { myIdentity } from '../identity';
import { boardTags, clearTagFilter, tagColor, toggleTagFilter, useTagFilter } from '../tags';

/** The search bar: open or not, what is typed, and which hit is shown. */
export const useSearch = create<{ open: boolean; query: string; index: number; focus: number }>(() => ({
  open: false,
  query: '',
  index: 0,
  focus: 0,
}));
/** Open the search bar (Ctrl+F, right-click menu) and put the cursor in it. */
export const openSearch = () => useSearch.setState((s) => ({ open: true, focus: s.focus + 1 }));
const close = () => {
  useSearch.setState({ open: false });
  // The tag filter belongs to the search bar: closing it shows everything again.
  clearTagFilter();
};

/** Wait this long after typing stops before jumping to the first hit. */
const TYPE_DELAY = 250;
/** At most this many hits are outlined on screen. */
const MAX_OUTLINES = 300;

/**
 * Search the board (Ctrl+F), like Miro's: finds text in stickies, shapes,
 * text, frames' titles, link cards, comments and line labels, anywhere on the
 * board. Enter / ↓ goes to the next hit, Shift+Enter / ↑ to the previous one;
 * the view glides there and selects it. Every hit gets an outline.
 */
export function SearchBar() {
  const open = useSearch((s) => s.open);
  if (!open) return null;
  return <Bar />;
}

function Bar() {
  const query = useSearch((s) => s.query);
  const index = useSearch((s) => s.index);
  const focus = useSearch((s) => s.focus);
  const items = useBoard((s) => s.items);
  const order = useBoard((s) => s.order);
  const connectors = useBoard((s) => s.connectors);
  const camera = useBoard((s) => s.camera);
  const tagFilter = useTagFilter((f) => f.tags);
  const tags = useMemo(() => boardTags(items), [items]);
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchBoard(query, items, order, connectors, myIdentity()), [query, items, order, connectors]);
  const current = hits.length ? Math.min(index, hits.length - 1) : -1;

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [focus]);

  // Esc closes the bar (and leaves the selection alone).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const show = (hit: SearchHit | undefined) => {
    if (!hit) return;
    const s = useBoard.getState();
    s.setSelected([hit.id]);
    glideToBox(hit.box, 140, Math.max(s.camera.z, 1));
  };

  // Typing: jump to the first hit once typing pauses.
  useEffect(() => {
    if (!query.trim()) return;
    const t = window.setTimeout(() => {
      const st = useBoard.getState();
      const first = searchBoard(query, st.items, st.order, st.connectors, myIdentity())[0];
      useSearch.setState({ index: 0 });
      show(first);
    }, TYPE_DELAY);
    return () => window.clearTimeout(t);
  }, [query]);

  const step = (by: number) => {
    if (!hits.length) return;
    const next = (current + by + hits.length) % hits.length;
    useSearch.setState({ index: next });
    show(hits[next]);
  };

  return (
    <>
      {/* Outlines on every hit (screen space). */}
      <div className="search-outlines" aria-hidden="true">
        {hits.slice(0, MAX_OUTLINES).map((h, i) => (
          <div
            key={h.id}
            className={`search-outline${i === current ? ' search-outline--current' : ''}`}
            style={
              h.title !== undefined
                ? // A frame: its title, which sits above the frame at a fixed screen size.
                  {
                    left: h.box.x * camera.z + camera.x - 4,
                    top: h.box.y * camera.z + camera.y - 28,
                    width: Math.min(h.title.length * 7.5 + 14, h.box.w * camera.z + 8),
                    height: 24,
                  }
                : {
                    left: h.box.x * camera.z + camera.x - 4,
                    top: h.box.y * camera.z + camera.y - 4,
                    width: h.box.w * camera.z + 8,
                    height: h.box.h * camera.z + 8,
                  }
            }
          />
        ))}
      </div>
      <div className="search-bar" data-ui role="search">
        <Icons.search />
        <input
          ref={input}
          value={query}
          placeholder="Search the board"
          aria-label="Search the board"
          spellCheck={false}
          onChange={(e) => useSearch.setState({ query: e.target.value, index: 0 })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              step(e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? -1 : 1);
            }
          }}
        />
        <span className="search-bar__count">
          {query.trim() ? (hits.length ? `${current + 1} of ${hits.length}` : 'No results') : ''}
        </span>
        <button className="icon-btn icon-btn--sm" title="Previous  Shift+Enter" aria-label="Previous" disabled={!hits.length} onClick={() => step(-1)}>
          <Icons.chevronLeft />
        </button>
        <button className="icon-btn icon-btn--sm" title="Next  Enter" aria-label="Next" disabled={!hits.length} onClick={() => step(1)}>
          <Icons.chevronRight />
        </button>
        <button className="icon-btn icon-btn--sm" title="Close  Esc" aria-label="Close search" onClick={close}>
          ×
        </button>
      </div>
      {tags.length > 0 && (
        <div className="search-tags" data-ui>
          <span className="search-tags__label">Filter by tag:</span>
          {tags.map(({ tag, count }) => (
            <button
              key={tag}
              className={`search-tag${tagFilter.includes(tag) ? ' search-tag--on' : ''}`}
              style={{ '--tag': tagColor(tag) } as CSSProperties}
              aria-pressed={tagFilter.includes(tag)}
              title={`${count} item${count === 1 ? '' : 's'}`}
              onClick={() => toggleTagFilter(tag)}
            >
              {tag}
            </button>
          ))}
          {tagFilter.length > 0 && (
            <button className="link-btn" onClick={clearTagFilter}>
              Show all
            </button>
          )}
        </div>
      )}
    </>
  );
}
