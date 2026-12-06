import type { Item, TableCell, Vec } from './types';

/**
 * Tables (`type: 'table'`): a grid of cells you type in. Pure: every change is
 * worked out here as a patch for the item; the store, the board and export
 * only apply or draw it.
 *
 * - `rows` / `cols` are short ids; a cell lives under `<row id>:<col id>` in
 *   `cells`, so inserting a row while someone types in a cell never moves the
 *   text to another row. Empty cells are left out.
 * - `rowH` / `colW` are each row's height and column's width. They are scaled to
 *   the item's box when drawn (`tableLayout`), so resizing the whole table like
 *   any item just works; every change here writes them back at their drawn size.
 * - `text` always holds the whole table as tab-separated lines (search, copy to
 *   another app, files), kept in step by every patch made here.
 */

export const TABLE_MAX = { rows: 200, cols: 50 };
/** Grid lines and the outline. */
export const TABLE_LINE = '#C4C8D4';
/** Default header row color (the table's `fill`). */
export const TABLE_HEADER = '#E8ECF7';
/** Longest text in one cell. */
export const CELL_MAX = 5000;

/** Default sizes for a font size. */
export const defaultColW = (fontSize: number) => Math.round(fontSize * 8);
export const defaultRowH = (fontSize: number) => Math.round(fontSize * 2.5);
/** Smallest sizes a drag may give a column or a row. */
export const minColW = (fontSize: number) => fontSize * 2;
export const minRowH = (fontSize: number) => fontSize * 1.6;

/** A block of cells by index: the anchor (r0, c0, where typing goes) and the other corner. */
export interface CellRange {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export const cellKey = (row: string, col: string) => `${row}:${col}`;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Number of rows and columns. */
export const tableDims = (it: Item) => ({ rows: it.rows?.length ?? 0, cols: it.cols?.length ?? 0 });

/**
 * `n` sizes scaled to add up to `total`. Missing or broken values (a column
 * added by someone else at the same moment) take the average of the others.
 */
function scaled(sizes: number[] | undefined, n: number, total: number): number[] {
  if (n <= 0) return [];
  const got = (sizes ?? []).slice(0, n).map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  while (got.length < n) got.push(0);
  const known = got.filter((v) => v > 0);
  const fallback = known.length ? sum(known) / known.length : 1;
  const full = got.map((v) => v || fallback);
  const k = total / sum(full);
  return full.map((v) => v * k);
}

export interface TableLayout {
  colW: number[];
  rowH: number[];
  /** Column edges from the item's left (cols + 1 values) and row edges from its top. */
  xs: number[];
  ys: number[];
}

const edges = (sizes: number[]) => {
  const out = [0];
  for (const s of sizes) out.push(out[out.length - 1] + s);
  return out;
};

/** Where each column and row is drawn, in world units relative to the item. */
export function tableLayout(it: Item): TableLayout {
  const colW = scaled(it.colW, it.cols?.length ?? 0, it.w);
  const rowH = scaled(it.rowH, it.rows?.length ?? 0, it.h);
  return { colW, rowH, xs: edges(colW), ys: edges(rowH) };
}

/** The cell at world point `p`, or null outside the table. */
export function cellAt(it: Item, p: Vec): { r: number; c: number } | null {
  const lx = p.x - it.x;
  const ly = p.y - it.y;
  if (lx < 0 || ly < 0 || lx > it.w || ly > it.h) return null;
  const { xs, ys } = tableLayout(it);
  const find = (e: number[], v: number) => {
    for (let i = 0; i < e.length - 1; i++) if (v < e[i + 1]) return i;
    return e.length - 2;
  };
  const r = find(ys, ly);
  const c = find(xs, lx);
  return r >= 0 && c >= 0 ? { r, c } : null;
}

/** The cell at row `r`, column `c` (by index), or undefined if it is empty. */
export function cellOf(it: Item, r: number, c: number): TableCell | undefined {
  const row = it.rows?.[r];
  const col = it.cols?.[c];
  return row && col ? it.cells?.[cellKey(row, col)] : undefined;
}

/** The key of the cell at row `r`, column `c`, or null outside the table. */
export function keyAt(it: Item, r: number, c: number): string | null {
  const row = it.rows?.[r];
  const col = it.cols?.[c];
  return row && col ? cellKey(row, col) : null;
}

/** A range as top / left / bottom / right indices, kept inside the table. */
export function spanOf(it: Item, sel: CellRange) {
  const { rows, cols } = tableDims(it);
  const clampR = (v: number) => Math.min(Math.max(v, 0), Math.max(rows - 1, 0));
  const clampC = (v: number) => Math.min(Math.max(v, 0), Math.max(cols - 1, 0));
  return {
    top: clampR(Math.min(sel.r0, sel.r1)),
    bottom: clampR(Math.max(sel.r0, sel.r1)),
    left: clampC(Math.min(sel.c0, sel.c1)),
    right: clampC(Math.max(sel.c0, sel.c1)),
  };
}

/** Keys of every cell in a range (or of the whole table without one). */
export function rangeKeys(it: Item, sel: CellRange | null): string[] {
  const { rows, cols } = tableDims(it);
  const sp = sel ? spanOf(it, sel) : { top: 0, left: 0, bottom: rows - 1, right: cols - 1 };
  const out: string[] = [];
  for (let r = sp.top; r <= sp.bottom; r++) for (let c = sp.left; c <= sp.right; c++) out.push(keyAt(it, r, c)!);
  return out.filter(Boolean);
}

/** The table as tab-separated lines (tabs and line breaks inside a cell become spaces); empty table = ''. */
export function tableText(rows: string[] = [], cols: string[] = [], cells: Record<string, TableCell> = {}): string {
  let any = false;
  const lines = rows.map((r) =>
    cols
      .map((c) => {
        const t = cells[cellKey(r, c)]?.text ?? '';
        if (t) any = true;
        return t.replace(/[\t\r\n]+/g, ' ');
      })
      .join('\t'),
  );
  return any ? lines.join('\n') : '';
}

/** The text of a range as tab-separated lines, for copying cells to a spreadsheet. */
export function rangeText(it: Item, sel: CellRange): string {
  const sp = spanOf(it, sel);
  const lines: string[] = [];
  for (let r = sp.top; r <= sp.bottom; r++) {
    const row: string[] = [];
    for (let c = sp.left; c <= sp.right; c++) row.push((cellOf(it, r, c)?.text ?? '').replace(/[\t\r\n]+/g, ' '));
    lines.push(row.join('\t'));
  }
  return lines.join('\n');
}

/** A cell without empty parts, or null when nothing is left. */
function pruneCell(c: TableCell | null | undefined): TableCell | null {
  if (!c) return null;
  const o: TableCell = {};
  if (c.text) o.text = c.text.slice(0, CELL_MAX);
  if (c.bold) o.bold = true;
  if (c.align) o.align = c.align;
  if (c.fill) o.fill = c.fill;
  return Object.keys(o).length ? o : null;
}

type Shape = Partial<Pick<Item, 'rows' | 'cols' | 'rowH' | 'colW' | 'cells' | 'w' | 'h'>>;

/** A patch with `text` kept in step with the (possibly new) rows, columns and cells. */
function patchOf(it: Item, next: Shape): Partial<Item> {
  return { ...next, text: tableText(next.rows ?? it.rows, next.cols ?? it.cols, next.cells ?? it.cells) };
}

/** Change cells by key: a cell's new contents, or null to empty it. Unchanged cells keep their objects. */
export function setCells(it: Item, changes: Record<string, TableCell | null>): Partial<Item> {
  const cells = { ...(it.cells ?? {}) };
  for (const k in changes) {
    const v = pruneCell(changes[k]);
    if (v) cells[k] = v;
    else delete cells[k];
  }
  return patchOf(it, { cells });
}

/** Restyle cells (all of them without a range): `fn` gets each cell (or {}) and returns its new contents. */
export function mapCells(it: Item, keys: string[], fn: (c: TableCell) => TableCell): Partial<Item> {
  const changes: Record<string, TableCell | null> = {};
  for (const k of keys) changes[k] = fn(it.cells?.[k] ?? {});
  return setCells(it, changes);
}

/** A short id not in `taken`. */
function freshId(taken: string[]): string {
  for (;;) {
    const id = Math.random().toString(36).slice(2, 8);
    if (id.length === 6 && !taken.includes(id)) return id;
  }
}

/** Cells without the ones in `rowIds` / `colIds`. */
function dropCells(cells: Record<string, TableCell> = {}, rowIds: string[], colIds: string[]) {
  const out: Record<string, TableCell> = {};
  for (const k in cells) {
    const [r, c] = k.split(':');
    if (!rowIds.includes(r) && !colIds.includes(c)) out[k] = cells[k];
  }
  return out;
}

/** Insert an empty row before row `at` (at = rows: at the end). The table grows taller; its top stays. */
export function insertRow(it: Item, at: number): Partial<Item> | null {
  const rows = it.rows ?? [];
  if (rows.length >= TABLE_MAX.rows) return null;
  const { colW, rowH } = tableLayout(it);
  // As tall as a body row next to it (not the header).
  const near = rowH[Math.min(Math.max(at, it.header ? 1 : 0), rowH.length - 1)] ?? defaultRowH(it.fontSize);
  const h = Math.max(Math.min(near, defaultRowH(it.fontSize) * 3), minRowH(it.fontSize));
  const i = Math.min(Math.max(at, 0), rows.length);
  const nextRows = [...rows];
  nextRows.splice(i, 0, freshId(rows));
  const nextH = [...rowH];
  nextH.splice(i, 0, h);
  return patchOf(it, { rows: nextRows, rowH: nextH, colW, h: it.h + h });
}

/** Insert an empty column before column `at` (at = cols: at the end). The table grows wider; its left side stays. */
export function insertCol(it: Item, at: number): Partial<Item> | null {
  const cols = it.cols ?? [];
  if (cols.length >= TABLE_MAX.cols) return null;
  const { colW, rowH } = tableLayout(it);
  const near = colW[Math.min(Math.max(at - 1, 0), colW.length - 1)] ?? defaultColW(it.fontSize);
  const w = Math.max(near, minColW(it.fontSize));
  const i = Math.min(Math.max(at, 0), cols.length);
  const nextCols = [...cols];
  nextCols.splice(i, 0, freshId(cols));
  const nextW = [...colW];
  nextW.splice(i, 0, w);
  return patchOf(it, { cols: nextCols, colW: nextW, rowH, w: it.w + w });
}

/** Delete rows `from`..`to` (inclusive). A table keeps at least one row (null if it would lose them all). */
export function deleteRows(it: Item, from: number, to: number): Partial<Item> | null {
  const rows = it.rows ?? [];
  const a = Math.max(Math.min(from, to), 0);
  const b = Math.min(Math.max(from, to), rows.length - 1);
  if (b < a || b - a + 1 >= rows.length) return null;
  const { colW, rowH } = tableLayout(it);
  const gone = rows.slice(a, b + 1);
  const lost = sum(rowH.slice(a, b + 1));
  return patchOf(it, {
    rows: rows.filter((_, i) => i < a || i > b),
    rowH: rowH.filter((_, i) => i < a || i > b),
    colW,
    cells: dropCells(it.cells, gone, []),
    h: it.h - lost,
  });
}

/** Delete columns `from`..`to` (inclusive). A table keeps at least one column. */
export function deleteCols(it: Item, from: number, to: number): Partial<Item> | null {
  const cols = it.cols ?? [];
  const a = Math.max(Math.min(from, to), 0);
  const b = Math.min(Math.max(from, to), cols.length - 1);
  if (b < a || b - a + 1 >= cols.length) return null;
  const { colW, rowH } = tableLayout(it);
  const gone = cols.slice(a, b + 1);
  const lost = sum(colW.slice(a, b + 1));
  return patchOf(it, {
    cols: cols.filter((_, i) => i < a || i > b),
    colW: colW.filter((_, i) => i < a || i > b),
    rowH,
    cells: dropCells(it.cells, [], gone),
    w: it.w - lost,
  });
}

/** Move rows `from`..`to` one place up (dir -1) or down (dir 1), with their heights. */
export function moveRows(it: Item, from: number, to: number, dir: -1 | 1): Partial<Item> | null {
  const rows = it.rows ?? [];
  const a = Math.min(from, to);
  const b = Math.max(from, to);
  if ((dir < 0 && a <= 0) || (dir > 0 && b >= rows.length - 1)) return null;
  const { colW, rowH } = tableLayout(it);
  const move = <T,>(list: T[]) => {
    const out = [...list];
    const block = out.splice(a, b - a + 1);
    out.splice(a + dir, 0, ...block);
    return out;
  };
  return patchOf(it, { rows: move(rows), rowH: move(rowH), colW });
}

/** Move columns `from`..`to` one place left (dir -1) or right (dir 1), with their widths. */
export function moveCols(it: Item, from: number, to: number, dir: -1 | 1): Partial<Item> | null {
  const cols = it.cols ?? [];
  const a = Math.min(from, to);
  const b = Math.max(from, to);
  if ((dir < 0 && a <= 0) || (dir > 0 && b >= cols.length - 1)) return null;
  const { colW, rowH } = tableLayout(it);
  const move = <T,>(list: T[]) => {
    const out = [...list];
    const block = out.splice(a, b - a + 1);
    out.splice(a + dir, 0, ...block);
    return out;
  };
  return patchOf(it, { cols: move(cols), colW: move(colW), rowH });
}

/** Column `i` at `width` (at least `minColW`); the table's width follows, its left side stays. */
export function resizeCol(it: Item, i: number, width: number): Partial<Item> {
  const { colW, rowH } = tableLayout(it);
  colW[i] = Math.max(width, minColW(it.fontSize));
  return { colW, rowH, w: sum(colW) };
}

/** Row `i` at `height` (at least `minRowH`); the table's height follows, its top stays. */
export function resizeRow(it: Item, i: number, height: number): Partial<Item> {
  const { colW, rowH } = tableLayout(it);
  rowH[i] = Math.max(height, minRowH(it.fontSize));
  return { colW, rowH, h: sum(rowH) };
}

/** Rows grown to at least the heights in `needs` (measured text); null when every row is tall enough. */
export function growRows(it: Item, needs: (number | undefined)[]): Partial<Item> | null {
  const { colW, rowH } = tableLayout(it);
  let changed = false;
  needs.forEach((need, i) => {
    if (need !== undefined && i < rowH.length && need > rowH[i] + 0.5) {
      rowH[i] = Math.ceil(need);
      changed = true;
    }
  });
  return changed ? { colW, rowH, h: sum(rowH) } : null;
}

/**
 * Rows of cells from text copied in a spreadsheet (Excel, Google Sheets,
 * Numbers): tab-separated lines, cells in quotes when they hold tabs, line
 * breaks or quotes. Null unless it has at least two columns somewhere.
 */
export function parseGrid(text: string): string[][] | null {
  if (!text.includes('\t')) return null;
  const t = text.replace(/\r\n?/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (quoted) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') quoted = true;
    else if (ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((c) => !c.trim())) rows.pop();
  if (!rows.length) return null;
  const width = Math.min(Math.max(...rows.map((r) => r.length)), TABLE_MAX.cols);
  if (width < 2) return null;
  return rows.slice(0, TABLE_MAX.rows).map((r) => Array.from({ length: width }, (_, j) => (r[j] ?? '').trim().slice(0, CELL_MAX)));
}

/** A rough column width for some text (before the board can measure it). */
function guessWidth(texts: string[], fontSize: number): number {
  const longest = Math.max(0, ...texts.map((t) => Math.max(...t.split('\n').map((l) => l.length))));
  return Math.round(Math.min(Math.max(longest * fontSize * 0.56 + fontSize * 1.4, fontSize * 5), fontSize * 18));
}

/**
 * A new table item (without position) with `rows` × `cols` empty cells, or
 * filled from `grid` (columns sized to their text).
 */
export function newTable(base: Item, rows: number, cols: number, grid?: string[][]): Item {
  const nr = grid ? grid.length : Math.min(Math.max(rows, 1), TABLE_MAX.rows);
  const nc = grid ? grid[0].length : Math.min(Math.max(cols, 1), TABLE_MAX.cols);
  const rowIds: string[] = [];
  const colIds: string[] = [];
  for (let i = 0; i < nr; i++) rowIds.push(freshId(rowIds));
  for (let i = 0; i < nc; i++) colIds.push(freshId(colIds));
  const fs = base.fontSize;
  const colW = colIds.map((_, c) => (grid ? guessWidth(grid.map((r) => r[c]), fs) : defaultColW(fs)));
  const rowH = rowIds.map(() => defaultRowH(fs));
  const cells: Record<string, TableCell> = {};
  grid?.forEach((r, ri) =>
    r.forEach((t, ci) => {
      if (t) cells[cellKey(rowIds[ri], colIds[ci])] = { text: t };
    }),
  );
  return {
    ...base,
    rows: rowIds,
    cols: colIds,
    colW,
    rowH,
    cells,
    header: true,
    w: sum(colW),
    h: sum(rowH),
    text: tableText(rowIds, colIds, cells),
  };
}

/**
 * Fill cells from `grid` starting at row `r`, column `c` (pasting a block from a
 * spreadsheet into a table): rows and columns are added when it doesn't fit;
 * cells keep their style.
 */
export function fillFrom(it: Item, r: number, c: number, grid: string[][]): Partial<Item> {
  let cur: Item = it;
  const apply = (p: Partial<Item> | null) => {
    if (p) cur = { ...cur, ...p };
    return !!p;
  };
  while ((cur.rows?.length ?? 0) < r + grid.length && apply(insertRow(cur, cur.rows?.length ?? 0)));
  const width = grid[0]?.length ?? 0;
  while ((cur.cols?.length ?? 0) < c + width && apply(insertCol(cur, cur.cols?.length ?? 0)));
  const changes: Record<string, TableCell | null> = {};
  grid.forEach((row, ri) =>
    row.forEach((t, ci) => {
      const k = keyAt(cur, r + ri, c + ci);
      if (k) changes[k] = { ...(cur.cells?.[k] ?? {}), text: t };
    }),
  );
  apply(setCells(cur, changes));
  return { rows: cur.rows, cols: cur.cols, rowH: cur.rowH, colW: cur.colW, cells: cur.cells, w: cur.w, h: cur.h, text: cur.text };
}

// ---------- files ----------

const ID = /^[A-Za-z0-9_-]{1,24}$/;
const COLOR = /^#[0-9a-f]{3,8}$/i;
type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A table's own fields from a file, checked (null if it has no usable rows and columns). */
export function sanitizeTable(raw: Raw): Partial<Item> | null {
  const ids = (v: unknown, max: number) =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ID.test(x)))].slice(0, max) : [];
  const rows = ids(raw.rows, TABLE_MAX.rows);
  const cols = ids(raw.cols, TABLE_MAX.cols);
  if (!rows.length || !cols.length) return null;
  // Broken sizes become 0: `tableLayout` gives them the average of the others.
  const sizes = (v: unknown, n: number) =>
    Array.isArray(v) ? v.slice(0, n).map((x) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.min(x, 1e6) : 0)) : [];
  const cells: Record<string, TableCell> = {};
  const rawCells = isObj(raw.cells) ? raw.cells : {};
  for (const r of rows) {
    for (const c of cols) {
      const v = rawCells[cellKey(r, c)];
      if (!isObj(v)) continue;
      const cell = pruneCell({
        ...(typeof v.text === 'string' ? { text: v.text } : {}),
        ...(v.bold === true ? { bold: true } : {}),
        ...(v.align === 'left' || v.align === 'center' || v.align === 'right' ? { align: v.align } : {}),
        ...(typeof v.fill === 'string' && COLOR.test(v.fill) ? { fill: v.fill } : {}),
      });
      if (cell) cells[cellKey(r, c)] = cell;
    }
  }
  return {
    rows,
    cols,
    rowH: sizes(raw.rowH, rows.length),
    colW: sizes(raw.colW, cols.length),
    cells,
    ...(raw.header === true ? { header: true } : {}),
    text: tableText(rows, cols, cells),
  };
}
