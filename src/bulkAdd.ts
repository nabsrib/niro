import { useBoard } from './store';
import { ITEM_DEFAULTS } from './defaults';
import { uid } from './geometry';
import type { Item, Vec } from './types';

/**
 * Bulk-add sticky notes: a list of lines (pasted text, or typed in the "Add
 * sticky notes from a list" dialog) becomes one sticky per line, in a neat
 * grid, as one undo step. Bullets and numbering at the start of a line are
 * dropped ("- idea", "1. idea", "• idea").
 */

/** The lines of a list, cleaned up (empty lines and bullets removed), at most 200. */
export function listLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .slice(0, 200);
}

/** Whether pasted text looks like a list worth turning into stickies (two or more lines). */
export const isList = (text: string) => listLines(text).length >= 2;

/** One sticky note per line, in a grid centred on `at` (default: the middle of the view), selected. */
export function addStickiesFromText(text: string, at?: Vec, fill = ITEM_DEFAULTS.sticky.fill): number {
  const s = useBoard.getState();
  if (s.readOnly) {
    s.showNotice('This board is view only.');
    return 0;
  }
  const lines = listLines(text);
  if (!lines.length) return 0;
  const size = 200;
  const gap = 24;
  const cols = Math.min(lines.length, Math.ceil(Math.sqrt(lines.length * 1.6)));
  const items: Item[] = lines.map((line, i) => ({
    ...ITEM_DEFAULTS.sticky,
    id: uid(),
    x: (i % cols) * (size + gap),
    y: Math.floor(i / cols) * (size + gap),
    w: size,
    h: size,
    fill,
    text: line.slice(0, 2000),
  }));
  const { camera: c, viewport: v } = s;
  const center = at ?? { x: (v.w / 2 - c.x) / c.z, y: (v.h / 2 - c.y) / c.z };
  s.insertBoard({ items, connectors: [] }, center);
  s.showNotice(`Added ${lines.length} sticky notes. Ctrl+Z to undo.`);
  return lines.length;
}
