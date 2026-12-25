// Numbers for the control room, and words to everybody. Owner: W20.3.
//
// ops.now answers what /metrics cannot know: rooms with their names, the numbers of the other squads, the launcher and its crashes.
// GET /api/ops/log gives the end of the log the launcher keeps. Nothing here runs unless an admin asks, except one look every five seconds:
// whoever hears "it was slow a minute ago" and opens the control room should be able to see that minute.
import fs from 'node:fs';
import { MSG } from '../shared/ids.js';
import { deskOf } from './files.js';

const PATIENCE_MS = 250;                 // a number that takes longer is unknown this time
const SLOW_MS = 8, REST_MS = 60000;      // a function that holds up the server this long is asked once a minute only
const FRESH_MS = 1000;                   // two admins who look at the same time cost one round of questions
const LONGEST_VALUE = 60;
const TAIL_BYTES = 24576, TAIL_LINES = 120;
const CRASHES = 10;
const PAST_EVERY = 5000, PAST_LOOKS = 60;         // five minutes, as long as the curve
const PAST_COUNTERS = ['net.bytesOut', 'errors', 'client.errors', 'server.lateTicks'];
const AGAIN_MS = 5 * 60000;              // so long a sentence to everybody is told once more to somebody who was cut off when it came
const PAINT = /\u001b\[[0-9;]*m/g;          // colours meant for a terminal

/** What a control room can show: a finite number, a short text, or null for "unknown". */
function readable(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, LONGEST_VALUE) : null;
}

/** The last lines of a file without reading all of it. null when there is no such file. */
export function tailOf(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    const { size, mtimeMs } = fs.fstatSync(fd), from = Math.max(0, size - TAIL_BYTES), buffer = Buffer.alloc(size - from);
    const read = fs.readSync(fd, buffer, 0, buffer.length, from);
    const lines = buffer.toString('utf8', 0, read).replace(PAINT, '').split(/\r?\n/);
    if (from > 0) lines.shift();                          // cut somewhere in its middle
    return { at: Math.round(mtimeMs), lines: lines.filter(l => l.trim()).slice(-TAIL_LINES) };
  } catch { return null; } finally { if (fd !== null) fs.closeSync(fd); }
}

/** create(o) -> { start?, stop? }. o: see index.js. */
export function create(o) {
  const { k, stats, closing } = o, started = performance.now();
  const known = new Map();               // function of a squad -> { value, waiting, rest, told }
  let round = null, asked = -Infinity;

  function memoryOf(fn) {
    let m = known.get(fn);
    if (!m) known.set(fn, m = { value: null, waiting: false, rest: 0, told: false });
    return m;
  }

  /** Asks one function. It may throw, stall or be slow: the answer is then null, and the others are not held up. */
  async function ask(name, fn) {
    const m = memoryOf(fn), t0 = performance.now();
    if (m.waiting) return null;                           // the last question is still open, a second one would only pile up
    if (t0 < m.rest) return m.value;
    const complain = why => { m.value = null; if (!m.told) { m.told = true; k.log.warn(`the number "${name}" is unknown: ${why}`); } };
    try {
      let value = fn();
      const took = performance.now() - t0;
      if (took > SLOW_MS) m.rest = performance.now() + REST_MS;
      if (typeof value?.then === 'function') {
        m.waiting = true;
        const settled = Promise.resolve(value).finally(() => { m.waiting = false; });
        settled.catch(() => {});                          // it may fail long after we stopped listening
        let timer;
        const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`no answer within ${PATIENCE_MS} ms`)), PATIENCE_MS); });
        try { value = await Promise.race([settled, late]); } finally { clearTimeout(timer); }
      }
      m.value = readable(value);
    } catch (err) { complain(err?.message ?? String(err)); }
    return m.value;
  }

  function numbers() {
    if (performance.now() - asked < FRESH_MS) return round;
    asked = performance.now();
    const live = new Set(stats.values());
    for (const fn of known.keys()) if (!live.has(fn)) known.delete(fn);
    return round = Promise.all([...stats].map(async ([name, fn]) => ({ name, value: await ask(name, fn) })));
  }

  const past = [];                       // [{ t, look }], oldest first
  function note() {
    const m = k.metrics.snapshot();
    if (!m) return;                                       // without it the curve grows while somebody watches
    const tick = m.timings['server.tick'];
    past.push({ t: performance.now(), look: {
      uptime: m.uptime, online: k.users.online().length, memory: { rss: m.memory.rss },
      counters: Object.fromEntries(PAST_COUNTERS.map(name => [name, m.counters[name] ?? 0])), timings: tick ? { 'server.tick': { p95: tick.p95 } } : {},
    } });
    if (past.length > PAST_LOOKS) past.shift();
  }

  const rooms = () => k.rooms.all()
    .map(r => ({ key: r.key, name: r.world.name, slug: r.world.slug, players: r.players.size, instance: r.instance }))
    .sort((a, b) => b.players - a.players || a.name.localeCompare(b.name));

  o.on('now', {}, async (ctx, { past: wanted }) => {
    const list = await numbers(), launcher = closing.launcher();
    return {
      at: k.now(), uptime: Math.round((performance.now() - started) / 1000), online: k.users.online().length, rooms: rooms(), numbers: list,
      launcher: launcher !== null, crashes: (Array.isArray(launcher?.crashes) ? launcher.crashes : []).slice(-CRASHES), closing: closing.at, saving: k.rooms._trouble,
      ...(wanted && { past: past.map(p => ({ ago: Math.round(performance.now() - p.t), ...p.look })) }),
    };
  });

  let spoken = [];                       // [{ said, to }]: what was said to everybody in the last minutes, and who was there
  const recent = () => (spoken = spoken.filter(x => k.now() - x.said.at < AGAIN_MS));
  // The page knows which of them it has shown already (client/said.js).
  for (const event of ['room:join', 'room:back']) k.bus.on(event, ({ player }) => { for (const { said, to } of recent()) if (to.has(player.id)) player.send(MSG.said, said); });

  o.on('say', { rate: [6, 60] }, (ctx, { text }) => {
    const wanted = text.replace(/\s+/g, ' ').trim();
    const r = k.tryUse('accounts')?.clean?.(wanted) ?? { text: wanted, ok: true };
    if (!r.ok) k.fail(r.reason ?? 'That cannot be said here.');
    if (!r.text) k.fail('Write a sentence first.');
    const said = { id: ctx.user.id, by: ctx.user.name, text: r.text, at: k.now() };
    recent().push({ said, to: new Set([...k.users.online(), ...k.rooms.all().flatMap(room => [...room.players.values()])].map(u => u.id)) });      // also whose connection is broken right now
    k.net.toAll(MSG.said, said);                          // the sign, see client/said.js
    k.tryUse('social')?.system?.('all', `${ctx.user.name}, who runs this place: ${r.text}`);              // and the line in the chat, which stays
    k.log.info(`${ctx.user.name} said to everybody: ${r.text}`);
    return { heard: k.users.online().length };
  });

  o.on('great', { rate: [4, 60] }, ctx => ({ text: k.tryUse('folk.great')?.start({ by: ctx.user.name }) ?? k.fail('The people of the city are not here right now.') }));

  o.on('restart', { rate: [6, 60] }, (ctx, { seconds }) => ({ at: closing.ask({ do: 'restart' }, { by: ctx.user, why: 'Quarterlight restarts in a moment.', seconds }) }));

  o.on('close', { rate: [6, 60] }, (ctx, { seconds }) => ({ at: closing.ask({ do: 'close' }, { by: ctx.user, why: `${ctx.user.name} closes Quarterlight for tonight.`, seconds }) }));

  o.on('stay', {}, () => {
    if (closing.at !== null && k.now() >= closing.at) k.fail(closing.over ? 'Too late, it is closing already. Everything is saved.' : 'Too late, it has begun already. Quarterlight is back in a few seconds.');
    closing.stay();
    return {};
  });

  k.http.route('GET', '/api/ops/log', { role: 'admin', rate: [40, 60] }, () => {
    const tail = tailOf(deskOf(k.config.dataDir).log);
    return { at: tail?.at ?? null, lines: tail?.lines ?? [] };
  });

  return { start() { k.every(PAST_EVERY, note); }, stop() { known.clear(); past.length = 0; spoken = []; round = null; asked = -Infinity; } };
}
