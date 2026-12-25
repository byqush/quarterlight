// Signs that leave room: which marks there are, how one steps aside for a name, the sentence a finger asks for again, and the one question about the whole screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEADS, MARKS } from '../shared/ids.js';
import { RANK, asideOf, createMarks, shapeOf } from '../client/hud/marks.js';
import { createObjective } from '../client/hud/objective.js';
import { create as createSmall } from '../client/small/index.js';
import { signsOf } from '../client/lib.js';

/** Takes every call and every property, and does nothing. */
const any = () => { const it = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? () => [][Symbol.iterator]() : it), apply: () => it, construct: () => it, set: () => true }); return it; };
const over = given => { const rest = any(); return new Proxy(given, { get: (o, key) => (key in o ? o[key] : rest) }); };

/** An element that remembers its classes, its words and what a click does. */
function element(tag, attrs) {
  const classes = new Set(tag.split('.').slice(1));
  return over({ tag, attrs: attrs ?? {}, textContent: '', classes, classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on = !classes.has(c)) => (on ? classes.add(c) : classes.delete(c)) } });
}

test('every kind of mark has a shape and a rank, and the orange diamond belongs to the goal alone', () => {
  const drawn = Object.keys(MARKS).map(kind => JSON.stringify(shapeOf((tag, attrs, ...kids) => (kids.length ? kids : [tag, attrs]), kind)));           // without the colour: not every eye sees it
  assert.equal(new Set(drawn).size, drawn.length, 'no two look the same');
  assert.deepEqual(Object.keys(RANK).sort(), Object.keys(MARKS).sort());
  for (const kind of ['favour', 'lost']) {
    assert.ok(LEADS.has(kind) && RANK[kind] > RANK.goal, kind);
    assert.notEqual(MARKS[kind].shape, MARKS.goal.shape);
    assert.notEqual(MARKS[kind].color, MARKS.goal.color);
  }
});

test('a sign steps over a name, or under it where there is no room above, and stays where nothing is in its way', () => {
  const sign = [100, 200, 200, 230], name = [120, 210, 220, 235];
  assert.equal(asideOf(sign, [[300, 200, 400, 230]], 50), 0);
  const up = asideOf(sign, [name], 50), down = asideOf(sign, [name], 190);
  assert.ok(up < 0 && sign[3] + up < name[1], `up ${up}`);
  assert.ok(down > 0 && sign[1] + down > name[3], `down ${down}`);
  const two = asideOf(sign, [name, [120, 175, 220, 200]], 50);
  assert.ok(two !== null && [name, [120, 175, 220, 200]].every(p => sign[1] + two >= p[3] || sign[3] + two <= p[1]), 'two names, one above the other');
  assert.equal(asideOf(sign, Array.from({ length: 12 }, (_, i) => [90, i * 30, 230, i * 30 + 28]), 50), null, 'a crowd');
});

test('on a narrow screen no two signs lie on each other, neither from the left and the right nor from the top, and none on the crosshair', t => {
  let sized = null;
  const globals = { innerWidth: 390, innerHeight: 844, addEventListener() {}, getComputedStyle: () => ({ fontSize: '16px' }), document: { documentElement: {} }, ResizeObserver: class { constructor(fn) { sized = fn; } observe() {} unobserve() {} } };
  for (const [name, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (old) Object.defineProperty(globalThis, name, old); else delete globalThis[name]; });
  }
  const h = (tag, attrs) => over({ tag, dataset: {}, style: {}, hidden: false, textContent: '', classList: { toggle() {} } });
  const app = over({ ui: over({ h, root: over({ prepend() {}, querySelector: () => null, querySelectorAll: () => [] }) }), engine: over({ camera: { fov: 60, matrixWorld: { elements: new Array(16).fill(0) } } }), player: { x: 0, y: 0, z: 0 }, store: over({ get: () => null, on() {} }) });
  // Where each thing would stand in the picture: x is what the mark says, so that one lies left of it, one right and one above; all of them high up, where the signs meet.
  const project = (x, y, z, out) => { out.x = x; out.y = y; out.d = 40; out.front = true; };
  const marks = createMarks(over({ app, project, calm: () => true, device: { kind: 'touch', small: true, on() {} } }));
  const all = [['level', 'lost', [-900, 0, 30]], ['left', 'favour', [-900, 36, 30]], ['right', 'goal', [900, 36, 30]], ['top', 'goal', [150, -300, 30]]].map(([id, kind, at]) => { marks.add({ id, kind, at, label: 'A long name' }); return marks.get(id); });
  for (let n = 0; n < 200; n++) {
    marks.update(0.05);
    if (n === 0) sized(all.map(m => ({ target: m.pin.body, borderBoxSize: [{ inlineSize: 230, blockSize: 40 }] })));
  }
  const boxes = all.filter(m => m.state !== 'quiet').map(m => { const x = m.side === 'left' ? m.px : m.side === 'right' ? m.px - m.w : m.px - m.w / 2, y = m.side === 'top' ? m.py : m.py - m.h / 2; return [x, y, x + m.w, y + m.h]; });
  assert.deepEqual(all.map(m => m.side), ['left', 'left', 'right', 'top']);
  assert.equal(boxes.length, 4, 'and none of them had to go');
  for (const b of boxes) assert.ok(b[0] >= 195 || b[2] <= 195 || b[1] >= 422 || b[3] <= 422, `on the crosshair: ${b}`);
  for (const a of boxes) for (const b of boxes) assert.ok(a === b || a[0] >= b[2] || a[2] <= b[0] || a[1] >= b[3] || a[3] <= b[1], JSON.stringify(boxes));
});

test('a tap on the lamps shows the whole sentence once more, and then it folds again', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const made = [], h = (tag, attrs) => { const el = element(tag, attrs); made.push(el); return el; };
  const app = over({ ui: over({ h, hud: ({ mount }) => { mount(any()); return { show() {} }; } }) });
  const line = createObjective({ app, device: { on() {} }, calm: () => true, floor: { take() {} } }, any());
  const box = made.find(el => el.classes.has('shell-objective')), words = made.find(el => el.classes.has('shell-objective-text')), form = () => ['full', 'short', 'dots'].filter(f => box.classes.has(`is-${f}`)).join();
  line.objective('Go up to the bench and use it.', { id: 'shell.first', step: [2, 7], form: 'dots' });
  assert.equal(form(), 'dots');
  box.attrs.onclick();
  assert.deepEqual([form(), words.textContent], ['full', 'Go up to the bench and use it.']);
  t.mock.timers.tick(5000);
  assert.equal(form(), 'full', 'long enough to read it');
  t.mock.timers.tick(15000);
  assert.equal(form(), 'dots');
  box.attrs.onclick();
  line.objective('Step through a door.', { id: 'shell.first', step: [3, 7], form: 'dots' });
  assert.equal(form(), 'dots', 'the next step has not been asked for');
});

test('on a touch screen no key cap says only "Tap"', () => {
  const app = device => ({ ui: { root: { dataset: { device } }, _sign: () => (device === 'touch' ? { word: 'Tap' } : { cap: 'E' }) }, input: { glyph: () => 'E', actions: () => [{ id: 'interact.use', label: 'Use', defaults: ['KeyE'], keys: ['KeyE'] }] } });
  assert.deepEqual(signsOf(app('touch'), ['interact.use']), []);
  assert.equal(signsOf(app('keys'), ['interact.use']).length, 1);
});

test('the question about the whole screen waits for the first walk, for a pause, and until nothing else is to be read', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = over({}), globals = { navigator: { maxTouchPoints: 5 }, addEventListener() {}, matchMedia: () => ({ matches: false }), document: over({ fullscreenEnabled: true, fullscreenElement: null, documentElement: page }), innerWidth: 844, innerHeight: 390 };
  for (const [name, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (old) Object.defineProperty(globalThis, name, old); else delete globalThis[name]; });
  }
  const bus = {}, kept = new Map(), tour = { state: 'on', done: [] }, move = { x: 0, z: 0 }, now = { read: {}, prompt: null, quiet: true, shown: false };
  const app = over({
    ui: over({ root: over({ querySelector: () => now.read }), occupied: () => '', hud: ({ id }) => { if (id === 'shell.wide') now.shown = true; return { show() {}, remove() { now.shown = false; } }; } }),
    settings: over({ get: () => false }), store: over({ get: () => 'play' }), input: over({ move, actions: () => [] }), interact: { current: () => now.prompt },
    bus: { on(evt, fn) { (bus[evt] ??= []).push(fn); }, once(evt, fn) { (bus[evt] ??= []).push(fn); } },
  });
  const shell = over({ app, tour, asking: false, device: { kind: 'touch', small: true, on() {} }, memory: { get: (k, or) => kept.get(k) ?? or, set: (k, v) => kept.set(k, v) }, floor: { free: () => now.quiet } });
  createSmall(shell).start();
  const later = () => { t.mock.timers.tick(60000); return now.shown; };
  for (const fn of bus['world:enter']) fn({});
  now.read = null;
  assert.equal(later(), false, 'nobody has walked yet');
  tour.done.push('walk');
  move.z = -1;
  assert.equal(later(), false, 'in the middle of walking');
  move.z = 0;
  now.read = {};
  assert.equal(later(), false, 'something else is being read');
  now.read = null;
  now.quiet = false;
  assert.equal(later(), false, 'somebody has just spoken');
  now.quiet = true;
  t.mock.timers.tick(2100);
  assert.equal(now.shown, true);
  assert.equal(shell.asking, true, 'and the guide knows of it');
  t.mock.timers.tick(1000);
  for (const fn of bus['world:leave']) fn({});
  assert.deepEqual([now.shown, shell.asking], [false, false], 'a door takes it away');
  for (const fn of bus['world:enter']) fn({});
  t.mock.timers.tick(21000);
  assert.equal(now.shown, true, 'and nobody could have read it, so it comes again');
  t.mock.timers.tick(16000);
  assert.deepEqual([now.shown, shell.asking], [false, false]);
  for (const fn of bus['world:enter']) fn({});
  assert.equal(later(), false, 'once');
});
