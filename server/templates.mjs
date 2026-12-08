// "My templates" kept with your account, so they are on every device you sign in on.
// GET /api/templates (your list, newest first), POST /api/templates (save one, same id =
// replace), PATCH /api/templates/<id> { name }, DELETE /api/templates/<id>.
// A template is board content (items and connectors) as JSON; the page checks it like an
// imported file before using it, so the server only stores and returns it.

import { HttpError } from './boards.mjs';

/** Most templates one account keeps, and the size of one template (request body). */
const MAX_TEMPLATES = 100;
export const TEMPLATE_MAX_BYTES = 2 * 1024 * 1024;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function createTemplates(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_template (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, id)
    )
  `);
  const q = {
    list: db.prepare('SELECT id, name, content, created_at FROM user_template WHERE user_id = ? ORDER BY created_at DESC'),
    count: db.prepare('SELECT count(*) AS n FROM user_template WHERE user_id = ?'),
    one: db.prepare('SELECT id FROM user_template WHERE user_id = ? AND id = ?'),
    save: db.prepare(
      'INSERT INTO user_template (user_id, id, name, content, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, id) DO UPDATE SET name = excluded.name, content = excluded.content',
    ),
    rename: db.prepare('UPDATE user_template SET name = ? WHERE user_id = ? AND id = ?'),
    del: db.prepare('DELETE FROM user_template WHERE user_id = ? AND id = ?'),
  };

  const cleanName = (name) => {
    const n = typeof name === 'string' ? name.trim().slice(0, 80) : '';
    if (!n) throw new HttpError(400, 'A template needs a name.');
    return n;
  };

  const view = (row) => {
    let content = { items: [], connectors: [] };
    try {
      content = JSON.parse(row.content);
    } catch {
      // A broken row shows as an empty template (the page drops those).
    }
    return { id: row.id, name: row.name, createdAt: row.created_at, items: content.items ?? [], connectors: content.connectors ?? [] };
  };

  /** Handle /api/templates... for a signed-in user. Returns [status, body]. */
  function handle(method, parts, body, user) {
    if (user.isAnonymous) throw new HttpError(403, 'Guests keep templates in this browser. Create an account to keep them with it.');
    const [id] = parts;
    if (!id) {
      if (method === 'GET') return [200, q.list.all(user.id).map(view)];
      if (method === 'POST') {
        if (typeof body.id !== 'string' || !ID.test(body.id)) throw new HttpError(400, 'Bad template id.');
        if (!Array.isArray(body.items) || !Array.isArray(body.connectors)) throw new HttpError(400, 'A template needs items and connectors.');
        if (!q.one.get(user.id, body.id) && q.count.get(user.id).n >= MAX_TEMPLATES) {
          throw new HttpError(409, `You can keep up to ${MAX_TEMPLATES} templates. Delete one first.`);
        }
        const createdAt = Number.isFinite(body.createdAt) ? body.createdAt : Date.now();
        q.save.run(user.id, body.id, cleanName(body.name), JSON.stringify({ items: body.items, connectors: body.connectors }), createdAt);
        return [201, { ok: true }];
      }
      throw new HttpError(405, 'Method not allowed.');
    }
    if (!ID.test(id)) throw new HttpError(400, 'Bad template id.');
    if (method === 'PATCH') {
      q.rename.run(cleanName(body.name), user.id, id);
      return [200, { ok: true }];
    }
    if (method === 'DELETE') {
      q.del.run(user.id, id);
      return [200, { ok: true }];
    }
    throw new HttpError(405, 'Method not allowed.');
  }

  return { handle };
}
