// Starting a flight again: while the clock runs, after stopping it, after the finish, for as long as one is near. Owner: L03.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../../../shared/bus.js';
import { MSG } from '../shared/ids.js';
import { FLIGHT } from '../shared/defs/course.js';
import { course } from '../client/course.js';
import { createTools } from '../client/tools.js';
import { provingStairs } from '../server/world/stairs.js';
import { GATES } from '../server/world/flights.js';

const noop = () => {};
/** The page around client/course.js, as far as its keys need it. */
function page(world = { id: 'w1', slug: 'proving-stairs' }) {
  const store = { me: { id: 'u1' }, world }, toasts = [];
  const hears = new Map(), keys = new Map(), sent = [], gates = Object.entries(GATES).flatMap(([id, list]) => list.map((g, n) => ({ x: g.x, y: g.y, z: g.z, yaw: g.yaw, data: { course: id, n, last: n === list.length - 1, w: g.w, h: g.h } })));
  const el = () => ({ style: { setProperty: noop }, classList: { add: noop, remove: noop, toggle: noop }, append: noop, replaceChildren: noop, closest: el, remove: noop });
  const player = { x: 72, y: 64, z: 128, vx: 0, vy: 0, vz: 0 };
  globalThis.innerWidth ??= 1600;
  const app = {
    bus: new Bus(), player, tryUse: () => null, store: { get: key => store[key] }, reg: { props: { get: () => null } },
    net: { now: () => 0, on: (type, fn) => hears.set(type, fn), request: async (type, d) => { sent.push([type, d]); } },
    ui: { h: el, root: el(), toast: text => toasts.push(text), banner: noop, panel: () => ({ open: noop }), hud: o => { o.mount?.(el()); return { remove: noop }; } },
    audio: { define: noop, play: noop }, fx: { define: noop, burst: noop }, engine: { onUpdate: noop, scene: { add: noop, remove: noop } }, avatars: {}, input: { glyph: () => '', action: (id, o, h) => keys.set(id, { ...o, ...h }) },
    props: { model: noop, all: () => gates },
  };
  course(app, { calm: () => false, rumble: noop, hint: noop });
  return { app, player, sent, toasts, key: id => keys.get(id), hear: (type, d) => hears.get(type)(d), enter: () => app.bus.emit('world:enter', { world }) };
}
/** The memory of one tab: it outlives a page. */
function tab(t) {
  const box = new Map(), was = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) } });
  t.after(() => { if (was) Object.defineProperty(globalThis, 'sessionStorage', was); else delete globalThis.sessionStorage; });
}
const RUN = { course: 'stairs', startedAt: 1, gate: 0, of: 12, splits: [0], falls: 0, best: 0, against: [] };

test('whoever stops a flight can start it again with the same key, near it and nowhere else', () => {
  const s = page(), again = s.key('motion.again'), stop = s.key('motion.quit');
  assert.equal(again.when(), false, 'nothing begun yet');
  s.hear(MSG.run, RUN);
  assert.ok(again.when() && stop.when());
  for (const why of ['quit', 'fly', 'teleport', 'time']) {
    s.hear(MSG.run, { course: null, why });
    assert.ok(again.when() && !stop.when(), `after "${why}"`);
    again.down();
    assert.deepEqual(s.sent.pop(), [MSG.quit, { again: true, course: 'stairs' }]);
    s.hear(MSG.run, RUN);
  }
  s.hear(MSG.run, { course: null, why: 'quit' });
  Object.assign(s.player, { x: 5, y: 8, z: 155 });
  assert.equal(again.when(), false, 'in the far corner of the yard');
  Object.assign(s.player, { x: 89, y: 111, z: 76 });
  assert.ok(again.when(), 'at its finish');
  s.app.bus.emit('world:leave', {});
  assert.equal(again.when(), false, 'in another world');
});

test('after F5 one hears that the flight is over, and the same key still starts it again', t => {
  tab(t);
  const before = page();
  before.enter(); before.hear(MSG.run, RUN);
  const after = page(), again = after.key('motion.again');
  after.enter();
  assert.equal(after.toasts.length, 1, 'it is said once');
  assert.ok(again.when());
  again.down();
  assert.deepEqual(after.sent.pop(), [MSG.quit, { again: true, course: 'stairs' }]);
  const third = page();
  third.enter();
  assert.ok(third.toasts.length === 0 && third.key('motion.again').when(), 'nothing ran any more, so nothing ended');
  const elsewhere = page({ id: 'w2', slug: 'overglass' });
  elsewhere.enter();
  assert.ok(elsewhere.toasts.length === 0 && !elsewhere.key('motion.again').when(), 'another world knows nothing of it');
  third.app.bus.emit('world:leave', {}); third.enter();
  assert.equal(third.key('motion.again').when(), false, 'whoever left and comes back begins anew');
});

test('the line of Drop says "up" behind exactly those gates whose next one lies higher', () => {
  const p = page(), said = [], list = GATES.drop;
  p.app.tryUse = name => name === 'shell' ? { objective: text => { said.push(text); return noop; } } : null;
  for (let gate = 0; gate < list.length - 1; gate++) {
    p.hear(MSG.run, { course: 'drop', startedAt: 1, gate, of: list.length - 1, best: 0, splits: [], against: [] });
    assert.equal(/^Up/.test(said.at(-1)), list[gate + 1].y > list[gate].y, `behind gate ${gate}: ${said.at(-1)}`);
  }
  assert.equal(said[4], FLIGHT.drop.at[4]);
});

test('whoever builds is told nothing about moving, and a sentence that waits goes away', () => {
  const said = [], player = { building: false }, app = { player, url: noop, bus: { on: noop }, net: { on: noop }, physics: {}, avatars: { emote: noop }, tryUse: () => ({ hint: (id, text, o) => said.push(o) }) };
  const { motion } = createTools(app, []);
  motion.hint('line', 'Swing.');
  assert.equal(said[0].still(), true);
  player.building = true;
  assert.equal(said[0].still(), false);
  motion.hint('glide', 'Glide.', { once: true });
  assert.equal(said.length, 1);
  player.building = false;
  motion.hint('stairs', 'Four gates.', { still: () => false });
  assert.equal(said[1].still(), false, 'its own reason counts as well');
});

test('the board behind the start shows every flight', () => {
  const put = new Map(), signs = [];
  const w = new Proxy({ rng: Object.assign(() => 0.5, { int: a => a, pick: l => l[0], chance: () => false, fork: () => w.rng }), block: name => name, get: () => 0, set: (x, y, z, c) => put.set(`${x},${y},${z}`, c), prop: (type, x, y, z, o) => signs.push({ type, x, y, z, ...o }),
    box(x0, y0, z0, x1, y1, z1, c) { if (z0 <= 136 && z1 >= 136 && y1 >= 64 && y0 <= 67) for (let x = Math.max(58, x0); x <= Math.min(85, x1); x++) for (let y = Math.max(64, y0); y <= Math.min(67, y1); y++) put.set(`${x},${y},136`, c); } }, { get: (o, k) => o[k] ?? noop });
  provingStairs.generate(w);
  const paints = new Set([...put].filter(([k]) => /^(5[89]|[67]\d|8[0-5]),6[4-7],136$/.test(k)).map(([, c]) => c));
  assert.equal(paints.size, 5, `one ground and four drawings: ${[...paints]}`);
  assert.equal(signs.filter(p => p.type === 'core:neon' && p.y > 67 && p.y < 69).length, Object.keys(GATES).length);
});
