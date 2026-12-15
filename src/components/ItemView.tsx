import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { useBoard } from '../store';
import { FLEX_V, textAlign, textColor, textVAlign } from '../textStyle';
import { pathPoints, smoothPath } from '../pen';
import {
  commitActiveEdit,
  registerActiveEdit,
  registerRichEdit,
  unregisterActiveEdit,
  unregisterRichEdit,
  type RichEditApi,
} from '../editing';
import { clearStyles, domToRuns, runsToDom, styleAt, styleRange } from '../richEditor';
import { itemRuns, normalizeRuns, runCss } from '../richText';
import type { ItemType, RunStyle, TextRun } from '../types';
import { useAssetUrl } from '../hooks/useAssetUrl';
import {
  borderColor,
  borderDash,
  borderWidth,
  compartmentColor,
  compartmentLayout,
  isCompartmentShape,
  shapeOf,
  shapePath,
  stateDotPath,
  textInset,
} from '../shapes';
import { dashArray } from '../connectors';
import { zoomToRead } from '../cameraGlide';
import { nodeSide, treeChildren, treeDescendants } from '../trees';
import { useMyIdentity } from '../identity';
import { dimmedBy, useTagFilter } from '../tags';
import { useVersions } from '../versionState';
import { CodeItem, IconItem, LinkItem, TagChips, TaskItem } from './ContentItems';
import { TableItem } from './TableView';
import { FragmentItem, LifelineItem } from './SequenceItems';

/** CSS border style for each border pattern. */
const CSS_DASH = { solid: 'solid', dashed: 'dashed', dotted: 'dotted' } as const;

const PLACEHOLDER: Partial<Record<ItemType, string>> = { text: 'Type something' };

/** `clip`: CSS clip-path cutting off the parts outside a clipping frame (frames.ts `clipInsets`). */
export const ItemView = memo(function ItemView({ id, clip }: { id: string; clip?: string }) {
  const item = useBoard((s) => s.items[id]);
  const editing = useBoard((s) => s.editingId === id);
  // Mind map nodes: how many children (for the fold button).
  const kidCount = useBoard((s) => (s.items[id]?.tree ? (treeChildren(s.items).get(id)?.length ?? 0) : 0));
  const readOnly = useBoard((s) => s.readOnly);
  const me = useMyIdentity();
  // The search bar's tag filter: items without one of the picked tags fade back.
  const tagDimmed = useTagFilter((f) => dimmedBy(f.tags, item));
  // An opened version with "Only changes": everything that didn't change fades back too.
  const versionDimmed = useVersions((v) => v.keepClear !== null && !v.keepClear[id]);
  const dimmed = tagDimmed || versionDimmed;
  const ref = useRef<HTMLDivElement>(null);
  const type = item?.type;

  // Text items size their height to their content; keep the stored h in sync
  // so selection bounds and hit-testing stay accurate.
  useLayoutEffect(() => {
    if (type !== 'text') return;
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const s = useBoard.getState();
      const cur = s.items[id];
      const h = el.offsetHeight;
      if (cur && h > 0 && Math.abs(cur.h - h) > 0.5) s.updateItems({ [id]: { h } });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [id, type]);

  // Starting to type in something whose text is too small to read on screen: zoom in first.
  useEffect(() => {
    if (!editing) return;
    const it = useBoard.getState().items[id];
    if (!it || it.type === 'frame') return;
    const k = shapeOf(it);
    const size =
      it.type === 'rect' && isCompartmentShape(k) ? compartmentLayout(k, it.text, it.fontSize, borderWidth(it), it).fontSize : it.fontSize;
    zoomToRead(it, size);
  }, [editing, id]);

  if (!item) return null;

  if (item.type === 'path') {
    // The box itself ignores the pointer; only the stroke (plus a wider
    // invisible band) can be clicked, so big loops do not block what is inside.
    const d = smoothPath(pathPoints(item));
    return (
      <div
        className={`item item--path${item.highlight ? ' item--highlight' : ''}`}
        data-item-id={id}
        style={{ transform: `translate(${item.x}px, ${item.y}px)`, clipPath: clip, width: item.w, height: item.h }}
      >
        <svg width={item.w} height={item.h} className="path__svg">
          <path
            d={d}
            fill="none"
            stroke={item.color}
            strokeWidth={item.strokeWidth ?? 3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d={d} className="path__hit" />
        </svg>
      </div>
    );
  }

  if (item.type === 'frame') {
    return (
      <div
        ref={ref}
        className={`item item--frame${item.deck ? ' item--deck' : ''}`}
        data-item-id={id}
        style={{
          transform: `translate(${item.x}px, ${item.y}px)`, clipPath: clip,
          width: item.w,
          height: item.h,
          background: item.fill,
        }}
      >
        <div className="frame__title" data-frame-title title={editing ? undefined : 'Drag to move, double-click to rename'}>
          {editing ? (
            <TextEditor id={id} initial={item.text} singleLine className="frame__title-editor" />
          ) : (
            item.text || 'Frame'
          )}
        </div>
      </div>
    );
  }

  // Comment threads are drawn as pins in screen space (Comments.tsx).
  if (item.type === 'comment') return null;

  // Someone else's item made in private mode: a covered card until private mode ends (clicks pass through).
  if (item.privateBy && item.privateBy !== me) {
    return (
      <div
        className="item item--private"
        style={{ transform: `translate(${item.x}px, ${item.y}px)`, clipPath: clip, width: item.w, height: item.h }}
        title="Private until private mode ends"
      >
        <span>🔒</span>
      </div>
    );
  }

  if (item.type === 'link') return <LinkItem item={item} clip={clip} dimmed={dimmed} />;
  if (item.type === 'task') return <TaskItem item={item} clip={clip} editing={editing} filterDim={dimmed} />;
  if (item.type === 'code') return <CodeItem item={item} clip={clip} editing={editing} filterDim={dimmed} />;
  if (item.type === 'table') return <TableItem item={item} clip={clip} editing={editing} filterDim={dimmed} />;
  if (item.type === 'icon') return <IconItem item={item} clip={clip} editing={editing} filterDim={dimmed} />;
  if (item.type === 'lifeline') return <LifelineItem item={item} clip={clip} editing={editing} filterDim={dimmed} />;
  if (item.type === 'fragment') return <FragmentItem item={item} clip={clip} editing={editing} filterDim={dimmed} />;

  if (item.type === 'emoji') {
    // A big emoji filling its (square) box.
    return (
      <div
        className={`item item--emoji${dimmed ? ' item--dimmed' : ''}`}
        data-item-id={id}
        style={{
          transform: `translate(${item.x}px, ${item.y}px)`,
          clipPath: clip,
          width: item.w,
          height: item.h,
          fontSize: Math.min(item.w, item.h) * 0.8,
        }}
      >
        {item.text}
      </div>
    );
  }

  if (item.type === 'image') {
    return (
      <div
        className={`item item--image${dimmed ? ' item--dimmed' : ''}`}
        data-item-id={id}
        style={{ transform: `translate(${item.x}px, ${item.y}px)`, clipPath: clip, width: item.w, height: item.h }}
      >
        <AssetImage id={item.src} />
      </div>
    );
  }

  const isText = item.type === 'text';
  // Rectangles and ellipses: border color, width and pattern. Shapes other than a
  // plain rectangle are drawn as an SVG outline behind the text (shapes.ts).
  const kind = shapeOf(item);
  const bordered = item.type === 'rect' || item.type === 'ellipse';
  const svgShape = item.type === 'rect' && kind !== 'rect';
  const bw = bordered ? borderWidth(item) : 0;
  const inset = textInset(kind);
  // UML class boxes and database tables lay their text out in sections.
  const layout =
    svgShape && isCompartmentShape(kind) ? compartmentLayout(kind, item.text, item.fontSize, bw, { w: item.w, h: item.h }) : null;
  return (
    <div
      ref={ref}
      className={`item item--${item.type}${svgShape ? ' item--shape' : ''}${editing ? ' item--editing' : ''}${dimmed ? ' item--dimmed' : ''}`}
      data-item-id={id}
      style={{
        transform: `translate(${item.x}px, ${item.y}px)`, clipPath: clip,
        width: item.w,
        height: isText ? undefined : item.h,
        background: isText || svgShape ? 'transparent' : item.fill,
        ...(bordered && !svgShape
          ? { border: bw > 0 ? `${bw}px ${CSS_DASH[borderDash(item) ?? 'solid']} ${borderColor(item)}` : 'none' }
          : {}),
        ...(svgShape
          ? {
              paddingLeft: `calc(${inset.x * item.w}px + 0.6em)`,
              paddingRight: `calc(${inset.x * item.w}px + 0.6em)`,
              paddingTop: `calc(${inset.y * item.h}px + 0.3em)`,
              paddingBottom: `calc(${(inset.bottom ?? inset.y) * item.h}px + 0.3em)`,
            }
          : {}),
        color: textColor(item),
        // Class boxes and tables may shrink their text to fit (the editor uses the same size).
        fontSize: layout ? layout.fontSize : item.fontSize,
        fontWeight: item.bold ? 700 : undefined,
        fontStyle: item.italic ? 'italic' : undefined,
        textDecoration: item.underline ? 'underline' : undefined,
        textAlign: layout ? 'left' : textAlign(item),
        alignItems: isText ? undefined : layout ? 'flex-start' : FLEX_V[textVAlign(item)],
      }}
    >
      {svgShape && !layout && (
        <svg className="shape__svg" width={item.w} height={item.h} aria-hidden="true">
          <path
            d={shapePath(kind, item.w, item.h, bw / 2)}
            fill={item.fill}
            stroke={bw > 0 ? borderColor(item) : 'none'}
            strokeWidth={bw}
            strokeDasharray={dashArray(borderDash(item), bw)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* UML end state: a filled dot inside the ring. */}
          {stateDotPath(kind, item.w, item.h) && <path d={stateDotPath(kind, item.w, item.h)!} fill={borderColor(item)} />}
        </svg>
      )}
      {layout && (
        <svg className="shape__svg" width={item.w} height={item.h} aria-hidden="true">
          {/* A table: white body under a header band in the item's color. A class: all in its color. */}
          <rect x={bw / 2} y={bw / 2} width={Math.max(item.w - bw, 0)} height={Math.max(item.h - bw, 0)} fill={kind === 'entity' ? '#FFFFFF' : item.fill} />
          {kind === 'entity' && (
            <rect x={bw / 2} y={bw / 2} width={Math.max(item.w - bw, 0)} height={Math.max(Math.min(layout.headerH, item.h - bw) - bw / 2, 0)} fill={item.fill} />
          )}
          {layout.dividers.map((y, i) =>
            y < item.h ? <line key={i} x1={0} x2={item.w} y1={y} y2={y} stroke={borderColor(item)} strokeWidth={Math.max(bw, 1)} /> : null,
          )}
          {bw > 0 && (
            <path
              d={shapePath(kind, item.w, item.h, bw / 2)}
              fill="none"
              stroke={borderColor(item)}
              strokeWidth={bw}
              strokeDasharray={dashArray(borderDash(item), bw)}
            />
          )}
        </svg>
      )}
      {editing ? (
        <TextEditor id={id} initial={item.text} runs={itemRuns(item)} placeholder={PLACEHOLDER[item.type]} />
      ) : layout ? (
        <div className="compartments">
          {layout.lines.map((l, i) => (
            <div
              key={i}
              className="compartments__line"
              style={{
                top: l.y,
                left: layout.padX,
                right: layout.padX,
                height: layout.lineH,
                lineHeight: `${layout.lineH}px`,
                fontWeight: l.header ? 700 : undefined,
                textAlign: l.header ? 'center' : 'left',
                color: compartmentColor(item, l.header),
              }}
            >
              {l.text}
            </div>
          ))}
        </div>
      ) : (
        <div className="item__text">
          {kidCount > 0 && <TreeToggle id={id} collapsed={!!item.tree?.collapsed} readOnly={readOnly} />}
          {item.rich
            ? item.rich.map((r, i) => (
                <span key={i} style={runCss(r)}>
                  {r.text}
                </span>
              ))
            : item.text}
        </div>
      )}
      <TagChips tags={item.tags} />
    </div>
  );
});

/**
 * Inline text editor; saves through `finishEditing` on blur, Esc or Ctrl+Enter.
 * With `runs` it edits rich text (stickies, shapes, text items): the toolbar
 * can style the selected part while typing. Without, it is plain text
 * (connector labels, frame titles).
 */
/** An image item's picture, or a placeholder while it loads (or if it is missing). */
function AssetImage({ id }: { id?: string }) {
  const url = useAssetUrl(id);
  if (!url) return <div className="image__placeholder">{id ? 'Loading image…' : 'Missing image'}</div>;
  return <img className="image__img" src={url} alt="" draggable={false} />;
}

/**
 * Fold button on a mind map node with children: "–" (shown on hover) folds its
 * branch away, "+N" (always shown) brings the N hidden nodes back. It sits on
 * the edge the branch grows from.
 */
function TreeToggle({ id, collapsed, readOnly }: { id: string; collapsed: boolean; readOnly: boolean }) {
  const items = useBoard.getState().items;
  const side = nodeSide(items, id);
  const hidden = collapsed ? treeDescendants(items, [id]).length : 0;
  if (readOnly && !collapsed) return null;
  return (
    <button
      className={`tree-toggle tree-toggle--${side}${collapsed ? ' tree-toggle--folded' : ''}`}
      data-ui
      disabled={readOnly}
      title={collapsed ? `Show ${hidden} hidden` : 'Fold this branch'}
      aria-label={collapsed ? `Show ${hidden} hidden` : 'Fold this branch'}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        useBoard.getState().toggleCollapse(id);
      }}
    >
      {collapsed ? `+${hidden}` : '–'}
    </button>
  );
}

/** Item whose box already grew in the current edit (its growth is one undo step). */
let grownEdit: string | null = null;

/**
 * Typing more than fits in a shape (rectangles, shapes, ellipses, class boxes,
 * tables): the box grows taller, keeping its top, so nothing is hidden.
 * Miro hides the overflow instead; growing is what people ask it for.
 */
function growToFit(id: string, el: HTMLElement) {
  const s = useBoard.getState();
  const it = s.items[id];
  if (!it || it.locked || !['rect', 'ellipse', 'task', 'code'].includes(it.type)) return;
  // A UML class box or database table: taller as rows are typed, so its text keeps its size
  // (otherwise the layout would shrink the text to fit).
  const kind = shapeOf(it);
  if (it.type === 'rect' && isCompartmentShape(kind)) {
    const need = compartmentLayout(kind, el.innerText.replace(/\n$/, ''), it.fontSize, borderWidth(it)).height;
    if (need <= it.h + 0.5) return;
    if (grownEdit !== id) {
      s.checkpoint();
      grownEdit = id;
    }
    s.updateItems({ [id]: { h: Math.ceil(need) } });
    if (it.tree) s.layoutDecks();
    return;
  }
  const over = el.scrollHeight - el.clientHeight;
  if (over <= 1) return;
  // Shapes keep some of their height clear around the text (textInset), so grow by more.
  const ins = textInset(shapeOf(it));
  const share = Math.max(1 - ins.y - (ins.bottom ?? ins.y), 0.2) * (it.type === 'ellipse' ? 0.75 : 1);
  if (grownEdit !== id) {
    s.checkpoint();
    grownEdit = id;
  }
  s.updateItems({ [id]: { h: it.h + Math.ceil(over / share) + 4 } });
  // A mind map node that grew pushes its neighbours apart.
  if (it.tree) s.layoutDecks();
}

export function TextEditor({
  id,
  initial,
  runs,
  placeholder,
  singleLine = false,
  className = 'item__text',
}: {
  id: string;
  initial: string;
  /** Rich text to edit; omit for a plain-text editor. */
  runs?: TextRun[];
  placeholder?: string;
  /** Enter commits instead of inserting a newline. */
  singleLine?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rich = !!runs;

  useEffect(() => {
    const el = ref.current!;
    grownEdit = null;
    if (runs) runsToDom(el, runs);
    else el.innerText = initial;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);

    // Remember the selection inside the editor: the toolbar's size menu takes
    // focus, and styling must still apply to what was selected.
    let saved: Range | null = range.cloneRange();
    const onSelection = () => {
      const s = window.getSelection();
      if (s && s.rangeCount && el.contains(s.getRangeAt(0).commonAncestorContainer)) saved = s.getRangeAt(0).cloneRange();
    };
    const select = (r: Range) => {
      el.focus();
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(r);
      saved = r.cloneRange();
    };
    const api: RichEditApi = {
      id,
      apply: (patch) => {
        const r = saved;
        const keys = (Object.keys(patch) as (keyof RunStyle)[]).filter((k) => patch[k] !== undefined);
        if (!r || r.collapsed || !el.contains(r.commonAncestorContainer)) {
          clearStyles(el, keys);
          if (r) select(r);
          return false;
        }
        select(styleRange(r, patch));
        return true;
      },
      current: () => styleAt(el, saved?.startContainer ?? null),
    };

    let done = false;
    const commit = () => {
      if (done) return;
      done = true;
      unregisterActiveEdit(commit);
      if (runs) {
        const { text, runs: next } = domToRuns(el);
        useBoard.getState().finishEditing(id, text, normalizeRuns(next) ?? null);
      } else {
        useBoard.getState().finishEditing(id, el.innerText.replace(/\n$/, ''));
      }
    };
    // Focus moving to the text toolbar (e.g. its size menu) keeps the editor open.
    const onBlur = (e: FocusEvent) => {
      if ((e.relatedTarget as Element | null)?.closest?.('[data-text-toolbar]')) return;
      commit();
    };
    registerActiveEdit(commit);
    if (runs) {
      registerRichEdit(api);
      document.addEventListener('selectionchange', onSelection);
    }
    el.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('blur', onBlur);
      document.removeEventListener('selectionchange', onSelection);
      unregisterRichEdit(api);
      unregisterActiveEdit(commit);
      // Real unmount (not a StrictMode re-run): make sure the text is saved.
      if (!el.isConnected) commit();
    };
    // `initial` / `runs` are only read on mount; later changes must not reset the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return (
    <div
      ref={ref}
      data-editor
      data-placeholder={placeholder}
      className={`${className} item__editor`}
      contentEditable={rich ? 'true' : 'plaintext-only'}
      suppressContentEditableWarning
      spellCheck={false}
      onInput={() => ref.current && growToFit(id, ref.current)}
      onKeyDown={(e) => {
        e.stopPropagation();
        // Code block: Tab indents (two spaces) instead of leaving the editor.
        if (e.key === 'Tab' && !e.shiftKey && useBoard.getState().items[id]?.type === 'code') {
          e.preventDefault();
          document.execCommand('insertText', false, '  ');
          return;
        }
        // Mind map node: Tab adds a child, Enter a sibling (Shift+Enter is a new line), then type on.
        const plainEnter = e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
        if ((e.key === 'Tab' || plainEnter) && useBoard.getState().items[id]?.tree) {
          e.preventDefault();
          commitActiveEdit();
          ref.current?.blur();
          useBoard.getState().addTreeNode(id, e.key === 'Tab' ? 'child' : 'sibling');
          return;
        }
        if (e.key === 'Escape' || (e.key === 'Enter' && (singleLine || e.ctrlKey || e.metaKey))) {
          e.preventDefault();
          commitActiveEdit();
          ref.current?.blur();
          return;
        }
        // Rich editor: Enter adds a line break (not a new <div>).
        if (rich && e.key === 'Enter') {
          e.preventDefault();
          document.execCommand('insertLineBreak');
        }
      }}
      onPaste={(e) => {
        if (!rich) return;
        // Paste as plain text, in the style at the caret.
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
      }}
    />
  );
}
