// One key, one meaning: how long the key rests after a bolt or a bag, what can be done at a meter from where one stands, and that nobody who is asked stays silent. Owner: L19.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create as createRaid } from '../client/raid.js';
import { REST, chances, createRest } from '../client/raid/rest.js';
import { createWords } from '../client/terrace/words.js';
import { minutes } from '../server/common.js';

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
