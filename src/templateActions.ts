import { create } from 'zustand';
import { collect, useBoard } from './store';
import { commitActiveEdit } from './editing';
import { parseBoard, type BoardContent } from './boardFile';
import { startPlacing } from './placing';
import { openKV, type KV } from './kv';
import type { Item } from './types';
import { useAccount } from './account';
import { templatesApi } from './api';
import { ensureOnServer } from './assets';

/**
 * Putting templates on the board, and "My templates": selections saved as
 * templates. Signed in with an account, they are kept with the account
 * (server/templates.mjs, `/api/templates`), so they are on every device;
 * templates saved in this browser before signing in move there. Signed out or
 * as a guest, they stay in this browser (kv key `templates`). Built-in
 * templates are in templates.ts.
 */

export interface SavedTemplate {
  id: string;
  name: string;
  createdAt: number;
  items: Item[];
  connectors: BoardContent['connectors'];
}

const KEY = 'templates';
/** Upper bound on saved templates (they live in the browser's storage). */
const MAX_SAVED = 100;

let kvPromise: Promise<KV> | null = null;
const store = () => (kvPromise ??= openKV());

/**
 * Your saved templates, newest first (loaded when the gallery first opens), and
 * where they are kept right now.
 */
export const useMyTemplates = create<{ list: SavedTemplate[]; loaded: boolean; source: 'browser' | 'account' }>(() => ({
  list: [],
  loaded: false,
  source: 'browser',
}));

/** The signed-in account (not a guest), whose templates are kept on the server. */
const accountUser = () => {
  const a = useAccount.getState();
  return a.status === 'signed-in' && a.user && !a.user.guest ? a.user : null;
};

const notice = (text: string, kind: 'info' | 'error' = 'info') => useBoard.getState().showNotice(text, kind);
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Pictures of image items in a template go to the server too, so the template works on other devices. */
const uploadPictures = (t: Pick<SavedTemplate, 'items'>) => {
  const ids = t.items.filter((it) => it.type === 'image' && it.src).map((it) => it.src!);
  if (ids.length) void ensureOnServer(ids);
};

/** Check saved data the same way as an imported file, so a broken entry can't break the board. */
function clean(raw: unknown): SavedTemplate | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.name !== 'string') return null;
  try {
    const { items, connectors } = parseBoard(JSON.stringify({ items: r.items, connectors: r.connectors }));
    return { id: r.id, name: r.name.slice(0, 80), createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0, items, connectors };
  } catch {
    return null;
  }
}

/** The templates kept in this browser. */
async function readLocal(): Promise<SavedTemplate[]> {
  try {
    const raw = await (await store()).get<unknown[]>(KEY);
    return Array.isArray(raw) ? raw.map(clean).filter((t): t is SavedTemplate => !!t) : [];
  } catch {
    return [];
  }
}

export async function loadMyTemplates() {
  const local = await readLocal();
  if (!accountUser()) {
    useMyTemplates.setState({ list: local, loaded: true, source: 'browser' });
    return;
  }
  try {
    let list = (await templatesApi.list()).map(clean).filter((t): t is SavedTemplate => !!t);
    // Templates saved in this browser before signing in move into the account.
    const left: SavedTemplate[] = [];
    let moved = 0;
    for (const t of local) {
      if (list.some((x) => x.id === t.id)) continue;
      try {
        await templatesApi.save(t);
        uploadPictures(t);
        list = [...list, t];
        moved++;
      } catch {
        left.push(t);
      }
    }
    if (local.length) await (await store()).set(KEY, left).catch(() => {});
    list.sort((a, b) => b.createdAt - a.createdAt);
    useMyTemplates.setState({ list, loaded: true, source: 'account' });
    if (moved) notice(`${moved} ${moved === 1 ? 'template' : 'templates'} from this browser ${moved === 1 ? 'is' : 'are'} now kept with your account.`);
  } catch {
    // Server unreachable: show what this browser has.
    useMyTemplates.setState({ list: local, loaded: true, source: 'browser' });
  }
}

// Signing in or out changes where the templates come from.
useAccount.subscribe((a, prev) => {
  if ((a.status !== prev.status || a.user?.id !== prev.user?.id) && useMyTemplates.getState().loaded) void loadMyTemplates();
});

/** Keep the list in this browser. */
async function saveList(list: SavedTemplate[]): Promise<boolean> {
  try {
    await (await store()).set(KEY, list);
    useMyTemplates.setState({ list });
    return true;
  } catch {
    notice('Could not save the template: the browser storage is full or blocked.', 'error');
    return false;
  }
}

/** Run a change on the account's templates, then show the new list; tells why when it fails. */
async function onAccount(change: () => Promise<unknown>, list: SavedTemplate[]): Promise<boolean> {
  try {
    await change();
    useMyTemplates.setState({ list });
    return true;
  } catch (err) {
    notice(`Could not save the template: ${errorText(err)}`, 'error');
    return false;
  }
}

/**
 * Start placing template content: a faded preview follows the pointer and a
 * click puts it there (placing.ts), like Miro. The zoom stays as it is.
 */
export function insertTemplate(content: BoardContent, name: string) {
  commitActiveEdit();
  const s = useBoard.getState();
  if (s.readOnly) return;
  if (!content.items.length && !content.connectors.length) return;
  startPlacing(content, name);
}

/**
 * Template content from the selection (frames bring their contents). Comment
 * pins, per-person frame hiding and slide numbers are left out.
 */
export function selectionContent(): BoardContent | null {
  const s = useBoard.getState();
  const clip = collect(s, s.selected);
  const rank = new Map(s.order.map((id, i) => [id, i]));
  const items = clip.items
    .filter((it) => it.type !== 'comment')
    .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
    .map((it) => {
      const copy: Item = { ...it };
      delete copy.hiddenBy;
      delete copy.slide;
      return copy;
    });
  const kept = new Set(items.map((it) => it.id));
  const connectors = clip.connectors.filter((c) =>
    [c.from, c.to].every((e) => e.kind === 'point' || kept.has(e.itemId)),
  );
  return items.length || connectors.length ? { items, connectors } : null;
}

/** Ask for a name and save the selection as one of your templates. */
export async function saveSelectionAsTemplate() {
  commitActiveEdit();
  const s = useBoard.getState();
  const content = selectionContent();
  if (!content) {
    s.showNotice('Select what you want to save as a template first.', 'error');
    return;
  }
  const name = window.prompt('Name for this template:', 'My template')?.trim();
  if (!name) return;
  if (!useMyTemplates.getState().loaded) await loadMyTemplates();
  const list = useMyTemplates.getState().list;
  if (list.length >= MAX_SAVED) {
    s.showNotice(`You can keep up to ${MAX_SAVED} templates. Delete one in Templates → My templates first.`, 'error');
    return;
  }
  const entry: SavedTemplate = {
    id: crypto.getRandomValues(new Uint32Array(2)).join('-'),
    name: name.slice(0, 80),
    createdAt: Date.now(),
    ...content,
  };
  const next = [entry, ...list];
  const inAccount = useMyTemplates.getState().source === 'account';
  const ok = inAccount ? await onAccount(() => templatesApi.save(entry), next) : await saveList(next);
  if (ok && inAccount) uploadPictures(entry);
  if (ok) s.showNotice(`Saved "${entry.name}" to My templates${inAccount ? ' (kept with your account)' : ''}.`);
}

export async function renameMyTemplate(id: string, name: string) {
  const trimmed = name.trim().slice(0, 80);
  if (!trimmed) return;
  const next = useMyTemplates.getState().list.map((t) => (t.id === id ? { ...t, name: trimmed } : t));
  if (useMyTemplates.getState().source === 'account') await onAccount(() => templatesApi.rename(id, trimmed), next);
  else await saveList(next);
}

export async function deleteMyTemplate(id: string) {
  const next = useMyTemplates.getState().list.filter((t) => t.id !== id);
  if (useMyTemplates.getState().source === 'account') await onAccount(() => templatesApi.remove(id), next);
  else await saveList(next);
}
