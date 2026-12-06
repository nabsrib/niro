import type { Vec } from './types';

/**
 * Where the mouse is on the board (world coordinates), or null while it is off
 * the board (over a panel, the toolbar, outside the window). Kept outside the
 * store on purpose: it changes on every pointer move. Canvas writes it; paste
 * reads it to put copies where the pointer is.
 */
let pointer: Vec | null = null;

export const setPointerWorld = (p: Vec | null) => {
  pointer = p;
};

export const pointerWorld = (): Vec | null => pointer;
