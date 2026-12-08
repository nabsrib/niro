import { create } from 'zustand';
import { useBoard } from './store';
import { ITEM_DEFAULTS } from './defaults';
import { screenToWorld, uid } from './geometry';
import type { Item, TableCell } from './types';
import {
  deleteCols,
  deleteRows,
  fillFrom,
  growRows,
  insertCol,
  insertRow,
  mapCells,
  moveCols,
  moveRows,
  newTable,
  parseGrid,
  rangeKeys,
  rangeText,
  setCells,
  spanOf,
  tableDims,
  type CellRange,
} from './tables';

/**
 * Table actions that need the store: the cell selection, edits as undo steps,
 * keys, pasting and copying cells. The table math itself is in tables.ts.
 */

/** Cells picked inside a table (per person, never saved): anchor r0 / c0, other corner r1 / c1. */
export interface TableSel extends CellRange {
  id: string;
}

/**
 * The cell selection, and `seed`: a key typed on a selected cell that starts
 * typing in it (the cell editor puts it in place of the cell's text).
 */
export const useTableSel = create<{ sel: TableSel | null; seed: string | null }>(() => ({ sel: null, seed: null }));

export function setTableSel(sel: TableSel | null) {
  const cur = useTableSel.getState().sel;
  if (cur === sel) return;
  if (cur && sel && cur.id === sel.id && cur.r0 === sel.r0 && cur.c0 === sel.c0 && cur.r1 === sel.r1 && cur.c1 === sel.c1) return;
  useTableSel.setState({ sel });
}

/** One cell as a selection. */
export const oneCell = (id: string, r: number, c: number): TableSel => ({ id, r0: r, c0: c, r1: r, c1: c });

/** The cell selection, while its table is the only thing selected. */
export function activeTableSel(): { it: Item; sel: TableSel } | null {
  const sel = useTableSel.getState().sel;
  if (!sel) return null;
  const s = useBoard.getState();
  if (s.selected.length !== 1 || s.selected[0] !== sel.id) return null;
  const it = s.items[sel.id];
  return it?.type === 'table' ? { it, sel } : null;
}

// Selecting anything else forgets the cell selection.
useBoard.subscribe((s, prev) => {
  if (s.selected === prev.selected) return;
  const sel = useTableSel.getState().sel;
  if (sel && !(s.selected.length === 1 && s.selected[0] === sel.id)) useTableSel.setState({ sel: null, seed: null });
});

/**
 * Change a table: `fn` returns the patch (or null for no change). One undo step
 * unless `undoStep` is false (then it joins the change before it). Nothing
 * happens on a locked table or a view-only board.
 */
export function editTable(id: string, fn: (it: Item) => Partial<Item> | null, undoStep = true): boolean {
  const s = useBoard.getState();
  const it = s.items[id];
  if (!it || it.type !== 'table' || it.locked || s.readOnly) return false;
  const p = fn(it);
  if (!p) return false;
  if (undoStep) s.checkpoint();
  s.updateItems({ [id]: p });
  return true;
}

/**
 * The height each row needs for its text, measured on the board (world units).
 * Null when the table isn't on screen (only changes made there need it).
 */
export function measureRows(id: string): (number | undefined)[] | null {
  const el = document.querySelector(`[data-item-id="${CSS.escape(id)}"]`);
  if (!el) return null;
  const needs: (number | undefined)[] = [];
  el.querySelectorAll<HTMLElement>('[data-cell-text]').forEach((t) => {
    const r = Number(t.dataset.cellRow);
    const cell = t.parentElement;
    if (!cell || !Number.isFinite(r)) return;
    const cs = getComputedStyle(cell);
    const need = t.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 1;
    needs[r] = Math.max(needs[r] ?? 0, need);
  });
  return needs;
}

/** After the board has drawn a change: grow rows whose text no longer fits (part of that change's undo step). */
export function fitTableRows(id: string) {
  requestAnimationFrame(() => {
    const needs = measureRows(id);
    if (needs) editTable(id, (it) => growRows(it, needs), false);
  });
}

/** Save one cell's text (by key, so it lands in the right cell even if rows moved meanwhile). One undo step. */
export function saveCell(id: string, key: string, text: string) {
  const ok = editTable(id, (it) => {
    if (!it.rows?.includes(key.split(':')[0]) || !it.cols?.includes(key.split(':')[1])) return null;
    const cur = it.cells?.[key];
    if ((cur?.text ?? '') === text) return null;
    return setCells(it, { [key]: { ...cur, text } });
  });
  if (ok) fitTableRows(id);
}

/** Empty the text of these cells (their style stays). One undo step. */
export function clearCells(id: string, keys: string[]) {
  editTable(id, (it) => (keys.some((k) => it.cells?.[k]?.text) ? mapCells(it, keys, (c) => ({ ...c, text: undefined })) : null));
}

/** Restyle cells (the selected ones, or the whole table) as one undo step. */
export function styleCells(it: Item, sel: CellRange | null, fn: (c: TableCell) => TableCell) {
  editTable(it.id, (cur) => mapCells(cur, rangeKeys(cur, sel), fn));
}

/** Select a cell and start typing in it; `seed` replaces its text (a key typed on a selected cell). */
export function startCellEdit(id: string, r: number, c: number, seed?: string) {
  const s = useBoard.getState();
  if (s.readOnly || s.items[id]?.locked) return;
  if (s.selected.length !== 1 || s.selected[0] !== id) s.setSelected([id]);
  setTableSel(oneCell(id, r, c));
  useTableSel.setState({ seed: seed ?? null });
  s.startEditing(id);
}

/** The cell `steps` places after (or before) row r, column c in reading order, wrapping at row ends; null past either end. */
export function stepCell(it: Item, r: number, c: number, steps: 1 | -1): { r: number; c: number } | null {
  const { rows, cols } = tableDims(it);
  const i = r * cols + c + steps;
  if (i < 0 || i >= rows * cols) return null;
  return { r: Math.floor(i / cols), c: i % cols };
}

type Span = ReturnType<typeof spanOf>;

/** Row and column actions on the selected cells (toolbar menu and right-click menu). */
export const TABLE_ACTIONS: {
  label: string;
  run: (it: Item, sp: Span) => Partial<Item> | null;
  /** Where the cell selection goes afterwards. */
  follow?: (sel: TableSel) => TableSel;
  divider?: boolean;
}[] = [
  { label: 'Insert row above', run: (it, sp) => insertRow(it, sp.top), follow: (s) => ({ ...s, r0: s.r0 + 1, r1: s.r1 + 1 }) },
  { label: 'Insert row below', run: (it, sp) => insertRow(it, sp.bottom + 1) },
  { label: 'Insert column left', run: (it, sp) => insertCol(it, sp.left), follow: (s) => ({ ...s, c0: s.c0 + 1, c1: s.c1 + 1 }) },
  { label: 'Insert column right', run: (it, sp) => insertCol(it, sp.right + 1) },
  { label: 'Move row up', run: (it, sp) => moveRows(it, sp.top, sp.bottom, -1), follow: (s) => ({ ...s, r0: s.r0 - 1, r1: s.r1 - 1 }), divider: true },
  { label: 'Move row down', run: (it, sp) => moveRows(it, sp.top, sp.bottom, 1), follow: (s) => ({ ...s, r0: s.r0 + 1, r1: s.r1 + 1 }) },
  { label: 'Move column left', run: (it, sp) => moveCols(it, sp.left, sp.right, -1), follow: (s) => ({ ...s, c0: s.c0 - 1, c1: s.c1 - 1 }) },
  { label: 'Move column right', run: (it, sp) => moveCols(it, sp.left, sp.right, 1), follow: (s) => ({ ...s, c0: s.c0 + 1, c1: s.c1 + 1 }) },
  { label: 'Delete row', run: (it, sp) => deleteRows(it, sp.top, sp.bottom), divider: true },
  { label: 'Delete column', run: (it, sp) => deleteCols(it, sp.left, sp.right) },
];

/** Run a row / column action on the selected cells. Tells why when it can't (last row, edge of the table...). */
export function runTableAction(action: (typeof TABLE_ACTIONS)[number]) {
  const a = activeTableSel();
  if (!a) return;
  const ok = editTable(a.it.id, (it) => action.run(it, spanOf(it, a.sel)));
  if (!ok) {
    const why = action.label.startsWith('Delete')
      ? 'A table keeps at least one row and one column.'
      : action.label.startsWith('Insert')
        ? 'This table has as many rows or columns as it can hold.'
        : 'It is already at the edge of the table.';
    useBoard.getState().showNotice(why);
    return;
  }
  if (action.follow) setTableSel(action.follow(a.sel));
  fitTableRows(a.it.id);
}

/** Add a table made from copied spreadsheet cells, in the middle of the view (one undo step), and select it. */
export function addTableFromGrid(grid: string[][]) {
  const s = useBoard.getState();
  if (s.readOnly) return s.showNotice('This board is view only.');
  const c = screenToWorld({ x: s.viewport.w / 2, y: s.viewport.h / 2 }, s.camera);
  const t = newTable({ ...ITEM_DEFAULTS.table, id: uid(), x: 0, y: 0 }, 0, 0, grid);
  const item: Item = { ...t, x: c.x - t.w / 2, y: c.y - t.h / 2 };
  s.checkpoint();
  useBoard.setState((cur) => ({
    items: { ...cur.items, [item.id]: item },
    order: [...cur.order, item.id],
    selected: [item.id],
    tool: 'select',
    editingId: null,
  }));
  fitTableRows(item.id);
}

/**
 * Paste text into the selected cells: a block copied from a spreadsheet fills
 * cells from the anchor (adding rows / columns if needed); other text goes in
 * the anchor cell, one line per cell down. False when no cells are selected.
 */
export function pasteIntoTable(text: string): boolean {
  const a = activeTableSel();
  if (!a || !text) return false;
  const sp = spanOf(a.it, a.sel);
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  const grid = parseGrid(text) ?? lines.map((l) => [l]);
  if (editTable(a.it.id, (it) => fillFrom(it, sp.top, sp.left, grid))) {
    setTableSel({ id: a.it.id, r0: sp.top, c0: sp.left, r1: sp.top + grid.length - 1, c1: sp.left + (grid[0]?.length ?? 1) - 1 });
    fitTableRows(a.it.id);
  }
  return true;
}

/**
 * Keys on the selected cells of a table (like a spreadsheet): arrows move,
 * Shift+arrows extend, Tab goes to the next cell, Enter types, a letter starts
 * typing in place of the cell's text, Delete empties the cells, Esc lets go of
 * the cells (the table stays selected), Ctrl+C / X copy the cells' text, Ctrl+B
 * bolds them, Ctrl+A picks every cell. Returns true when it handled the key.
 */
export function tableKeyDown(e: KeyboardEvent): boolean {
  const s = useBoard.getState();
  const a = activeTableSel();
  const mod = e.ctrlKey || e.metaKey;
  if (!a) {
    // A selected table without picked cells: Enter types in its first cell.
    const only = s.selected.length === 1 ? s.items[s.selected[0]] : undefined;
    if (only?.type === 'table' && e.key === 'Enter' && !mod && !e.altKey && !s.readOnly && !only.locked) {
      e.preventDefault();
      startCellEdit(only.id, 0, 0);
      return true;
    }
    return false;
  }
  const { it, sel } = a;
  const editable = !s.readOnly && !it.locked;
  const { rows, cols } = tableDims(it);
  const keys = () => rangeKeys(it, sel);
  if (mod) {
    const k = e.key.toLowerCase();
    if (e.shiftKey || e.altKey) return false;
    if (k === 'c' || k === 'x') {
      e.preventDefault();
      void navigator.clipboard?.writeText(rangeText(it, sel)).catch(() => {});
      if (k === 'x' && editable) clearCells(it.id, keys());
      return true;
    }
    if (k === 'b' && editable) {
      e.preventDefault();
      const bold = !keys().every((key) => it.cells?.[key]?.bold);
      styleCells(it, sel, (c) => ({ ...c, bold: bold || undefined }));
      return true;
    }
    if (k === 'a') {
      e.preventDefault();
      setTableSel({ id: it.id, r0: 0, c0: 0, r1: rows - 1, c1: cols - 1 });
      return true;
    }
    return false;
  }
  if (e.altKey) return false;
  const clampR = (v: number) => Math.min(Math.max(v, 0), rows - 1);
  const clampC = (v: number) => Math.min(Math.max(v, 0), cols - 1);
  const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (arrows[e.key]) {
    e.preventDefault();
    const [dr, dc] = arrows[e.key];
    if (e.shiftKey) setTableSel({ ...sel, r1: clampR(sel.r1 + dr), c1: clampC(sel.c1 + dc) });
    else setTableSel(oneCell(it.id, clampR(sel.r0 + dr), clampC(sel.c0 + dc)));
    return true;
  }
  switch (e.key) {
    case 'Tab': {
      e.preventDefault();
      const next = stepCell(it, clampR(sel.r0), clampC(sel.c0), e.shiftKey ? -1 : 1);
      if (next) setTableSel(oneCell(it.id, next.r, next.c));
      return true;
    }
    case 'Enter':
    case 'F2':
      e.preventDefault();
      if (editable) startCellEdit(it.id, clampR(sel.r0), clampC(sel.c0));
      return true;
    case 'Delete':
    case 'Backspace':
      e.preventDefault();
      if (editable) clearCells(it.id, keys());
      return true;
    case 'Escape':
      setTableSel(null);
      return true;
  }
  // A letter, digit or sign starts typing in the anchor cell, replacing its text (Space still pans).
  if (editable && e.key.length === 1 && e.key !== ' ') {
    e.preventDefault();
    startCellEdit(it.id, clampR(sel.r0), clampC(sel.c0), e.key);
    return true;
  }
  return false;
}
