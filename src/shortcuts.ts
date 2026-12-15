import type { Tool } from './types';

/**
 * Keyboard and mouse shortcuts shown in the shortcuts panel and in button
 * tooltips. One combo is a list of keys pressed together; `Mod` is Ctrl, or
 * Cmd on a Mac. Keep this list in sync with `useKeyboardShortcuts` and the
 * README.
 */
export type Combo = string[];

export interface Shortcut {
  label: string;
  /** Alternative combos that do the same thing. */
  combos: Combo[];
}

export interface ShortcutGroup {
  title: string;
  items: Shortcut[];
}

/** Single-key tool shortcuts. The toolbar and the keyboard handler both use this. */
export const TOOL_SHORTCUTS: { tool: Tool; label: string; key: string }[] = [
  { tool: 'select', label: 'Select', key: 'V' },
  { tool: 'hand', label: 'Hand', key: 'H' },
  { tool: 'sticky', label: 'Sticky note', key: 'N' },
  { tool: 'text', label: 'Text', key: 'T' },
  { tool: 'rect', label: 'Rectangle', key: 'R' },
  { tool: 'ellipse', label: 'Ellipse', key: 'O' },
  { tool: 'connector', label: 'Connector', key: 'L' },
  { tool: 'pen', label: 'Pen', key: 'P' },
  { tool: 'frame', label: 'Frame', key: 'F' },
  { tool: 'task', label: 'Task card', key: 'D' },
  { tool: 'code', label: 'Code block', key: 'B' },
  { tool: 'table', label: 'Table', key: 'U' },
  { tool: 'lifeline', label: 'Lifeline (sequence diagram)', key: 'Q' },
  { tool: 'comment', label: 'Comment', key: 'C' },
];

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Tools',
    items: [
      ...TOOL_SHORTCUTS.map(({ label, key }) => ({ label, combos: [[key]] })),
      { label: 'Highlighter', combos: [['Shift', 'P']] },
      { label: 'Eraser', combos: [['E']] },
      { label: 'Add an image (or paste / drop one)', combos: [['I']] },
      { label: 'Emoji', combos: [['J']] },
      { label: 'Icon library', combos: [['W']] },
      { label: 'Link card (or paste a web address)', combos: [['K']] },
      { label: 'Templates', combos: [['Shift', 'T']] },
      { label: 'Blueprint: build a board from AI text (or paste the text on the board)', combos: [['Shift', 'B']] },
      { label: 'Mind map (from the selected shape, or a new one)', combos: [['M']] },
    ],
  },
  {
    title: 'Edit',
    items: [
      { label: 'Undo', combos: [['Mod', 'Z']] },
      { label: 'Redo', combos: [['Mod', 'Shift', 'Z'], ['Mod', 'Y']] },
      { label: 'Duplicate', combos: [['Mod', 'D']] },
      { label: 'Copy', combos: [['Mod', 'C']] },
      { label: 'Cut', combos: [['Mod', 'X']] },
      { label: 'Paste (items, or a copied picture)', combos: [['Mod', 'V']] },
      { label: 'Delete', combos: [['Del'], ['Backspace']] },
      { label: 'Select all', combos: [['Mod', 'A']] },
      { label: 'Lock / unlock', combos: [['Mod', 'Shift', 'L']] },
      { label: 'Group / ungroup', combos: [['Mod', 'G'], ['Mod', 'Shift', 'G']] },
      { label: 'Search the board', combos: [['Mod', 'F']] },
      { label: 'Menu (copy, paste, group, align…)', combos: [['Right-click']] },
      { label: 'Deselect', combos: [['Esc']] },
      { label: 'Edit text or connector label', combos: [['Enter'], ['Double-click']] },
      { label: 'Finish editing', combos: [['Esc'], ['Mod', 'Enter']] },
    ],
  },
  {
    title: 'Mind maps',
    items: [
      { label: 'Add a child node (selected or while typing)', combos: [['Tab']] },
      { label: 'Add a sibling node (while typing)', combos: [['Enter']] },
      { label: 'New line inside a node', combos: [['Shift', 'Enter']] },
      { label: 'Go to the next node (a node selected)', combos: [['Arrows']] },
    ],
  },
  {
    title: 'Sequence diagrams',
    items: [
      { label: 'Lifeline tool', combos: [['Q']] },
      { label: 'Draw a message: drag from a lifeline’s dashed line to another (or back to itself)', combos: [['Drag']] },
      { label: 'Move a message up / down: drag it', combos: [['Drag']] },
      { label: 'Put a dragged end label back', combos: [['Double-click']] },
    ],
  },
  {
    title: 'Tables',
    items: [
      { label: 'Type in a cell', combos: [['Double-click'], ['Enter']] },
      { label: 'Next / previous cell (Tab in the last cell adds a row)', combos: [['Tab'], ['Shift', 'Tab']] },
      { label: 'Cell below (while typing)', combos: [['Enter']] },
      { label: 'New line inside a cell', combos: [['Shift', 'Enter']] },
      { label: 'Move between picked cells / pick more', combos: [['Arrows'], ['Shift', 'Arrows']] },
      { label: 'Empty the picked cells', combos: [['Del']] },
      { label: 'Copy cells / bold / pick all cells', combos: [['Mod', 'C'], ['Mod', 'B'], ['Mod', 'A']] },
      { label: 'Let go of the cells', combos: [['Esc']] },
    ],
  },
  {
    title: 'Arrange',
    items: [
      { label: 'Nudge 1px', combos: [['Arrows']] },
      { label: 'Nudge 10px', combos: [['Shift', 'Arrows']] },
      { label: 'Bring to front', combos: [[']']] },
      { label: 'Send to back', combos: [['[']] },
      { label: 'Move without snapping', combos: [['Alt', 'Drag']] },
    ],
  },
  {
    title: 'View',
    items: [
      { label: 'Pan', combos: [['Scroll'], ['Right-drag'], ['Space', 'Drag']] },
      { label: 'Zoom', combos: [['Mod', 'Scroll']] },
      { label: 'Zoom in', combos: [['Mod', '=']] },
      { label: 'Zoom out', combos: [['Mod', '-']] },
      { label: 'Zoom to 100%', combos: [['Mod', '0']] },
      { label: 'Zoom to fit', combos: [['Shift', '1']] },
    ],
  },
  {
    title: 'Board',
    items: [
      { label: 'Export JSON', combos: [['Mod', 'S']] },
      { label: 'Open JSON (replace board)', combos: [['Mod', 'O']] },
      { label: 'Save version (board history)', combos: [['Mod', 'Shift', 'S']] },
      { label: 'Version history', combos: [['Alt', 'H']] },
      { label: 'Present frames as slides', combos: [['Alt', 'P']] },
      { label: 'Leave focus mode (nothing selected)', combos: [['Esc']] },
      { label: 'Help guide and shortcuts', combos: [['?']] },
    ],
  },
  {
    title: 'Presenting',
    items: [
      { label: 'Next slide', combos: [['→'], ['Space']] },
      { label: 'Previous slide', combos: [['←']] },
      { label: 'First / last slide', combos: [['Home'], ['End']] },
      { label: 'Exit', combos: [['Esc']] },
    ],
  },
];

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Display name of one key for this platform. */
export function keyName(key: string): string {
  if (!IS_MAC) return key === 'Mod' ? 'Ctrl' : key;
  switch (key) {
    case 'Mod':
      return '⌘';
    case 'Alt':
      return '⌥';
    case 'Shift':
      return '⇧';
    default:
      return key;
  }
}

/** Combo as plain text for tooltips, e.g. "Ctrl+Shift+Z". */
export function comboText(combo: Combo): string {
  return combo.map(keyName).join(IS_MAC ? '' : '+');
}

/** Button tooltip: label plus its shortcut, e.g. "Undo  Ctrl+Z". */
export function tooltip(label: string, combo: Combo): string {
  return `${label}  ${comboText(combo)}`;
}
