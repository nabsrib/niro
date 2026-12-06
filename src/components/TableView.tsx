import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useBoard } from '../store';
import { textOn } from '../colors';
import { registerActiveEdit, unregisterActiveEdit } from '../editing';
import { cellKey, insertCol, insertRow, rangeKeys, spanOf, tableDims, tableLayout } from '../tables';
import {
  TABLE_ACTIONS,
  editTable,
  fitTableRows,
  oneCell,
  runTableAction,
  saveCell,
  setTableSel,
  stepCell,
  styleCells,
  useTableSel,
} from '../tableActions';
import { TEXT_SIZES } from '../textStyle';
import type { Camera, Item } from '../types';
import { Icons } from './Icons';
import { TagChips } from './ContentItems';

/** Cell colors offered in the table toolbar. */
const CELL_FILLS = ['#FFFFFF', '#F3F4F8', '#E8ECF7', '#FFF9B1', '#FFE3C2', '#FFD6D6', '#D9F2DC', '#D6E9FF', '#E9DDFB', '#1A1A1A'];

/**
 * A table on the board: one box per cell, the header row in the table's color,
 * grid lines, the picked cells outlined, and an editor in the cell being typed in.
 */
export function TableItem({ item, clip, editing, filterDim }: { item: Item; clip?: string; editing: boolean; filterDim: boolean }) {
  const sel = useTableSel((t) => (t.sel?.id === item.id ? t.sel : null));
  const selectedAlone = useBoard((s) => s.selected.length === 1 && s.selected[0] === item.id);
  const { xs, ys, colW, rowH } = tableLayout(item);
  const rows = item.rows ?? [];
  const cols = item.cols ?? [];
  const sp = sel ? spanOf(item, sel) : null;
  // Typing goes in the anchor cell (the first cell when none is picked).
  const anchor = sel ? { r: Math.min(sel.r0, rows.length - 1), c: Math.min(sel.c0, cols.length - 1) } : { r: 0, c: 0 };
  const style: CSSProperties = {
    transform: `translate(${item.x}px, ${item.y}px)`,
    clipPath: clip,
    width: item.w,
    height: item.h,
    fontSize: item.fontSize,
  };
  return (
    <div className={`item item--table${editing ? ' item--editing' : ''}${filterDim ? ' item--dimmed' : ''}`} data-item-id={item.id} style={style}>
      {rows.map((row, r) =>
        cols.map((col, c) => {
          const key = cellKey(row, col);
          const cell = item.cells?.[key];
          const head = !!item.header && r === 0;
          const bg = cell?.fill ?? (head ? item.fill : '#FFFFFF');
          const typing = editing && anchor.r === r && anchor.c === c;
          return (
            <div
              key={key}
              className="table__cell"
              data-cell={`${r}:${c}`}
              style={{
                left: xs[c],
                top: ys[r],
                width: colW[c],
                height: rowH[r],
                background: bg,
                color: textOn(bg),
                fontWeight: cell?.bold || head ? 700 : undefined,
                textAlign: cell?.align ?? (head ? 'center' : 'left'),
                borderRightWidth: c === cols.length - 1 ? 0 : undefined,
                borderBottomWidth: r === rows.length - 1 ? 0 : undefined,
              }}
            >
              {typing ? (
                <CellEditor key={key} id={item.id} cellId={key} initial={cell?.text ?? ''} row={r} />
              ) : (
                <div className="table__text" data-cell-text data-cell-row={r}>
                  {cell?.text}
                </div>
              )}
            </div>
          );
        }),
      )}
      {selectedAlone && sp && (
        <div
          className={`table__range${editing ? ' table__range--typing' : ''}`}
          style={{ left: xs[sp.left], top: ys[sp.top], width: xs[sp.right + 1] - xs[sp.left], height: ys[sp.bottom + 1] - ys[sp.top] }}
        />
      )}
      <TagChips tags={item.tags} />
    </div>
  );
}

/** Whether the caret is at the very start / end of an editor's text (or on its first / last line). */
function caretPlace(el: HTMLElement) {
  const s = window.getSelection();
  const text = el.innerText.replace(/\n$/, '');
  if (!s || !s.rangeCount || !s.isCollapsed) return { start: false, end: false, firstLine: false, lastLine: false };
  const r = s.getRangeAt(0);
  const pre = r.cloneRange();
  pre.selectNodeContents(el);
  pre.setEnd(r.startContainer, r.startOffset);
  const at = pre.toString().length;
  return { start: at === 0, end: at >= text.length, firstLine: !text.slice(0, at).includes('\n'), lastLine: !text.slice(at).includes('\n') };
}

/**
 * Typing in one cell (plain text). Tab / Shift+Tab: next / previous cell (Tab in
 * the last cell adds a row); Enter: the cell below; Shift+Enter: a new line;
 * arrows at the edge of the text: the next cell that way; Esc or Ctrl+Enter:
 * done (the cell stays picked); Ctrl+B: bold cell. The text is saved by its
 * cell id, so it stays in its cell even if someone moves rows meanwhile.
 */
function CellEditor({ id, cellId, initial, row }: { id: string; cellId: string; initial: string; row: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const commitRef = useRef<(stop: boolean) => void>(() => {});
  const grown = useRef(false);

  useEffect(() => {
    const el = ref.current!;
    const seed = useTableSel.getState().seed;
    if (seed !== null) useTableSel.setState({ seed: null });
    el.innerText = seed ?? initial;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    // A typed key replaces the text: caret after it. Otherwise the text is selected, ready to retype.
    if (seed !== null) range.collapse(false);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(range);

    let done = false;
    const commit = (stop: boolean) => {
      if (done) return;
      done = true;
      unregisterActiveEdit(commitAll);
      saveCell(id, cellId, el.innerText.replace(/\n$/, ''));
      if (stop && useBoard.getState().editingId === id) useBoard.setState({ editingId: null });
    };
    const commitAll = () => commit(true);
    commitRef.current = commit;
    registerActiveEdit(commitAll);
    const onBlur = () => commit(true);
    el.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('blur', onBlur);
      unregisterActiveEdit(commitAll);
      // Real unmount (not a StrictMode re-run): make sure the text is saved.
      if (!el.isConnected) commit(true);
    };
    // `initial` is only read on mount; later changes must not reset the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, cellId]);

  /** Save this cell and keep typing in cell (r, c). */
  const moveTo = (r: number, c: number) => {
    commitRef.current(false);
    setTableSel(oneCell(id, r, c));
  };

  return (
    <div
      ref={ref}
      data-editor
      data-cell-text
      data-cell-row={row}
      className="table__text item__editor"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      onInput={() => {
        // Text that no longer fits makes its row taller (the first growth of an edit is its own undo step).
        const el = ref.current;
        const cell = el?.parentElement;
        if (!el || !cell) return;
        const cs = getComputedStyle(cell);
        const need = el.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 1;
        if (need <= cell.offsetHeight + 0.5) return;
        const rowId = cellId.split(':')[0];
        if (!grown.current) {
          grown.current = true;
          useBoard.getState().checkpoint();
        }
        editTable(
          id,
          (it) => {
            const ri = it.rows?.indexOf(rowId) ?? -1;
            if (ri < 0) return null;
            const L = tableLayout(it);
            const rowH = [...L.rowH];
            rowH[ri] = need;
            return { rowH, colW: L.colW, h: rowH.reduce((a, b) => a + b, 0) };
          },
          false,
        );
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        const it = useBoard.getState().items[id];
        if (!it) return;
        const { rows, cols } = tableDims(it);
        const r = it.rows?.indexOf(cellId.split(':')[0]) ?? -1;
        const c = it.cols?.indexOf(cellId.split(':')[1]) ?? -1;
        if (r < 0 || c < 0) return;
        const el = ref.current!;
        if (e.key === 'Tab') {
          e.preventDefault();
          const next = stepCell(it, r, c, e.shiftKey ? -1 : 1);
          if (next) return moveTo(next.r, next.c);
          if (!e.shiftKey) {
            // Tab in the last cell: a new row, and on into its first cell.
            commitRef.current(false);
            if (editTable(id, (cur) => insertRow(cur, cur.rows?.length ?? 0))) setTableSel(oneCell(id, rows, 0));
          }
          return;
        }
        const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
        if (e.key === 'Enter' && plain) {
          e.preventDefault();
          if (r < rows - 1) return moveTo(r + 1, c);
          commitRef.current(true);
          return;
        }
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
          e.preventDefault();
          commitRef.current(true);
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
          e.preventDefault();
          styleCells(it, oneCell(id, r, c), (cell) => ({ ...cell, bold: cell.bold ? undefined : true }));
          return;
        }
        if (plain && e.key.startsWith('Arrow')) {
          const at = caretPlace(el);
          const go =
            e.key === 'ArrowLeft' && at.start && c > 0
              ? [r, c - 1]
              : e.key === 'ArrowRight' && at.end && c < cols - 1
                ? [r, c + 1]
                : e.key === 'ArrowUp' && at.firstLine && r > 0
                  ? [r - 1, c]
                  : e.key === 'ArrowDown' && at.lastLine && r < rows - 1
                    ? [r + 1, c]
                    : null;
          if (go) {
            e.preventDefault();
            moveTo(go[0], go[1]);
          }
        }
      }}
    />
  );
}

/**
 * Screen-space handles of the selected table: a grip above each column and
 * beside each row (click: pick that column / row), borders to drag between
 * columns and rows, + buttons to add a column or a row, and the move grip.
 */
export function TableOverlay({ item, camera }: { item: Item; camera: Camera }) {
  const z = camera.z;
  const left = item.x * z + camera.x;
  const top = item.y * z + camera.y;
  const { xs, ys } = tableLayout(item);
  const { rows, cols } = tableDims(item);
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <>
      <div
        className="table-move"
        data-table-move={item.id}
        title="Drag to move the table"
        style={{ left: left - 22, top: top - 22 }}
      >
        <Icons.move />
      </div>
      {xs.slice(0, -1).map((x, c) => (
        <button
          key={`c${c}`}
          className="table-grip table-grip--col"
          data-ui
          title="Pick this column"
          aria-label={`Pick column ${c + 1}`}
          style={{ left: left + x * z + 2, top: top - 16, width: Math.max((xs[c + 1] - x) * z - 4, 4) }}
          onPointerDown={stop}
          onClick={() => setTableSel({ id: item.id, r0: 0, c0: c, r1: rows - 1, c1: c })}
        />
      ))}
      {ys.slice(0, -1).map((y, r) => (
        <button
          key={`r${r}`}
          className="table-grip table-grip--row"
          data-ui
          title="Pick this row"
          aria-label={`Pick row ${r + 1}`}
          style={{ left: left - 16, top: top + y * z + 2, height: Math.max((ys[r + 1] - y) * z - 4, 4) }}
          onPointerDown={stop}
          onClick={() => setTableSel({ id: item.id, r0: r, c0: 0, r1: r, c1: cols - 1 })}
        />
      ))}
      {xs.slice(1).map((x, i) => (
        <div
          key={`bc${i}`}
          className="table-border table-border--col"
          data-table-border="col"
          data-table-index={i}
          data-table-of={item.id}
          title="Drag to change the width"
          style={{ left: left + x * z - 4, top: top + 8, height: Math.max(item.h * z - 16, 4) }}
        />
      ))}
      {ys.slice(1).map((y, i) => (
        <div
          key={`br${i}`}
          className="table-border table-border--row"
          data-table-border="row"
          data-table-index={i}
          data-table-of={item.id}
          title="Drag to change the height"
          style={{ left: left + 8, top: top + y * z - 4, width: Math.max(item.w * z - 16, 4) }}
        />
      ))}
      <button
        className="table-add"
        data-ui
        title="Add a column"
        aria-label="Add a column"
        style={{ left: left + item.w * z + 6, top: top - 20 }}
        onPointerDown={stop}
        onClick={() => editTable(item.id, (it) => insertCol(it, it.cols?.length ?? 0))}
      >
        +
      </button>
      <button
        className="table-add"
        data-ui
        title="Add a row"
        aria-label="Add a row"
        style={{ left: left - 20, top: top + item.h * z + 6 }}
        onPointerDown={stop}
        onClick={() => editTable(item.id, (it) => insertRow(it, it.rows?.length ?? 0))}
      >
        +
      </button>
    </>
  );
}

/**
 * Table part of the selection toolbar: bold, alignment and color of the picked
 * cells (every cell when none are picked), header row, text size, and the row /
 * column menu once cells are picked.
 */
export function TableTools({ item }: { item: Item }) {
  const sel = useTableSel((t) => (t.sel?.id === item.id ? t.sel : null));
  const [open, setOpen] = useState<null | 'fill' | 'rows'>(null);
  useEffect(() => setOpen(null), [item.id]);
  const keys = rangeKeys(item, sel);
  const cells = keys.map((k) => item.cells?.[k] ?? {});
  const allBold = cells.length > 0 && cells.every((c) => c.bold);
  const aligns = new Set(cells.map((c) => c.align ?? 'left'));
  const align = aligns.size === 1 ? [...aligns][0] : null;
  const fills = new Set(cells.map((c) => c.fill ?? ''));
  const fill = fills.size === 1 ? [...fills][0] : '';
  const sizes = TEXT_SIZES.includes(item.fontSize) ? TEXT_SIZES : [...TEXT_SIZES, item.fontSize].sort((a, b) => a - b);
  const what = sel ? 'the picked cells' : 'every cell';
  const ALIGN = [
    { a: 'left', Icon: Icons.alignLeft, label: 'Align left' },
    { a: 'center', Icon: Icons.alignCenter, label: 'Align center' },
    { a: 'right', Icon: Icons.alignRight, label: 'Align right' },
  ] as const;
  return (
    <>
      <button
        className={`icon-btn${allBold ? ' icon-btn--active' : ''}`}
        title={`Bold (${what})  Ctrl+B`}
        aria-label="Bold"
        aria-pressed={allBold}
        onClick={() => styleCells(item, sel, (c) => ({ ...c, bold: allBold ? undefined : true }))}
      >
        <b className="table-tools__b">B</b>
      </button>
      {ALIGN.map(({ a, Icon, label }) => (
        <button
          key={a}
          className={`icon-btn${align === a ? ' icon-btn--active' : ''}`}
          title={`${label} (${what})`}
          aria-label={label}
          aria-pressed={align === a}
          onClick={() => styleCells(item, sel, (c) => ({ ...c, align: a === 'left' ? undefined : a }))}
        >
          <Icon />
        </button>
      ))}
      <div className="text-color">
        <button
          className={`icon-btn${open === 'fill' ? ' icon-btn--active' : ''}`}
          title={`Cell color (${what})`}
          aria-label="Cell color"
          aria-expanded={open === 'fill'}
          onClick={() => setOpen((o) => (o === 'fill' ? null : 'fill'))}
        >
          <span className="table-tools__fill" style={{ background: fill || '#FFFFFF' }} />
        </button>
        {open === 'fill' && (
          <div className="text-color__menu">
            {CELL_FILLS.map((f) => (
              <button
                key={f}
                className={`swatch${fill.toLowerCase() === f.toLowerCase() ? ' swatch--active' : ''}`}
                style={{ background: f }}
                title={f === '#FFFFFF' ? 'No color' : f}
                aria-label={f === '#FFFFFF' ? 'No color' : `Cell color ${f}`}
                onClick={() => {
                  styleCells(item, sel, (c) => ({ ...c, fill: f === '#FFFFFF' ? undefined : f }));
                  setOpen(null);
                }}
              />
            ))}
          </div>
        )}
      </div>
      <button
        className={`icon-btn${item.header ? ' icon-btn--active' : ''}`}
        title={item.header ? 'Header row on (click to turn off)' : 'Make the first row a header'}
        aria-label="Header row"
        aria-pressed={!!item.header}
        onClick={() => {
          editTable(item.id, (it) => ({ header: it.header ? undefined : true }));
          fitTableRows(item.id);
        }}
      >
        <Icons.tableHeader />
      </button>
      <select
        className="font-size"
        value={item.fontSize}
        title="Text size"
        aria-label="Text size"
        onChange={(e) => {
          editTable(item.id, () => ({ fontSize: Number(e.target.value) }));
          fitTableRows(item.id);
          e.currentTarget.blur();
        }}
      >
        {sizes.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <div className="text-color">
        <button
          className={`icon-btn${open === 'rows' ? ' icon-btn--active' : ''}`}
          title={sel ? 'Rows and columns' : 'Rows and columns (pick a cell first)'}
          aria-label="Rows and columns"
          aria-expanded={open === 'rows'}
          disabled={!sel}
          onClick={() => setOpen((o) => (o === 'rows' ? null : 'rows'))}
        >
          <Icons.table />
        </button>
        {open === 'rows' && sel && (
          <div className="text-color__menu menu table-tools__menu">
            {TABLE_ACTIONS.map((a) => (
              <div key={a.label}>
                {a.divider && <div className="menu__divider" />}
                <button
                  className="menu__item"
                  onClick={() => {
                    runTableAction(a);
                    setOpen(null);
                  }}
                >
                  <span>{a.label}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
