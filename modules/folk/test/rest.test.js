// One key, one meaning: how long the key rests after a bolt or a bag, what can be done at a meter from where one stands, and that nobody who is asked stays silent. Owner: L19.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create as createRaid } from '../client/raid.js';
import { createHooded } from '../client/raid/hooded.js';
import { REST, advice, chances, createRest } from '../client/raid/rest.js';
import { createWords } from '../client/terrace/words.js';
import { minutes } from '../server/common.js';
import { REACH, atMeter } from '../shared/raid.js';

test('after the last bolt the door has no key for three seconds, for whoever stands there, and only there', () => {
  const rest = createRest();
  assert.equal(rest.state(0, 0, 0), '');
  rest.begin('door', 1000, 10, 20);
  assert.equal(rest.state(1010, 10, 23), 'all');
  assert.equal(rest.state(1000 + REST.door.hold + 10, 10, 23), 'rest', 'the next bolt or bag may have it, the door not yet');
  assert.equal(rest.state(3990, 10, 23), 'rest');
  assert.equal(rest.state(4000, 10, 23), '', 'three seconds');
  rest.begin('door', 1000, 10, 20);
  assert.equal(rest.state(1100, 10, 26), '', 'another door, six metres on');
  assert.equal(rest.state(1200, 10, 20), '', 'and it does not come back');
  rest.begin('bag', 1000, 0, 0);
  assert.equal(rest.state(3900, 1, 1), 'rest', 'a cord is pulled beside a door as well');
});

/** Whatever nobody has asked for by name: it can be read, called and made, and does nothing. */
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
const loose = o => new Proxy(o, { get: (t, k) => (k in t ? t[k] : nothing) });

test('a friend at the door, with "Step through" before their eyes, is not carried away when somebody else takes the last bolt off, and no sign shows', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });                              // what is only for the eyes and comes later holds up no test
  const on = new Map(), updates = [], signs = new Set(), targets = {}, actions = {}, asked = [], DOOR = { id: 'prop:door' };
  let ms = 1e6, current = DOOR;
  const app = loose({
    player: { x: 0, y: 0, z: 2.2, yaw: 0, mode: 'walk', building: false, eye: () => [0, 1.6, 2.2], look: () => [0, 0, -1] }, tryUse: () => null, travel: { busy: false }, store: { get: (key, other) => (key === 'me' ? { id: 'bob' } : other) },
    bus: { on(name, fn) { on.set(name, [...(on.get(name) ?? []), fn]); return () => {}; }, emit() {} }, engine: loose({ onUpdate(fn) { updates.push(fn); return () => {}; } }), props: loose({ all: () => [] }),
    interact: { add(one) { targets[one.id] = one; return () => {}; }, current: () => current }, input: { action(id, d) { actions[id] = d; return () => {}; }, glyph: () => 'E' },
    ui: loose({ root: { append() {}, classList: { toggle: (name, yes) => signs[yes ? 'add' : 'delete'](name), remove: name => signs.delete(name), add: name => signs.add(name), contains: name => signs.has(name) } } }),
  });
  const ask = async what => { asked.push(what); return {}; };
  createRaid({ app, now: () => ms, calm: () => true, flashes: () => false, inCity: () => true, mark: () => null, ask, try: ask });
  const say = (name, d) => { for (const fn of on.get(name)) fn(d); }, wait = t => { for (const end = ms + t; ms < end;) { ms += 16; for (const fn of updates) fn(0.016); } };
  const prop = { id: 'm', type: 'folk:meter', x: 0, y: 0, z: 0, yaw: 0, data: { left: 1, of: 4, no: 17 } }, raid = targets['folk:raid'], quiet = actions['folk.rest'];
  say('world:enter', {}); say('prop:add', { prop }); wait(300);
  assert.deepEqual([raid.enabled(), quiet.when(), signs.has('folk-still')], [false, false, false], 'he looks at the door, and the key is for the door');
  say('prop:remove', { prop });
  assert.deepEqual([raid.enabled(), quiet.when(), signs.has('folk-still')], [true, true, true], 'the key rests before the kernel has looked again');
  current = { id: 'folk:raid' }; raid.run();
  assert.deepEqual(asked, [], 'and a press asks for nothing');
  wait(2900);
  assert.deepEqual([raid.enabled(), signs.has('folk-still')], [true, true]);
  current = DOOR; wait(300);
  assert.deepEqual([raid.enabled(), quiet.when(), signs.has('folk-still')], [false, false, false], 'three seconds later the door is a door');
  say('net:lost', {}); say('prop:add', { prop }); say('prop:remove', { prop });
  assert.equal(raid.enabled(), true, 'the same when the bolt came out while the line was gone');
});

test('whoever was about to pull a cord does not walk through the door when he moves on, and he never shortens the three seconds of a door', () => {
  const rest = createRest();
  rest.had(true, 1000, 0, 0, 17);
  assert.deepEqual([rest.state(1300, 0, 0), rest.kind, rest.no, rest.cord], ['rest', 'gone', 17, true]);
  assert.equal(rest.state(3500, 0, 0), '', 'two and a half seconds later the key is free');
  rest.begin('door', 5000, 0, 0);
  rest.had(false, 5100, 0, 0, 17);
  assert.equal(rest.kind, 'door');
  assert.equal(rest.state(7900, 0, 0), 'rest');
});

test('what one is told at a meter is what can be done from where one stands', () => {
  // The meter at 0, 0 with its front towards +Z, the man 1 m before it.
  const man = (yaw, more = {}, there = true) => ({ leg: { bag: true, yaw, ...more }, figure: { pose: { x: 0, z: 1, there } } }), at = (list, x, z) => { const { man: m, bolts, cord } = chances(list, 0, 0, 7, x, z); return [m, bolts, cord]; };
  const out = Math.PI, OUTSIDE = [0, 4], GLASS = [0.4, -1.4];                  // he looks into the street; before his eyes, and behind his back
  assert.deepEqual(at([man(out)], ...OUTSIDE), [true, false, false], 'he sees who comes');
  assert.deepEqual(at([man(out)], ...GLASS), [true, true, true], 'he looks away: bolts or cord');
  assert.deepEqual(at([man(0, { busy: true })], ...OUTSIDE), [true, true, true], 'he works');
  assert.deepEqual(at([man(0, { busy: true })], ...GLASS), [true, true, false], 'he works and would see a hand on his bag');
  assert.deepEqual(at([man(out), man(0, { busy: true })], ...OUTSIDE), [true, false, true], 'one of two is enough to stop a hand');
  for (const nobody of [[], [man(out, {}, false)], [man(out, { bag: false })]]) assert.deepEqual(at(nobody, ...OUTSIDE), [false, true, false], 'on his way, or without a bag, he guards nothing');
});

test('the line of a raid asks for a bolt only from where the key has it, and otherwise says where to go', () => {
  const at = [0, 1.3, 0], away = [{ leg: { bag: true, yaw: 0, busy: true }, figure: { pose: { x: 0, z: 1, there: true } } }];
  for (const men of [[], away]) for (const d of [1, 2.5, 3.1, 3.3, 5, 8]) for (const [fx, fz] of [[0, -1], [1, 0], [0, 1]]) {
    const text = advice(new Set(men).values(), at, 0, d), bolts = /oosen (its|the) bolts/.test(text), has = atMeter(at, 0, d, fx, fz, true) < REACH.bolt;
    assert.equal(bolts, has, `${d} m: ${text}`);
  }
  assert.match(advice([], null, 0, 0), /^When he turns/, 'no meter near by');
});

test('at the door under a hood the key turns to the meter, one rank above "Step through"; in a lesson at both doors of the player; and it ends with the hood', () => {
  const targets = new Map(), door = { id: 'ring', type: 'core:portal', x: 0, y: 0, z: 0, yaw: 0 }, other = { id: 'other', type: 'core:portal', x: 30, y: 0, z: 0, yaw: 0 }, own = { id: 'own', type: 'hub:own-door', x: 10, y: 0, z: 0, yaw: 0 };
  const player = { yaw: Math.PI, pitch: 0, eye: () => [10, 1.6, 3], look() { const yaw = this.yaw + 0.4; return [-Math.sin(yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(yaw) * Math.cos(this.pitch)]; } };      // over the shoulder, with something near under the crosshair, look() is not where the picture looks
  const app = { player, reg: { props: { get: () => ({ size: [3.8, 5.3, 1.4], range: 3.4 }) } }, props: { all: type => [door, other, own].filter(p => p.type === type) }, interact: { add(t) { targets.set(t.id, t); return () => targets.delete(t.id); } } };
  const meters = new Map(), man = { figure: { pose: { x: 10, y: 0, z: 20 } } }, hood = { at: [2.4, 1.3, 0.62], prop: { x: 0, z: 0, data: {} } };
  let visit = null;
  const hooded = createHooded({ app, calm: () => true }, { meters, visit: () => visit }), names = () => [...targets.keys()].sort();
  hooded.look();
  assert.deepEqual(names(), []);
  visit = { mine: true, door, hood: null, man };
  hooded.look();
  assert.deepEqual(names(), ['folk:hood:own', 'folk:hood:ring']);
  const mine = targets.get('folk:hood:own');
  assert.equal(mine.label(), 'Turn to the Collector');
  assert.ok(mine.priority >= 1 && mine.range >= 3.4 + 3.8 * 0.4, 'whatever the door reaches is covered');
  visit.hood = hood; meters.set('m', hood); hooded.look();
  assert.equal(mine.label(), 'Turn to the meter');
  assert.deepEqual([hooded.covers('prop:own'), hooded.covers('prop:ring'), hooded.covers('prop:other'), hooded.covers(undefined)], [true, true, false, false]);
  assert.equal(hooded.faced(), false);
  mine.run(); hooded.update(0.016);
  assert.ok((Math.sin(player.yaw) * 7.6 + Math.cos(player.yaw) * 2.38) / Math.hypot(7.6, 2.38) > 0.999, 'they look at the meter');
  assert.equal(hooded.faced(), true, 'and a second press has nothing to do');
  visit = null; hooded.look();
  assert.deepEqual(names(), ['folk:hood:ring'], 'a hood without a lesson covers its own door alone');
  meters.clear(); hooded.look();
  assert.deepEqual(names(), []);
});

test('beside the lesson of a player a raid has no strip, no line and no marks for them, except for whoever has rung for it or lends a hand, and the doors are free when he is gone', t => {
  const on = new Map(), updates = [], shown = {}, lines = new Map(), marks = new Map(), targets = new Map(), classes = new Set(), net = {}, known = {};
  let ms = 1e6;
  t.mock.method(performance, 'now', () => ms);
  const door = { id: 'ring', type: 'core:portal', x: 0, y: 0, z: 0, yaw: 0 }, own = { id: 'own', type: 'hub:own-door', x: 9, y: 0, z: 0, yaw: 0 }, shell = {
    marker(m) { marks.set(m.id, m); return () => marks.delete(m.id); }, objective(text, { id }) { lines.set(id, text); return () => { if (lines.get(id) === text) lines.delete(id); }; }, caption() {},
  };
  const app = loose({
    player: { x: 0, y: 0, z: 20, yaw: 0, vx: 0, vz: 0, mode: 'walk', building: false, eye: () => [0, 1.6, 20], look: () => [0, 0, -1] }, tryUse: name => (name === 'shell' ? shell : null), travel: { busy: false }, store: { get: (key, other) => (key === 'me' ? { id: 'ann', name: 'Ann' } : key === 'state' ? known : other) },
    bus: { on(name, fn) { on.set(name, [...(on.get(name) ?? []), fn]); return () => {}; }, emit() {} }, engine: loose({ onUpdate(fn) { updates.push(fn); return () => {}; } }), net: loose({ on(name, fn) { net[name] = fn; } }), reg: { props: { get: () => ({ size: [3.8, 5.3, 1.4], range: 3.4 }) } },
    props: loose({ all: type => [door, own].filter(p => p.type === type), get: id => [door, own].find(p => p.id === id) ?? null }), interact: { add(one) { targets.set(one.id, one); return () => targets.delete(one.id); }, current: () => null }, input: { action: () => () => {}, glyph: () => 'E' },
    ui: loose({ hud: d => { d.mount(nothing); return { show(yes) { shown[d.id] = yes; } }; }, root: { append() {}, matches: () => false, querySelector: () => null, querySelectorAll: () => [], classList: { toggle: (name, yes) => classes[yes ? 'add' : 'delete'](name), remove: name => classes.delete(name), add: name => classes.add(name), contains: name => classes.has(name) } } }),
  });
  const office = { x: 90, y: 0, z: 90 }, pose = { x: 0, y: 0, z: 12, there: true }, figures = { add: () => ({ pose, go() {}, play() {}, remove() {} }) };
  createRaid({ app, figures, now: () => ms, calm: () => true, flashes: () => false, inCity: () => true, mark: id => (id === 'amalgam-office' ? office : null), ask: async () => ({}), try: async () => ({}) });
  const say = (name, d) => { for (const fn of on.get(name)) fn(d); }, state = (key, value) => { known[key] = value; say('state', { key, value }); }, wait = t => { for (const end = ms + t; ms < end;) { ms += 16; for (const fn of updates) fn(0.016); } };
  const raid = (id, helpers = []) => ({ id, phase: 'on', at: ms, until: ms + 300000, meters: {}, doors: [{ id: 'x', done: false }], men: 2, bags: 2, helpers }), voices = () => [shown['folk.raid'] === true, lines.has('folk.raid'), Boolean(marks.get('folk.man:2')?.at())], hoods = () => [...targets.keys()].filter(id => id.startsWith('folk:hood')).length;
  const lesson = { first: 'ann', door: 'ring', name: 'Late Light', p: [[0, 0, 12]], bag: false }, other = { p: [[0, 0, 12]], bag: true };
  say('world:enter', {}); state('folk.c.1', lesson); state('folk.c.2', other); wait(600);
  assert.equal(hoods(), 2);
  state('folk.raid', raid('a')); wait(1000);
  assert.deepEqual(voices(), [false, false, false], 'somebody else has rung, or eight minutes are over');
  assert.ok(lines.has('folk.first'), 'and the lesson goes on');
  state('folk.raid', raid('a', [{ id: 'ann', name: 'Ann', bolts: 1, bags: 0, looks: 0 }])); wait(1000);
  assert.deepEqual(voices(), [true, true, true], 'she lends a hand');
  state('folk.raid', null); wait(500);
  net['folk.raid']({ what: 'ring', by: 'Ann' }); state('folk.raid', raid('b')); wait(1000);
  assert.deepEqual(voices(), [true, true, true], 'she has rung herself');
  state('folk.raid', null); wait(500); state('folk.raid', raid('c')); wait(1000);
  assert.deepEqual(voices(), [false, false, false]);
  state('folk.c.1', null); wait(1000);
  assert.deepEqual([voices(), hoods()], [[true, true, true], 0], 'the lesson is over, and the raid is hers as well');
  state('folk.raid', null); state('folk.c.2', null); wait(600); state('folk.c.1', lesson); wait(600);
  assert.equal(hoods(), 2);
  state('folk.c.1', null); wait(600);
  assert.equal(hoods(), 0, 'nobody is there any more, and "Step through" has its doors back');

  // The last bolt of the lesson, first in a quiet city, then in the middle of a raid that somebody else has called.
  const end = { what: 'won', user: 'ann', name: 'Late Light', by: ['Ann'], paid: [{ id: 'ann', coins: 15 }] };
  function won(id) {
    const said = [];
    if (id) { state('folk.raid', raid(id)); state('folk.c.2', other); }
    state('folk.c.1', lesson); wait(600);
    net['folk.raid.first'](end); state('folk.c.1', null);
    for (let t = 0; t < 32000; t += 500) { wait(500); said.push([lines.get('folk.first') ?? '', voices()[1]]); }
    return { words: said.map(s => s[0]).join('|'), silent: said.filter(s => !s[1]).length / 2 };
  }
  assert.match(won(null).words, /They come again some evening/);
  const during = won('d');
  assert.doesNotMatch(during.words, /They come again some evening/, 'they are here');
  assert.ok(during.silent <= 7, `the raid speaks as soon as the thanks are read, not after ${during.silent} s`);
});

test('whoever is asked answers, also when they turn to go in the moment of the press, and also when their words cannot be seen', () => {
  const who = { id: 'wing.1', part: 'wing', look: { tall: 1, pitch: 1 }, x: 1, y: 0, z: 1 }, said = [], sounds = [], strip = [], asked = [];
  let target = who, use = null, shown = false;
  const voice = { pose: {}, said: '', saidUntil: 0, get shown() { return shown; }, tall() {}, say(text, ms) { this.said = text; this.saidUntil = ms; said.push(text); }, hush() { this.said = ''; } };
  const app = { interact: { add: t => { use = t; } }, tryUse: () => ({ caption: (text, o) => strip.push([text, o.ms]) }), settings: { get: () => 0 }, store: { get: () => null }, player: { x: 0, z: 0 }, audio: { play: id => sounds.push(id) }, ui: { root: { append() {} }, h: () => ({}) } };
  const words = createWords({ folk: { inCity: () => false, now: () => 0, figures: { voice: () => voice } }, app, stage: { target: () => target, speak: m => asked.push(m.id), speaker: () => null }, chance: () => 0.5 });
  assert.ok(use.at());
  target = null;                                                             // they climb the railing between the sign and the press
  use.run();
  assert.equal(said.length, 1);
  assert.deepEqual([asked, sounds.length], [['wing.1'], 1], 'a face, a hand and a sound');
  for (let i = 0; i < 10; i++) words.update(0.1);
  assert.deepEqual(strip, [[said[0], strip[0]?.[1]]], 'nobody saw the bubble, so the words stand in the strip, once');
  target = who; shown = true;
  use.at(); use.run();
  for (let i = 0; i < 10; i++) words.update(0.1);
  assert.deepEqual([said.length, strip.length], [2, 1], 'a bubble that is seen is enough');
});

test('one minute is one minute', () => {
  assert.deepEqual([1, 59000, 60000, 60001, 299000].map(minutes), ['one minute', 'one minute', 'one minute', '2 minutes', '5 minutes']);
});
