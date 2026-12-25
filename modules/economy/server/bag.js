// W11.1: the money page of the bag, and the show case.
//
// Which thing stands in which case is written in a table of its own. The data of the prop is only what visitors see of it, and is compared with the
// table whenever the case appears in a room: copies made by a blueprint, an old version of a world or an owner who sold the thing meanwhile
// all end in an empty case, never in something that is shown twice.
import { ASK } from '../shared/rules.js';
import { CASE, CASE_REACH } from '../shared/props-show.js';
import { near } from './places.js';

const LINES = 100;                               // of the ledger, on the money page
const META_MOST = 2000;                          // characters; more than that is not needed to draw a thing

export function create(eco) {
  const { k, goods } = eco, { db } = k;
  db.migrate([
    `CREATE TABLE economy_cases (prop TEXT PRIMARY KEY, world_id TEXT NOT NULL, user_id TEXT NOT NULL, item TEXT NOT NULL, stack TEXT, at INTEGER NOT NULL) STRICT`,
    'CREATE INDEX economy_cases_user ON economy_cases (user_id, item)',
  ]);

  // ── the money page ──────────────────────────────────────────────────────
  k.net.on('economy.ledger', { schema: ASK['economy.ledger'], rate: [20, 10] }, ({ user }) => ({
    rows: k.wallet.history(user.id, LINES).map(r => ({ amount: r.amount, balance: r.balance, reason: r.reason, other: r.other ? k.users.get(r.other)?.name ?? null : null, at: r.at })),
    day: eco.day(user.id),
  }));

  // ── what stands in a case ───────────────────────────────────────────────
  const rowOf = prop => db.get('SELECT * FROM economy_cases WHERE prop = ?', prop) ?? null;
  const single = def => (def?.stack ?? 1) === 1;

  /** What visitors see of a row, or null when its owner does not have the thing any more. */
  function viewOf(row) {
    if (!row || !goods.defOf(row.item)) return null;
    const stack = row.stack ? k.inventory.get(row.stack) : null;
    if (row.stack ? stack?.userId !== row.user_id : k.inventory.count(row.user_id, row.item) < 1) return null;
    const meta = stack?.meta && JSON.stringify(stack.meta).length <= META_MOST ? stack.meta : null;
    return { item: row.item, meta, by: row.user_id, name: k.users.get(row.user_id)?.name ?? 'somebody' };
  }

  /** Makes the prop in one room say what the table says. */
  function sync(room, prop) {
    const row = rowOf(prop.id), show = row && row.world_id === room.world.id ? viewOf(row) : null;
    if (JSON.stringify(prop.data.show ?? null) !== JSON.stringify(show)) room.props.update(prop.id, { data: { show } });
  }
  function syncEverywhere(row) {
    for (const room of k.rooms.byWorld(row.world_id)) { const prop = room.props.get(row.prop); if (prop?.type === CASE) sync(room, prop); }
  }
  function empty(row) {
    db.run('DELETE FROM economy_cases WHERE prop = ?', row.prop);
    syncEverywhere(row);
  }

  /** Takes out of the cases whatever this person does not own any more. Of several alike there can be as many on show as there are in the bag, the oldest go first. */
  function check(userId, item) {
    const rows = db.all('SELECT * FROM economy_cases WHERE user_id = ? AND item = ? ORDER BY at DESC, rowid DESC', userId, item);
    if (!rows.length) return;
    const have = k.inventory.count(userId, item);
    let kept = 0;
    for (const row of rows) if (row.stack ? viewOf(row) === null : ++kept > have) empty(row);
  }

  k.net.on('economy.show', { schema: ASK['economy.show'], rate: [20, 10], room: true }, ({ user, room, player }, { prop: id, stack: stackId }) => {
    const prop = room.props.get(id), before = rowOf(id);
    if (prop?.type !== CASE) k.fail('That case is no longer there.');
    if (!near(player, prop, CASE_REACH)) k.fail('Step up to the case first.');
    const builds = k.worlds.can(user, room.world, 'build', { room, prop }), mine = before?.user_id === user.id;
    if (!stackId) {                                          // whoever owns a thing can always take it back
      if (!builds && !mine) k.fail('You cannot build in this world, so its cases are not yours to empty.');
      if (before) empty(before); else sync(room, prop);
      return { show: null };
    }
    if (!builds) k.fail('You cannot build in this world, so its cases are not yours to fill.');
    const stack = k.inventory.get(stackId), def = goods.defOf(stack?.item);
    if (!def || stack.userId !== user.id) k.fail('You do not have that any more.');
    if (def.data?.gift === 'parcel') k.fail('That one is for somebody else, not for a case.');
    const own = single(def) ? stack.id : null, moved = own ? db.all('SELECT * FROM economy_cases WHERE user_id = ? AND stack = ? AND prop <> ?', user.id, own, id) : [];
    db.tx(() => {
      db.run('DELETE FROM economy_cases WHERE prop = ?', id);
      db.run('INSERT INTO economy_cases VALUES (?, ?, ?, ?, ?, ?)', id, room.world.id, user.id, def.id, own, k.now());
    });
    for (const row of moved) empty(row);                     // there is only one of it, so it moves here from the other case
    if (!own) check(user.id, def.id);
    syncEverywhere(rowOf(id));
    return { show: viewOf(rowOf(id)), moved: moved.length > 0 };
  });

  k.props.handle(CASE, { open: sync });

  k.bus.on('item:remove', ({ userId, item }) => check(userId, item));
  k.bus.on('world:remove', ({ world }) => db.run('DELETE FROM economy_cases WHERE world_id = ?', world.id));
  k.bus.on('user:remove', ({ user }) => { for (const row of db.all('SELECT * FROM economy_cases WHERE user_id = ?', user.id)) empty(row); });

  return {};
}
