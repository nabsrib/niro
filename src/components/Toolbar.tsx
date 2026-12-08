import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useBoard } from '../store';
import { Icons } from './Icons';
import { commitActiveEdit } from '../editing';
import { comboText, tooltip, type Combo } from '../shortcuts';
import { pickImageFiles } from '../images';
import { ShapeIcon } from './ShapeOptions';
import { toggleEmojiPicker, useEmojiPicker } from './EmojiPicker';
import { askForLink } from '../links';
import { toggleTemplates, useTemplatesDialog } from './TemplatesDialog';
import { startMindMapHere } from '../hooks/useKeyboardShortcuts';
import { toggleWorkshop, useWorkshopPanel } from './Workshop';
import { addIcon, toggleIconPanel, useIconPanel } from '../iconActions';
import { ICONS } from '../iconLibrary';
import { EMOJI_GROUPS, addEmoji } from '../emoji';
import { SHAPES } from '../shapes';
import { FRAME_PRESETS } from '../frames';
import { TEMPLATES } from '../templates';
import { insertTemplate } from '../templateActions';
import { setMoreOpen, toggleToolOptions, useToolUi } from '../toolUi';
import { toggleBlueprint, useBlueprint } from '../blueprintActions';
import type { PenMode, Tool } from '../types';

/**
 * The tools bar on the left, like Miro's: a short bar with the everyday tools,
 * then "More tools": a catalogue of every tool with its contents underneath
 * (shapes, pen modes, frame sizes, templates, icons, emoji), a search box that
 * finds any of them, and a pin to put a tool on the bar (kept in this browser).
 * Clicking the active tool's button again closes its flyout (shapes, pen,
 * frame sizes). Every shortcut works whether its tool is on the bar or not.
 */

/** Something inside a tool: a shape, a pen mode, a frame size, a template, an icon, an emoji. */
interface Child {
  id: string;
  label: string;
  /** Extra words the search finds it by. */
  find: string;
  Icon: () => React.JSX.Element;
  run: () => void;
  /** Keep the panel open after using it (to add several icons or emoji). */
  stay?: boolean;
}

/** A tool: a button on the bar and / or a row in More tools. */
interface Entry {
  id: string;
  label: string;
  combo?: Combo;
  Icon: () => React.JSX.Element;
  run: () => void;
  /** Its tool is picked or its panel is open. */
  active: boolean;
  /** The tool it picks (clicking it again while active closes its flyout). */
  tool?: Tool;
  /** Section in More tools (none: bar only). */
  group?: Group;
  /** Always on the bar (no pin). */
  core?: boolean;
  find?: string;
  children?: Child[];
  /** Show the children as a grid of pictures rather than a list. */
  grid?: boolean;
}

const GROUPS = ['Basics', 'Create', 'Add', 'Work together'] as const;
type Group = (typeof GROUPS)[number];

// ---------- pins ----------

const PINS_KEY = 'niro:toolbar-pins';
/** Pinned to the bar until changed: Image, like Miro's upload button. */
const DEFAULT_PINS = ['image'];

function loadPins(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PINS_KEY) ?? 'null');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : DEFAULT_PINS;
  } catch {
    return DEFAULT_PINS;
  }
}

/** Tools from More tools pinned to the bar, in the order they were pinned. */
const usePins = create<{ pins: string[] }>(() => ({ pins: loadPins() }));

function togglePin(id: string) {
  const cur = usePins.getState().pins;
  const pins = cur.includes(id) ? cur.filter((p) => p !== id) : [...cur, id];
  usePins.setState({ pins });
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify(pins));
  } catch {
    // Storage blocked: the pins last until the page is reloaded.
  }
}

// ---------- what is inside each tool (fixed lists) ----------

const board = () => useBoard.getState();

/** An icon from the icon library, drawn like on the board. */
function Glyph({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const SHAPE_CHILDREN: Child[] = [
  ...SHAPES.map((sh) => ({
    id: `shape:${sh.kind}`,
    label: sh.label,
    find: 'shape',
    Icon: () => <ShapeIcon kind={sh.kind} size={20} />,
    run: () => {
      board().setShapeKind(sh.kind);
      board().setTool('rect');
    },
  })),
  { id: 'shape:ellipse', label: 'Ellipse', find: 'shape circle oval', Icon: Icons.ellipse, run: () => board().setTool('ellipse') },
];

const LIFELINE_CHILDREN: Child[] = (['box', 'actor', 'database'] as const).map((h) => ({
  id: `lifeline:${h}`,
  label: h === 'box' ? 'Lifeline (box)' : h === 'actor' ? 'Lifeline (actor)' : 'Lifeline (database)',
  find: 'sequence participant',
  Icon: h === 'box' ? Icons.lifeline : h === 'actor' ? () => <ShapeIcon kind="actor" size={20} /> : () => <ShapeIcon kind="cylinder" size={20} />,
  run: () => {
    board().setLifelineHead(h);
    board().setTool('lifeline');
  },
}));

const PEN_MODES: { mode: PenMode; label: string; find: string }[] = [
  { mode: 'pen', label: 'Pen', find: 'draw freehand' },
  { mode: 'highlighter', label: 'Highlighter', find: 'marker' },
  { mode: 'eraser', label: 'Eraser', find: 'erase rubber' },
];
const PEN_CHILDREN: Child[] = PEN_MODES.map((p) => ({
  id: `pen:${p.mode}`,
  label: p.label,
  find: p.find,
  Icon: Icons[p.mode],
  run: () => {
    board().setTool('pen');
    board().setPenMode(p.mode);
  },
}));

const FRAME_CHILDREN: Child[] = FRAME_PRESETS.map((p) => ({
  id: `frame:${p.id}`,
  label: p.id === 'slides' ? 'Slide deck' : p.id === 'custom' ? 'Frame (any size)' : `${p.label} frame`,
  find: 'frame format size slide',
  Icon: Icons.frame,
  run: () => {
    board().setFramePreset(p.id);
    board().setTool('frame');
  },
}));

const TEMPLATE_CHILDREN: Child[] = TEMPLATES.map((t) => ({
  id: `template:${t.id}`,
  label: t.name,
  find: `template ${t.category} ${t.description}`,
  Icon: Icons.template,
  run: () => insertTemplate(t.build(), t.name),
}));

const ICON_CHILDREN: Child[] = ICONS.map((i) => ({
  id: `icon:${i.id}`,
  label: i.label,
  find: `icon ${i.id} ${i.tags} ${i.cat}`,
  Icon: () => <Glyph d={i.d} />,
  run: () => addIcon(i.id),
  stay: true,
}));

const EMOJI_CHILDREN: Child[] = EMOJI_GROUPS.flatMap((g) =>
  g.list.map((e) => ({
    id: `emoji:${e}`,
    label: `${e} ${g.title}`,
    find: `emoji ${g.title}`,
    Icon: () => <span className="more-tools__emoji">{e}</span>,
    run: () => addEmoji(e),
    stay: true,
  })),
);

export function Toolbar() {
  const tool = useBoard((s) => s.tool);
  const penMode = useBoard((s) => s.penMode);
  const shapeKind = useBoard((s) => s.shapeKind);
  const emojiOpen = useEmojiPicker((s) => s.open);
  const templatesOpen = useTemplatesDialog((s) => s.open);
  const workshopOpen = useWorkshopPanel((s) => s.open);
  const iconsOpen = useIconPanel((s) => s.open);
  const blueprintOpen = useBlueprint((s) => s.open);
  const canUndo = useBoard((s) => s.canUndo);
  const canRedo = useBoard((s) => s.canRedo);
  const readOnly = useBoard((s) => s.readOnly);
  const pins = usePins((s) => s.pins);
  const moreOpen = useToolUi((s) => s.moreOpen);
  const { setTool, undo, redo } = useBoard.getState();

  const toolEntry = (t: Tool, label: string, key: string, Icon: () => React.JSX.Element, more: Partial<Entry> = {}): Entry => ({
    id: t,
    label,
    combo: [key],
    Icon,
    run: () => setTool(t),
    active: tool === t,
    tool: t,
    ...more,
  });

  const entries: Entry[] = [
    // Always on the bar.
    toolEntry('select', 'Select', 'V', Icons.select, { core: true }),
    toolEntry('hand', 'Hand', 'H', Icons.hand, { core: true }),
    {
      id: 'templates',
      label: 'Templates',
      combo: ['Shift', 'T'],
      Icon: Icons.template,
      run: toggleTemplates,
      active: templatesOpen,
      core: true,
      group: 'Basics',
      children: TEMPLATE_CHILDREN,
    },
    toolEntry('sticky', 'Sticky note', 'N', Icons.sticky, { core: true, group: 'Basics', find: 'post-it note' }),
    toolEntry('text', 'Text', 'T', Icons.text, { core: true, group: 'Basics' }),
    toolEntry('rect', 'Shapes', 'R', shapeKind !== 'rect' ? () => <ShapeIcon kind={shapeKind} size={20} /> : Icons.rect, {
      core: true,
      group: 'Basics',
      children: SHAPE_CHILDREN,
      grid: true,
    }),
    toolEntry('connector', 'Connector', 'L', Icons.connector, { core: true, group: 'Basics', find: 'line arrow' }),
    // The pen button shows whichever pen mode is picked.
    toolEntry('pen', 'Pen', 'P', Icons[penMode], { core: true, group: 'Basics', find: 'draw', children: PEN_CHILDREN }),
    toolEntry('frame', 'Frame', 'F', Icons.frame, { core: true, group: 'Basics', find: 'slide', children: FRAME_CHILDREN }),
    toolEntry('comment', 'Comment', 'C', Icons.comment, { core: true, group: 'Basics' }),
    // In More tools, and on the bar when pinned.
    toolEntry('ellipse', 'Ellipse', 'O', Icons.ellipse, { group: 'Create', find: 'circle oval' }),
    toolEntry('table', 'Table', 'U', Icons.table, { group: 'Create', find: 'grid spreadsheet' }),
    toolEntry('task', 'Task card', 'D', Icons.task, { group: 'Create', find: 'todo' }),
    toolEntry('code', 'Code block', 'B', Icons.code, { group: 'Create' }),
    toolEntry('lifeline', 'Lifeline (sequence)', 'Q', Icons.lifeline, { group: 'Create', find: 'sequence diagram participant uml actor database', children: LIFELINE_CHILDREN }),
    toolEntry('fragment', 'Fragment (alt, loop…)', 'Q', Icons.fragment, { group: 'Create', find: 'sequence diagram alt opt loop par condition', combo: undefined }),
    { id: 'mindmap', label: 'Mind map', combo: ['M'], Icon: Icons.mindmap, run: startMindMapHere, active: false, group: 'Create', find: 'tree org chart' },
    { id: 'image', label: 'Image', combo: ['I'], Icon: Icons.image, run: pickImageFiles, active: false, group: 'Add', find: 'picture photo upload' },
    {
      id: 'icons',
      label: 'Icon library',
      combo: ['W'],
      Icon: Icons.icons,
      run: toggleIconPanel,
      active: iconsOpen,
      group: 'Add',
      children: ICON_CHILDREN,
      grid: true,
    },
    { id: 'emoji', label: 'Emoji', combo: ['J'], Icon: Icons.emoji, run: toggleEmojiPicker, active: emojiOpen, group: 'Add', children: EMOJI_CHILDREN, grid: true },
    {
      id: 'blueprint',
      label: 'Blueprint (build from AI text)',
      combo: ['Shift', 'B'],
      Icon: Icons.blueprint,
      run: toggleBlueprint,
      active: blueprintOpen,
      group: 'Add',
      find: 'ai assistant claude chatgpt generate diagram prompt mermaid',
    },
    { id: 'link', label: 'Link card', combo: ['K'], Icon: Icons.link, run: askForLink, active: false, group: 'Add', find: 'url web embed video' },
    {
      id: 'workshop',
      label: 'Workshop tools',
      Icon: Icons.workshop,
      run: toggleWorkshop,
      active: workshopOpen,
      group: 'Work together',
      find: 'timer voting private mode reactions',
    },
  ];
  const core = entries.filter((e) => e.core);
  const pinned = pins.map((id) => entries.find((e) => e.id === id && !e.core)).filter((e): e is Entry => !!e);
  // The More button lights up while one of its (unpinned) tools is in use.
  const moreActive = moreOpen || entries.some((e) => !e.core && e.active && !pins.includes(e.id));

  const button = (e: Entry) => (
    <button
      key={e.id}
      className={`icon-btn${e.active ? ' icon-btn--active' : ''}`}
      title={e.combo ? tooltip(e.label, e.combo) : e.label}
      aria-label={e.label}
      aria-pressed={e.active}
      data-workshop-button={e.id === 'workshop' ? '' : undefined}
      onClick={() => {
        setMoreOpen(false);
        // The active tool again: show / hide its flyout (shapes, pen, frame sizes).
        if (e.tool && e.active) toggleToolOptions();
        else e.run();
      }}
    >
      <e.Icon />
    </button>
  );

  return (
    <>
      <div className="toolbar" data-ui onPointerDown={commitActiveEdit}>
        {readOnly && (
          <span className="toolbar__badge" title="You can look, follow and present, but not change this board">
            View only
          </span>
        )}
        {/* View only: just looking around (select and hand), no undo. */}
        {(readOnly ? core.filter((e) => e.id === 'select' || e.id === 'hand') : core).map(button)}
        {!readOnly && (
          <>
            {pinned.map(button)}
            <button
              className={`icon-btn${moreActive ? ' icon-btn--active' : ''}`}
              data-more-tools
              title="More tools: everything, with search"
              aria-label="More tools"
              aria-expanded={moreOpen}
              onClick={() => {
                // The panels that open in the same place close first, so nothing overlaps.
                if (!moreOpen) {
                  useEmojiPicker.setState({ open: false });
                  useIconPanel.setState({ open: false });
                }
                setMoreOpen(!moreOpen);
              }}
            >
              <Icons.moreTools />
            </button>
            <div className="divider divider--h" />
            <button className="icon-btn" title={tooltip('Undo', ['Mod', 'Z'])} aria-label="Undo" disabled={!canUndo} onClick={undo}>
              <Icons.undo />
            </button>
            <button className="icon-btn" title={tooltip('Redo', ['Mod', 'Shift', 'Z'])} aria-label="Redo" disabled={!canRedo} onClick={redo}>
              <Icons.redo />
            </button>
          </>
        )}
      </div>
      {moreOpen && !readOnly && <MoreTools entries={entries} pins={pins} />}
    </>
  );
}

const close = () => setMoreOpen(false);

/**
 * More tools: every tool by section, with its name and key. A tool with contents
 * (shapes, pen modes, frame sizes, templates, icons, emoji) opens them with its
 * arrow; the search box looks through tools and their contents. Pins put a tool
 * on the bar.
 */
function MoreTools({ entries, pins }: { entries: Entry[]; pins: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string[]>([]);

  // A press elsewhere (except on the More button, which toggles it) or Esc closes it.
  useEffect(() => {
    input.current?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!ref.current?.contains(t) && !t.closest('[data-more-tools]')) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const searching = words.length > 0;
  let shown = 0;

  const sections = GROUPS.map((g) => {
    const rows = entries
      .filter((e) => e.group === g)
      .map((e) => {
        const self = !searching || hit(`${e.label} ${e.find ?? ''} ${g}`);
        const kids = e.children ? (searching ? e.children.filter((c) => hit(`${c.label} ${c.find}`)) : e.children) : [];
        if (searching && !self && !kids.length) return null;
        shown++;
        // Searching opens the tools whose contents match; otherwise the arrow does.
        const expanded = e.children ? (searching ? kids.length > 0 : open.includes(e.id)) : false;
        const isPinned = pins.includes(e.id);
        return (
          <div key={e.id} className="more-tools__entry">
            <div className={`more-tools__row${e.active ? ' is-active' : ''}`}>
              <button
                className="more-tools__item"
                role="menuitem"
                data-workshop-button={e.id === 'workshop' ? '' : undefined}
                onClick={() => {
                  close();
                  e.run();
                }}
              >
                <e.Icon />
                <span className="more-tools__label">{e.label}</span>
                {e.combo && <kbd>{comboText(e.combo)}</kbd>}
              </button>
              {e.children && (
                <button
                  className={`more-tools__side${expanded ? ' is-open' : ''}`}
                  title={expanded ? 'Hide what is inside' : `Show what is inside (${e.children.length})`}
                  aria-label={`${expanded ? 'Hide' : 'Show'} ${e.label} contents`}
                  aria-expanded={expanded}
                  onClick={() => setOpen((o) => (o.includes(e.id) ? o.filter((x) => x !== e.id) : [...o, e.id]))}
                >
                  <Icons.chevronDown />
                </button>
              )}
              {e.core ? (
                <span className="more-tools__side more-tools__side--fixed" title="Always on the toolbar">
                  <Icons.pin />
                </span>
              ) : (
                <button
                  className={`more-tools__side${isPinned ? ' is-pinned' : ''}`}
                  title={isPinned ? 'Take off the toolbar' : 'Pin to the toolbar'}
                  aria-label={isPinned ? `Take ${e.label} off the toolbar` : `Pin ${e.label} to the toolbar`}
                  aria-pressed={isPinned}
                  onClick={() => togglePin(e.id)}
                >
                  <Icons.pin />
                </button>
              )}
            </div>
            {expanded && (
              <div className={e.grid ? 'more-tools__grid' : 'more-tools__list'}>
                {kids.map((c) => (
                  <button
                    key={c.id}
                    className={e.grid ? 'more-tools__cell' : 'more-tools__sub'}
                    title={e.grid ? c.label : undefined}
                    aria-label={c.label}
                    onClick={() => {
                      if (!c.stay) close();
                      c.run();
                    }}
                  >
                    <c.Icon />
                    {!e.grid && <span className="more-tools__label">{c.label}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })
      .filter(Boolean);
    return rows.length ? (
      <div key={g} className="more-tools__group">
        <div className="emoji-picker__label">{g}</div>
        {rows}
      </div>
    ) : null;
  });

  return (
    <div ref={ref} className="frame-options more-tools" data-ui role="menu" aria-label="More tools">
      <div className="frame-options__title">All tools</div>
      <input
        ref={input}
        className="icon-panel__search"
        placeholder="Find a tool, shape, icon, template…"
        aria-label="Find a tool"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            if (query) setQuery('');
            else close();
          }
        }}
      />
      <div className="more-tools__body">
        {sections}
        {searching && !shown && <div className="icon-panel__empty">Nothing matches “{query.trim()}”.</div>}
      </div>
      <div className="more-tools__hint">Pin a tool to keep it on the toolbar. Click a tool on the bar again to hide its options.</div>
    </div>
  );
}
