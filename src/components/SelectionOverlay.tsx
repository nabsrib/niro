import { useEffect, useState } from 'react';
import { useBoard } from '../store';
import { HANDLES, boundsOf, worldToScreen } from '../geometry';
import { Icons } from './Icons';
import { SIDES, connectorGeometry, endLabels, sidePoint } from '../connectors';
import { barWidth, lineX } from '../sequence';
import { OPPOSITE, canQuickCreate, quickCreateBox } from '../quickCreate';
import type { Box, Camera, Item, Side, Vec } from '../types';
import { ContextToolbar } from './ContextToolbar';
import { hasText } from '../textStyle';
import { TableOverlay } from './TableView';

const toScreen = (b: Box, c: Camera) => ({
  left: b.x * c.z + c.x,
  top: b.y * c.z + c.y,
  width: b.w * c.z,
  height: b.h * c.z,
});

/** Screen-space distance of the "drag to connect" dots from an item's sides. */
const DOT_OFFSET = 18;
const SIDE_OFFSET: Record<Side, { x: number; y: number }> = {
  top: { x: 0, y: -DOT_OFFSET },
  right: { x: DOT_OFFSET, y: 0 },
  bottom: { x: 0, y: DOT_OFFSET },
  left: { x: -DOT_OFFSET, y: 0 },
};

/**
 * Screen-space chrome for the current selection: outline, resize handles,
 * connect dots, connector end handles, attach hints and the context toolbar.
 */
export function SelectionOverlay() {
  const selected = useBoard((s) => s.selected);
  const items = useBoard((s) => s.items);
  const connectors = useBoard((s) => s.connectors);
  const order = useBoard((s) => s.order);
  const camera = useBoard((s) => s.camera);
  const readOnly = useBoard((s) => s.readOnly);
  const editingId = useBoard((s) => s.editingId);
  const interacting = useBoard((s) => s.interacting);
  const hint = useBoard((s) => s.connectHint);
  const guides = useBoard((s) => s.guides);
  const gaps = useBoard((s) => s.gaps);

  const selItems = selected.map((id) => items[id]).filter(Boolean);
  const selConnectors = selected.map((id) => connectors[id]).filter(Boolean);
  const geos = selConnectors.map((c) => connectorGeometry(c, items)).filter((g) => !!g);
  const itemBounds = boundsOf(selItems);
  const allBounds = boundsOf([...selItems, ...geos.map((g) => g.bounds)]);
  const hintItem = hint ? items[hint.itemId] : undefined;
  const anyLocked = selItems.some((it) => it.locked);

  // Frames (containers) and pen strokes get no "drag to connect" dots.
  const single =
    selItems.length === 1 &&
    selConnectors.length === 0 &&
    selItems[0].type !== 'frame' &&
    selItems[0].type !== 'path' &&
    selItems[0].type !== 'fragment'
      ? selItems[0]
      : null;
  const singleConn = selConnectors.length === 1 && selItems.length === 0 ? selConnectors[0] : null;
  const singleGeo = singleConn ? geos[0] : null;
  const idle = !interacting && !editingId;
  const editingText = !!editingId && selected.length === 1 && selected[0] === editingId && hasText(items[editingId]);

  // Which connect dot the pointer is over, for the quick-create preview.
  const [hoverSide, setHoverSide] = useState<Side | null>(null);
  const singleId = single?.id;
  useEffect(() => setHoverSide(null), [singleId, interacting, editingId]);
  const ghostSide = single && idle && canQuickCreate(single) ? hoverSide : null;

  return (
    <>
      {hintItem && (
        <div className="attach-target" style={toScreen(hintItem, camera)}>
          {SIDES.map((side) => {
            const p = worldToScreen(sidePoint(hintItem, side), camera);
            const box = toScreen(hintItem, camera);
            return (
              <div
                key={side}
                className={`attach-dot${hint?.side === side ? ' attach-dot--active' : ''}`}
                style={{ left: p.x - box.left, top: p.y - box.top }}
              />
            );
          })}
        </div>
      )}

      {selItems.length + selConnectors.length > 1 &&
        selItems.map((it) => <div key={it.id} className="sel-item" style={toScreen(it, camera)} />)}

      {itemBounds && (
        <div className={`sel-box${anyLocked ? ' sel-box--locked' : ''}`} style={toScreen(itemBounds, camera)}>
          {/* Locked items can't be resized: no handles, a lock badge instead. */}
          {!editingId &&
            !anyLocked &&
            Object.keys(HANDLES).map((h) => (
              <div key={h} data-handle={h} className={`handle handle--${h}`} />
            ))}
          {anyLocked && (
            <span className="sel-lock" title="Locked: unlock it from its toolbar (Ctrl+Shift+L) to move or edit it">
              <Icons.lock />
            </span>
          )}
        </div>
      )}

      {/* A selected table has its row / column grips there instead (lines still attach with the connector tool). */}
      {single &&
        idle &&
        single.type !== 'table' &&
        // A lifeline only gets left / right dots: click one to add the next participant.
        SIDES.filter((side) => single.type !== 'lifeline' || side === 'left' || side === 'right').map((side) => {
          const p = worldToScreen(sidePoint(single, side), camera);
          return (
            <div
              key={side}
              className="connect-dot"
              title={
                canQuickCreate(single)
                  ? 'Click to add a connected copy · drag to draw a connector'
                  : 'Drag to draw a connector'
              }
              data-connect-side={side}
              data-connect-item={single.id}
              style={{ left: p.x + SIDE_OFFSET[side].x, top: p.y + SIDE_OFFSET[side].y }}
              onPointerEnter={() => setHoverSide(side)}
              onPointerLeave={() => setHoverSide((cur) => (cur === side ? null : cur))}
            />
          );
        })}

      {/* A selected table: column / row grips, borders to drag, + buttons and its move grip. */}
      {single?.type === 'table' && idle && !readOnly && !single.locked && <TableOverlay item={single} camera={camera} />}

      {/* A selected lifeline: its activation bars can be moved, resized (top / bottom edge) and removed. */}
      {single?.type === 'lifeline' && idle && !readOnly && !single.locked &&
        (single.bars ?? []).map((b, i) => {
          const bw = barWidth(single) * camera.z;
          const left = lineX(single) * camera.z + camera.x - bw / 2;
          const top = (single.y + b.y) * camera.z + camera.y;
          return (
            <div
              key={`bar${i}`}
              className="bar-handle"
              data-bar-of={single.id}
              data-bar-index={i}
              data-bar-mode="move"
              title="Drag to move this activation bar"
              style={{ left: left - 2, top, width: bw + 4, height: b.h * camera.z }}
            >
              <div className="bar-handle__edge bar-handle__edge--top" data-bar-of={single.id} data-bar-index={i} data-bar-mode="top" />
              <div className="bar-handle__edge bar-handle__edge--bottom" data-bar-of={single.id} data-bar-index={i} data-bar-mode="bottom" />
              <button
                className="bar-handle__remove"
                data-ui
                title="Remove this activation bar"
                aria-label="Remove this activation bar"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => useBoard.getState().restyleItems([single.id], (it) => ({ bars: (it.bars ?? []).filter((_, j) => j !== i) }))}
              >
                ×
              </button>
            </div>
          );
        })}

      {/* A selected line's end labels: drag to place them; double-click puts one back. */}
      {singleConn && singleGeo && idle && !readOnly &&
        endLabels(singleGeo, singleConn).map((l) => {
          const p = worldToScreen(l.p, camera);
          const w = Math.max(l.text.length * l.size * 0.62 + l.size * 0.6, l.size * 1.2) * camera.z;
          const h = l.size * 1.4 * camera.z;
          return (
            <div
              key={l.key}
              className="end-label-handle"
              data-end-label-of={singleConn.id}
              data-end-label-key={l.key}
              title="Drag to move this label · double-click to put it back"
              style={{ left: p.x - w / 2, top: p.y - h / 2, width: w, height: h }}
            />
          );
        })}

      {single && ghostSide && (
        <QuickCreateGhost
          src={single}
          side={ghostSide}
          box={quickCreateBox(single, ghostSide, items, order)}
          camera={camera}
        />
      )}

      {singleConn && singleGeo && !editingId &&
        (['from', 'to'] as const).map((end) => {
          const p = worldToScreen(end === 'from' ? singleGeo.a : singleGeo.b, camera);
          const attached = singleConn[end].kind === 'item';
          return (
            <div
              key={end}
              className={`end-handle${attached ? ' end-handle--attached' : ''}`}
              data-endpoint={end}
              data-endpoint-of={singleConn.id}
              style={{ left: p.x, top: p.y }}
            />
          );
        })}

      {/* Line bending (like Miro): drag a dot between points to add a bend, drag a
          bend point to move it, double-click it to remove it. */}
      {singleConn && singleGeo && singleConn.style !== 'elbow' && !editingId && (
        <>
          {singleGeo.addPoints.map(({ index, p }) => {
            const s = worldToScreen(p, camera);
            return (
              <div
                key={`add-${index}`}
                className="bend-add"
                data-bend-add-of={singleConn.id}
                data-bend-insert={index}
                title="Drag to bend the line here"
                style={{ left: s.x, top: s.y }}
              />
            );
          })}
          {singleGeo.bendPoints.map((p, i) => {
            const s = worldToScreen(p, camera);
            return (
              <div
                key={`bend-${i}`}
                className="bend-handle bend-handle--set"
                data-bend-of={singleConn.id}
                data-bend-index={i}
                title="Drag to move this bend · double-click to remove it"
                style={{ left: s.x, top: s.y }}
              />
            );
          })}
        </>
      )}
      {/* Elbow lines: drag the middle segment sideways; double-click puts it back. */}
      {singleConn && singleGeo?.channel && !editingId && (() => {
        const ch = singleGeo.channel;
        const s = worldToScreen(ch.p, camera);
        return (
          <div
            className={`channel-handle channel-handle--${ch.axis}${singleConn.channel ? ' channel-handle--set' : ''}`}
            data-channel-of={singleConn.id}
            data-channel-axis={ch.axis}
            title="Drag to move this segment · double-click to reset"
            style={{ left: s.x, top: s.y }}
          />
        );
      })()}

      {guides.map((g, i) =>
        g.axis === 'x' ? (
          <div
            key={i}
            className="guide"
            style={{
              left: g.at * camera.z + camera.x,
              top: g.from * camera.z + camera.y,
              width: 1,
              height: (g.to - g.from) * camera.z,
            }}
          />
        ) : (
          <div
            key={i}
            className="guide"
            style={{
              left: g.from * camera.z + camera.x,
              top: g.at * camera.z + camera.y,
              width: (g.to - g.from) * camera.z,
              height: 1,
            }}
          />
        ),
      )}

      {/* Equal-spacing markers: a line with end ticks across each equal gap, and its size. */}
      {gaps.map((g, i) => {
        const a = worldToScreen(g.axis === 'x' ? { x: g.from, y: g.at } : { x: g.at, y: g.from }, camera);
        const len = (g.to - g.from) * camera.z;
        return (
          <div
            key={`gap${i}`}
            className={`gap gap--${g.axis}`}
            style={
              g.axis === 'x'
                ? { left: a.x, top: a.y, width: len }
                : { left: a.x, top: a.y, height: len }
            }
          >
            <span className="gap__label">{Math.round(g.to - g.from)}</span>
          </div>
        );
      })}

      {/* View only: no styling toolbar (nothing can change). */}
      {allBounds && idle && !readOnly && <ContextToolbar box={toScreen(allBounds, camera)} ids={selected} />}
      {/* While typing in a sticky, shape or text: the text options stay available. */}
      {allBounds && !interacting && editingText && (
        <ContextToolbar box={toScreen(allBounds, camera)} ids={selected} editing />
      )}
    </>
  );
}

/** Dimmed preview of the copy (and arrow) a click on a connect dot would create. */
function QuickCreateGhost({ src, side, box, camera }: { src: Item; side: Side; box: Box; camera: Camera }) {
  const from = worldToScreen(sidePoint(src, side), camera);
  const to = worldToScreen(sidePoint(box, OPPOSITE[side]), camera);
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const u: Vec = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
  const head = 10;
  const base = { x: to.x - u.x * head, y: to.y - u.y * head };
  const n = { x: -u.y * head * 0.5, y: u.x * head * 0.5 };
  const shape = src.type === 'ellipse' ? ' quick-ghost--ellipse' : '';
  return (
    <>
      <div
        className={`quick-ghost${shape}`}
        style={{ ...toScreen(box, camera), background: src.fill }}
      />
      <svg className="quick-ghost__arrow">
        <line x1={from.x} y1={from.y} x2={base.x} y2={base.y} />
        <path d={`M ${to.x} ${to.y} L ${base.x + n.x} ${base.y + n.y} L ${base.x - n.x} ${base.y - n.y} Z`} />
      </svg>
    </>
  );
}
