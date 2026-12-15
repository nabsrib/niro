// Notifications kept for each account: things that happened to you while you might not
// be on the board (or not online), shown as a popup and in the bell list on the page.
//
//   shared     someone shared a board with you (invited you as editor / viewer)
//   role       your role on a board changed
//   removed    the owner removed you from a board
//   deleted    the owner deleted a board you were a member of
//   link-open  (to the owner) someone opened your board through its link for the first time
//
// The page asks for them (GET /api/notifications) every 30 s, on window focus and when the
// boards menu opens. Live events on the board you have open (people joining, versions saved
// by others, @mentions) don't go through here: the page sees them itself.

import { randomBytes } from 'node:crypto';
import { HttpError } from './boards.mjs';

/** Kept per person: older ones are dropped. */
const KEEP = 100;
const KINDS = new Set(['shared', 'role', 'removed', 'deleted', 'link-open']);

export function setupNotificationTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notification (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      board_id TEXT,
      board_name TEXT,
      from_name TEXT,
      role TEXT,
      created_at INTEGER NOT NULL,
      read_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS notification_user ON notification (user_id, created_at);
  `);
}

export function createNotifications(db) {
  const q = {
    insert: db.prepare(
      'INSERT INTO notification (id, user_id, kind, board_id, board_name, from_name, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ),
    list: db.prepare('SELECT * FROM notification WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'),
    unread: db.prepare('SELECT count(*) AS n FROM notification WHERE user_id = ? AND read_at IS NULL'),
    readAll: db.prepare('UPDATE notification SET read_at = ? WHERE user_id = ? AND read_at IS NULL'),
    readOne: db.prepare('UPDATE notification SET read_at = ? WHERE user_id = ? AND id = ? AND read_at IS NULL'),
    trim: db.prepare(
      'DELETE FROM notification WHERE user_id = ?1 AND id NOT IN (SELECT id FROM notification WHERE user_id = ?1 ORDER BY created_at DESC LIMIT ?2)',
    ),
  };

  const view = (n) => ({
    id: n.id,
    kind: n.kind,
    boardId: n.board_id,
    boardName: n.board_name ?? '',
    from: n.from_name ?? '',
    role: n.role,
    at: n.created_at,
    read: n.read_at !== null,
  });

  /** Tell `userId` something happened. `data`: { boardId, boardName, from, role }. Never throws. */
  function notify(userId, kind, data = {}) {
    if (!userId || !KINDS.has(kind)) return;
    try {
      q.insert.run(
        randomBytes(12).toString('base64url'),
        userId,
        kind,
        data.boardId ?? null,
        String(data.boardName ?? '').slice(0, 100),
        String(data.from ?? '').slice(0, 60),
        data.role ?? null,
        Date.now(),
      );
      q.trim.run(userId, KEEP);
    } catch (err) {
      console.error('Could not save a notification:', err);
    }
  }

  /** /api/notifications: GET the latest (and how many are unread); POST { read: 'all' | [ids] } marks them read. */
  async function handle(method, body, user) {
    if (method === 'GET') return [200, { list: q.list.all(user.id).map(view), unread: q.unread.get(user.id).n }];
    if (method === 'POST') {
      const now = Date.now();
      if (body.read === 'all') {
        q.readAll.run(now, user.id);
      } else if (Array.isArray(body.read)) {
        for (const id of body.read.slice(0, 100)) {
          if (typeof id === 'string') q.readOne.run(now, user.id, id);
        }
      } else {
        throw new HttpError(400, 'Say which notifications were read.');
      }
      return [200, { unread: q.unread.get(user.id).n }];
    }
    throw new HttpError(405, 'Method not allowed.');
  }

  return { notify, handle };
}
