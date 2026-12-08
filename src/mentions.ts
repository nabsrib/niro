import type { CommentMessage, Item } from './types';

/**
 * @mentions in comments. Typing "@" in a comment suggests people (those on the
 * board now, the board's members, and past commenters); posting stores the
 * mentioned names on the message. Whoever is mentioned gets a notice (now, or
 * when they next open the board) and a dot on the pin until they open it.
 * Mentions are by name (presence has no account ids), so two people with the
 * same name both get it.
 */

/** The "@word" being typed right before the caret (its start and the text after "@"), or null. */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,30}(?: [^\s@]{0,30})?)$/.exec(before);
  if (!m) return null;
  return { start: before.length - m[2].length - 1, query: m[2] };
}

/** Names matching what was typed after "@" (start of any word, any case), best first. */
export function matchNames(names: string[], query: string): string[] {
  const q = query.toLowerCase();
  return names
    .filter((n) => !q || n.toLowerCase().startsWith(q) || n.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)))
    .slice(0, 6);
}

/** Which of `names` the text mentions ("@Name", any case). Longer names first, so "@Ann Lee" isn't just "Ann". */
export function mentionsIn(text: string, names: string[]): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    const needle = `@${n.toLowerCase()}`;
    let i = lower.indexOf(needle);
    while (i >= 0) {
      const after = lower[i + needle.length];
      if (!after || /[\s.,!?;:)]/.test(after)) {
        if (!found.includes(n)) found.push(n);
        break;
      }
      i = lower.indexOf(needle, i + 1);
    }
  }
  return found;
}

/** Text split into plain parts and @mention parts, for drawing the mentions highlighted. */
export function splitMentions(text: string, mentions: string[] | undefined): { text: string; mention: boolean }[] {
  if (!mentions?.length) return [{ text, mention: false }];
  const names = [...mentions].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`@(?:${names.join('|')})`, 'gi');
  const out: { text: string; mention: boolean }[] = [];
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), mention: false });
    out.push({ text: m[0], mention: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), mention: false });
  return out;
}

/** Messages on the board that mention `myName`, written by someone else. */
export function mentionsOf(items: Record<string, Item>, myName: string, me: string): { thread: string; msg: CommentMessage }[] {
  const name = myName.trim().toLowerCase();
  if (!name) return [];
  const out: { thread: string; msg: CommentMessage }[] = [];
  for (const id in items) {
    const it = items[id];
    if (it.type !== 'comment') continue;
    for (const msg of it.thread ?? []) {
      if (msg.author !== me && msg.mentions?.some((n) => n.toLowerCase() === name)) out.push({ thread: id, msg });
    }
  }
  return out;
}

// ---------- which mentions this person has seen (kept in this browser) ----------

const KEY = 'niro:mentions-seen';
let seen: Set<string> | null = null;

function load(): Set<string> {
  if (seen) return seen;
  try {
    seen = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]);
  } catch {
    seen = new Set();
  }
  return seen;
}

export const isSeen = (msgId: string) => load().has(msgId);

export function markSeen(msgIds: string[]) {
  const s = load();
  let changed = false;
  for (const id of msgIds) {
    if (s.has(id)) continue;
    s.add(id);
    changed = true;
  }
  if (!changed) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...s].slice(-2000)));
  } catch {
    // not remembered
  }
}
