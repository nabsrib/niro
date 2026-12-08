import type { CSSProperties } from 'react';
import { textOn } from '../colors';
import { shapePath } from '../shapes';
import { MESSAGE_STYLE, barWidth, diagramMessages, evenDividers, fragmentSections, fragmentTab, guardText, headHeight, messagePatch } from '../sequence';
import { FRAGMENT_OPS, LIFELINE_HEADS, MESSAGE_KINDS, type Connector, type FragmentOp, type Item } from '../types';
import { useBoard } from '../store';
import { Icons } from './Icons';
import { TextEditor } from './ItemView';
import { TagChips } from './ContentItems';

/** Outline of lifeline heads and color of the dashed line. */
export const LIFELINE_INK = '#1A1A1A';
export const LIFELINE_DASH = '#6B6B76';

const boxStyle = (item: Item, clip?: string): CSSProperties => ({
  transform: `translate(${item.x}px, ${item.y}px)`,
  clipPath: clip,
  width: item.w,
  height: item.h,
  fontSize: item.fontSize,
});


/**
 * A sequence diagram lifeline: its head (box, actor or database) with the name,
 * a dashed line down and its activation bars. Only the head and a strip around
 * the line take the pointer: the head selects and moves it, dragging from the
 * line draws a message to another lifeline (Canvas).
 */
export function LifelineItem({ item, clip, editing, filterDim }: { item: Item; clip?: string; editing: boolean; filterDim: boolean }) {
  const hh = headHeight(item);
  const head = item.head ?? 'box';
  const bw = barWidth(item);
  const name = editing ? (
    <TextEditor id={item.id} initial={item.text} placeholder="Name" className="lifeline__name item__text" />
  ) : (
    <div className="lifeline__name">{item.text}</div>
  );
  const figure = Math.min(item.w * 0.45, 60);
  return (
    <div className={`item item--lifeline${editing ? ' item--editing' : ''}${filterDim ? ' item--dimmed' : ''}`} data-item-id={item.id} style={boxStyle(item, clip)}>
      <div className={`lifeline__head lifeline__head--${head}`} data-lifeline-head style={{ height: hh }}>
        {head === 'box' && (
          <div className="lifeline__box" style={{ background: item.fill, color: textOn(item.fill), borderColor: LIFELINE_INK }}>
            {name}
          </div>
        )}
        {head === 'actor' && (
          <>
            <svg className="lifeline__svg" width={figure * 0.7} height={figure} aria-hidden="true">
              <path d={shapePath('actor', figure * 0.7, figure / 0.7, 1)} fill={item.fill} stroke={LIFELINE_INK} strokeWidth={1.5} strokeLinecap="round" />
            </svg>
            <div className="lifeline__actor-name" style={{ color: LIFELINE_INK }}>
              {name}
            </div>
          </>
        )}
        {head === 'database' && (
          <>
            <svg className="lifeline__svg lifeline__svg--fill" width={item.w} height={hh} aria-hidden="true">
              <path d={shapePath('cylinder', item.w, hh, 1)} fill={item.fill} stroke={LIFELINE_INK} strokeWidth={1.5} />
            </svg>
            <div className="lifeline__db-name" style={{ color: textOn(item.fill), top: hh * 0.18 }}>
              {name}
            </div>
          </>
        )}
      </div>
      <div
        className="lifeline__line"
        data-lifeline-line
        title="Drag from the line to another lifeline to add a message (or back to this one for a message to itself)"
        style={{ top: hh, height: Math.max(item.h - hh, 0) }}
      >
        <div className="lifeline__dash" style={{ borderColor: LIFELINE_DASH }} />
        {(item.bars ?? []).map((b, i) => (
          <div key={i} className="lifeline__bar" style={{ top: b.y - hh, height: b.h, width: bw, marginLeft: -bw / 2, borderColor: LIFELINE_INK }} />
        ))}
      </div>
      <TagChips tags={item.tags} />
    </div>
  );
}

/**
 * A sequence diagram fragment (alt, opt, loop…): an outline with the operator in
 * a corner tag, a condition per section and dashed lines between sections. Only
 * its edges and tag take the pointer, so what is inside stays clickable.
 */
export function FragmentItem({ item, clip, editing, filterDim }: { item: Item; clip?: string; editing: boolean; filterDim: boolean }) {
  const tab = fragmentTab(item);
  const sections = fragmentSections(item);
  return (
    <div
      className={`item item--fragment${editing ? ' item--editing' : ''}${filterDim ? ' item--dimmed' : ''}`}
      data-item-id={item.id}
      style={{ ...boxStyle(item, clip), borderColor: item.color, color: item.color }}
    >
      {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
        <div key={side} className={`fragment__edge fragment__edge--${side}`} />
      ))}
      <div className="fragment__tab" style={{ width: tab.w, height: tab.h, borderColor: item.color }} title="Drag to move · double-click to type the conditions">
        {item.operator ?? 'alt'}
      </div>
      {sections.map((s, i) => (
        <div key={i}>
          {i > 0 && <div className="fragment__divider" style={{ top: s.top, borderColor: item.color }} />}
          {!editing && s.guard && (
            <div className="fragment__guard" style={{ top: i === 0 ? tab.h * 0.2 : s.top + 4, left: i === 0 ? tab.w + 8 : 8 }}>
              {guardText(s.guard)}
            </div>
          )}
        </div>
      ))}
      {editing && (
        <div className="fragment__editor" style={{ left: tab.w + 8, top: 4 }}>
          <TextEditor id={item.id} initial={item.text} placeholder="Condition (one line per section)" className="fragment__editor-text item__text" />
        </div>
      )}
      <TagChips tags={item.tags} />
    </div>
  );
}

// ---------- selection toolbar parts ----------

/** Messages: their kind (call / async / reply) and numbering for their diagram. */
export function MessageTools({ conns }: { conns: Connector[] }) {
  const s = useBoard.getState();
  const connectors = useBoard((st) => st.connectors);
  const ids = conns.map((c) => c.id);
  const kinds = new Set(conns.map((c) => c.seq));
  const diagram = [...new Set(conns.flatMap((c) => diagramMessages(c.id, connectors)))];
  const numbered = diagram.some((id) => connectors[id]?.numbered);
  return (
    <>
      <div className="segmented" role="group" aria-label="Message kind">
        {MESSAGE_KINDS.map((k) => (
          <button
            key={k}
            className={kinds.size === 1 && kinds.has(k) ? 'is-active' : ''}
            aria-pressed={kinds.size === 1 && kinds.has(k)}
            title={k === 'call' ? 'Call: solid line, filled arrow' : k === 'async' ? 'Asynchronous: solid line, open arrow' : 'Reply: dashed line, open arrow'}
            onClick={() => s.styleConnectors(ids, messagePatch(k))}
          >
            {MESSAGE_STYLE[k].label}
          </button>
        ))}
      </div>
      <button
        className={`icon-btn${numbered ? ' icon-btn--active' : ''}`}
        title={numbered ? 'Numbering on: click to turn off' : 'Number the messages of this diagram (1, 2, 3… top to bottom)'}
        aria-label="Number the messages"
        aria-pressed={numbered}
        onClick={() => s.styleConnectors(diagram, { numbered: numbered ? undefined : true })}
      >
        <span className="seq-tools__numbers">1.2.3</span>
      </button>
    </>
  );
}

/** A lifeline: its head (box, actor, database) and adding an activation bar. */
export function LifelineTools({ item }: { item: Item }) {
  const s = useBoard.getState();
  const head = item.head ?? 'box';
  const addBar = () =>
    s.restyleItems([item.id], (it) => {
      const bars = it.bars ?? [];
      const below = bars.reduce((m, b) => Math.max(m, b.y + b.h), headHeight(it) + 10);
      const y = below + 20;
      const h = 80;
      return { bars: [...bars, { y, h }], h: Math.max(it.h, y + h + 30) };
    });
  return (
    <>
      <div className="segmented" role="group" aria-label="Lifeline head">
        {LIFELINE_HEADS.map((h) => (
          <button
            key={h}
            className={head === h ? 'is-active' : ''}
            aria-pressed={head === h}
            onClick={() => s.restyleItems([item.id], () => ({ head: h === 'box' ? undefined : h }))}
          >
            {h === 'box' ? 'Box' : h === 'actor' ? 'Actor' : 'Database'}
          </button>
        ))}
      </div>
      <button className="icon-btn" title="Add an activation bar (drag it into place, drag its ends to resize)" aria-label="Add an activation bar" onClick={addBar}>
        <Icons.activation />
      </button>
    </>
  );
}

/** A fragment: its operator (alt, opt, loop…) and its sections. */
export function FragmentTools({ item }: { item: Item }) {
  const s = useBoard.getState();
  const n = (item.dividers?.length ?? 0) + 1;
  return (
    <>
      <select
        className="font-size line-select"
        value={item.operator ?? 'alt'}
        title="Operator"
        aria-label="Operator"
        onChange={(e) => {
          s.restyleItems([item.id], () => ({ operator: e.target.value as FragmentOp }));
          e.currentTarget.blur();
        }}
      >
        {FRAGMENT_OPS.map((op) => (
          <option key={op} value={op}>
            {FRAGMENT_LABELS[op]}
          </option>
        ))}
      </select>
      <button className="icon-btn" title="Add a section (else / another branch)" aria-label="Add a section" onClick={() => s.restyleItems([item.id], () => ({ dividers: evenDividers(n + 1) }))}>
        <Icons.plus />
      </button>
      {n > 1 && (
        <button
          className="icon-btn"
          title="Remove the last section"
          aria-label="Remove the last section"
          onClick={() => s.restyleItems([item.id], () => ({ dividers: n - 1 > 1 ? evenDividers(n - 1) : undefined }))}
        >
          <Icons.minus />
        </button>
      )}
      <button className="icon-btn" title="Type the conditions (one line per section)" aria-label="Edit conditions" onClick={() => s.startEditing(item.id)}>
        <Icons.text />
      </button>
    </>
  );
}

const FRAGMENT_LABELS: Record<FragmentOp, string> = {
  alt: 'alt: if / else',
  opt: 'opt: optional',
  loop: 'loop: repeat',
  par: 'par: at the same time',
  break: 'break: stop here',
  critical: 'critical: not interrupted',
};
