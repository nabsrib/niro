import { create } from 'zustand';
import { useBoard } from './store';
import { boundsOf } from './geometry';
import { collectExport, contentToSvg } from './exportImage';
import { measureText } from './exportActions';
import type { BoardContent } from './boardFile';
import type { Endpoint, Vec } from './types';

/**
 * Placing a template (like Miro): after picking one, a faded preview follows the
 * pointer at the board's zoom; a click puts it there (one undo step, selected),
 * Esc or a right-click cancels. Scrolling and zooming still work meanwhile.
 */

export interface Placing {
  content: BoardContent;
  name: string;
  /** The preview picture (SVG data URL), or null if it couldn't be drawn. */
  svg: string | null;
  /** Where the picture sits relative to the point the template is centred on (world units). */
  box: { dx: number; dy: number; w: number; h: number };
}

/** The template being placed, and the pointer's screen position over the board (for the preview). */
export const usePlacing = create<{ placing: Placing | null; at: Vec | null }>(() => ({ placing: null, at: null }));

/** Start placing `content` (a template); the preview shows once the pointer is over the board. */
export function startPlacing(content: BoardContent, name: string) {
  const items = Object.fromEntries(content.items.map((it) => [it.id, it]));
  const order = content.items.map((it) => it.id);
  const conns = Object.fromEntries(content.connectors.map((c) => [c.id, c]));
  // The same centre `insertBoard` uses: the items plus free connector ends.
  const free = content.connectors
    .flatMap((c) => [c.from, c.to])
    .filter((e): e is Extract<Endpoint, { kind: 'point' }> => e.kind === 'point')
    .map((e) => ({ x: e.x, y: e.y, w: 0, h: 0 }));
  const ib = boundsOf([...content.items, ...free]) ?? { x: 0, y: 0, w: 0, h: 0 };
  const ex = collectExport({ kind: 'board' }, items, order, conns, []);
  let svg: string | null = null;
  let box = { dx: -ib.w / 2, dy: -ib.h / 2, w: ib.w, h: ib.h };
  if (ex) {
    const pic = contentToSvg(ex, items, { textMode: 'lines', measure: measureText, background: null, pxPerUnit: 1 });
    svg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pic)}`;
    box = { dx: ex.bounds.x - (ib.x + ib.w / 2), dy: ex.bounds.y - (ib.y + ib.h / 2), w: ex.bounds.w, h: ex.bounds.h };
  }
  useBoard.getState().setTool('select');
  usePlacing.setState({ placing: { content, name, svg, box } });
}

export const cancelPlacing = () => usePlacing.setState({ placing: null, at: null });

/** Put the template being placed on the board, centred on world point `at`. */
export function finishPlacing(at: Vec) {
  const p = usePlacing.getState().placing;
  if (!p) return;
  cancelPlacing();
  const s = useBoard.getState();
  if (s.readOnly) return;
  s.insertBoard(p.content, at);
  s.showNotice(`Added "${p.name}". Drag it to adjust; Ctrl+Z to undo.`);
}
