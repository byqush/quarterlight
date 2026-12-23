// The drawer with the blueprints: everybody has their own, some are shared with all, and the starters belong to the house.
import { MSG, LIMIT } from '../../shared/ids.js';
import { countCells, packClip } from '../../shared/clip.js';

const SHARED_SHOWN = 120;                // newest first
const GONE = 'This blueprint does not exist any more.';
const WARM = 24;                         // clips kept at hand: a whole page of the library is asked for at once, often by several people
const COLUMNS = 'id, owner_id, title, w, h, d, blocks, things, shared, created';

export function createLibrary(k, clean) {
  const { db } = k, warm = new Map();             // id -> clean clip. A blueprint never changes, only its title does; nobody writes into a clip
  db.migrate([
    `CREATE TABLE build_blueprints (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL, clip TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, d INTEGER NOT NULL,
      blocks INTEGER NOT NULL, things INTEGER NOT NULL, shared INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL
    ) STRICT`,
    'CREATE INDEX build_blueprints_owner ON build_blueprints (owner_id, created)',
    'CREATE INDEX build_blueprints_shared ON build_blueprints (shared, created)',
  ]);

  const row = id => db.get(`SELECT ${COLUMNS} FROM build_blueprints WHERE id = ?`, id);
  const card = (r, viewerId) => ({
    id: r.id, title: r.title, size: [r.w, r.h, r.d], blocks: r.blocks, things: r.things, shared: r.shared === 1, mine: r.owner_id === viewerId,
    ownerId: r.owner_id, ownerName: k.users.get(r.owner_id)?.name ?? 'Somebody', created: r.created,
  });
  const visible = (r, user) => r.owner_id === user.id || r.shared === 1;
  const blocked = (a, b) => k.tryUse('accounts')?.blocked?.(a, b) === true;

  /** The own blueprint with this id, or a refusal in words that tell a stranger nothing about private ones. */
  function own(user, id) {
    const r = row(id);
    if (k.reg.kind('blueprints').has(id)) k.fail('The ready-made blueprints belong to everybody, so they stay as they are.');
    if (!r || !visible(r, user)) k.fail(GONE);
    if (r.owner_id !== user.id) k.fail('Only the person who drew this blueprint can change it.');
    return r;
  }

  function clipOf(id, read) {
    let clip = warm.get(id);
    if (clip) warm.delete(id); else clip = clean.clip(read());
    warm.set(id, clip);                                                // the one that was asked for last stands at the end
    if (warm.size > WARM) warm.delete(warm.keys().next().value);
    return clip;
  }

  /** { id, title, clip } for the world, or for a person who has to be allowed to see it. */
  function open(id, user = null) {
    const def = k.reg.kind('blueprints').get(id);
    if (def) return { id, title: def.title, clip: clipOf(id, () => def.clip()) };
    const r = row(id);
    if (!r || (user && !visible(r, user))) k.fail(GONE);
    return { id, title: r.title, clip: clipOf(id, () => JSON.parse(db.get('SELECT clip FROM build_blueprints WHERE id = ?', id).clip)) };
  }

  k.net.on(MSG.LIST, { rate: [30, 10] }, ({ user }) => ({
    mine: db.all(`SELECT ${COLUMNS} FROM build_blueprints WHERE owner_id = ? ORDER BY created DESC, rowid DESC`, user.id).map(r => card(r, user.id)),
    shared: db.all(`SELECT ${COLUMNS} FROM build_blueprints WHERE shared = 1 AND owner_id <> ? ORDER BY created DESC, rowid DESC LIMIT ${SHARED_SHOWN}`, user.id)
      .filter(r => !blocked(user.id, r.owner_id)).map(r => card(r, user.id)),
  }));

  k.net.on(MSG.GET, { schema: { id: 'id' }, rate: [240, 10] }, ({ user }, { id }) => {
    const r = row(id);
    if (!r && !k.reg.kind('blueprints').has(id)) k.fail(GONE);
    const { title, clip } = open(id, user);
    return { card: r ? card(r, user.id) : { id, title, size: clip.size, blocks: countCells(clip), things: clip.props.length, shared: true, mine: false }, clip: packClip(clip) };
  });

  k.net.on(MSG.SAVE, { schema: { title: `string:1..${LIMIT.title}`, clip: 'json:0..240000', shared: 'bool?' }, rate: [12, 60] }, ({ user }, d) => {
    if (db.get('SELECT count(*) AS n FROM build_blueprints WHERE owner_id = ?', user.id).n >= LIMIT.blueprints) k.fail(`You have ${LIMIT.blueprints} blueprints, which is all the drawer holds. Delete one first.`);
    const title = clean.title(d.title), clip = clean.clip(d.clip, { strict: true }), blocks = countCells(clip);
    if (!blocks && !clip.props.length) k.fail('There is nothing in there to keep.');
    const packed = packClip(clip);
    if (packed.cells.length > LIMIT.clipText) k.fail('This has too many details for one blueprint. Keep it in two parts.');
    const id = k.uid('bp'), [w, h, depth] = clip.size;
    db.run('INSERT INTO build_blueprints (id, owner_id, title, clip, w, h, d, blocks, things, shared, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, user.id, title, JSON.stringify(packed), w, h, depth, blocks, clip.props.length, d.shared ? 1 : 0, k.now());
    k.bus.emit('build:blueprint', { userId: user.id, id });
    return { card: card(row(id), user.id) };
  });

  k.net.on(MSG.EDIT, { schema: { id: 'id', title: `string:1..${LIMIT.title}?`, shared: 'bool?' }, rate: [30, 10] }, ({ user }, { id, title, shared }) => {
    const r = own(user, id);
    db.run('UPDATE build_blueprints SET title = ?, shared = ? WHERE id = ?', title === undefined ? r.title : clean.title(title), shared === undefined ? r.shared : shared ? 1 : 0, id);
    return { card: card(row(id), user.id) };
  });

  k.net.on(MSG.DROP, { schema: { id: 'id' }, rate: [30, 10] }, ({ user }, { id }) => {
    own(user, id);
    db.run('DELETE FROM build_blueprints WHERE id = ?', id);
    warm.delete(id);
    return {};
  });

  k.bus.on('user:remove', ({ user }) => { db.run('DELETE FROM build_blueprints WHERE owner_id = ?', user.id); });

  return { open };
}
