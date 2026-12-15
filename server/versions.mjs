// Board history on the server: saved versions of a board, like git commits. Someone
// presses "Save version" with a message; the server takes the board as it is right
// now (from the live document, so it holds everyone's latest changes) and keeps it.
// Versions are never made on a timer; the page also saves one by itself right before
// a restore ("Before restoring …").
//
//   table board_version (one row per version: message, who, when, item count)
//   files server/data/versions/<board id>/<version id>.ydoc (the whole board as one Yjs update)
//
// Who may do what (roles from server/boards.mjs):
//   owner, editor (not guests): save a version, restore (the page does that), rename / delete their own
//   owner: rename / delete any version
//   anyone with access (viewers and guests too): list and open versions (to look, or to make a copy)

import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { HttpError } from './boards.mjs';

/** Versions kept per board; at the limit, old ones have to be deleted first. */
export const MAX_VERSIONS = 200;
/** A version moved from a browser into the account is sent whole, so it gets more room. */
export const VERSION_MAX_BYTES = 30 * 1024 * 1024;
const MAX_MESSAGE = 200;
const KINDS = new Set(['manual', 'before-restore']);
const SAFE_VERSION = /^[A-Za-z0-9_-]{8,40}$/;

export function setupVersionTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS board_version (
      id TEXT PRIMARY KEY,
      board_id TEXT NOT NULL,
      message TEXT NOT NULL,
      kind TEXT NOT NULL,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      item_count INTEGER NOT NULL,
      size INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS board_version_board ON board_version (board_id, created_at);
  `);
  // Added with the history timeline: an automatic "Before restoring" version names the version that was restored.
  const columns = db.prepare('PRAGMA table_info(board_version)').all().map((c) => c.name);
  if (!columns.includes('restore_of')) db.exec('ALTER TABLE board_version ADD COLUMN restore_of TEXT');
}

const newId = () => randomBytes(12).toString('base64url');
const isGuest = (user) => !!user.isAnonymous;

/**
 * `dataDir`: server/data. `roleOn(boardId, user)` → { board, role } (role null = no access).
 * `snapshot(boardId, user, role)` → { bytes, itemCount }: the live board right now.
 */
export function createVersions(db, { dataDir, roleOn, snapshot }) {
  const dirOf = (boardId) => join(dataDir, 'versions', boardId);
  const fileOf = (boardId, id) => join(dirOf(boardId), `${id}.ydoc`);

  const q = {
    // With each author's cursor color (user_settings, server/me.mjs), shown on their versions.
    list: db.prepare(
      'SELECT v.*, s.color AS author_color FROM board_version v LEFT JOIN user_settings s ON s.user_id = v.author_id WHERE v.board_id = ? ORDER BY v.created_at DESC',
    ),
    one: db.prepare(
      'SELECT v.*, s.color AS author_color FROM board_version v LEFT JOIN user_settings s ON s.user_id = v.author_id WHERE v.id = ? AND v.board_id = ?',
    ),
    count: db.prepare('SELECT count(*) AS n FROM board_version WHERE board_id = ?'),
    insert: db.prepare(
      'INSERT INTO board_version (id, board_id, message, kind, author_id, author_name, created_at, item_count, size, restore_of) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ),
    rename: db.prepare('UPDATE board_version SET message = ? WHERE id = ?'),
    del: db.prepare('DELETE FROM board_version WHERE id = ?'),
    delAll: db.prepare('DELETE FROM board_version WHERE board_id = ?'),
  };

  const view = (v) => ({
    id: v.id,
    message: v.message,
    kind: v.kind,
    authorId: v.author_id,
    authorName: v.author_name,
    createdAt: v.created_at,
    itemCount: v.item_count,
    ...(v.restore_of ? { restoreOf: v.restore_of } : {}),
    ...(v.author_color ? { authorColor: v.author_color } : {}),
  });

  const needAccess = (boardId, user) => {
    const { board, role } = roleOn(boardId, user);
    if (!board) throw new HttpError(404, 'That board doesn’t exist (it may have been deleted).');
    if (!role) throw new HttpError(403, 'You don’t have access to that board.');
    return role;
  };
  const needEditor = (boardId, user) => {
    const role = needAccess(boardId, user);
    if (isGuest(user)) throw new HttpError(403, 'Guests can look at versions and copy them, but not save or change them.');
    if (role !== 'owner' && role !== 'editor') throw new HttpError(403, 'Only the board’s owner and editors can save or restore versions.');
    return role;
  };
  const needVersion = (boardId, id) => {
    const v = SAFE_VERSION.test(id ?? '') ? q.one.get(id, boardId) : undefined;
    if (!v) throw new HttpError(404, 'That version doesn’t exist (it may have been deleted).');
    return v;
  };
  /** Rename / delete: the board's owner, or the person who saved it (still an editor). */
  const needOwnerOrAuthor = (boardId, user, v) => {
    const role = needEditor(boardId, user);
    if (role !== 'owner' && v.author_id !== user.id) throw new HttpError(403, 'Only the board’s owner or the person who saved it can change this version.');
  };
  const cleanMessage = (message, fallback) => {
    const m = typeof message === 'string' ? message.trim().replace(/\s+/g, ' ').slice(0, MAX_MESSAGE) : '';
    return m || fallback;
  };
  const roomFor = (boardId, n = 1) => {
    if (q.count.get(boardId).n + n > MAX_VERSIONS) {
      throw new HttpError(409, `This board already has ${MAX_VERSIONS} versions. Delete some old ones first.`);
    }
  };

  /** Write a version's file (temporary file first, so a crash never leaves half a version). */
  async function store(boardId, id, bytes) {
    await mkdir(dirOf(boardId), { recursive: true });
    const file = fileOf(boardId, id);
    await writeFile(`${file}.tmp`, bytes);
    await rename(`${file}.tmp`, file);
  }

  /**
   * /api/boards/<board id>/versions[/<version id> | /import]. `parts` = [boardId, 'versions', id?].
   * Returns [status, body].
   */
  async function handle(method, parts, body, user) {
    const [boardId, , id] = parts;

    if (!id) {
      if (method === 'GET') {
        needAccess(boardId, user);
        return [200, q.list.all(boardId).map(view)];
      }
      if (method === 'POST') {
        // Save a version: the live board as it is now.
        const role = needEditor(boardId, user);
        roomFor(boardId);
        const kind = KINDS.has(body.kind) ? body.kind : 'manual';
        const n = q.count.get(boardId).n + 1;
        const message = cleanMessage(body.message, `Version ${n}`);
        // "Before restoring": which version is being restored (the history shows the restore there).
        const restoreOf = kind === 'before-restore' && SAFE_VERSION.test(body.restoreOf ?? '') && q.one.get(body.restoreOf, boardId) ? body.restoreOf : null;
        const { bytes, itemCount } = await snapshot(boardId, user, role);
        const vid = newId();
        await store(boardId, vid, bytes);
        q.insert.run(vid, boardId, message, kind, user.id, String(user.name ?? '').slice(0, 60), Date.now(), itemCount, bytes.length, restoreOf);
        return [201, view(q.one.get(vid, boardId))];
      }
      throw new HttpError(405, 'Method not allowed.');
    }

    if (id === 'import') {
      // A board moving from a browser into the account brings its versions along (owner only).
      if (method !== 'POST') throw new HttpError(405, 'Method not allowed.');
      const role = needEditor(boardId, user);
      if (role !== 'owner') throw new HttpError(403, 'Only the board’s owner can bring versions in.');
      const list = Array.isArray(body.versions) ? body.versions : [];
      roomFor(boardId, list.length);
      let added = 0;
      // The browser's version ids become new ones here; restore links follow (oldest first, so the restored one is known).
      const newIds = new Map();
      // A link to a version sent in this request, or (sent earlier, the page maps it) one already here.
      const restoreLink = (id) =>
        typeof id !== 'string' ? null : newIds.get(id) ?? (SAFE_VERSION.test(id) && q.one.get(id, boardId) ? id : null);
      for (const v of list) {
        if (typeof v?.data !== 'string') continue;
        const bytes = Buffer.from(v.data, 'base64');
        if (!bytes.length) continue;
        const vid = newId();
        if (typeof v.id === 'string') newIds.set(v.id, vid);
        await store(boardId, vid, bytes);
        const at = Number.isFinite(v.createdAt) && v.createdAt > 0 && v.createdAt <= Date.now() ? v.createdAt : Date.now();
        const count = Number.isInteger(v.itemCount) && v.itemCount >= 0 ? v.itemCount : 0;
        q.insert.run(
          vid,
          boardId,
          cleanMessage(v.message, 'Version'),
          KINDS.has(v.kind) ? v.kind : 'manual',
          user.id,
          String(v.authorName || user.name || '').slice(0, 60),
          at,
          count,
          bytes.length,
          restoreLink(v.restoreOf),
        );
        added++;
      }
      return [200, { added, ids: Object.fromEntries(newIds) }];
    }

    const v = needVersion(boardId, id);
    if (method === 'GET') {
      // The version's content, as base64 text (the page reads it into a throwaway document).
      needAccess(boardId, user);
      const bytes = await readFile(fileOf(boardId, v.id));
      return [200, { ...view(v), data: bytes.toString('base64') }];
    }
    if (method === 'PATCH') {
      needOwnerOrAuthor(boardId, user, v);
      q.rename.run(cleanMessage(body.message, v.message), v.id);
      return [200, view(q.one.get(v.id, boardId))];
    }
    if (method === 'DELETE') {
      needOwnerOrAuthor(boardId, user, v);
      q.del.run(v.id);
      await unlink(fileOf(boardId, v.id)).catch((err) => {
        if (err.code !== 'ENOENT') throw err;
      });
      return [200, { ok: true }];
    }
    throw new HttpError(405, 'Method not allowed.');
  }

  /** The board was deleted: its versions go too. */
  async function removeAll(boardId) {
    q.delAll.run(boardId);
    await rm(dirOf(boardId), { recursive: true, force: true });
  }

  return { handle, removeAll };
}
