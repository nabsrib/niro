import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { addStickiesFromText, listLines } from '../bulkAdd';
import { PALETTE } from '../colors';
import type { Vec } from '../types';

/** Where the "sticky notes from a list" dialog will put them (null = closed). */
const useBulk = create<{ open: boolean; at: Vec | null }>(() => ({ open: false, at: null }));
export const openBulkStickies = (at?: Vec) => useBulk.setState({ open: true, at: at ?? null });
const close = () => useBulk.setState({ open: false, at: null });

/** Colors offered for the new stickies (the palette's light ones). */
const COLORS = PALETTE.slice(0, 8);

/**
 * Add sticky notes from a list: type or paste lines (one idea per line) and get
 * one sticky per line in a grid, as one undo step. (Pasting a list straight on
 * the board does the same.)
 */
export function BulkStickiesDialog() {
  const open = useBulk((s) => s.open);
  if (!open) return null;
  return <Dialog />;
}

function Dialog() {
  const at = useBulk((s) => s.at);
  const [text, setText] = useState('');
  const [fill, setFill] = useState(COLORS[0]);
  const count = listLines(text).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const add = () => {
    if (addStickiesFromText(text, at ?? undefined, fill)) close();
  };

  return (
    <div className="modal-backdrop" data-ui onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="export-dialog bulk-dialog" role="dialog" aria-label="Add sticky notes from a list">
        <div className="export-dialog__header">
          <span>Add sticky notes from a list</span>
          <button className="icon-btn icon-btn--sm" aria-label="Close" onClick={close}>
            ×
          </button>
        </div>
        <p className="export-dialog__help bulk-dialog__help">One idea per line. Bullets and numbers at the start are dropped.</p>
        <textarea
          autoFocus
          className="bulk-dialog__text"
          value={text}
          placeholder={'Faster sign-up\nDark mode\nExport to PDF'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              add();
            }
          }}
        />
        <div className="export-dialog__row">
          <span className="export-dialog__label">Color</span>
          <div className="swatches">
            {COLORS.map((c) => (
              <button
                key={c}
                className={`swatch${fill === c ? ' swatch--active' : ''}`}
                style={{ background: c }}
                aria-label={`Color ${c}`}
                onClick={() => setFill(c)}
              />
            ))}
          </div>
        </div>
        <div className="export-dialog__footer">
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn btn--primary" disabled={!count} onClick={add}>
            {count ? `Add ${count} sticky note${count === 1 ? '' : 's'}` : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
}
