// Coins that are at stake, and the coins of the crowd. Owner: W15.1, signatures frozen.
//
//   pots.open(id, [userId], stake) -> true      takes the stake from everybody or from nobody. Refuses with a sentence that names who is short. stake 0 is fine
//   pots.pay(id, [userId]) -> { each }          the winners share the pot, what cannot be shared goes to the first of them. Once: the second call pays nothing
//   pots.refund(id)                             everybody gets theirs back. Pots that a crash left open are refunded when the server starts
//   pots.left(userId) -> coins                  what this person may still put at stake today: DAY_MOST a day, stakes that came back do not count
import { CHEER, FULL, MSG, SCHEMA } from '../shared/ids.js';

export const DAY_MOST = 200;              // coins one person can put at stake in a day: enough for an evening, too little to lose everything
const NOBODY = 'Nobody fights there right now.';

export function create(arena) {
  const { k, fight } = arena;
  k.db.migrate(['CREATE TABLE arena_pots (id TEXT PRIMARY KEY, stake INTEGER NOT NULL, people TEXT NOT NULL, open INTEGER NOT NULL, at INTEGER NOT NULL) STRICT',
    'ALTER TABLE arena_pots ADD COLUMN back INTEGER NOT NULL DEFAULT 0', 'CREATE INDEX arena_pots_at ON arena_pots (at)']);
  const row = id => { const r = k.db.get('SELECT * FROM arena_pots WHERE id = ? AND open = 1', id); return r && { ...r, people: JSON.parse(r.people) }; };
  const shut = (id, back = 0) => k.db.run('UPDATE arena_pots SET open = 0, back = ? WHERE id = ?', back, id);
  const nameOf = id => k.users.get(id)?.name ?? 'Somebody';
  const midnight = () => { const d = new Date(k.now()); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const today = userId => k.db.get('SELECT coalesce(sum(p.stake), 0) AS n FROM arena_pots p, json_each(p.people) e WHERE p.at >= ? AND p.back = 0 AND e.value = ?', midnight(), userId).n;

  const pots = {
    left: userId => Math.max(0, DAY_MOST - today(userId)),
    open(id, people, stake) {
      if (!Number.isInteger(stake) || stake < 0 || stake > 50) throw new Error(`pots.open: the stake must be 0 to 50, got ${stake}`);
      if (!people.length || new Set(people).size !== people.length) throw new Error('pots.open: everybody once, please');
      if (stake) for (const p of people) {
        if (k.wallet.balance(p) < stake) k.fail(`${nameOf(p)} does not have ${stake} coins. Agree on less, or fight without coins.`);
        const left = pots.left(p);
        if (left < stake) k.fail(left ? `${nameOf(p)} can only put ${left} more at stake today. Agree on less.` : `${nameOf(p)} has put ${DAY_MOST} coins at stake today, and that is the most. You can still fight without coins.`);
      }
      return k.db.tx(() => {
        for (const p of people) if (stake && !k.wallet.spend(p, stake, 'Your stake in The Breakers', `arena:stake:${id}:${p}`)) k.fail(`${nameOf(p)} does not have ${stake} coins.`);
        k.db.run('INSERT INTO arena_pots (id, stake, people, open, at) VALUES (?, ?, ?, 1, ?)', id, stake, JSON.stringify(people), k.now());
        return true;
      });
    },
    pay(id, winners) {
      return k.db.tx(() => {
        const pot = row(id);
        winners = pot ? [...new Set(winners)].filter(p => pot.people.includes(p) && k.users.get(p)) : [];          // only who put something in takes something out
        if (!winners.length) return { each: 0 };
        const all = pot.stake * pot.people.length, each = Math.floor(all / winners.length);
        winners.forEach((p, i) => { const n = each + (i ? 0 : all - each * winners.length); if (n) k.wallet.grant(p, n, 'The stakes are yours', `arena:pot:${id}:${p}`); });
        shut(id);
        return { each };
      });
    },
    refund(id) {
      k.db.tx(() => {
        const pot = row(id);
        if (!pot) return;
        for (const p of pot.people) if (pot.stake && k.users.get(p)) k.wallet.grant(p, pot.stake, 'Your stake came back', `arena:back:${id}:${p}`);
        shut(id, 1);
      });
    },
  };

  // The crowd: whoever watches in the same room puts a coin into somebody's shield.
  const given = new WeakMap();                                              // fighter -> Map watcher id -> times
  k.net.on(MSG.cheer, { schema: SCHEMA.cheer, rate: [10, 5], room: true }, ({ player, room, user }, { id }) => {
    const f = fight.target(room, id), mine = fight.of(player);
    if (mine && mine.bout.kind !== 'court') k.fail('Finish your own fight first.');
    if (!f?.player || f === mine || f.state !== 'up' || f.bout.kind === 'court') k.fail(NOBODY);
    if (k.tryUse('accounts')?.blocked?.(user.id, f.id)) k.fail(NOBODY);                     // the same words, so nobody learns who blocked whom
    if (f.sh >= FULL) k.fail(`The shield of ${f.name} is full. Keep your coins.`);
    if (!given.has(f)) given.set(f, new Map());
    const n = given.get(f).get(user.id) ?? 0;
    if (n >= CHEER.per) k.fail(`That was your last coin for ${f.name} in this fight. Now shout.`);
    if (!k.wallet.spend(user.id, CHEER.price, `A shield for ${f.name}`)) k.fail(`A shield costs ${CHEER.price} coins, and you have ${k.wallet.balance(user.id)}. Shouting is free.`);
    given.get(f).set(user.id, n + 1);
    fight.shield(f, CHEER.shield);
    room.send('notice', { text: `${user.name} puts a coin into ${f.name}'s shield.`, kind: 'coin' });
    return { shield: Math.ceil(f.sh), left: CHEER.per - n - 1 };
  });

  return { api: pots, start() { for (const { id } of k.db.all('SELECT id FROM arena_pots WHERE open = 1')) pots.refund(id); } };
}
