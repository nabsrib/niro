import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { collect, useBoard } from '../store';
import type { Box, Camera, Endpoint, Item, ItemType, Side, Vec } from '../types';
import { isCreationTool } from '../types';
import {
  HANDLES,
  MIN_ITEM_SIZE,
  boundsOf,
  clampZoom,
  containsPoint,
  intersects,
  normalizeRect,
  resizeBox,
  screenToWorld,
} from '../geometry';
import {
  bendFromPoint,
  bendsOf,
  connectorGeometry,
  endpointAt,
  endpointItem,
  fractionAlong,
  makeConnector,
  resolveConnector,
} from '../connectors';
import { ITEM_DEFAULTS, makeItem } from '../defaults';
import {
  FRAME_PRESETS,
  clipInsets,
  deckInsertion,
  deckSlides,
  framesHiddenFrom,
  isDeck,
  isFrame,
  isStack,
  renderOrder,
  stackInsertion,
  withFrameChildren,
} from '../frames';
import { useMyIdentity } from '../identity';
import { SNAP_DISTANCE, alignmentGuides, snapMove, snapPoint, snapValue } from '../snapping';
import type { BoardState } from '../store';
import { ItemView } from './ItemView';
import { commitActiveEdit } from '../editing';
import { importBoardFile } from '../boardActions';
import { addImageFiles } from '../images';
import { SHAPE_SIZES, SHAPE_START } from '../shapes';
import { collapsedHidden, withTreeChildren } from '../trees';
import { expandGroups, groupMembers, isWholeGroup } from '../arrange';
import { openContextMenu } from './ContextMenu';
import { useShared } from '../collab/sharedState';
import { COPY_DRAG_TYPE, castVote, isOthersPrivate, isVotable, removeVote, votingOpen } from '../workshop';
import { myIdentity } from '../identity';
import { startComment } from './Comments';
import { eraseStroke, makePathItem, simplify, smoothPath } from '../pen';
import { ConnectorLayer } from './ConnectorLayer';
import { cullRect, keepRendered, visibleItems } from '../culling';
import { scaleRuns } from '../richText';
import { SelectionOverlay } from './SelectionOverlay';
import { cellAt, resizeCol, resizeRow, spanOf, tableLayout } from '../tables';
import { activeTableSel, fitTableRows, oneCell, setTableSel, startCellEdit } from '../tableActions';
import { ICON_DRAG_TYPE, addIcon } from '../iconActions';
import { headHeight, isPinned, lineX, messagePatch } from '../sequence';
import { cancelPlacing, finishPlacing, usePlacing } from '../placing';
import { setPointerWorld } from '../pointer';
import { DeckControls } from './DeckControls';
import { RegionPicker } from './RegionPicker';

/** Screen pixels the pointer must travel before a press becomes a drag (3 for a mouse, 8 under a finger). */
let DRAG_THRESHOLD = 3;
/** How long a finger must rest in place to open the menu. */
const LONG_PRESS_MS = 550;

type FreeEnds = { from?: Vec; to?: Vec };

type Gesture =
  /** `menuFor`: a right press (button 2) released without dragging opens the menu for this item / connector (or the board). */
  | { kind: 'pan'; startScreen: Vec; startCam: Camera; button: number; menuFor: string | null }
  | {
      kind: 'move';
      startScreen: Vec;
      startWorld: Vec;
      origin: Record<string, Vec>;
      /** Free (unattached) connector ends that travel with the selection. */
      freeEnds: Record<string, FreeEnds>;
      moved: boolean;
      /** On a click without drag inside a multi-selection, narrow to this id. */
      /** Released without dragging: select just these (one item of a group, or one group of many). */
      collapseTo: string[] | null;
      /** Bounds of the moving items at the start (null if only connectors move). */
      bounds: Box | null;
      /** Items to snap against. */
      targets: Box[];
    }
  | { kind: 'marquee'; startWorld: Vec; base: string[] }
  | {
      kind: 'resize';
      startWorld: Vec;
      dir: Vec;
      bounds: Box;
      origin: Record<string, Item>;
      moved: boolean;
      targets: Box[];
    }
  | { kind: 'create'; startScreen: Vec; startWorld: Vec; id: string; type: ItemType; dragged: boolean }
  /** Drawing a new connector; it is only created once the pointer has moved. */
  | {
      kind: 'connect';
      startScreen: Vec;
      from: Endpoint;
      id: string | null;
      /** Started on a connect dot: a click without dragging adds a connected copy. */
      quick?: { itemId: string; side: Side };
      /** Started on a lifeline's line: a click without dragging selects that lifeline. */
      select?: string;
    }
  /** Dragging one end of an existing connector. */
  | { kind: 'reconnect'; id: string; end: 'from' | 'to'; moved: boolean }
  /** Dragging one bend point of a straight or curved connector (`index` in its bends). */
  | { kind: 'bend'; id: string; index: number; moved: boolean }
  /** Dragging the middle segment of an elbow connector sideways. */
  | { kind: 'channel'; id: string; axis: 'x' | 'y'; moved: boolean }
  /** Dragging a connector's label along its line. */
  | { kind: 'label'; id: string; startScreen: Vec; moved: boolean }
  /** Freehand pen stroke; points are in world coordinates. */
  | { kind: 'draw'; points: Vec[]; color: string; width: number; highlight: boolean }
  /** Eraser drag: cuts away the parts of pen strokes it passes over. `last` is in world coordinates. */
  | { kind: 'erase'; last: Vec; started: boolean }
  /** Picking cells of the selected table by dragging from cell (r0, c0). */
  | { kind: 'cells'; id: string; r0: number; c0: number }
  /** Dragging the border after a table's column or row `index`; `size` is its width / height at the start. */
  | { kind: 'tableBorder'; id: string; axis: 'col' | 'row'; index: number; startWorld: Vec; size: number; moved: boolean }
  /** Dragging a sequence message up or down its lifelines (`fromAt` / `toAt`: its heights at the start). */
  | { kind: 'message'; id: string; startWorld: Vec; fromAt: number; toAt: number | null; moved: boolean }
  /** Moving or resizing activation bar `index` of a lifeline. */
  | { kind: 'bar'; id: string; index: number; mode: 'move' | 'top' | 'bottom'; startWorld: Vec; orig: { y: number; h: number }; moved: boolean }
  /** Dragging a line's end label (`orig`: its offset at the start). */
  | { kind: 'endLabel'; id: string; key: 'start' | 'end'; startWorld: Vec; orig: Vec; moved: boolean };

/**
 * Sweep the eraser from its last point to `to`, cutting the covered parts out of
 * pen strokes (splitting them where needed). The first cut records one undo step
 * for the whole drag.
 */
function eraseTo(g: Extract<Gesture, { kind: 'erase' }>, to: Vec, s: BoardState) {
  const radius = s.eraser.size / 2 / s.camera.z;
  const tolerance = 0.4 / s.camera.z;
  const changes: Record<string, Item[]> = {};
  let changed = false;
  for (const id of s.order) {
    const it = s.items[id];
    const pieces = it && !it.locked && eraseStroke(it, g.last, to, radius, tolerance);
    if (pieces) {
      changes[id] = pieces;
      changed = true;
    }
  }
  g.last = to;
  if (!changed) return;
  if (!g.started) {
    g.started = true;
    s.checkpoint();
  }
  s.replaceItems(changes);
}

/** Circle cursor as big as the eraser (in screen pixels). */
function eraserCursor(size: number): string {
  const box = size + 4;
  const c = box / 2;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${box}' height='${box}'>` +
    `<circle cx='${c}' cy='${c}' r='${size / 2}' fill='white' fill-opacity='0.6' stroke='#1a1a1a' stroke-width='1.5'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${c} ${c}, crosshair`;
}

/** Two presses on the curve handle within this many ms reset the curve. */
const DOUBLE_PRESS_MS = 350;

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const attr = (target: Element, name: string) => target.closest(`[${name}]`)?.getAttribute(name) ?? null;
const shift = (b: Box, d: Vec): Box => ({ ...b, x: b.x + d.x, y: b.y + d.y });
const containsBox = (outer: Box, inner: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;

/** Items on screen (minus `exclude`) that moving/resizing items can snap to. */
function snapTargets(s: BoardState, exclude: Set<string>): Box[] {
  const { camera: c, viewport: v } = s;
  const margin = 200 / c.z;
  const view = {
    x: -c.x / c.z - margin,
    y: -c.y / c.z - margin,
    w: v.w / c.z + margin * 2,
    h: v.h / c.z + margin * 2,
  };
  return s.order
    .filter((id) => !exclude.has(id))
    .map((id) => s.items[id])
    .filter((it) => it && intersects(it, view));
}

export function Canvas() {
  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastBendPress = useRef<{ id: string; time: number } | null>(null);
  // Last press on a connector or its label, to spot a double press (opens the
  // label editor on release; pointer capture retargets the dblclick event).
  const lastConnectorPress = useRef<{ id: string; time: number } | null>(null);
  // Last press on an item, to spot a double press that opens its text editor.
  const lastItemPress = useRef<{ id: string; time: number } | null>(null);
  const editOnRelease = useRef<string | null>(null);
  // Touch: where each finger is (screen), the pinch in progress, and the long-press timer.
  const touches = useRef(new Map<number, Vec>());
  const pinch = useRef<{ d: number; c: Vec; cam: Camera } | null>(null);
  const longPress = useRef<number | undefined>(undefined);
  const swipe = useRef<Vec | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const shared = useShared(useShallow((s) => ({ bg: s.bg, grid: s.grid })));
  const [panning, setPanning] = useState(false);
  const [dropping, setDropping] = useState(false);
  // Live pen stroke (world points); a version counter re-renders the preview
  // without copying the growing point list on every move.
  const [strokeVersion, setStrokeVersion] = useState(0);
  const tool = useBoard((s) => s.tool);
  const erasing = useBoard((s) => s.tool === 'pen' && s.penMode === 'eraser');
  const eraserSize = useBoard((s) => s.eraser.size);
  const presenting = useBoard((s) => s.presenting !== null);
  const spaceHeld = useBoard((s) => s.spaceHeld);
  const camera = useBoard((s) => s.camera);
  const placingNow = usePlacing((p) => p.placing !== null);

  // Track viewport size (used by zoom buttons / zoom-to-fit).
  useEffect(() => {
    const el = ref.current!;
    const measure = () => useBoard.getState().setViewport(el.clientWidth, el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Wheel: pan by default, zoom with Ctrl/Cmd (trackpad pinch also sends ctrlKey).
  // Registered natively because React wheel listeners are passive.
  useEffect(() => {
    const el = ref.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = useBoard.getState();
      // Presenting: the camera belongs to the slides.
      if (s.presenting) return;
      const r = el.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.height : 1;
      let dx = e.deltaX * unit;
      let dy = e.deltaY * unit;
      if (e.ctrlKey || e.metaKey) {
        const d = Math.max(-10, Math.min(10, dy));
        s.zoomAt({ x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-d * 0.01));
      } else {
        if (e.shiftKey && dx === 0) {
          dx = dy;
          dy = 0;
        }
        s.panBy(-dx, -dy);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const local = (e: { clientX: number; clientY: number }): Vec => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const begin = (e: ReactPointerEvent, g: Gesture) => {
    try {
      ref.current!.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone (e.g. released mid-dispatch); still run the gesture.
    }
    gesture.current = g;
    if (g.kind !== 'pan') useBoard.getState().setInteracting(true);
  };

  /**
   * Open the right-click menu at screen point `at` for `target` (an item or
   * connector id, selected first; null = the board). Used by a right click and
   * by a long press on a touch screen.
   */
  const menuAt = (at: Vec, target: string | null) => {
    const s = useBoard.getState();
    if (target && !s.selected.includes(target)) {
      s.setSelected(s.items[target] ? groupMembers(s.items, s.order, target) : [target]);
    }
    // On a table: pick the cell under the pointer (unless it is among the picked ones), for the row / column entries.
    const table = target ? s.items[target] : undefined;
    if (table?.type === 'table' && useBoard.getState().selected.length === 1) {
      const cell = cellAt(table, screenToWorld(at, s.camera));
      const cur = activeTableSel();
      const sp = cur && spanOf(table, cur.sel);
      const inside = sp && cell && cell.r >= sp.top && cell.r <= sp.bottom && cell.c >= sp.left && cell.c <= sp.right;
      if (cell && !inside) setTableSel(oneCell(table.id, cell.r, cell.c));
    }
    if (!target) {
      // On the board: keep a selection only when clicking inside it.
      const box = boundsOf(s.selected.map((id) => s.items[id]).filter(Boolean));
      if (!box || !containsPoint(box, screenToWorld(at, s.camera))) s.setSelected([]);
    }
    openContextMenu(at, screenToWorld(at, s.camera));
  };

  /** What the menu would be for under `target`: an item, a connector, or a frame by its title (else the board). */
  const menuTarget = (target: Element): string | null => {
    const s = useBoard.getState();
    const id = attr(target, 'data-item-id') ?? attr(target, 'data-connector-id');
    if (id && isFrame(s.items[id]) && !target.closest('[data-frame-title]') && !s.selected.includes(id)) return null;
    return id;
  };

  /** Drop the gesture in progress without finishing it (a second finger landed, or a long press took over). */
  const abortGesture = (pointerId?: number) => {
    const g = gesture.current;
    window.clearTimeout(longPress.current);
    editOnRelease.current = null;
    if (!g) return;
    gesture.current = null;
    if (pointerId !== undefined && ref.current?.hasPointerCapture(pointerId)) ref.current.releasePointerCapture(pointerId);
    const s = useBoard.getState();
    // An item the first finger just started creating is taken back.
    if (g.kind === 'create' && !g.dragged) s.undo();
    s.setInteracting(false);
    s.setGuides([]);
    s.setConnectHint(null);
    s.setDeckDrop(null);
    s.setTreeDrop(null);
    s.setStackDrop(null);
    setMarquee(null);
    setPanning(false);
  };

  /**
   * Touch screens. Two fingers pinch to zoom and drag to pan (whatever one finger
   * had started is dropped); a finger held still for a moment opens the menu.
   * Returns true when the press was taken here.
   */
  const touchDown = (e: ReactPointerEvent<HTMLDivElement>, target: Element): boolean => {
    const at = local(e);
    touches.current.set(e.pointerId, at);
    // Drags need a little more travel under a finger than under a mouse.
    DRAG_THRESHOLD = 8;
    if (touches.current.size >= 2) {
      abortGesture();
      const [a, b] = [...touches.current.values()];
      pinch.current = { d: Math.max(dist(a, b), 1), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, cam: useBoard.getState().camera };
      return true;
    }
    // Long press: the menu for what is under the finger (select and hand tools only).
    const s = useBoard.getState();
    window.clearTimeout(longPress.current);
    if ((s.tool === 'select' || s.tool === 'hand') && !usePlacing.getState().placing && !s.presenting) {
      const pointerId = e.pointerId;
      longPress.current = window.setTimeout(() => {
        const now = touches.current.get(pointerId);
        const g = gesture.current;
        // Only if the finger stayed put and nothing is being dragged.
        if (!now || touches.current.size !== 1 || dist(now, at) > 8) return;
        if (g && 'moved' in g && g.moved) return;
        abortGesture(pointerId);
        navigator.vibrate?.(12);
        menuAt(at, menuTarget(target));
      }, LONG_PRESS_MS);
    }
    return false;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as Element;
    if (target.closest('[data-editor], [data-ui]')) return;
    const s = useBoard.getState();
    // Presenting: the board is view-only (a swipe left / right changes the slide).
    if (s.presenting) {
      if (e.pointerType === 'touch') swipe.current = local(e);
      return;
    }
    if (e.pointerType === 'touch') {
      if (touchDown(e, target)) return;
    } else DRAG_THRESHOLD = 3;
    if (s.editingId) {
      commitActiveEdit();
      (document.activeElement as HTMLElement | null)?.blur();
    }

    const screen = local(e);
    const world = screenToWorld(screen, s.camera);

    // Placing a template: a left click puts it here (right / middle drag still pans; a right click cancels).
    if (usePlacing.getState().placing && e.button === 0 && !s.spaceHeld) {
      e.preventDefault();
      finishPlacing(world);
      return;
    }

    // Pan: right or middle mouse drag (like Miro), hand tool, or space + drag.
    if (e.button === 1 || e.button === 2 || (e.button === 0 && (s.tool === 'hand' || s.spaceHeld))) {
      e.preventDefault();
      // What a right click (no drag) would open the menu for: an item, a connector, or a frame by its title.
      const menuFor = e.button === 2 ? menuTarget(target) : null;
      begin(e, { kind: 'pan', startScreen: screen, startCam: s.camera, button: e.button, menuFor });
      setPanning(true);
      return;
    }
    if (e.button !== 0) return;

    // Dot voting: a click on an item that can get votes puts a vote on it (Shift+click takes one
    // back) instead of selecting it; other items and the board work as usual.
    const voting = useShared.getState().voting;
    // Viewers vote too (their votes go through the server).
    if (votingOpen(voting) && s.tool === 'select') {
      const vid = attr(target, 'data-item-id');
      if (vid && isVotable(s.items[vid], voting)) {
        if (e.shiftKey || e.altKey) removeVote(vid);
        else castVote(vid);
        return;
      }
    }

    // Resize via a selection handle.
    const handle = attr(target, 'data-handle');
    if (handle && s.selected.length) {
      const sel = s.selected.map((id) => s.items[id]).filter(Boolean);
      if (sel.length) {
        begin(e, {
          kind: 'resize',
          startWorld: world,
          dir: HANDLES[handle],
          bounds: boundsOf(sel)!,
          origin: Object.fromEntries(sel.map((it) => [it.id, it])),
          moved: false,
          targets: snapTargets(s, new Set(sel.map((it) => it.id))),
        });
        return;
      }
    }

    // Drag a line's end label (double-press puts it back in its own spot).
    const endLabelOf = attr(target, 'data-end-label-of');
    const endKey = attr(target, 'data-end-label-key') === 'start' ? 'start' : 'end';
    const labelLine = endLabelOf ? s.connectors[endLabelOf] : undefined;
    if (labelLine) {
      const field = endKey === 'start' ? 'startLabelAt' : 'endLabelAt';
      const last = lastBendPress.current;
      const now = performance.now();
      if (last && last.id === `${labelLine.id}:${field}` && now - last.time < DOUBLE_PRESS_MS) {
        lastBendPress.current = null;
        s.styleConnectors([labelLine.id], endKey === 'start' ? { startLabelAt: undefined } : { endLabelAt: undefined });
        return;
      }
      lastBendPress.current = { id: `${labelLine.id}:${field}`, time: now };
      begin(e, { kind: 'endLabel', id: labelLine.id, key: endKey, startWorld: world, orig: labelLine[field] ?? { x: 0, y: 0 }, moved: false });
      return;
    }

    // Move or resize an activation bar of the selected lifeline.
    const barOf = attr(target, 'data-bar-of');
    const barLifeline = barOf ? s.items[barOf] : undefined;
    const barIndex = Number(attr(target, 'data-bar-index'));
    const bar = barLifeline?.bars?.[barIndex];
    if (barLifeline && bar) {
      const mode = attr(target, 'data-bar-mode');
      begin(e, { kind: 'bar', id: barLifeline.id, index: barIndex, mode: mode === 'top' || mode === 'bottom' ? mode : 'move', startWorld: world, orig: bar, moved: false });
      return;
    }

    // Drag a border between a table's columns or rows.
    const tableBorder = attr(target, 'data-table-border');
    const tableOf = attr(target, 'data-table-of');
    const borderTable = tableOf ? s.items[tableOf] : undefined;
    if (tableBorder && borderTable?.type === 'table') {
      const L = tableLayout(borderTable);
      const index = Number(attr(target, 'data-table-index'));
      const axis = tableBorder === 'row' ? 'row' : 'col';
      begin(e, { kind: 'tableBorder', id: borderTable.id, axis, index, startWorld: world, size: axis === 'row' ? L.rowH[index] : L.colW[index], moved: false });
      return;
    }

    // Drag out a connector from one of the side dots of the selected item.
    const side = attr(target, 'data-connect-side') as Side | null;
    const sourceId = attr(target, 'data-connect-item');
    if (side && sourceId) {
      begin(e, {
        kind: 'connect',
        startScreen: screen,
        from: { kind: 'item', itemId: sourceId, side },
        id: null,
        quick: { itemId: sourceId, side },
      });
      return;
    }

    // Drag an end of the selected connector to re-attach it.
    const end = attr(target, 'data-endpoint') as 'from' | 'to' | null;
    const endOf = attr(target, 'data-endpoint-of');
    if (end && endOf) {
      begin(e, { kind: 'reconnect', id: endOf, end, moved: false });
      return;
    }

    // Line bending. Double-presses are detected here because pointer capture
    // retargets the dblclick event.
    const now = performance.now();
    const doublePress = (key: string) => {
      const last = lastBendPress.current;
      const isDouble = !!last && last.id === key && now - last.time < DOUBLE_PRESS_MS;
      lastBendPress.current = isDouble ? null : { id: key, time: now };
      return isDouble;
    };

    // Drag a bend point to move it; double-press removes it.
    const bendOf = attr(target, 'data-bend-of');
    if (bendOf && s.connectors[bendOf]) {
      const index = Number(attr(target, 'data-bend-index'));
      if (doublePress(`${bendOf}:${index}`)) {
        const bends = bendsOf(s.connectors[bendOf]).filter((_, i) => i !== index);
        s.styleConnectors([bendOf], { bends: bends.length ? bends : null, bend: null });
        return;
      }
      begin(e, { kind: 'bend', id: bendOf, index, moved: false });
      return;
    }

    // Drag a dot between points to add a bend there (one undo step with the drag).
    const addOf = attr(target, 'data-bend-add-of');
    const c = addOf ? s.connectors[addOf] : undefined;
    const r = c && resolveConnector(c, s.items);
    const bend = r && bendFromPoint(r.a, r.b, world);
    if (addOf && c && bend) {
      const index = Number(attr(target, 'data-bend-insert'));
      const bends = bendsOf(c).slice();
      bends.splice(index, 0, bend);
      s.checkpoint();
      s.updateConnector(addOf, { bends, bend: null });
      begin(e, { kind: 'bend', id: addOf, index, moved: true });
      return;
    }

    // Drag an elbow line's middle segment sideways; double-press puts it back.
    const channelOf = attr(target, 'data-channel-of');
    if (channelOf) {
      if (doublePress(`${channelOf}:channel`)) {
        s.styleConnectors([channelOf], { channel: null });
        return;
      }
      const axis = attr(target, 'data-channel-axis') === 'y' ? 'y' : 'x';
      begin(e, { kind: 'channel', id: channelOf, axis, moved: false });
      return;
    }

    // Pen: start a freehand stroke. Width is in screen pixels, so strokes look
    // the same thickness whatever the zoom level was while drawing.
    // Eraser: cuts away the parts of pen and highlighter strokes it passes over.
    if (s.tool === 'pen' && s.penMode === 'eraser') {
      s.setSelected([]);
      const g: Extract<Gesture, { kind: 'erase' }> = { kind: 'erase', last: world, started: false };
      begin(e, g);
      eraseTo(g, world, s);
      return;
    }

    if (s.tool === 'pen') {
      s.setSelected([]);
      const highlight = s.penMode === 'highlighter';
      const { color, width } = highlight ? s.highlighter : s.pen;
      begin(e, { kind: 'draw', points: [world], color, width: width / s.camera.z, highlight });
      setStrokeVersion((v) => v + 1);
      return;
    }

    // Connector tool: start from the item under the pointer, or from empty canvas.
    if (s.tool === 'connector') {
      const from = endpointAt(world, s.items, s.order, s.camera.z);
      begin(e, { kind: 'connect', startScreen: screen, from, id: null });
      return;
    }

    // Comment tool: start a thread where you click.
    if (s.tool === 'comment') {
      startComment(world);
      s.setTool('select');
      return;
    }

    // Create a new item.
    if (isCreationTool(s.tool)) {
      // Frame tool, Slides preset: click creates a slide deck.
      if (s.tool === 'frame' && s.framePreset === 'slides') {
        s.createDeck(world);
        return;
      }
      const item = makeItem(s.tool, world.x, world.y);
      // Rectangle tool: the shape picked in the shapes flyout, at that shape's size.
      if (item.type === 'rect' && s.shapeKind !== 'rect') {
        const size = SHAPE_SIZES[s.shapeKind];
        item.shape = s.shapeKind;
        Object.assign(item, SHAPE_START[s.shapeKind]);
        if (size) Object.assign(item, { x: world.x - size.w / 2, y: world.y - size.h / 2, w: size.w, h: size.h });
      }
      // Lifeline tool: the head picked in More tools (box, actor, database).
      if (item.type === 'lifeline' && s.lifelineHead !== 'box') item.head = s.lifelineHead;
      if (item.type === 'frame') {
        const preset = FRAME_PRESETS.find((p) => p.id === s.framePreset) ?? FRAME_PRESETS[0];
        Object.assign(item, { x: world.x - preset.w / 2, y: world.y - preset.h / 2, w: preset.w, h: preset.h });
        item.text = `Frame ${s.order.filter((id) => isFrame(s.items[id])).length + 1}`;
      }
      s.addItem(item);
      s.setSelected([item.id]);
      begin(e, {
        kind: 'create',
        startScreen: screen,
        startWorld: world,
        id: item.id,
        type: item.type,
        dragged: false,
      });
      return;
    }

    // Connectors: a double press edits the label; dragging a label slides it along the line.
    const labelOf = attr(target, 'data-label-of');
    const connectorHit = labelOf ?? attr(target, 'data-connector-id');
    if (connectorHit && !e.shiftKey) {
      const last = lastConnectorPress.current;
      const now = performance.now();
      if (last && last.id === connectorHit && now - last.time < DOUBLE_PRESS_MS) {
        lastConnectorPress.current = null;
        editOnRelease.current = connectorHit;
        return;
      }
      lastConnectorPress.current = { id: connectorHit, time: now };
      if (labelOf) {
        s.setSelected([labelOf]);
        begin(e, { kind: 'label', id: labelOf, startScreen: screen, moved: false });
        return;
      }
      // A sequence message: dragging slides it up or down its lifelines (it stays level).
      const msg = s.connectors[connectorHit];
      if (msg?.seq && isPinned(msg.from) && !s.readOnly) {
        s.setSelected([msg.id]);
        begin(e, { kind: 'message', id: msg.id, startWorld: world, fromAt: msg.from.at, toAt: isPinned(msg.to) ? msg.to.at : null, moved: false });
        return;
      }
    }

    const itemHit = attr(target, 'data-item-id');
    const itemUnder = itemHit ? s.items[itemHit] : undefined;

    // Sequence diagrams: dragging from a lifeline's dashed line draws a message (a click selects the lifeline).
    if (itemUnder?.type === 'lifeline' && target.closest('[data-lifeline-line]') && !e.shiftKey && !s.readOnly) {
      begin(e, {
        kind: 'connect',
        startScreen: screen,
        from: { kind: 'item', itemId: itemUnder.id, side: null, at: world.y - itemUnder.y },
        id: null,
        select: itemUnder.id,
      });
      return;
    }

    // Tables: a double press on a cell types in it. Once the table is the only thing selected, a
    // press on a cell picks cells (drag for a block, Shift+click extends) instead of moving it;
    // the move grip at its corner moves it.
    if (itemUnder?.type === 'table' && !target.closest('[data-table-move]')) {
      const cell = cellAt(itemUnder, world);
      if (cell) {
        const last = lastItemPress.current;
        const now = performance.now();
        if (!e.shiftKey && last && last.id === itemUnder.id && now - last.time < DOUBLE_PRESS_MS) {
          lastItemPress.current = null;
          if (!itemUnder.locked && !s.readOnly) {
            s.setSelected([itemUnder.id]);
            setTableSel(oneCell(itemUnder.id, cell.r, cell.c));
            editOnRelease.current = itemUnder.id;
          }
          return;
        }
        lastItemPress.current = { id: itemUnder.id, time: now };
        if (s.selected.length === 1 && s.selected[0] === itemUnder.id) {
          const cur = activeTableSel()?.sel;
          const anchor = e.shiftKey && cur ? { r: cur.r0, c: cur.c0 } : cell;
          setTableSel({ id: itemUnder.id, r0: anchor.r, c0: anchor.c, r1: cell.r, c1: cell.c });
          begin(e, { kind: 'cells', id: itemUnder.id, r0: anchor.r, c0: anchor.c });
          return;
        }
      }
    }

    // Double press on a sticky, shape or text (or a frame's title) edits its text. Detected here
    // because pointer capture can retarget the dblclick event; the editor opens on release.
    if (
      itemHit &&
      itemUnder &&
      !e.shiftKey &&
      itemUnder.type !== 'path' &&
      itemUnder.type !== 'table' &&
      (!isFrame(itemUnder) || target.closest('[data-frame-title]'))
    ) {
      const last = lastItemPress.current;
      const now = performance.now();
      if (last && last.id === itemHit && now - last.time < DOUBLE_PRESS_MS) {
        lastItemPress.current = null;
        editOnRelease.current = itemHit;
        return;
      }
      lastItemPress.current = { id: itemHit, time: now };
    }

    // Select / move items and connectors (a selected table moves by its grip).
    let hitId = attr(target, 'data-table-move') ?? attr(target, 'data-item-id') ?? attr(target, 'data-connector-id');
    // A frame is grabbed by its title. Its body behaves like canvas (so you can
    // marquee inside it), unless the frame is already selected.
    if (
      hitId &&
      isFrame(s.items[hitId]) &&
      !target.closest('[data-frame-title]') &&
      !s.selected.includes(hitId)
    ) {
      hitId = null;
    }
    const selItems = s.selected.map((id) => s.items[id]).filter(Boolean);
    const selBounds = s.selected.length > 1 ? boundsOf(selItems) : null;
    const inSelection = !!selBounds && containsPoint(selBounds, world) && !e.shiftKey;

    if (hitId || inSelection) {
      let selected = s.selected;
      let collapseTo: string[] | null = null;
      if (hitId) {
        // A grouped item brings its whole group; clicking again (no drag) picks just that item.
        const members = s.items[hitId] ? groupMembers(s.items, s.order, hitId) : [hitId];
        const already = selected.includes(hitId);
        if (e.shiftKey) {
          selected = already
            ? selected.filter((id) => !members.includes(id))
            : [...selected, ...members.filter((m) => !selected.includes(m))];
          s.setSelected(selected);
          if (already) return;
        } else if (!already) {
          selected = members;
          s.setSelected(selected);
        } else if (selected.length > 1) {
          collapseTo = members.length > 1 && !isWholeGroup(selected, s.items, s.order) ? members : [hitId];
        }
      }
      // Locked items stay put (they can still be selected); a locked frame doesn't carry its contents.
      const movable = selected.filter((id) => !s.items[id]?.locked);
      if (!movable.length) return;
      // Frames carry their contents, including loose connector ends inside them.
      // Mind map nodes carry their branch.
      const moving = [...new Set(withTreeChildren(withFrameChildren(movable, s.items, s.order), s.items))].filter(
        (id) => !s.items[id]?.locked,
      );
      const frames = movable.map((id) => s.items[id]).filter(isFrame);
      const origin: Record<string, Vec> = {};
      const freeEnds: Record<string, FreeEnds> = {};
      const inFrame = (p: Vec) => frames.some((f) => containsPoint(f, p));
      for (const id of moving) {
        const it = s.items[id];
        if (it) origin[id] = { x: it.x, y: it.y };
      }
      for (const c of Object.values(s.connectors)) {
        const picked = movable.includes(c.id);
        const from = c.from.kind === 'point' && (picked || inFrame(c.from)) ? { x: c.from.x, y: c.from.y } : undefined;
        const to = c.to.kind === 'point' && (picked || inFrame(c.to)) ? { x: c.to.x, y: c.to.y } : undefined;
        if (from || to) freeEnds[c.id] = { from, to };
      }
      const movingItems = moving.map((id) => s.items[id]).filter(Boolean);
      begin(e, {
        kind: 'move',
        startScreen: screen,
        startWorld: world,
        origin,
        freeEnds,
        moved: false,
        collapseTo,
        // Snap the selection itself; children of a frame just ride along.
        bounds: boundsOf(movable.map((id) => s.items[id]).filter(Boolean)),
        targets: movingItems.length ? snapTargets(s, new Set(moving)) : [],
      });
      return;
    }

    // Empty canvas under a finger: drag to pan (a tap deselects), like every touch whiteboard.
    if (e.pointerType === 'touch') {
      s.setSelected([]);
      begin(e, { kind: 'pan', startScreen: screen, startCam: s.camera, button: 0, menuFor: null });
      setPanning(true);
      return;
    }

    // Empty canvas: marquee selection.
    const base = e.shiftKey ? s.selected : [];
    if (!e.shiftKey) s.setSelected([]);
    begin(e, { kind: 'marquee', startWorld: world, base });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = useBoard.getState();
    const screen = local(e);
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, screen);
      // Two fingers: zoom by how far apart they are, pan by where their middle is.
      const p = pinch.current;
      if (p && touches.current.size >= 2) {
        const [a, b] = [...touches.current.values()];
        const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const z = clampZoom((p.cam.z * Math.max(dist(a, b), 1)) / p.d);
        // The board point that was under the fingers' middle stays under it.
        const wx = (p.c.x - p.cam.x) / p.cam.z;
        const wy = (p.c.y - p.cam.y) / p.cam.z;
        s.setCamera({ z, x: c.x - wx * z, y: c.y - wy * z });
        return;
      }
    }
    const g = gesture.current;
    const world = screenToWorld(screen, s.camera);
    // Remembered for paste (copies land at the pointer) and the template preview.
    setPointerWorld(world);
    if (usePlacing.getState().placing) usePlacing.setState({ at: screen });

    if (!g) {
      // Hover feedback for the connector tool: highlight the item we'd attach to.
      if (s.tool === 'connector') {
        const ep = endpointAt(world, s.items, s.order, s.camera.z);
        s.setConnectHint(ep.kind === 'item' ? { itemId: ep.itemId, side: ep.side } : null);
      }
      return;
    }

    switch (g.kind) {
      case 'pan': {
        s.setCamera({
          ...g.startCam,
          x: g.startCam.x + screen.x - g.startScreen.x,
          y: g.startCam.y + screen.y - g.startScreen.y,
        });
        break;
      }
      case 'move': {
        if (!g.moved) {
          if (dist(screen, g.startScreen) < DRAG_THRESHOLD) return;
          g.moved = true;
          s.checkpoint();
        }
        let dx = world.x - g.startWorld.x;
        let dy = world.y - g.startWorld.y;
        // Snap to aligned edges/centers or equal spacing; hold Alt to move freely.
        if (g.bounds && g.targets.length && !e.altKey) {
          const snap = snapMove(shift(g.bounds, { x: dx, y: dy }), g.targets, SNAP_DISTANCE / s.camera.z);
          dx += snap.offset.x;
          dy += snap.offset.y;
          s.setGuides(snap.guides, snap.gaps);
        } else {
          s.setGuides([]);
        }
        const patches: Record<string, Partial<Item>> = {};
        for (const id in g.origin) patches[id] = { x: g.origin[id].x + dx, y: g.origin[id].y + dy };
        s.updateItems(patches);

        // Dragging one frame over a slide deck: show where it would join the row.
        const dragged = s.selected.length === 1 ? s.items[s.selected[0]] : undefined;
        // Dragging a card over a kanban column (stacked frame): show where it will land.
        if (dragged && dragged.type !== 'frame' && !dragged.tree) {
          const st = useBoard.getState();
          const moving = new Set(Object.keys(g.origin));
          const column = st.order
            .map((id) => st.items[id])
            .filter((f) => isStack(f) && !moving.has(f.id) && containsPoint(f, world))
            .sort((a, b) => a.w * a.h - b.w * b.h)[0];
          s.setStackDrop(column ? stackInsertion(column, st.items, st.order, moving, world.y) : null);
        }
        // Dragging a mind map node over another node: dropping moves the branch under it.
        if (dragged?.tree?.parent) {
          const st = useBoard.getState();
          const moving = new Set(Object.keys(g.origin));
          let target: string | null = null;
          for (let i = st.order.length - 1; i >= 0; i--) {
            const it = st.items[st.order[i]];
            if (it?.tree && !moving.has(it.id) && containsPoint(it, world) && !collapsedHidden(st.items).has(it.id)) {
              target = it.id;
              break;
            }
          }
          s.setTreeDrop(target && target !== dragged.tree.parent ? target : null);
        }
        if (isFrame(dragged) && !isDeck(dragged)) {
          const st = useBoard.getState();
          const moving = new Set(Object.keys(g.origin));
          const rest = st.order.filter((id) => !moving.has(id));
          const deck = rest
            .map((id) => st.items[id])
            .filter((d) => isDeck(d) && containsPoint(d, world))
            .sort((a, b) => a.w * a.h - b.w * b.h)[0];
          if (deck) {
            const { index, line } = deckInsertion(deck, deckSlides(deck, st.items, rest), world.x);
            s.setDeckDrop({ deckId: deck.id, index, line });
          } else {
            s.setDeckDrop(null);
          }
        }
        for (const id in g.freeEnds) {
          const { from, to } = g.freeEnds[id];
          const patch: { from?: Endpoint; to?: Endpoint } = {};
          if (from) patch.from = { kind: 'point', x: from.x + dx, y: from.y + dy };
          if (to) patch.to = { kind: 'point', x: to.x + dx, y: to.y + dy };
          if (patch.from || patch.to) s.updateConnector(id, patch);
        }
        break;
      }
      case 'resize': {
        if (!g.moved) {
          g.moved = true;
          s.checkpoint();
        }
        const origins = Object.values(g.origin);
        const corner = g.dir.x !== 0 && g.dir.y !== 0;
        const lock =
          e.shiftKey ||
          origins.length > 1 ||
          origins.some((o) => o.type === 'sticky' || o.type === 'image' || o.type === 'emoji' || o.type === 'icon') ||
          (corner && origins.some((o) => o.type === 'text'));
        const b = g.bounds;
        const delta = { x: world.x - g.startWorld.x, y: world.y - g.startWorld.y };
        const snapping = g.targets.length > 0 && !e.altKey;
        if (snapping) {
          // Snap the edge(s) being dragged to nearby edges/centers.
          const th = SNAP_DISTANCE / s.camera.z;
          if (g.dir.x) {
            const edge = (g.dir.x < 0 ? b.x : b.x + b.w) + delta.x;
            delta.x += snapValue(edge, g.targets, 'x', th) - edge;
          }
          if (g.dir.y) {
            const edge = (g.dir.y < 0 ? b.y : b.y + b.h) + delta.y;
            delta.y += snapValue(edge, g.targets, 'y', th) - edge;
          }
        }
        const nb = resizeBox(b, g.dir, delta, lock);
        // Only show guides for what actually lines up after aspect locking.
        s.setGuides(snapping ? alignmentGuides(nb, g.targets) : []);
        const sx = nb.w / b.w;
        const sy = nb.h / b.h;
        const patches: Record<string, Partial<Item>> = {};
        for (const o of origins) {
          // Text grows and shrinks with the item: always when the shape is kept, and for
          // shapes dragged by a corner (by the smaller of the two scales). Side handles
          // only change the box.
          const k = lock ? sx : corner && (o.type === 'rect' || o.type === 'ellipse') ? Math.min(sx, sy) : 1;
          patches[o.id] = {
            x: nb.x + (o.x - b.x) * sx,
            y: nb.y + (o.y - b.y) * sy,
            w: o.w * sx,
            h: o.h * sy,
            fontSize: o.fontSize * k,
            // Sizes set on parts of the text scale with the item too.
            ...(k !== 1 && o.rich ? { rich: scaleRuns(o.rich, k) } : {}),
          };
        }
        s.updateItems(patches);
        break;
      }
      case 'marquee': {
        const rect = normalizeRect(g.startWorld, world);
        const me = myIdentity();
        setMarquee(rect);
        // Frames are big backdrops: only pick them when fully enclosed.
        const hits = s.order.filter((id) => {
          const it = s.items[id];
          // Comment pins are picked by clicking them, not by the marquee; folded mind map nodes and
          // other people's private items not at all.
          if (!it || it.type === 'comment' || collapsedHidden(s.items).has(id) || isOthersPrivate(it.privateBy, me)) return false;
          // Fragments (sequence diagrams) too: they surround what is inside them.
          return it.type === 'frame' || it.type === 'fragment' ? containsBox(rect, it) : intersects(it, rect);
        });
        for (const c of Object.values(s.connectors)) {
          const geo = connectorGeometry(c, s.items);
          if (geo?.samples.some((p) => containsPoint(rect, p))) hits.push(c.id);
        }
        // Touching one member of a group picks the whole group.
        const next = Array.from(new Set([...g.base, ...expandGroups(hits, s.items, s.order)]));
        if (next.length !== s.selected.length || next.some((id, i) => id !== s.selected[i])) {
          s.setSelected(next);
        }
        break;
      }
      case 'create': {
        if (!g.dragged) {
          if (dist(screen, g.startScreen) < DRAG_THRESHOLD) return;
          g.dragged = true;
        }
        let r = normalizeRect(g.startWorld, world);
        const patch: Partial<Item> = {};
        if (g.type === 'sticky') {
          const size = Math.max(r.w, r.h, MIN_ITEM_SIZE);
          r = {
            x: world.x < g.startWorld.x ? g.startWorld.x - size : g.startWorld.x,
            y: world.y < g.startWorld.y ? g.startWorld.y - size : g.startWorld.y,
            w: size,
            h: size,
          };
          patch.fontSize = (ITEM_DEFAULTS.sticky.fontSize * size) / ITEM_DEFAULTS.sticky.w;
        }
        s.updateItems({
          [g.id]: {
            ...patch,
            ...r,
            w: Math.max(r.w, MIN_ITEM_SIZE),
            h: Math.max(r.h, MIN_ITEM_SIZE),
          },
        });
        break;
      }
      case 'connect': {
        if (!g.id) {
          if (dist(screen, g.startScreen) < DRAG_THRESHOLD) return;
          const c = makeConnector(g.from, { kind: 'point', x: world.x, y: world.y });
          s.addConnector(c);
          s.setSelected([]);
          g.id = c.id;
        }
        let to = endpointAt(world, s.items, s.order, s.camera.z, endpointItem(g.from));
        // From a lifeline: onto another lifeline the message stays level; back onto its own line it becomes
        // a message to itself.
        const fromLife = g.from.kind === 'item' ? s.items[g.from.itemId] : undefined;
        if (fromLife?.type === 'lifeline' && isPinned(g.from)) {
          const fromY = fromLife.y + g.from.at;
          const target = to.kind === 'item' ? s.items[to.itemId] : undefined;
          if (target?.type === 'lifeline') to = { kind: 'item', itemId: target.id, side: null, at: fromY - target.y };
          else if (Math.abs(world.x - lineX(fromLife)) < 40 / s.camera.z && world.y - fromY > 10 / s.camera.z) {
            to = { kind: 'item', itemId: fromLife.id, side: null, at: world.y - fromLife.y };
          }
        }
        s.updateConnector(g.id, { to });
        s.setConnectHint(to.kind === 'item' ? { itemId: to.itemId, side: to.side } : null);
        break;
      }
      case 'erase':
        eraseTo(g, world, s);
        break;
      case 'cells': {
        const it = s.items[g.id];
        if (!it) return;
        // Past the table's edge, the last row / column is meant.
        const inside = { x: Math.min(Math.max(world.x, it.x), it.x + it.w - 0.01), y: Math.min(Math.max(world.y, it.y), it.y + it.h - 0.01) };
        const cell = cellAt(it, inside);
        if (cell) setTableSel({ id: g.id, r0: g.r0, c0: g.c0, r1: cell.r, c1: cell.c });
        break;
      }
      case 'message': {
        const c = s.connectors[g.id];
        if (!c || !isPinned(c.from)) return;
        const dy = world.y - g.startWorld.y;
        if (!g.moved) {
          if (Math.abs(dy) * s.camera.z < DRAG_THRESHOLD) return;
          g.moved = true;
          s.checkpoint();
        }
        s.updateConnector(g.id, {
          from: { ...c.from, at: g.fromAt + dy },
          ...(g.toAt !== null && isPinned(c.to) ? { to: { ...c.to, at: g.toAt + dy } } : {}),
        });
        break;
      }
      case 'bar': {
        const it = s.items[g.id];
        if (!it?.bars?.[g.index]) return;
        if (!g.moved) {
          g.moved = true;
          s.checkpoint();
        }
        const dy = world.y - g.startWorld.y;
        const top = headHeight(it) + 2;
        const min = 16;
        let { y, h } = g.orig;
        if (g.mode === 'move') y = Math.min(Math.max(y + dy, top), Math.max(it.h - h, top));
        else if (g.mode === 'top') {
          const ny = Math.min(Math.max(y + dy, top), y + h - min);
          h += y - ny;
          y = ny;
        } else h = Math.min(Math.max(h + dy, min), it.h - y);
        s.updateItems({ [g.id]: { bars: it.bars.map((b, i) => (i === g.index ? { y, h } : b)) } });
        break;
      }
      case 'endLabel': {
        if (!g.moved) {
          g.moved = true;
          s.checkpoint();
        }
        const at = { x: g.orig.x + world.x - g.startWorld.x, y: g.orig.y + world.y - g.startWorld.y };
        s.updateConnector(g.id, g.key === 'start' ? { startLabelAt: at } : { endLabelAt: at });
        break;
      }
      case 'tableBorder': {
        const it = s.items[g.id];
        if (!it) return;
        if (!g.moved) {
          g.moved = true;
          s.checkpoint();
        }
        const d = g.axis === 'col' ? world.x - g.startWorld.x : world.y - g.startWorld.y;
        s.updateItems({ [g.id]: g.axis === 'col' ? resizeCol(it, g.index, g.size + d) : resizeRow(it, g.index, g.size + d) });
        break;
      }
      case 'draw': {
        // Use coalesced events so fast strokes keep their detail.
        const native = e.nativeEvent;
        const events = native.getCoalescedEvents?.() ?? [];
        const r = ref.current!.getBoundingClientRect();
        const minGap = 1.5 / s.camera.z;
        let added = false;
        for (const ev of events.length ? events : [native]) {
          const p = screenToWorld({ x: ev.clientX - r.left, y: ev.clientY - r.top }, s.camera);
          const last = g.points[g.points.length - 1];
          if (Math.hypot(p.x - last.x, p.y - last.y) >= minGap) {
            g.points.push(p);
            added = true;
          }
        }
        if (added) setStrokeVersion((v) => v + 1);
        break;
      }
      case 'label': {
        const c = s.connectors[g.id];
        const geo = c && connectorGeometry(c, s.items);
        if (!geo) return;
        if (!g.moved) {
          if (dist(screen, g.startScreen) < DRAG_THRESHOLD) return;
          g.moved = true;
          s.checkpoint();
        }
        s.updateConnector(g.id, { labelAt: fractionAlong(geo.samples, world) });
        break;
      }
      case 'bend': {
        const c = s.connectors[g.id];
        const r = c && resolveConnector(c, s.items);
        if (!r) return;
        if (!g.moved) {
          g.moved = true;
          s.checkpoint();
        }
        // Snap to the neighbouring points and nearby shapes (Alt: no snapping).
        let at = world;
        const geo = connectorGeometry(c, s.items);
        if (geo && !e.altKey) {
          const near = 400 / s.camera.z;
          const boxes = s.order
            .map((id) => s.items[id])
            .filter((it) => it && it.type !== 'comment' && it.type !== 'path' && Math.abs(it.x + it.w / 2 - world.x) < near + it.w / 2 && Math.abs(it.y + it.h / 2 - world.y) < near + it.h / 2);
          const points = [geo.a, ...geo.bendPoints.filter((_, i) => i !== g.index), geo.b];
          const snapped = snapPoint(world, points, boxes, SNAP_DISTANCE / s.camera.z);
          at = snapped.p;
          s.setGuides(snapped.guides);
        } else s.setGuides([]);
        const bend = bendFromPoint(r.a, r.b, at);
        if (!bend) return;
        const bends = bendsOf(c).slice();
        bends[g.index] = bend;
        s.updateConnector(g.id, { bends, bend: null });
        break;
      }
      case 'channel': {
        const c = s.connectors[g.id];
        const geo = c && connectorGeometry(c, s.items);
        if (!geo?.channel) return;
        if (!g.moved) {
          g.moved = true;
          s.checkpoint();
        }
        const offset = (g.axis === 'x' ? world.x : world.y) - geo.channel.base;
        s.updateConnector(g.id, { channel: { axis: g.axis, offset } });
        break;
      }
      case 'reconnect': {
        const c = s.connectors[g.id];
        if (!c) return;
        if (!g.moved) {
          g.moved = true;
          s.checkpoint();
        }
        const other = g.end === 'from' ? c.to : c.from;
        const ep = endpointAt(world, s.items, s.order, s.camera.z, endpointItem(other));
        s.updateConnector(g.id, { [g.end]: ep });
        s.setConnectHint(ep.kind === 'item' ? { itemId: ep.itemId, side: ep.side } : null);
        break;
      }
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Presenting on a touch screen: swipe left for the next slide, right for the previous one.
    if (swipe.current) {
      const dx = local(e).x - swipe.current.x;
      swipe.current = null;
      const st = useBoard.getState();
      if (st.presenting && Math.abs(dx) > 50) st.goToSlide(st.presenting.index + (dx < 0 ? 1 : -1));
      return;
    }
    if (e.pointerType === 'touch') {
      window.clearTimeout(longPress.current);
      touches.current.delete(e.pointerId);
      // The end of a pinch: the finger still down doesn't start anything.
      if (pinch.current) {
        if (touches.current.size < 2) pinch.current = null;
        return;
      }
    }
    // Open the label editor only now: focusing it on press would lose focus
    // again to the browser's own handling of that press.
    const editId = editOnRelease.current;
    if (editId) {
      editOnRelease.current = null;
      useBoard.getState().startEditing(editId);
      return;
    }
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    if (ref.current?.hasPointerCapture(e.pointerId)) ref.current.releasePointerCapture(e.pointerId);
    const s = useBoard.getState();
    s.setInteracting(false);
    s.setGuides([]);
    // A frame dropped on a slide deck joins its row where the insertion line was.
    if (g.kind === 'move' && g.moved && s.deckDrop && s.selected.length === 1) {
      s.dropIntoDeck(s.selected[0], s.deckDrop.deckId, s.deckDrop.index, Object.keys(g.origin));
    }
    s.setDeckDrop(null);
    // A mind map node dropped on another node moves (with its branch) under it.
    if (g.kind === 'move' && g.moved && s.treeDrop && s.selected.length === 1) s.reparentNode(s.selected[0], s.treeDrop);
    s.setTreeDrop(null);
    s.setStackDrop(null);
    // A frame moved, resized or drawn into (or out of) a slide deck: re-lay out the decks.
    if (g.kind === 'move' || g.kind === 'resize' || g.kind === 'create') s.layoutDecks();

    switch (g.kind) {
      case 'pan': {
        setPanning(false);
        // Right click without dragging (dragging pans): the menu, for what was under the pointer.
        const at = local(e);
        // Placing a template: a right click (no drag) cancels it.
        if (g.button === 2 && dist(at, g.startScreen) < DRAG_THRESHOLD && usePlacing.getState().placing) {
          cancelPlacing();
          break;
        }
        if (g.button === 2 && dist(at, g.startScreen) < DRAG_THRESHOLD) menuAt(at, g.menuFor);
        break;
      }
      case 'move':
        if (!g.moved && g.collapseTo) s.setSelected(g.collapseTo);
        break;
      case 'marquee':
        setMarquee(null);
        break;
      case 'create': {
        const item = s.items[g.id];
        if (g.dragged && item && item.w < 20 && item.h < 20) {
          // Accidental tiny drag: fall back to the default (or preset) size.
          const d = makeItem(g.type, g.startWorld.x, g.startWorld.y);
          const preset =
            g.type === 'frame'
              ? FRAME_PRESETS.find((p) => p.id === s.framePreset)
              : g.type === 'rect' && item.shape
                ? SHAPE_SIZES[item.shape]
                : undefined;
          if (preset) Object.assign(d, { x: g.startWorld.x - preset.w / 2, y: g.startWorld.y - preset.h / 2, w: preset.w, h: preset.h });
          s.updateItems({ [g.id]: { x: d.x, y: d.y, w: d.w, h: d.h, fontSize: d.fontSize } });
        }
        s.setTool('select');
        s.setSelected([g.id]);
        if (g.type === 'sticky' || g.type === 'text' || g.type === 'task' || g.type === 'code' || g.type === 'lifeline') s.startEditing(g.id);
        // A new table: type in its first cell (a dragged-out table may need taller rows for its text size).
        if (g.type === 'table') {
          startCellEdit(g.id, 0, 0);
          if (g.dragged) fitTableRows(g.id);
        }
        break;
      }
      case 'tableBorder':
        // A narrower column may wrap its text onto more lines.
        if (g.moved && g.axis === 'col') fitTableRows(g.id);
        break;
      case 'resize': {
        const only = Object.keys(g.origin);
        if (g.moved && only.length === 1 && s.items[only[0]]?.type === 'table') fitTableRows(only[0]);
        break;
      }
      case 'connect':
        s.setConnectHint(null);
        if (g.id) {
          s.setTool('select');
          s.setSelected([g.id]);
          // Both ends on lifelines: it is a sequence message (straight, a call), part of drawing it.
          const made = useBoard.getState().connectors[g.id];
          if (made && isPinned(made.from) && isPinned(made.to) && s.items[made.from.itemId]?.type === 'lifeline' && s.items[made.to.itemId]?.type === 'lifeline') {
            s.updateConnector(g.id, messagePatch(made.seq ?? 'call'));
          }
        } else if (g.select) {
          s.setSelected([g.select]);
        } else if (g.quick) {
          // Clicked a connect dot without dragging: add a connected copy and
          // start typing into it, like Miro.
          const id = s.quickCreate(g.quick.itemId, g.quick.side);
          if (id) s.startEditing(id);
        }
        break;
      case 'reconnect':
        s.setConnectHint(null);
        break;
      case 'draw': {
        // Keep the pen active for the next stroke, like Miro.
        const points = simplify(g.points, 0.4 / s.camera.z);
        s.addItem(makePathItem(points, g.color, g.width, g.highlight));
        setStrokeVersion((v) => v + 1);
        break;
      }
    }
  };

  const onPointerLeave = () => {
    if (!gesture.current) useBoard.getState().setConnectHint(null);
    setPointerWorld(null);
    if (usePlacing.getState().at) usePlacing.setState({ at: null });
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as Element;
    if (target.closest('[data-editor], [data-ui]')) return;
    const s = useBoard.getState();
    if (s.presenting) return;
    const id = attr(target, 'data-item-id');
    if (!id || s.tool !== 'select') return;
    // On a frame, only the title is editable.
    if (isFrame(s.items[id]) && !target.closest('[data-frame-title]')) return;
    s.startEditing(id);
  };

  const boardBg = shared.bg;
  const grid = shared.grid ?? 'dots';
  // Dotted grid that scales with zoom; the step snaps by 5x to stay readable.
  let step = 20 * camera.z;
  while (step < 12) step *= 5;
  while (step > 120) step /= 5;

  const cursor = panning
    ? 'grabbing'
    : placingNow
      ? 'copy'
    : tool === 'hand' || spaceHeld
      ? 'grab'
      : isCreationTool(tool) || tool === 'connector' || tool === 'pen' || tool === 'comment'
        ? 'crosshair'
        : 'default';

  return (
    <div
      ref={ref}
      className={`viewport${dropping ? ' viewport--drop' : ''}${erasing ? ' viewport--eraser' : ''}${presenting ? ' viewport--presenting' : ''}`}
      style={{
        cursor,
        ...(erasing ? ({ '--eraser-cursor': eraserCursor(eraserSize) } as CSSProperties) : {}),
        backgroundSize: `${step}px ${step}px`,
        backgroundPosition: `${camera.x}px ${camera.y}px`,
        // The board's own look (niro menu → Board look), shared with everyone on it.
        ...(boardBg ? { backgroundColor: boardBg } : {}),
        ...(grid === 'none'
          ? { backgroundImage: 'none' }
          : grid === 'lines'
            ? {
                backgroundImage:
                  'linear-gradient(to right, var(--dot) 1px, transparent 1px), linear-gradient(to bottom, var(--dot) 1px, transparent 1px)',
              }
            : {}),
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerLeave}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => {
        // A card dragged out of the voting box (a copy of that item) or an icon from the icon panel.
        if (e.dataTransfer.types.includes(COPY_DRAG_TYPE) || e.dataTransfer.types.includes(ICON_DRAG_TYPE)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          return;
        }
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!dropping) setDropping(true);
      }}
      onDragLeave={(e) => {
        // Ignore moves between children; only clear when leaving the canvas.
        if (!ref.current?.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        setDropping(false);
        const iconId = e.dataTransfer.getData(ICON_DRAG_TYPE);
        if (iconId) {
          e.preventDefault();
          const s = useBoard.getState();
          addIcon(iconId, screenToWorld(local(e), s.camera));
          return;
        }
        const copyOf = e.dataTransfer.getData(COPY_DRAG_TYPE);
        if (copyOf) {
          e.preventDefault();
          const s = useBoard.getState();
          if (!s.items[copyOf] || s.readOnly) return;
          // A copy of the item (and what belongs to it) centred where it was dropped, one undo step.
          s.insertBoard(collect(s, [copyOf]), screenToWorld(local(e), s.camera));
          return;
        }
        const files = [...e.dataTransfer.files];
        if (!files.length) return;
        e.preventDefault();
        const s = useBoard.getState();
        const at = screenToWorld(local(e), s.camera);
        // Pictures become image items where they are dropped; a .json file adds a board.
        if (files.some((f) => f.type.startsWith('image/'))) void addImageFiles(files, at);
        else void importBoardFile(files[0], 'add', at);
      }}
    >
      <World />
      <div className="overlay">
        {!presenting && <SelectionOverlay />}
        {!presenting && <DeckControls />}
        {!presenting && <RegionPicker />}
        <PlacingGhost camera={camera} />
        {gesture.current?.kind === 'draw' && strokeVersion > 0 && (
          <svg className={`pen-preview${gesture.current.highlight ? ' pen-preview--highlight' : ''}`}>
            <path
              d={smoothPath(
                gesture.current.points.map((p) => ({
                  x: p.x * camera.z + camera.x,
                  y: p.y * camera.z + camera.y,
                })),
              )}
              stroke={gesture.current.color}
              strokeWidth={gesture.current.width * camera.z}
            />
          </svg>
        )}
        {marquee && (
          <div
            className="marquee"
            style={{
              left: marquee.x * camera.z + camera.x,
              top: marquee.y * camera.z + camera.y,
              width: marquee.w * camera.z,
              height: marquee.h * camera.z,
            }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * The template being placed: its faded picture centred on the pointer, at the
 * board's zoom, and a hint (click to place, Esc to cancel).
 */
function PlacingGhost({ camera }: { camera: Camera }) {
  const placing = usePlacing((p) => p.placing);
  const at = usePlacing((p) => p.at);
  if (!placing) return null;
  const { box } = placing;
  return (
    <>
      {at &&
        (placing.svg ? (
          <img
            className="placing-ghost"
            src={placing.svg}
            alt=""
            draggable={false}
            style={{ left: at.x + box.dx * camera.z, top: at.y + box.dy * camera.z, width: box.w * camera.z, height: box.h * camera.z }}
          />
        ) : (
          <div
            className="placing-ghost placing-ghost--box"
            style={{ left: at.x + box.dx * camera.z, top: at.y + box.dy * camera.z, width: box.w * camera.z, height: box.h * camera.z }}
          />
        ))}
      <div className="placing-hint" data-ui>
        Click to place <b>{placing.name}</b> · scroll to move around · <kbd>Esc</kbd> to cancel
      </div>
    </>
  );
}

/** World layer: items and connectors live here; the camera is one CSS transform. */
function World() {
  const camera = useBoard((s) => s.camera);
  // Frames first so they sit behind everything. Viewport culling: only items
  // near the screen are rendered (plus selected / edited ones anywhere). The
  // list is shallow-compared, so panning re-renders only when it changes.
  const order = useBoard(
    useShallow((s) => visibleItems(renderOrder(s.order, s.items), s.items, cullRect(s.camera, s.viewport), keepRendered(s.selected, s.editingId))),
  );
  // Frames with "clip contents": how much of each item inside to cut off.
  const clips = useBoard(useShallow((s) => clipInsets(s.items, s.order)));
  // Hidden frames: covered for everyone except the person who hid them.
  const me = useMyIdentity();
  const hidden = useBoard(useShallow((s) => framesHiddenFrom(s.items, s.order, me)));
  const mine = useBoard(
    useShallow((s) => s.order.filter((id) => s.items[id]?.type === 'frame' && s.items[id]?.hiddenBy === me)),
  );
  const items = useBoard((s) => s.items);
  const style = {
    transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.z})`,
    // Lets world-space UI (frame titles) stay a constant size on screen.
    '--z': camera.z,
  } as CSSProperties;
  return (
    <div className="world" style={style}>
      {order.map((id) => (
        <ItemView key={id} id={id} clip={clips[id]} />
      ))}
      <ConnectorLayer />
      {hidden.map((id) => {
        const f = items[id];
        return (
          f && (
            <div key={id} className="frame-cover" data-ui style={{ transform: `translate(${f.x}px, ${f.y}px)`, width: f.w, height: f.h }}>
              <span>{f.text || 'Frame'} is hidden</span>
            </div>
          )
        );
      })}
      {mine.map((id) => {
        const f = items[id];
        return (
          f && (
            <div key={id} className="frame-hidden-badge" style={{ transform: `translate(${f.x + f.w}px, ${f.y}px)` }}>
              Hidden from others
            </div>
          )
        );
      })}
    </div>
  );
}
