// Pictures over HTTP: the cover a wright took of the own world, and the miniatures (sketches.js) the browser draws all other pictures from.
//   GET  /api/worlds/mini/:id            the miniature of a world, packed as described in client/core/mini.js
//   GET  /api/worlds/sketch?template&seed the miniature of a world that does not exist yet, for the wizard
//   GET  /api/worlds/cover/:id           the cover, 404 without one
//   POST /api/worlds/cover { world, data, first } data = base64 of a WebP or JPEG; an empty text takes the cover down. first: taken by itself at the lighting, so it never replaces a picture that is there
import { MOST } from '../../shared/messages.js';

const kindOf = b => (b.length > 16 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp'
  : b.length > 16 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : null);

export function createPictures(k, w) {
  const { db } = k;
  db.migrate(['CREATE TABLE worlds_covers (world_id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, data BLOB NOT NULL) STRICT']);
  const covers = new Map(db.all('SELECT world_id, at FROM worlds_covers').map(r => [r.world_id, r.at]));

  const forget = id => { covers.delete(id); db.run('DELETE FROM worlds_covers WHERE world_id = ?', id); };
  k.bus.on('world:remove', ({ world }) => forget(world.id));
  w.pictures = { coverOf: id => covers.get(id) ?? 0, forget };

  function reply(req, res, body, headers) {
    const { tag } = headers, same = req.headers['if-none-match'] === tag;
    delete headers.tag;
    res.writeHead(same ? 304 : 200, { ETag: tag, 'Cache-Control': 'private, no-cache', ...headers, ...(same ? {} : { 'Content-Length': body.length }) });
    res.end(same ? undefined : body);
  }
  const sendMini = (req, res, { data, made }) => reply(req, res, data, { tag: `"${made}"`, 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'gzip' });

  k.http.route('GET', '/api/worlds/mini/:id', { role: 'guest', rate: [240, 30] }, async ({ user, params, req, res }) => {
    const world = w.need(params.id, user);
    sendMini(req, res, await w.sketches.world(world));
  });
  k.http.route('GET', '/api/worlds/sketch', { role: 'guest', rate: [60, 20], schema: { template: 'id', seed: 'int:0..4294967295' } }, async ({ query, req, res }) => {
    const def = k.reg.templates.get(query.template);
    if (!def || def.hidden || def.system) k.fail('That kind of world does not exist.', 404);
    sendMini(req, res, await w.sketches.template(def, query.seed));
  });
  k.http.route('GET', '/api/worlds/cover/:id', { role: 'guest', rate: [240, 30] }, ({ user, params, req, res }) => {
    const row = db.get('SELECT at, kind, data FROM worlds_covers WHERE world_id = ?', w.need(params.id, user).id);
    if (!row) k.fail('That world has no cover yet.', 404);
    reply(req, res, Buffer.from(row.data), { tag: `"${row.at}"`, 'Content-Type': row.kind });
  });
  k.http.route('POST', '/api/worlds/cover', { role: 'guest', rate: [10, 60], schema: { world: 'string:1..64', data: `string:0..${MOST.picture}`, first: 'bool?' } }, ({ user, body }) => {
    const world = w.own(body.world, user);
    if (body.first && covers.has(world.id)) return { card: w.card(world, user) };
    if (!body.data) { forget(world.id); return { card: w.card(world, user) }; }
    const data = Buffer.from(body.data, 'base64'), kind = kindOf(data);
    if (!kind) k.fail('That is not a picture.');
    const at = Math.max(k.now(), (covers.get(world.id) ?? 0) + 1);
    db.run('INSERT INTO worlds_covers VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET at = excluded.at, kind = excluded.kind, data = excluded.data', world.id, at, kind, data);
    covers.set(world.id, at);
    return { card: w.card(world, user) };
  });
}
