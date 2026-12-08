import { useEffect, useMemo, useState } from 'react';
import { useBoard } from '../store';
import { collectExport, contentToSvg } from '../exportImage';
import { measureText } from '../exportActions';
import type { BoardContent } from '../boardFile';
import {
  closeBlueprint,
  copyPrompt,
  copySelectionAsBlueprint,
  copyText,
  downloadPrompt,
  problemsForAi,
  tryBlueprint,
  useBlueprint,
} from '../blueprintActions';
import { BLUEPRINT_EXAMPLE } from '../blueprintPrompt';
import { insertTemplate } from '../templateActions';

const PREVIEW = { w: 560, h: 300 };

/** A picture of what a blueprint builds (drawn like an image export), as an SVG data URL. */
function preview(content: BoardContent): string | null {
  const items = Object.fromEntries(content.items.map((it) => [it.id, it]));
  const order = content.items.map((it) => it.id);
  const conns = Object.fromEntries(content.connectors.map((c) => [c.id, c]));
  const first = collectExport({ kind: 'board' }, items, order, conns, []);
  if (!first) return null;
  const k = Math.min(PREVIEW.w / first.bounds.w, PREVIEW.h / first.bounds.h, 1);
  const ex = collectExport({ kind: 'board' }, items, order, conns, [], k) ?? first;
  const svg = contentToSvg(ex, items, { textMode: 'lines', measure: measureText, background: null, pxPerUnit: k });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * niro Blueprint (More tools, Shift+B, or the board's right-click menu): build
 * a board from text an AI wrote. Copy the niro prompt into your AI chat, ask for
 * what you need, paste the answer here (or straight onto the board): a preview
 * shows what it builds and lists anything niro had to fix or skip; "Place on
 * the board" then lets you click where it goes.
 */
export function BlueprintDialog() {
  const open = useBlueprint((s) => s.open);
  if (!open) return null;
  return <Dialog />;
}

function Dialog() {
  const text = useBlueprint((s) => s.text);
  const readOnly = useBoard((s) => s.readOnly);
  const hasSelection = useBoard((s) => s.selected.length > 0);
  // The text the preview shows. It follows the box a moment after typing stops, at once after a
  // paste, and whenever "Update preview" is clicked (`tick` redraws even when the text is the same).
  const [shown, setShown] = useState(text);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(text), 350);
    return () => window.clearTimeout(t);
  }, [text]);
  const result = useMemo(() => (shown.trim() ? tryBlueprint(shown) : null), [shown, tick]);
  const picture = useMemo(() => (result?.content ? preview(result.content) : null), [result]);
  const stale = shown !== text;
  const setText = (t: string) => useBlueprint.setState({ text: t });
  /** Put new text in the box and show its preview right away. */
  const replace = (t: string) => {
    setText(t);
    setShown(t);
    setTick((n) => n + 1);
  };

  // Esc closes the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      closeBlueprint();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const place = () => {
    if (!result?.content || !result.blueprint) return;
    closeBlueprint();
    insertTemplate(result.content, result.blueprint.title);
  };
  const count = result?.content ? `${result.content.items.length} item${result.content.items.length === 1 ? '' : 's'}, ${result.content.connectors.length} line${result.content.connectors.length === 1 ? '' : 's'}` : '';

  return (
    <div className="modal-backdrop" data-ui onPointerDown={(e) => e.target === e.currentTarget && closeBlueprint()}>
      <div className="export-dialog blueprint" role="dialog" aria-label="niro Blueprint">
        <div className="export-dialog__header">
          <span>niro Blueprint: build a board from AI text</span>
          <button className="icon-btn icon-btn--sm" aria-label="Close" onClick={closeBlueprint}>
            ×
          </button>
        </div>
        <ol className="blueprint__steps">
          <li>
            Give your AI (Claude, ChatGPT…) the niro prompt, once per chat:{' '}
            <button className="btn btn--primary" onClick={() => void copyPrompt()}>
              Copy the niro prompt
            </button>{' '}
            <button className="btn" onClick={downloadPrompt} title="The same prompt as a file, to keep or to save as your AI's standing instructions">
              Download as a file
            </button>
          </li>
          <li>Ask it for what you need in your own words: a flowchart, a sequence diagram, a kanban, a table of risks…</li>
          <li>Copy its answer and paste it below, or straight onto the board with Ctrl+V.</li>
        </ol>
        <textarea
          className="blueprint__text"
          value={text}
          placeholder={'Paste the AI’s answer here: a niro blueprint ({ "niro": 1, … }) or Mermaid text (flowchart TD …).'}
          aria-label="Blueprint text"
          spellCheck={false}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          // A pasted answer replaces what was in the box (pasting a second answer after the first
          // would leave niro reading the first one).
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text/plain');
            if (!pasted.trim()) return;
            e.preventDefault();
            replace(pasted);
          }}
        />
        <div className="blueprint__bar">
          <button className="btn" onClick={() => replace(text)} title="Read the text in the box again and redraw the preview">
            Update preview
          </button>
          <button className="btn" disabled={!text} onClick={() => replace('')} title="Empty the box">
            Clear
          </button>
          <button
            className="btn"
            disabled={!hasSelection}
            title={hasSelection ? 'Copy what is selected on the board as a blueprint, to paste into your AI chat and ask for changes' : 'Select something on the board first'}
            onClick={() => void copySelectionAsBlueprint()}
          >
            Copy the selection as a blueprint
          </button>
          {stale && <span className="blueprint__stale">Updating…</span>}
        </div>
        <div className="blueprint__preview">
          {picture ? (
            <img src={picture} alt="Preview of the blueprint" draggable={false} />
          ) : (
            <span className="blueprint__empty">
              {result ? 'This text can’t be used as a blueprint yet (see below).' : 'The preview shows here.'}{' '}
              {!text.trim() && (
                <button className="link-btn" onClick={() => replace(BLUEPRINT_EXAMPLE)}>
                  Try an example
                </button>
              )}
            </span>
          )}
        </div>
        {result && result.problems.length > 0 && (
          <div className="blueprint__problems">
            <div className="blueprint__problems-head">
              <strong>
                {result.content ? `Built with ${result.problems.length} ${result.problems.length === 1 ? 'fix' : 'fixes'}` : 'niro can’t build this'}
              </strong>
              <button className="btn" onClick={() => void copyText(problemsForAi(result.problems), 'Copied. Paste it into your AI chat to get a corrected blueprint.')}>
                Copy problems for your AI
              </button>
            </div>
            <ul>
              {result.problems.slice(0, 12).map((p, i) => (
                <li key={i}>{p}</li>
              ))}
              {result.problems.length > 12 && <li>…and {result.problems.length - 12} more.</li>}
            </ul>
          </div>
        )}
        <div className="export-dialog__footer">
          <span className="blueprint__count">{count}</span>
          <button className="btn" onClick={closeBlueprint}>
            Close
          </button>
          <button
            className="btn btn--primary"
            disabled={!result?.content || readOnly}
            title={readOnly ? 'This board is view only' : 'Then click the board where it should go'}
            onClick={place}
          >
            Place on the board
          </button>
        </div>
      </div>
    </div>
  );
}
