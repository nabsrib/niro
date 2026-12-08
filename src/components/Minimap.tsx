import { useEffect, useRef, useState } from 'react';
import { useBoard } from '../store';
import { boundsOf } from '../geometry';
import { collapsedHidden } from '../trees';
import type { Box } from '../types';
import { Icons } from './Icons';

const W = 200;
const H = 130;
const PAD = 8;
const KEY = 'niro:minimap';

const remembered = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Minimap (bottom-right, toggled by its button): the whole board in small,
 * with the part on screen marked; click or drag on it to move there. Drawn on
 * a canvas from store data (so off-screen items show too), redrawn at most once
 * a frame.
 */
export function Minimap() {
  const [open, setOpen] = useState(remembered);
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(KEY, o ? '0' : '1');
      } catch {
        // not remembered
      }
      return !o;
    });
  };
  return (
    <div className="minimap-wrap" data-ui>
      {open && <MapCanvas />}
      <button className={`icon-btn minimap-toggle${open ? ' icon-btn--active' : ''}`} title="Minimap" aria-label="Minimap" aria-pressed={open} onClick={toggle}>
        <Icons.minimap />
      </button>
    </div>
  );
}

function MapCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const items = useBoard((s) => s.items);
  const order = useBoard((s) => s.order);
  const camera = useBoard((s) => s.camera);
  const viewport = useBoard((s) => s.viewport);
  // The world box shown and its scale, kept for turning clicks back into board points.
  const map = useRef<{ box: Box; k: number } | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const c = ref.current;
      const ctx = c?.getContext('2d');
      if (!c || !ctx) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = W * dpr;
      c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const view: Box = { x: -camera.x / camera.z, y: -camera.y / camera.z, w: viewport.w / camera.z, h: viewport.h / camera.z };
      const hidden = collapsedHidden(items);
      const visible = order.map((id) => items[id]).filter((it) => it && it.type !== 'comment' && !hidden.has(it.id));
      const box = boundsOf([...visible, view]) ?? view;
      const k = Math.min((W - PAD * 2) / box.w, (H - PAD * 2) / box.h);
      const ox = PAD + (W - PAD * 2 - box.w * k) / 2;
      const oy = PAD + (H - PAD * 2 - box.h * k) / 2;
      map.current = { box: { x: box.x - ox / k, y: box.y - oy / k, w: W / k, h: H / k }, k };
      const sx = (x: number) => ox + (x - box.x) * k;
      const sy = (y: number) => oy + (y - box.y) * k;
      // Frames as outlines first, then everything else as small blocks in its color.
      for (const it of visible) {
        if (it.type !== 'frame') continue;
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.strokeStyle = '#c4c4cc';
        ctx.lineWidth = 1;
        ctx.fillRect(sx(it.x), sy(it.y), Math.max(it.w * k, 1), Math.max(it.h * k, 1));
        ctx.strokeRect(sx(it.x) + 0.5, sy(it.y) + 0.5, Math.max(it.w * k, 1), Math.max(it.h * k, 1));
      }
      for (const it of visible) {
        if (it.type === 'frame') continue;
        const fill = it.type === 'path' ? it.color : it.fill && it.fill !== 'transparent' && it.fill.toUpperCase() !== '#FFFFFF' ? it.fill : '#9a9aa6';
        ctx.fillStyle = fill;
        ctx.fillRect(sx(it.x), sy(it.y), Math.max(it.w * k, 1.5), Math.max(it.h * k, 1.5));
      }
      // What is on screen now.
      ctx.strokeStyle = '#4262ff';
      ctx.lineWidth = 1.5;
      ctx.fillStyle = 'rgba(66,98,255,0.08)';
      ctx.fillRect(sx(view.x), sy(view.y), view.w * k, view.h * k);
      ctx.strokeRect(sx(view.x), sy(view.y), view.w * k, view.h * k);
    });
    return () => cancelAnimationFrame(raf);
  }, [items, order, camera, viewport]);

  /** Centre the view on the board point under the pointer. */
  const goTo = (e: React.PointerEvent) => {
    const m = map.current;
    const c = ref.current;
    if (!m || !c) return;
    const r = c.getBoundingClientRect();
    const wx = m.box.x + (e.clientX - r.left) / m.k;
    const wy = m.box.y + (e.clientY - r.top) / m.k;
    const s = useBoard.getState();
    s.setCamera({ ...s.camera, x: s.viewport.w / 2 - wx * s.camera.z, y: s.viewport.h / 2 - wy * s.camera.z });
  };

  return (
    <canvas
      ref={ref}
      className="minimap"
      style={{ width: W, height: H }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        goTo(e);
      }}
      onPointerMove={(e) => {
        if (e.buttons & 1) goTo(e);
      }}
    />
  );
}
