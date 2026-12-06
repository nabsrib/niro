import { create } from 'zustand';
import { useBoard } from './store';
import { ITEM_DEFAULTS } from './defaults';
import { screenToWorld, uid } from './geometry';
import { iconDef } from './iconLibrary';
import type { Item, Vec } from './types';

/**
 * Icon items: the icon panel's open state, placing an icon (click or drop),
 * swapping the icon of selected ones, and the recently used list.
 */

/** Drag data type for an icon dragged from the panel onto the board (its id). */
export const ICON_DRAG_TYPE = 'application/x-niro-icon';

/** Whether the icon panel is open. */
export const useIconPanel = create<{ open: boolean }>(() => ({ open: false }));
export const toggleIconPanel = () => useIconPanel.setState((s) => ({ open: !s.open }));
export const openIconPanel = () => useIconPanel.setState({ open: true });

const RECENT_KEY = 'niro:recent-icons';
const RECENT_MAX = 16;

/** Icons this browser used last, newest first. */
export function recentIcons(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && !!iconDef(id)).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function remember(id: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentIcons().filter((x) => x !== id)].slice(0, RECENT_MAX)));
  } catch {
    // Storage full or blocked: the list just isn't kept.
  }
}

/** The selected items, when they are all icons (the panel then swaps their icon instead of adding one). */
export function selectedIcons(): Item[] {
  const s = useBoard.getState();
  const sel = s.selected.map((id) => s.items[id]).filter(Boolean);
  return sel.length > 0 && sel.every((it) => it.type === 'icon' && !it.locked) ? sel : [];
}

/**
 * Place icon `id` centered on world point `at` (default: the middle of the
 * view), about 64 px on screen at any zoom, as one undo step, and select it.
 */
export function addIcon(id: string, at?: Vec) {
  const s = useBoard.getState();
  if (s.readOnly) return s.showNotice('This board is view only.');
  if (!iconDef(id)) return;
  const { camera, viewport } = s;
  const c = at ?? screenToWorld({ x: viewport.w / 2, y: viewport.h / 2 }, camera);
  const size = ITEM_DEFAULTS.icon.w / camera.z;
  const item: Item = {
    ...ITEM_DEFAULTS.icon,
    id: uid(),
    icon: id,
    x: c.x - size / 2,
    y: c.y - size / 2,
    w: size,
    h: size,
    fontSize: ITEM_DEFAULTS.icon.fontSize / camera.z,
  };
  s.checkpoint();
  useBoard.setState((cur) => ({
    items: { ...cur.items, [item.id]: item },
    order: [...cur.order, item.id],
    selected: [item.id],
    tool: 'select',
    editingId: null,
  }));
  remember(id);
}

/** Give the selected icons icon `id` instead (one undo step). */
export function replaceIcons(id: string) {
  const targets = selectedIcons();
  if (!targets.length || !iconDef(id)) return;
  useBoard.getState().restyleItems(
    targets.map((it) => it.id),
    () => ({ icon: id }),
  );
  remember(id);
}

/** Add a label under the icon (and start typing it), or remove it. */
export function toggleIconLabel(it: Item) {
  const s = useBoard.getState();
  if (it.text) {
    s.restyleItems([it.id], (cur) => ({ text: '', h: cur.w }));
    return;
  }
  s.startEditing(it.id);
}
