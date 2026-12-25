// Every name of the house stands in the first look at the sky, on windows of any shape, also after the phone was turned. The real sky.js runs here,
// on a page made of plain objects: what it paints goes nowhere, but it measures letters about as wide as they are and says where each name stands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSky } from '../client/atlas/sky.js';
import { HOUSE } from '../shared/house.js';

/** The names as people read them, and how many pixels each is wide in letters of 14.7, measured in the browser. */
const NAMES = { tuppenny: ['The Tuppenny', 90], chutes: ['The Chutes', 72], breakers: ['The Breakers', 85], float: ['The Float', 60], 'repair-shop': ['The Repair Shop', 105], 'proving-stairs': ['The Proving Stairs', 117],
  'first-light': ['First Light', 67], 'picture-house': ['The Picture House', 118], 'light-library': ['The Light Library', 110], 'night-bus': ['The Night Bus', 89], 'desire-lines': ['Desire Lines', 79], 'round-the-clock': ['Once Round the Clock', 140], 'model-room': ['The Model Room', 106] };
const WIDE = Object.fromEntries(Object.values(NAMES));

function pen() {
  const own = { font: '', measureText: text => ({ width: (WIDE[text] ?? text.length * 7) / 14.7 * parseFloat(/([\d.]+)px/.exec(own.font)?.[1] ?? 14.7) }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) };
  return new Proxy(own, { get: (o, key) => (key in o ? o[key] : () => {}), set: (o, key, value) => { o[key] = value; return true; } });
}
function element() {
  const brush = pen();
  return { style: {}, classList: { contains: () => false, add() {}, remove() {}, toggle() {} }, dataset: {}, width: 0, height: 0, hidden: false, getContext: () => brush, addEventListener() {}, append() {}, replaceChildren() {}, focus() {}, setAttribute() {}, offsetWidth: 0, offsetHeight: 0 };
}

/** A page for one sky: size(w, h) is the window, look() lets a second and a half go by. */
function page(t) {
  let now = 1000, next = null, turned = () => {};
  const put = { document: { createElement: element, documentElement: element(), fonts: { load: async () => {} }, activeElement: null }, getComputedStyle: () => ({ fontSize: '16px', getPropertyValue: () => '#ffd27a' }),
    ResizeObserver: class { constructor(fn) { turned = fn; } observe() {} disconnect() {} }, requestAnimationFrame: fn => { next = fn; return 1; }, cancelAnimationFrame: () => { next = null; }, devicePixelRatio: 1 };
  const had = Object.fromEntries(Object.keys(put).map(key => [key, globalThis[key]])), clock = performance.now;
  Object.assign(globalThis, put);
  performance.now = () => now;
  t.after(() => { performance.now = clock; for (const [key, value] of Object.entries(had)) if (value === undefined) delete globalThis[key]; else globalThis[key] = value; });
  const heard = {}, listens = () => Object.assign(element(), { addEventListener(event, fn) { (heard[event] ??= []).push(fn); } });
  const host = Object.assign(element(), { clientWidth: 0, clientHeight: 0 }), app = { ui: { root: element(), h: listens }, audio: { play() {} } };
  const sky = createSky(app, host, { open() {}, about: () => [] });
  const press = code => { const e = { code, key: code.replace('Key', '').toLowerCase(), preventDefault() { e.taken = true; }, stopPropagation() {} }; for (const what of ['keydown', 'keyup']) for (const fn of heard[what] ?? []) fn(e); return Boolean(e.taken); };
  return { sky, press, size(w, h) { host.clientWidth = w; host.clientHeight = h; turned(); }, look() { for (let i = 0; i < 90 && next; i++) { const fn = next; next = null; now += 16; fn(now); } } };
}

const lights = HOUSE.map(({ slug, at }) => ({ id: slug, name: NAMES[slug]?.[0] ?? 'Overglass', house: true, lit: true, glow: 0, ...(at ? { slug } : { hub: true }) }));
const places = lights.filter(l => !l.hub);

/** Nobody without a name, no two on each other, and none over the edge. tall: how high a label is. */
function check(sky, w, tall, words) {
  const boxes = places.map(l => { const at = sky.named(l.id); assert.ok(at, `${l.name} has a name ${words}`); return { ...at, name: l.name }; });
  for (const a of boxes) {
    assert.ok(a.x0 >= 0 && a.x1 <= w, `${a.name} is cut off ${words}`);
    for (const b of boxes) if (a !== b) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y + tall <= b.y || b.y + tall <= a.y, `${a.name} lies on ${b.name} ${words}`);
  }
}

test('worlds: every place of the house has its name in the first look, whatever shape the window has', t => {
  for (const [w, h, tall] of [[1550, 770, 28], [1230, 613, 28], [366, 752, 28], [336, 548, 28], [820, 312, 15], [648, 296, 15]]) {
    const p = page(t);
    p.size(w, h); p.sky.set(lights); p.look();
    check(p.sky, w, tall, `in a window of ${w} by ${h}`);
    p.sky.stop();
  }
});

test('worlds: a phone that is turned gets the first look again, unless somebody has moved the sky', t => {
  const p = page(t);
  p.size(366, 752); p.sky.set(lights); p.look();
  p.size(820, 312); p.look();
  check(p.sky, 820, 15, 'after the phone was turned');
  p.size(366, 752); p.look();
  check(p.sky, 366, 28, 'and turned back');
  p.sky.zoom(2); p.look();
  const was = p.sky.where('chutes').x - p.sky.where('overglass').x;
  p.size(820, 312); p.look();
  assert.ok(Math.abs(p.sky.where('chutes').x - p.sky.where('overglass').x - was) < 1, 'a sky somebody has moved stays as near as it was');
  p.sky.stop();
});

test('worlds: the names of my own worlds never lie on each other', t => {
  const p = page(t), mine = Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, name: `World ${i}`, by: 'Ann', owner: 'ann', mine: true, glow: 0 }));
  p.size(1310, 660); p.sky.set([...lights, ...mine]); p.look();
  const boxes = mine.map(l => p.sky.named(l.id)).filter(Boolean);
  assert.ok(boxes.length >= 2, 'some of them are named');
  for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y + 15 <= b.y || b.y + 15 <= a.y);
  for (const place of HOUSE.filter(x => x.hall)) assert.ok(p.sky.named(place.slug), `${place.slug} is named beside my own`);      // from further out the others may have to wait
  p.sky.stop();
});

test('worlds: arrows move through the sky, letters are left to the search', t => {
  const p = page(t);
  p.size(1310, 660); p.sky.set(lights); p.look();
  const was = p.sky.chosen?.id ?? null;
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR']) assert.equal(p.press(code), false, code);
  assert.equal(p.sky.chosen?.id ?? null, was);
  assert.equal(p.press('ArrowRight'), true);
  p.sky.stop();
});
