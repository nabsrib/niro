import type { Box, Connector, Item } from './types';
import { connectorGeometry } from './connectors';
import { collapsedHidden } from './trees';

/** A search hit: an item or a connector (by its label), and where it is. */
export interface SearchHit {
  id: string;
  box: Box;
  /** A frame matched by its title: outline just the title above it, not the whole frame. */
  title?: string;
}

/** The searchable text of an item: its text, a link card's address, a comment thread's messages. */
function textOf(it: Item): string {
  let t = it.text;
  if (it.url) t += `\n${it.url}`;
  if (it.preview?.description) t += `\n${it.preview.description}`;
  if (it.tags) t += `\n${it.tags.join(' ')}`;
  if (it.assignee) t += `\n${it.assignee}`;
  if (it.thread) t += `\n${it.thread.map((m) => m.text).join('\n')}`;
  return t;
}

/**
 * Items and connector labels containing `query` (any case, spaces at the ends
 * ignored), in reading order: top to bottom, then left to right. Nodes inside a
 * folded mind map branch are skipped (they aren't on the board to show).
 * Pure: works on store data, so it finds things off screen too.
 */
export function searchBoard(
  query: string,
  items: Record<string, Item>,
  order: string[],
  connectors: Record<string, Connector>,
  /** This person's identity: someone else's private items (private mode) are skipped. */
  me?: string,
): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hidden = collapsedHidden(items);
  const hits: SearchHit[] = [];
  for (const id of order) {
    const it = items[id];
    if (!it || hidden.has(id) || it.type === 'path' || it.type === 'image') continue;
    if (it.privateBy && it.privateBy !== me) continue;
    if (!textOf(it).toLowerCase().includes(q)) continue;
    hits.push(it.type === 'frame' ? { id, box: it, title: it.text } : { id, box: it });
  }
  for (const c of Object.values(connectors)) {
    if (!c.label?.toLowerCase().includes(q)) continue;
    const g = connectorGeometry(c, items);
    if (g) hits.push({ id: c.id, box: { x: g.mid.x - 20, y: g.mid.y - 12, w: 40, h: 24 } });
  }
  // Rows of about 40 units count as one line, read left to right.
  return hits.sort((a, b) => Math.round(a.box.y / 40) - Math.round(b.box.y / 40) || a.box.x - b.box.x);
}
