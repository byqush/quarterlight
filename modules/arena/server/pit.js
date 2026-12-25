// The Pit: ten waves of machines, alone or together. Owner: W15.3.
//
// Room state 'arena.pit': { phase, wave, until, left, total, people, ready, boss, best, waits }
//   phase    'open' nobody is down there. 'rest' a pause before the next wave. 'plate' a longer one, the way out is lit. 'wave' machines, the shutters are open. 'won' all ten are cleared
//   wave     the last one that began. until: server time at which the phase ends, 0 when it depends on the people
//   left     machines that still have to be broken, those behind the shutters too. total: how many this wave has
//   ready    ids of those who have said that the pause is long enough. boss: 'magnet', 'press' or null. best: { names, wave } of tonight, or null
//   waits    server time until which the machines stand still because the only one down there has a panel open, else 0
// Message arena.pit { do, from } -> {}
//   down     go in, at any time. from: 1 or 6, counts only when nobody is down there yet; 6 needs wave 5 cleared once before
//   out      leave at once with everything. Only on the plate while it is lit; standing on it for two seconds does the same
//   along    the answer to arena.ask, yes: whoever goes down asks the party and whoever stands near (server/ring.js). no: not now
//   skip     the pause is long enough for me. When all who stand have said so, it ends; so it does when the only one who had not said it leaves
//   read     a panel is open on my screen, look: it is closed. Whoever is alone is not struck meanwhile, for READ ms in one wave at most
// The lever (prop.use, payload { from }) does the same as down. For somebody who may choose it answers { choose: [1, 6] } first and moves nobody.
// To one person, TELL.pit:
//   { what: 'take', n, sure, got }      coins in the take now, sure: those for cleared waves, got: what has just come, 0: only to remind a page that is back
//   { what: 'plate', until }            standing on the plate, gone at `until`; 0: stepped off
//   { what: 'result', how, wave, best, record, broke, take, sure, plate, paid, capped, late, others }
//       how: 'walked' out over the plate, 'won' all ten, 'out' of light, 'left' some other way, 'over' the Pit closed. wave: the last one cleared in this visit, best: ever.
//       paid: coins really given, null without the economy. capped: the day has no more. late: may begin at 6. others: friends still down there
//       plate: what was in the take when the plate was lit last, null before that
//
// The take: every machine that breaks counts for everybody who stands, a little less each when many are down there, because then many more machines come.
// Walking out and winning pays all of it. Whoever is carried out gets half: before the first plate half of the take, after one half of what they could have left with.
// So whoever stays risks half of what they had, and all that comes until the next plate. Every wave one has stood through pays WAVES.pay coins on top, and those nobody loses.
// Once per visit, through economy.reward with the key arena:<run>-<visit>:<user>.
// Bosses are made by bosses.js: arena.bosses.spawn(bout, 'magnet' | 'press', at, { people }) -> Target, null while that part is missing. Then the wave is a hard one of ordinary machines.
import { BOARD, MARK, MSG, PROP, SCHEMA, STATE, TELL } from '../shared/ids.js';
import { FOES, WAVES } from '../shared/foes.js';
import { BOSSES } from '../shared/bosses.js';
import { G, PIT, PIT_FLOOR, airOf } from '../shared/plan.js';
import { createNight } from './pit/night.js';
import { createRing } from './ring.js';
import { freeSpot } from './spot.js';

const REST = 6000, PLATE_REST = 25000, SWEEP = 9000;       // ms: between two waves, while the plate is lit, after the last wave
const STAND = 2000, PLATE_R = 2;          // ms on the plate until one is up; half its width
const OPENS = 900, BEHIND = 330;          // ms the shutters take; ms between two machines out of the same one
const MOST = 24;                          // machines at the same time
const GENTLE = 2;                         // whoever has not cleared this wave yet meets the machines one by one, then two by two
const READ = 120000, GLANCE = 5000;       // ms in one wave in which a panel holds the machines of somebody alone; and what the shortest look costs of it, so that a menu is no shield
const ASK = 'pit';                        // what the question to come along is about
const RELIEF = 30, UP_AGAIN = 50;         // health for whoever stands after a wave, and of whoever lay there

/** What comes in a wave for one person. The boss waves stand here as they are without their boss. */
const PLAN = [
  { meter: 3 }, { meter: 3, till: 1 }, { meter: 3, till: 1, clamp: 1 }, { meter: 3, till: 2, stamp: 1 },
  { meter: 4, till: 1, clamp: 2, stamp: 1 }, { meter: 4, till: 2, turnstile: 1 }, { meter: 4, till: 1, clamp: 2, stamp: 2 }, { meter: 4, till: 2, clamp: 1, turnstile: 2 },
  { meter: 3, till: 2, clamp: 3, stamp: 3, turnstile: 1 }, { meter: 4, till: 3, clamp: 3, stamp: 3, turnstile: 2 },
];
const HELPERS = { magnet: { meter: 2 }, press: { meter: 2, till: 2 } };       // what comes along with a boss

/** How much more comes for so many people. */
export const crowd = people => 1 + 0.6 * (Math.max(1, people) - 1);
/** The machines of a wave in the order in which they come: every kind spread over the whole of it. */
export function compose(plan, people) {
  const out = [], k = crowd(people);
  for (const [kind, n] of Object.entries(plan)) { const many = Math.max(1, Math.round(n * k)); for (let i = 0; i < many; i++) out.push([(i + (kind === 'meter' ? 0.2 : 0.5)) / many, kind]); }
  return out.sort((a, b) => a[0] - b[0]).map(e => e[1]);
}

class Run {
  constructor(arena, room, asks, night) {
    this.arena = arena; this.room = room; this.asks = asks; this.night = night; this.from = null; this.along = false; this.id = arena.k.uid('r');
    this.phase = 'open'; this.wave = 0; this.until = 0; this.total = 0; this.queue = []; this.boss = null; this.cap = MOST; this.spent = 0;        // spent: how much of READ is gone in this wave
    this.visits = new Map(); this.count = 0; this.told = ''; this.door = 0; this.held = new Set();      // who has held up this pause already, by user id: a new visit is no new right
    this.bout = arena.fight.open(room, {
      kind: 'pit', area: airOf([PIT.x0, PIT.z0, PIT.x1, PIT.z1], PIT_FLOOR, 7), most: 8, hold: true, auto: true,      // auto: jumping over the rail is a way in as well
      on: {
        join: f => this.enter(f), leave: (f, why) => this.settle(f, why), broken: (t, blow) => this.broke(t, blow),
        out: f => this.up(f.player, 'out'), outside: f => this.outside(f),
      },
    });
    this.show();
  }
  marks(name) { return this.room.world.marks[name] ?? []; }
  get left() { return this.arena.foes.count(this.bout) + this.queue.length + (this.boss?.state === 'up' ? 1 : 0); }
  show() {
    const s = {
      phase: this.phase, wave: this.wave, until: this.until, left: this.phase === 'wave' ? this.left : 0, total: this.total, people: this.bout.members.size,
      ready: [...this.visits.values()].filter(v => v.ready).map(v => v.id), boss: this.boss ? this.boss.kind : null, best: this.night.best(),
      waits: this.phase === 'wave' ? Math.max(0, ...this.bout.people().map(f => (f.reads > this.room.now ? f.reads : 0))) : 0,
    }, key = JSON.stringify(s);
    if (key === this.told) return;
    this.told = key;
    this.room.state.set(STATE.pit, s);
  }
  tell(id, data) { this.room.players.get(id)?.send(TELL.pit, data); }

  // ── coming and going ────────────────────────────────────────────────────
  best(id) { return this.arena.k.store.get(`user:${id}`, 'pitBest', 0); }
  down(player, from, along = false) {
    const { k, fight, rings } = this.arena, at = fight.of(player)?.bout;
    if (at === this.bout) k.fail('You are down there already.');
    if (at && at.kind !== 'court' && !rings?.over?.(at)) k.fail('Finish this fight first.');          // or a yes to a card would give up a match, and the stake in it
    if (this.phase === 'won') k.fail('The Pit is being swept out. Come back in ten seconds.');
    if (from !== undefined && from !== 1 && from !== WAVES.late) k.fail(`You can begin at wave 1 or at wave ${WAVES.late}.`);
    if (from === WAVES.late && this.best(player.id) < WAVES.late - 1) k.fail(`Clear wave ${WAVES.late - 1} once, then you may begin at wave ${WAVES.late}.`);
    this.first = from === WAVES.late ? WAVES.late - 1 : 0;
    const m = this.landing();
    this.from = { x: player.x, y: player.y, z: player.z }; this.along = along;
    try { this.bout.join(player, { at: [m.x, m.y, m.z, m.data?.yaw ?? 0] }); } finally { this.from = null; this.along = false; }
    if (this.asks.invited(ASK, player.id)) this.asks.came(ASK, player.id);          // by the card or by the lever: the question is answered
  }
  /** One key takes the party and whoever stood near down as well. Those who were asked get no second message about it. */
  invite(f) {
    const { fight, k } = this.arena, waits = p => this.room.data.arenaRings?.all.some(place => place.list.length > 1 && place.entry(p.id));
    const free = p => (!fight.of(p) || fight.of(p).bout.kind === 'court') && !waits(p) && k.tryUse('race')?.busy?.(p.id) !== true;
    return this.asks.ask(ASK, this.room, f.player, this.from ?? f, free);
  }
  /** Yes to the card. */
  come(player) {
    const { k } = this.arena;
    if (!this.asks.invited(ASK, player.id)) k.fail('That question has run out. The red lever still takes you down.');
    if (this.phase === 'open') k.fail('They are up again. The red lever takes you down there, too.');
    this.down(player, undefined, true);
  }
  /** Where the fewest machines are. */
  landing() {
    let best = null, most = -1;
    for (const m of this.marks(MARK.pitIn)) {
      let near = 40;
      for (const t of [...this.bout.foes, ...this.bout.members.values()]) near = Math.min(near, Math.hypot(t.x - m.x, t.z - m.z));
      if (near > most) { most = near; best = m; }
    }
    return best;
  }
  enter(f) {
    for (const id of this.visits.keys()) this.read(id);                          // not alone any more: nobody holds the machines of somebody else
    this.visits.set(f.id, { id: f.id, name: f.player.name, n: ++this.count, fresh: this.best(f.id) < GENTLE, panel: false, since: 0, take: 0, sure: 0, plate: null, shown: 0, broke: 0, inWave: 0, cleared: 0, record: false, ready: false, on: 0, how: null });
    this.arena.news.begins(f.id, { kind: 'pit', coins: 0, key: this.keyOf(f.id) });
    const first = this.phase === 'open', asked = this.along ? null : this.invite(f);
    if (first) { this.wave = this.first ?? 0; this.rest(REST); this.arena.fight.call(this.room, f.player, `${f.player.name} goes down into the Pit. The red lever takes you there too, at any time.`, asked); }
    this.first = 0;
    this.show();
  }
  /** How many machines may be out at once. While everybody here is still learning it is one in wave 1 and two in wave 2, however many visits that takes. */
  get most() { return this.wave <= GENTLE && [...this.visits.values()].every(v => v.fresh) ? this.wave : this.cap; }
  /** A panel is open or closed, or things have changed for whoever has one open. Whoever is alone is left in peace meanwhile: `reads` lets the machines look past them, and it ends by itself. */
  read(id, panel = this.visits.get(id)?.panel) {
    const f = this.bout.members.get(id), v = this.visits.get(id), { now } = this.room;
    if (!f || !v) return;
    if (v.since) { this.spent += Math.max(GLANCE, now - v.since); f.hurtAt += now - v.since; v.since = f.reads = 0; }       // and nobody mends by reading
    v.panel = panel;
    if (!panel || this.phase !== 'wave' || this.bout.members.size > 1 || f.state !== 'up' || this.spent >= READ) return;
    v.since = now; f.reads = now + READ - this.spent;
  }
  /** Under which the take of this visit is paid, once. */
  keyOf(id) { return `arena:${this.id}-${this.visits.get(id).n}:${id}`; }
  up(player, how) {
    const v = this.visits.get(player.id), m = this.marks(MARK.pitOut)[0];
    if (v) v.how = how;
    this.bout.leave(player, how);
    if (!m || !this.room.players.has(player.id)) return;
    const { x, y, z } = freeSpot(this.room, m, new Set([player.id]));
    player.teleport(x, y, z, m.data?.yaw ?? 0);
  }
  /** Behind a shutter is still the Pit; anywhere else somebody has gone. */
  outside(f) {
    if (f.y < G - 1.5 && f.y > PIT_FLOOR - 3) { const m = this.landing(); f.player.teleport(m.x, m.y, m.z, m.data?.yaw ?? 0); } else { const v = this.visits.get(f.id); if (v) v.how = 'left'; this.bout.leave(f.player, 'left'); }
  }
  /** Somebody is not in the fight any more, for whatever reason: they get what is theirs, once. */
  settle(f, why) {
    const v = this.visits.get(f.id), { k } = this.arena;
    if (!v) return;
    const key = this.keyOf(f.id), { news } = this.arena;
    this.visits.delete(f.id);
    // All ten are cleared: whoever does not wait for the lift, or loses the line before it comes, has won all the same.
    const how = this.phase === 'won' ? 'won' : v.how ?? (why === 'over' || this.room.closed ? 'over' : 'left'), whole = how === 'walked' || how === 'won' || how === 'over', take = Math.floor(v.take), due = (whole ? take : Math.floor((v.plate ?? v.take) / 2)) + v.sure;
    let paid = null, capped = false;
    const here = this.room.players.has(f.id);                  // the card is for whoever stands in the yard. Everybody else reads a sentence, which names the coins itself
    if (due > 0) {
      try {                                                    // paid and crossed off in one step: what is not paid is paid when the server starts again
        const got = k.db.tx(() => { news.ends(f.id); return k.tryUse('economy')?.reward(f.id, { coins: due, quiet: !here }, whole ? 'Walked out of the Pit' : 'Carried out of the Pit', key); });
        if (got) { paid = got.coins; capped = got.capped; }
      } catch (err) { k.log.error('The take of the Pit could not be paid:', err); }
    } else { paid = 0; news.ends(f.id); }
    const best = this.best(f.id);
    if (this.room.closed && how === 'over') news.later(f.id, news.stopped({ kind: 'pit', coins: paid }));
    else if (!here) {
      if (paid) news.tell(f.id, whole ? `The ${paid} coins you made in the Pit are yours.` : `You left the Pit. ${paid} coins are yours: ${v.sure ? 'those for the waves you cleared, and ' : ''}half of ${v.plate === null ? 'your take' : 'what you had at the last plate'}.`);
      else if (why === 'line') news.tell(f.id, 'You were offline for too long, so your visit to the Pit is over. The red lever takes you down again.');
    }
    this.tell(f.id, { what: 'result', how, wave: v.cleared, best, record: v.record, broke: v.broke, take, sure: v.sure, plate: v.plate, paid, capped, late: best >= WAVES.late - 1, others: this.bout.closed ? 0 : this.bout.members.size });
    if (!this.bout.closed) { this.hurry(); for (const id of this.visits.keys()) this.read(id); }        // perhaps it was the only one the others waited for, and perhaps somebody is alone now
    this.show();
  }

  // ── the take ────────────────────────────────────────────────────────────
  broke(t, blow) {
    const worth = FOES[t.kind]?.worth ?? BOSSES[t.kind]?.worth ?? 0, share = BOSSES[t.kind] ? 1 : 1 / Math.sqrt(crowd(this.crew)), by = this.visits.get(blow?.by?.id);
    if (by) { by.broke++; by.inWave++; }
    if (t === this.boss) {                                     // without the big one the small ones have nobody to tell them what to do
      this.queue.length = 0;
      for (const o of [...this.bout.foes]) if (o !== t && o.brain) this.arena.fight.hurt(o, 9999, { kind: 'fall' });
    }
    if (!worth || t.hp > 0) return;
    for (const f of this.bout.people()) {
      const v = this.visits.get(f.id);
      if (!v) continue;
      v.take += worth * share;
      const n = Math.floor(v.take + 1e-6);
      if (n !== v.shown) { this.tell(f.id, { what: 'take', n, sure: v.sure, got: n - v.shown }); v.shown = n; }
    }
  }

  // ── the waves ───────────────────────────────────────────────────────────
  rest(ms, phase = 'rest') {
    this.phase = phase; this.until = this.room.now + ms; this.total = 0; this.boss = null;
    for (const v of this.visits.values()) { v.ready = false; v.on = 0; this.read(v.id); }
    this.held.clear();
  }
  start() {
    const people = this.crew = Math.max(1, this.bout.members.size), boss = WAVES.boss[++this.wave] ?? null, c = this.marks(MARK.pit)[0];
    this.phase = 'wave'; this.until = 0; this.spent = 0;
    for (const v of this.visits.values()) { v.inWave = 1; this.read(v.id); if (v.on) { v.on = 0; this.tell(v.id, { what: 'plate', until: 0 }); } }
    this.bout.heat = this.wave >= WAVES.late ? 1 : 0;
    this.cap = Math.min(MOST, 5 + this.bout.heat * 2 + people * 3);
    this.boss = null;
    if (boss) try { this.boss = this.arena.bosses?.spawn?.(this.bout, boss, [c.x, c.y, c.z - 12], { people }) ?? null; } catch (err) { this.arena.k.log.error(`The boss "${boss}" did not come:`, err); }
    this.queue = compose(this.boss ? HELPERS[boss] : PLAN[Math.min(this.wave, PLAN.length) - 1], people);
    this.total = this.queue.length + (this.boss ? 1 : 0);
    this.send(OPENS);
  }
  /** Lets as many out as may be there at once. */
  send(delay = 500) {
    const doors = this.marks(MARK.pitDoor), { foes } = this.arena, behind = doors.map(() => 0), cap = this.most;
    for (let n = foes.count(this.bout); n < cap && this.queue.length; n++) {
      const i = this.door++ % doors.length, d = doors[i], k = behind[i]++, yaw = d.data?.yaw ?? 0, beside = [0, -1.7, 1.7][k % 3], back = Math.min(1, Math.floor(k / 3)) * 1.3 - 0.4;
      foes.spawn(this.bout, this.queue.shift(), [d.x + Math.cos(yaw) * beside + Math.sin(yaw) * back, d.y, d.z - Math.sin(yaw) * beside + Math.cos(yaw) * back],
        { yaw, hp: 1 + 0.06 * (this.wave - 1), amount: 1 + 0.04 * (this.wave - 1), wait: delay + k * BEHIND });
    }
  }
  /** Who has stood through a wave: whoever was there when it began, and whoever broke a machine of it. */
  clear() {
    const { k, fight } = this.arena, players = [], names = [], plate = WAVES.plate.includes(this.wave);
    for (const f of [...this.bout.members.values()]) {
      const v = this.visits.get(f.id);
      if (v && plate) v.plate = Math.floor(v.take + 1e-6) || null;            // who has only just come down has nothing to leave with, and risks half of what comes now, not all of it
      if (f.state === 'down') fight.up(f, UP_AGAIN); else fight.heal(f, RELIEF);
      if (!v || !v.inWave) continue;
      v.inWave = 0; v.cleared = this.wave; v.sure += WAVES.pay;
      this.tell(f.id, { what: 'take', n: v.shown, sure: v.sure, got: WAVES.pay });
      this.arena.news.has(f.id, { coins: Math.floor(v.take) + v.sure });       // what a crash cannot take away any more
      players.push(f.id); names.push(v.name);
      if (this.wave > this.best(f.id)) { k.store.set(`user:${f.id}`, 'pitBest', this.wave); v.record = true; }
      k.scores.submit(BOARD.wave, f.id, this.wave);
    }
    this.night.stood(names, this.wave);
    k.bus.emit('combat:wave', { room: this.room, wave: this.wave, players });
    if (this.wave >= WAVES.most) this.rest(SWEEP, 'won'); else if (plate) this.rest(PLATE_REST, 'plate'); else this.rest(REST);
  }
  /** Two seconds on the lit plate and one is up. The next wave waits for whoever steps onto it, once in each pause: neither hopping on and off nor going up and down again holds up anybody for ever. */
  plate(now) {
    const c = this.marks(MARK.plate)[0] ?? this.marks(MARK.pit)[0];
    for (const f of [...this.bout.members.values()]) {
      const v = this.visits.get(f.id), there = f.state === 'up' && Math.abs(f.x - c.x) < PLATE_R && Math.abs(f.z - c.z) < PLATE_R && f.y < c.y + 1.5;
      if (!v) continue;
      if (!there) { if (v.on) { v.on = 0; this.tell(f.id, { what: 'plate', until: 0 }); } continue; }
      if (!v.on) {
        const late = now + STAND + 400;
        if (late > this.until && !this.held.has(f.id)) { this.held.add(f.id); this.until = late; }
        v.on = now;
        this.tell(f.id, { what: 'plate', until: now + STAND });
      }
      if (now - v.on >= STAND) this.up(f.player, 'walked');
    }
  }
  skip(player) {
    const { k, fight } = this.arena, v = this.visits.get(player.id);
    if (!v || fight.of(player)?.bout !== this.bout) k.fail('You are not down there.');
    if (this.phase !== 'rest' && this.phase !== 'plate') k.fail('There is no pause to end.');
    v.ready = true;
    this.hurry();
    this.show();
  }
  /** When all who stand have had enough of the pause, it ends; but nobody is taken off the plate who stands on it already. */
  hurry() {
    if (this.phase !== 'rest' && this.phase !== 'plate') return;
    const all = this.bout.people().map(f => this.visits.get(f.id));
    if (!all.length || !all.every(v => v?.ready)) return;
    this.until = Math.min(this.until, Math.max(this.room.now + 900, ...all.map(v => (v.on ? v.on + STAND + 400 : 0))));
  }
  out(player) {
    const { k, fight } = this.arena, f = fight.of(player), v = this.visits.get(player.id);
    if (!v || f?.bout !== this.bout) k.fail('You are not down there.');
    if (this.phase !== 'plate') k.fail(`The plate is dark. It is lit after waves ${WAVES.plate.slice(0, -1).join(', ')} and ${WAVES.plate.at(-1)}.`);
    if (f.state !== 'up' || !v.on) k.fail('Step onto the lit plate in the middle.');
    this.up(player, 'walked');
  }

  tick(now) {
    if (this.phase === 'open') { this.show(); return; }           // nobody is there, but the best of tonight ends in the morning
    if (!this.bout.members.size) { this.reset(); return; }
    if (this.phase === 'wave') {
      if (this.queue.length) this.send();
      if (!this.left) this.clear();
    } else {
      if (this.phase === 'plate') this.plate(now);
      if (now >= this.until && this.bout.members.size) {
        if (this.phase === 'won') for (const f of [...this.bout.members.values()]) this.up(f.player, 'won');
        else if (this.bout.people().length) this.start();
      }
    }
    this.show();
  }
  /** Everybody has gone: the machines are carried off and the next ones find an empty Pit. Only ever from tick, so never while the room closes. */
  reset() { this.asks.end(ASK); this.bout.close(); this.room.data.arenaPit = new Run(this.arena, this.room, this.asks, this.night); }
}

export function create(arena) {
  const { k } = arena, night = createNight(k);
  k.bus.on('room:open', ({ room }) => {
    if (!arena.inYard(room)) return;
    const asks = createRing(k, TELL.ask);
    room.data.arenaPit = new Run(arena, room, asks, night);
    room.every(200, () => { asks.step(k.now(), room); room.data.arenaPit.tick(room.now); });
  });
  // A page that was loaded anew has forgotten what is in the take, and which panel was open.
  for (const back of ['room:back', 'room:join']) k.bus.on(back, ({ room, player }) => { const v = room.data.arenaPit?.visits.get(player.id); if (v?.shown || v?.sure) player.send(TELL.pit, { what: 'take', n: v.shown, sure: v.sure, got: 0 }); });
  k.bus.on('room:join', ({ room, player }) => room.data.arenaPit?.read(player.id, false));
  k.net.on(MSG.pit, { schema: SCHEMA.pit, rate: [6, 5], room: true }, ({ player, room }, data) => {
    const run = room.data.arenaPit ?? k.fail('There is no Pit here.');
    if (data.do === 'down') run.down(player, data.from); else if (data.do === 'out') run.out(player); else if (data.do === 'along') run.come(player); else if (data.do === 'no') run.asks.no(ASK, player.id); else if (data.do === 'read' || data.do === 'look') { run.read(player.id, data.do === 'read'); run.show(); } else run.skip(player);
    return {};
  });
  k.props.handle(PROP.lever, { use(room, prop, player, payload) {
    const run = room.data.arenaPit ?? k.fail('This lift goes nowhere.'), from = Number.isInteger(payload?.from) ? payload.from : undefined;
    if (from === undefined && run.phase === 'open' && run.best(player.id) >= WAVES.late - 1) return { choose: [1, WAVES.late] };
    run.down(player, from);
    return {};
  } });
  return {};
}
