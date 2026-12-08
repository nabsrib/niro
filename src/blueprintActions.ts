import { create } from 'zustand';
import { useBoard } from './store';
import { readBlueprint, type ReadResult } from './blueprint';
import { buildBlueprint } from './blueprintBuild';
import { blueprintPrompt } from './blueprintPrompt';
import { insertTemplate } from './templateActions';
import type { BoardContent } from './boardFile';

/**
 * niro Blueprint on the page: the dialog's state, turning blueprint text into
 * board content and placing it (the same click-to-place preview as templates),
 * and the niro prompt as a copy or a file.
 */

/** The Blueprint dialog: open or not, and the text in its box (kept while it is closed). */
export const useBlueprint = create<{ open: boolean; text: string }>(() => ({ open: false, text: '' }));
export const openBlueprint = (text?: string) => useBlueprint.setState((s) => ({ open: true, text: text ?? s.text }));
export const toggleBlueprint = () => useBlueprint.setState((s) => ({ open: !s.open }));
export const closeBlueprint = () => useBlueprint.setState({ open: false });

const notice = (text: string, kind: 'info' | 'error' = 'info') => useBoard.getState().showNotice(text, kind);

export interface BlueprintResult extends ReadResult {
  /** The items it builds, or null when the text could not be used. */
  content: BoardContent | null;
}

/** Read blueprint text and build its board content (nothing is added to the board yet). */
export function tryBlueprint(text: string): BlueprintResult {
  const r = readBlueprint(text);
  if (!r.blueprint) return { ...r, content: null };
  try {
    const content = buildBlueprint(r.blueprint);
    return content.items.length ? { ...r, content } : { ...r, content: null, problems: [...r.problems, 'Nothing to draw: every block was empty.'] };
  } catch (err) {
    // A blueprint the builder can't handle must never break the board.
    console.error(err);
    return { ...r, content: null, problems: [...r.problems, 'niro could not lay this blueprint out.'] };
  }
}

/**
 * A blueprint was pasted on the board: start placing it. With problems it still
 * places what it could build and says how many fixes it made (the dialog lists
 * them); text that can't be used at all opens the dialog with the reason.
 */
export function pasteBlueprint(text: string) {
  const s = useBoard.getState();
  if (s.readOnly) return notice('This board is view only.');
  const r = tryBlueprint(text);
  useBlueprint.setState({ text });
  if (!r.content || !r.blueprint) {
    openBlueprint(text);
    return;
  }
  insertTemplate(r.content, r.blueprint.title);
  if (r.problems.length) {
    notice(`Built with ${r.problems.length} ${r.problems.length === 1 ? 'fix' : 'fixes'}: open Blueprint (More tools) to see them.`);
  }
}

/** The problems as a message to paste back to the AI, so it sends a corrected blueprint. */
export const problemsForAi = (problems: string[]) =>
  `niro could not use parts of that blueprint. Please send the whole blueprint again with these fixed:\n${problems.map((p) => `- ${p}`).join('\n')}`;

/** Put text on the clipboard and say so (or say why not). */
export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    notice(done);
  } catch {
    notice('Could not copy: the browser blocked the clipboard. Use Download instead.', 'error');
  }
}

export const copyPrompt = () => copyText(blueprintPrompt(), 'niro prompt copied. Paste it into your AI chat once, then ask for what you need.');

/** Save the niro prompt as a Markdown file (the same text as docs/niro-blueprint-prompt.md). */
export function downloadPrompt() {
  const doc = `# niro Blueprint prompt\n\nGive this to your AI (Claude, ChatGPT, Gemini…) once at the start of a chat, or save it as the chat's standing instructions. Then ask for a diagram or a board in your own words, copy the answer and paste it on a niro board (Ctrl+V).\n\n---\n\n${blueprintPrompt()}\n`;
  const url = URL.createObjectURL(new Blob([doc], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'niro-blueprint-prompt.md';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
