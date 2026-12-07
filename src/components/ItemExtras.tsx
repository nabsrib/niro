import { useEffect, useMemo, useState } from 'react';
import { boardsApi } from '../api';
import { useBoard } from '../store';
import { usePresence } from '../collab/connection';
import { boardTags, normalizeTag, retagFilter, tagColor } from '../tags';
import { CODE_LANGS } from '../codeHighlight';
import { embedUrl, toggleEmbed } from '../links';
import { TASK_STATUSES, type Item } from '../types';
import { STATUS_LABEL } from './ContentItems';
import { Icons } from './Icons';
import { openIconPanel, toggleIconLabel } from '../iconActions';

/**
 * Selection toolbar parts for the newer items: task card fields, code block
 * language, link card / embed switch, and tags.
 */

/** Names of the open board's members (owner included), for a board kept with an account; else none. */
function useBoardMembers(): string[] {
  const boardId = useBoard((s) => s.boardId);
  const role = useBoard((s) => s.boards.find((b) => b.id === s.boardId)?.role);
  const [members, setMembers] = useState<string[]>([]);
  useEffect(() => {
    setMembers([]);
    if (!boardId || !role) return;
    let alive = true;
    boardsApi
      .members(boardId)
      .then((list) => alive && setMembers(list.map((m) => m.name).filter(Boolean)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [boardId, role]);
  return members;
}

/** Status, due date and assignee of one task card (each change one undo step). */
export function TaskFields({ item }: { item: Item }) {
  const s = useBoard.getState();
  const peers = usePresence((p) => p.peers);
  const me = usePresence((p) => p.me);
  const items = useBoard((st) => st.items);
  const members = useBoardMembers();
  // Names to pick from: the board's members (a board kept with an account), people on the board
  // now, and names already on task cards.
  const names = useMemo(() => {
    const set = new Set<string>([...members, me.name, ...peers.map((p) => p.user.name)].map((n) => n.replace(/ \(guest\)$/, '')));
    for (const id in items) if (items[id].assignee) set.add(items[id].assignee!);
    return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [peers, me, items, members]);
  const status = item.status ?? 'todo';
  return (
    <>
      <div className="segmented" role="group" aria-label="Status">
        {TASK_STATUSES.map((st) => (
          <button key={st} className={status === st ? 'is-active' : ''} aria-pressed={status === st} onClick={() => s.restyleItems([item.id], () => ({ status: st }))}>
            {STATUS_LABEL[st]}
          </button>
        ))}
      </div>
      <input
        type="date"
        className="font-size task-date"
        title="Due date"
        aria-label="Due date"
        value={item.due ?? ''}
        onChange={(e) => s.restyleItems([item.id], () => ({ due: e.target.value || undefined }))}
      />
      <input
        className="font-size task-who"
        list="niro-assignees"
        placeholder="Assignee"
        title="Who does it: pick a board member or type a name"
        aria-label="Assignee"
        defaultValue={item.assignee ?? ''}
        key={item.id + (item.assignee ?? '')}
        onBlur={(e) => {
          const v = e.target.value.trim().slice(0, 60);
          if (v !== (item.assignee ?? '')) s.restyleItems([item.id], () => ({ assignee: v || undefined }));
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <datalist id="niro-assignees">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </>
  );
}

/** Language of one code block (for its colors). */
export function CodeLang({ item }: { item: Item }) {
  return (
    <select
      className="font-size line-select"
      value={item.lang ?? 'plain'}
      title="Language"
      aria-label="Language"
      onChange={(e) => {
        useBoard.getState().restyleItems([item.id], () => ({ lang: e.target.value }));
        e.currentTarget.blur();
      }}
    >
      {CODE_LANGS.map((l) => (
        <option key={l.id} value={l.id}>
          {l.label}
        </option>
      ))}
    </select>
  );
}

/** Switch a link card between a card and the page itself (only for sites that allow embedding). */
export function EmbedSwitch({ item }: { item: Item }) {
  if (!item.embed && !embedUrl(item.url)) return null;
  return (
    <button className={`btn embed-switch${item.embed ? ' is-on' : ''}`} title="Show the page inside the board, or as a card" onClick={() => toggleEmbed(item.id)}>
      {item.embed ? 'Show as card' : '▶ Show inside the board'}
    </button>
  );
}

/** Tags menu for the selected items: tick existing board tags, or type a new one (Enter). One undo step each. */
export function TagMenu({ ids }: { ids: string[] }) {
  const items = useBoard((s) => s.items);
  const [text, setText] = useState('');
  const targets = ids.map((id) => items[id]).filter((it): it is Item => !!it && it.type !== 'frame' && it.type !== 'comment');
  const all = boardTags(items);
  const has = (tag: string) => targets.length > 0 && targets.every((it) => it.tags?.includes(tag));
  const set = (tag: string, on: boolean) =>
    useBoard.getState().restyleItems(
      targets.map((it) => it.id),
      (it) => {
        const next = on ? [...new Set([...(it.tags ?? []), tag])] : (it.tags ?? []).filter((t) => t !== tag);
        return { tags: next.length ? next : undefined };
      },
    );
  const add = () => {
    const tag = normalizeTag(text);
    if (tag) set(tag, true);
    setText('');
  };
  return (
    <div className="tag-menu">
      <input
        autoFocus
        value={text}
        placeholder="New tag, then Enter"
        aria-label="New tag"
        maxLength={30}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add();
          }
        }}
      />
      {all.length > 0 && (
        <div className="tag-menu__list">
          {all.map(({ tag, count }) => (
            <label key={tag} className="tag-menu__row">
              <input type="checkbox" checked={has(tag)} onChange={(e) => set(tag, e.target.checked)} />
              <span className="item-tag" style={{ background: tagColor(tag) }}>
                {tag}
              </span>
              <span className="tag-menu__count">{count}</span>
              <button
                type="button"
                className="tag-menu__edit"
                title={`Rename “${tag}” everywhere on this board`}
                aria-label={`Rename tag ${tag}`}
                onClick={(e) => {
                  e.preventDefault();
                  const next = normalizeTag(window.prompt(`Rename the tag “${tag}” on all ${count} ${count === 1 ? 'item' : 'items'}:`, tag) ?? '');
                  if (!next || next === tag) return;
                  useBoard.getState().renameTag(tag, next);
                  retagFilter(tag, next);
                }}
              >
                <Icons.pencil />
              </button>
              <button
                type="button"
                className="tag-menu__edit"
                title={`Remove “${tag}” from every item on this board`}
                aria-label={`Delete tag ${tag}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (!window.confirm(`Remove the tag “${tag}” from all ${count} ${count === 1 ? 'item' : 'items'} on this board?

Ctrl+Z brings it back.`)) return;
                  useBoard.getState().deleteTag(tag);
                  retagFilter(tag, null);
                }}
              >
                ×
              </button>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Icons: swap the icon (opens the icon panel, whose clicks then replace it) and add / remove the label. */
export function IconTools({ items }: { items: Item[] }) {
  const one = items.length === 1 ? items[0] : null;
  return (
    <>
      <button className="icon-btn" title="Replace icon (pick another in the icon panel)  W" aria-label="Replace icon" onClick={openIconPanel}>
        <Icons.icons />
      </button>
      {one && (
        <button
          className={`icon-btn${one.text ? ' icon-btn--active' : ''}`}
          title={one.text ? 'Remove the label' : 'Add a label under the icon'}
          aria-label={one.text ? 'Remove the label' : 'Add a label'}
          aria-pressed={!!one.text}
          onClick={() => toggleIconLabel(one)}
        >
          <Icons.text />
        </button>
      )}
    </>
  );
}
