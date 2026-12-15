import * as Y from 'yjs';
import { createBoardDoc, readBoard, type BoardDoc } from './boardDoc';
import { sanitizeBoard } from '../persistence';
import type { GridStyle } from './sharedState';
import type { VersionContent } from '../versions';

/**
 * Board history: a saved version is the whole board document at one moment, as one
 * Yjs update (the same bytes a board is saved as). These helpers turn a live
 * document into those bytes and read the bytes back.
 */

/** The board look saved with a version (the `shared` map's `bg` / `grid`). */
export interface VersionLook {
  bg?: string;
  grid?: GridStyle;
}

/** A live board document as version bytes. */
export const snapshotOf = (bd: BoardDoc): Uint8Array => Y.encodeStateAsUpdate(bd.doc);

/** Version bytes in a new document of their own (throwaway: destroy it when done). */
export function docOf(bytes: Uint8Array): BoardDoc {
  const bd = createBoardDoc();
  Y.applyUpdate(bd.doc, bytes, 'load');
  return bd;
}

/** The board look stored in a document. */
export function lookOf(bd: BoardDoc): VersionLook {
  const shared = bd.doc.getMap<unknown>('shared');
  const bg = shared.get('bg');
  const grid = shared.get('grid');
  return {
    bg: typeof bg === 'string' ? bg : undefined,
    grid: grid === 'dots' || grid === 'lines' || grid === 'none' ? grid : undefined,
  };
}

/** A version's content (as the store holds it, dangling references dropped) and its board look. */
export function contentOf(bytes: Uint8Array): { content: VersionContent; look: VersionLook } {
  const bd = docOf(bytes);
  try {
    const raw = readBoard(bd);
    const clean = sanitizeBoard(raw) ?? { items: {}, order: [], connectors: {} };
    return { content: { items: clean.items, order: clean.order, connectors: clean.connectors }, look: lookOf(bd) };
  } finally {
    bd.doc.destroy();
  }
}
