import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { useBoard } from '../store';
import { makeItem } from '../defaults';
import { comboText, type Combo } from '../shortcuts';
import { arrangeUnits, isWholeGroup } from '../arrange';
import { saveSelectionAsTemplate } from '../templateActions';
import { toggleTemplates } from './TemplatesDialog';
import { openSearch } from './SearchBar';
import { openHelp } from './ShortcutsHelp';
import { openBulkStickies } from './BulkStickies';
import { markNiroCopy } from '../images';
import { ArrangeButtons } from './ArrangeMenu';
import { Icons } from './Icons';
import type { Vec } from '../types';
import { TABLE_ACTIONS, activeTableSel, clearCells, runTableAction, useTableSel } from '../tableActions';
import { rangeKeys } from '../tables';
import { copySelectionAsBlueprint, openBlueprint } from '../blueprintActions';

/** Where the right-click menu is open: screen point (for drawing) and world point (for "here" actions). */
export const useContextMenu = create<{ at: { screen: Vec; world: Vec } | null }>(() => ({ at: null }));
export const openContextMenu = (screen: Vec, world: Vec) => useContextMenu.setState({ at: { screen, world } });
const close = () => useContextMenu.setState({ at: null });

/**
 * Right-click menu (like Miro's): a right click without dragging (dragging
 * pans) opens it for the item under the pointer (selecting it) or for the
 * selection; on the board it offers paste here, a sticky here and the like.
 */
export function ContextMenu() {
  const at = useContextMenu((s) => s.at);
  if (!at) return null;
  return <Menu screen={at.screen} world={at.world} />;
}

function Menu({ screen, world }: { screen: Vec; world: Vec }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(screen);
  const selected = useBoard((s) => s.selected);
  const items = useBoard((s) => s.items);
  const order = useBoard((s) => s.order);
  const connectors = useBoard((s) => s.connectors);
  const clipboard = useBoard((s) => s.clipboard);
  const readOnly = useBoard((s) => s.readOnly);
  // Re-render when the picked table cells change (right-click picks the cell under the pointer).
  useTableSel((t) => t.sel);
  const s = useBoard.getState();

  // Keep the menu on screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const r = el.getBoundingClientRect();
    setPos({ x: Math.max(8, Math.min(screen.x, vw - r.width - 8)), y: Math.max(8, Math.min(screen.y, vh - r.height - 8)) });
  }, [screen]);

  // Close on a press elsewhere, Esc, scrolling or leaving the window.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      close();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('wheel', close, { passive: true });
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('wheel', close);
      window.removeEventListener('blur', close);
    };
  }, []);

  const selItems = selected.map((id) => items[id]).filter(Boolean);
  const hasSel = selected.some((id) => items[id] || connectors[id]);
  const canPaste = !readOnly && (clipboard.items.length > 0 || clipboard.connectors.length > 0);
  const anyLocked = selItems.some((it) => it.locked);
  const units = arrangeUnits(selected.filter((id) => items[id] && !items[id].locked), items).length;
  const grouped = selItems.some((it) => it.group);
  const wholeGroup = selItems.length > 1 && isWholeGroup(selected, items, order);

  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const entry = (label: string, Icon: () => React.JSX.Element, fn: () => void, combo?: Combo) => (
    <button key={label} role="menuitem" className="menu__item" onClick={run(fn)}>
      <Icon />
      <span>{label}</span>
      {combo && <kbd>{comboText(combo)}</kbd>}
    </button>
  );

  const parts: ReactNode[] = [];
  if (hasSel) {
    parts.push(
      entry(
        'Copy',
        Icons.copy,
        () => {
          s.copy(selected);
          markNiroCopy();
        },
        ['Mod', 'C'],
      ),
    );
    if (!readOnly) {
      parts.push(
        entry(
          'Cut',
          Icons.trash,
          () => {
            s.copy(selected);
            markNiroCopy();
            s.deleteItems(selected);
          },
          ['Mod', 'X'],
        ),
      );
      if (canPaste) parts.push(entry('Paste', Icons.upload, () => s.paste(), ['Mod', 'V']));
      parts.push(entry('Duplicate', Icons.copy, () => s.duplicate(selected), ['Mod', 'D']));
      parts.push(entry('Delete', Icons.trash, () => s.deleteItems(selected), ['Del']));
      if (selItems.length) {
        parts.push(<div key="d1" className="menu__divider" />);
        parts.push(entry('Bring to front', Icons.front, () => s.reorder(selected, 'front'), [']']));
        parts.push(entry('Send to back', Icons.back, () => s.reorder(selected, 'back'), ['[']));
        if (selItems.length > 1 && !wholeGroup) parts.push(entry('Group', Icons.group, () => s.groupItems(selected), ['Mod', 'G']));
        if (grouped) parts.push(entry('Ungroup', Icons.ungroup, () => s.ungroupItems(selected), ['Mod', 'Shift', 'G']));
        parts.push(
          entry(
            anyLocked ? 'Unlock' : 'Lock',
            anyLocked ? Icons.unlock : Icons.lock,
            () =>
              s.restyleItems(
                selItems.map((it) => it.id),
                () => ({ locked: anyLocked ? undefined : true }),
              ),
            ['Mod', 'Shift', 'L'],
          ),
        );
      }
      // A mind map node (not the centre): detach it with its branch.
      const node = selItems.length === 1 && selected.length === 1 ? selItems[0] : undefined;
      if (node?.tree?.parent && !node.locked) {
        parts.push(<div key="dm" className="menu__divider" />);
        parts.push(entry('Detach from the map (with its branch)', Icons.detach, () => s.detachNode(node.id)));
      }
      // A table with picked cells: its row and column actions, and emptying the cells.
      const cells = activeTableSel();
      if (cells && !cells.it.locked) {
        parts.push(<div key="dt" className="menu__divider" />);
        for (const a of TABLE_ACTIONS) parts.push(entry(a.label, Icons.table, () => runTableAction(a)));
        parts.push(entry('Empty the picked cells', Icons.trash, () => clearCells(cells.it.id, rangeKeys(cells.it, cells.sel)), ['Del']));
      }
      if (units >= 2) {
        parts.push(<div key="d2" className="menu__divider" />);
        parts.push(
          <div key="align" className="context-menu__row">
            <span className="context-menu__label">Align</span>
            <ArrangeButtons ids={selected} done={close} />
          </div>,
        );
      }
    }
    parts.push(<div key="d3" className="menu__divider" />);
    if (!readOnly && selItems.length) parts.push(entry('Save as template', Icons.saveTemplate, () => void saveSelectionAsTemplate()));
    if (selItems.length) parts.push(entry('Copy as blueprint (for your AI)', Icons.blueprint, () => void copySelectionAsBlueprint()));
    parts.push(entry('Export selection as image…', Icons.image, () => s.openExport({ kind: 'selection' })));
  } else {
    if (canPaste) parts.push(entry('Paste here', Icons.upload, () => s.insertBoard(s.clipboard, world), ['Mod', 'V']));
    if (!readOnly) {
      parts.push(
        entry('Add a sticky note here', Icons.sticky, () => {
          const it = makeItem('sticky', world.x, world.y);
          s.addItem(it);
          s.setSelected([it.id]);
          s.startEditing(it.id);
        }),
      );
      parts.push(entry('Add sticky notes from a list…', Icons.sticky, () => openBulkStickies(world)));
      parts.push(entry('Templates…', Icons.template, toggleTemplates, ['Shift', 'T']));
      parts.push(entry('Blueprint: build from AI text…', Icons.blueprint, () => openBlueprint(), ['Shift', 'B']));
    }
    parts.push(<div key="d4" className="menu__divider" />);
    parts.push(entry('Select all', Icons.select, () => s.selectAll(), ['Mod', 'A']));
    parts.push(entry('Zoom to fit', Icons.fit, () => s.zoomToFit(), ['Shift', '1']));
    parts.push(entry('Search the board…', Icons.search, openSearch, ['Mod', 'F']));
    parts.push(entry('Help: how everything works', Icons.check, () => openHelp('guide'), ['?']));
  }

  return (
    <div
      ref={ref}
      className="menu context-menu"
      role="menu"
      data-ui
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {parts}
    </div>
  );
}
