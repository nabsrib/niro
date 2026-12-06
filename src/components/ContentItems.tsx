import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useBoard } from '../store';
import { domainOf, embedUrl } from '../links';
import { highlight, CODE_LANGS } from '../codeHighlight';
import { itemRuns } from '../richText';
import { tagColor } from '../tags';
import { iconLabelH, iconPath } from '../iconLibrary';
import type { Item, TaskStatus } from '../types';
import { TextEditor } from './ItemView';

/** The box style every item shares (position, size, clip by a clipping frame). */
const boxStyle = (item: Item, clip?: string, extra?: CSSProperties): CSSProperties => ({
  transform: `translate(${item.x}px, ${item.y}px)`,
  clipPath: clip,
  width: item.w,
  height: item.h,
  fontSize: item.fontSize,
  ...extra,
});

/** Colored tag chips along an item's bottom edge. */
export function TagChips({ tags }: { tags?: string[] }) {
  if (!tags?.length) return null;
  return (
    <div className="item-tags">
      {tags.map((t) => (
        <span key={t} className="item-tag" style={{ background: tagColor(t) }}>
          {t}
        </span>
      ))}
    </div>
  );
}

/**
 * A link card (title, description, the page's picture, site, open button), or,
 * with `embed`, the page itself: a video, design or document playing inside the
 * board. An embed only takes clicks after "Click to use" (so it can still be
 * selected and dragged by its body); it stops when deselected.
 */
export function LinkItem({ item, clip, dimmed }: { item: Item; clip?: string; dimmed: boolean }) {
  const site = domainOf(item.url);
  const src = item.embed ? embedUrl(item.url) : null;
  const selectedAlone = useBoard((s) => s.selected.length === 1 && s.selected[0] === item.id);
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!selectedAlone) setLive(false);
  }, [selectedAlone]);
  const dim = dimmed ? ' item--dimmed' : '';
  const open = (
    <a
      className="link__open"
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      data-ui
      title={`Open ${item.url}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      ↗
    </a>
  );

  if (src) {
    return (
      <div className={`item item--embed${dim}`} data-item-id={item.id} style={boxStyle(item, clip)}>
        <div className="embed__bar">
          <span className="embed__title">{item.text || site}</span>
          {open}
        </div>
        <div className="embed__frame">
          <iframe
            src={src}
            title={item.text || site}
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-forms"
            style={{ pointerEvents: live ? 'auto' : 'none' }}
          />
          {!live && (
            <button
              className="embed__use"
              data-ui
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                useBoard.getState().setSelected([item.id]);
                setLive(true);
              }}
            >
              ▶ Click to use
            </button>
          )}
        </div>
        <TagChips tags={item.tags} />
      </div>
    );
  }

  const image = item.preview?.image;
  return (
    <div className={`item item--link${image ? ' item--link-preview' : ''}${dim}`} data-item-id={item.id} style={boxStyle(item, clip)}>
      {image && (
        <img
          className="link__image"
          src={image}
          alt=""
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      )}
      <div className="link__row">
        <div className="link__body">
          <div className="link__title">{item.text || site}</div>
          {image && item.preview?.description && <div className="link__desc">{item.preview.description}</div>}
          <div className="link__site">{site}</div>
        </div>
        {open}
      </div>
      <TagChips tags={item.tags} />
    </div>
  );
}

export const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'To do', doing: 'Doing', done: 'Done' };

/** "Mon 3 Dec" for a YYYY-MM-DD date (local), and whether it is in the past. */
function dueText(due: string): { text: string; late: boolean } {
  const [y, m, d] = due.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return { text: date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }), late: date < today };
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** A task card: title (typed like a sticky), status, due date and assignee (set from its toolbar). */
export function TaskItem({ item, clip, editing, filterDim }: { item: Item; clip?: string; editing: boolean; filterDim: boolean }) {
  const status = item.status ?? 'todo';
  const due = item.due ? dueText(item.due) : null;
  return (
    <div
      className={`item item--task item--task-${status}${editing ? ' item--editing' : ''}${filterDim ? ' item--dimmed' : ''}`}
      data-item-id={item.id}
      style={boxStyle(item, clip)}
    >
      <div className="task__bar" />
      <div className="task__main">
        <div className="task__title">
          {editing ? (
            <TextEditor id={item.id} initial={item.text} runs={itemRuns(item)} placeholder="Task name" />
          ) : (
            <div className="item__text">{item.text || <span className="task__placeholder">Task name</span>}</div>
          )}
        </div>
        <div className="task__meta">
          <span className={`task__status task__status--${status}`}>{STATUS_LABEL[status]}</span>
          {due && <span className={`task__due${due.late && status !== 'done' ? ' task__due--late' : ''}`}>📅 {due.text}</span>}
          {item.assignee && (
            <span className="task__who" title={item.assignee}>
              {initials(item.assignee)}
            </span>
          )}
        </div>
        <TagChips tags={item.tags} />
      </div>
    </div>
  );
}

/**
 * An icon: a line drawing (iconLibrary.ts) in the item's color, filling the
 * top square of the box, with an optional one-line label under it (typed like a
 * frame title; while typing a new one it hangs below the box).
 */
export function IconItem({ item, clip, editing, filterDim }: { item: Item; clip?: string; editing: boolean; filterDim: boolean }) {
  const labelH = iconLabelH(item.fontSize);
  const size = Math.max(Math.min(item.w, item.h - (item.text ? labelH : 0)), 1);
  return (
    <div
      className={`item item--icon${editing ? ' item--editing' : ''}${filterDim ? ' item--dimmed' : ''}`}
      data-item-id={item.id}
      style={boxStyle(item, clip, { color: item.color })}
    >
      <svg
        className="icon__svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={iconPath(item.icon)} />
      </svg>
      {(editing || item.text) && (
        <div className="icon__label" style={{ top: size, height: labelH, lineHeight: `${labelH}px` }}>
          {editing ? <TextEditor id={item.id} initial={item.text} singleLine placeholder="Label" className="icon__label-text" /> : item.text}
        </div>
      )}
      <TagChips tags={item.tags} />
    </div>
  );
}

/** A code block: language label and the code in a monospace font, colored by language; typed as plain text. */
export function CodeItem({ item, clip, editing, filterDim }: { item: Item; clip?: string; editing: boolean; filterDim: boolean }) {
  const lang = item.lang ?? 'plain';
  const tokens = useMemo(() => highlight(item.text, lang), [item.text, lang]);
  const label = CODE_LANGS.find((l) => l.id === lang)?.label ?? lang;
  return (
    <div
      className={`item item--code${editing ? ' item--editing' : ''}${filterDim ? ' item--dimmed' : ''}`}
      data-item-id={item.id}
      style={boxStyle(item, clip, { background: item.fill, color: item.color })}
    >
      <div className="code__bar">
        <span className="code__dots" aria-hidden="true" />
        <span>{label}</span>
      </div>
      {editing ? (
        <TextEditor id={item.id} initial={item.text} placeholder="// Type or paste code" className="item__text code__text" />
      ) : (
        <pre className="code__text">
          {item.text ? tokens.map((t, i) => (t.kind ? <span key={i} className={`tok-${t.kind}`}>{t.text}</span> : t.text)) : <span className="code__placeholder">// Double-click to type code</span>}
        </pre>
      )}
      <TagChips tags={item.tags} />
    </div>
  );
}
