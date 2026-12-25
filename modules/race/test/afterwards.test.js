// After a race: how the card with the result goes away, and how long the way back in stays. The page is a stand-in and the clock is turned by hand, so nothing here waits. Owner: L14.
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createLine } from '../client/control/line.js';
import { createResult } from '../client/control/result.js';

class El {
  constructor(props, kids) { this.kids = []; this.style = {}; this.hidden = false; this.classList = { add() {}, toggle() {}, contains: () => false }; Object.assign(this, props); this.append(...kids); }
  append(...kids) { this.kids.push(...kids.flat().filter(k => k instanceof El || typeof k === 'string')); }
  replaceChildren(...kids) { this.kids = []; this.append(...kids); }
  /** What can be read, without what is hidden. */
  get text() { return this.hidden ? '' : [this.textContent, ...this.kids.map(k => k.text ?? k)].filter(Boolean).join(' '); }
  remove() {} matches() { return false; }
}

/** A cart after the finish. tick(ms) lets time pass, look after look. */
function yard(t) {
  let now = 1000;
  const real = performance.now;
  performance.now = () => now;
  t.after(() => { performance.now = real; });
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const parts = [], keys = new Set(['race.next', 'race.shut']), glyph = { 'race.next': 'Y', 'race.shut': 'N' };
  const h = (tag, props, ...kids) => new El(props, kids), app = {
    ui: { h, icon: () => 'x', root: new El(null, []), anyOpen: () => false, banner: put => put({ layer: { append: el => parts.push(el) }, end() {}, hold() {} }), hud({ mount }) { const el = new El(null, []); mount(el); parts.push(el); return { remove() { parts.splice(parts.indexOf(el), 1); } }; } },
    input: { device: 'keys', locked: true, wins: id => keys.has(id), glyph: id => glyph[id] }, player: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, store: { get: () => ({ id: 'ann' }) }, bus: { on() {} },
  };
  const road = { id: 'change', title: 'Small Change', gates: [{ x: 0, z: 0 }] }, stays = [];
  const race = { app, run: null, drive: { active: true, cart: { gas: 0 }, leave() {} }, track: () => road, raceOf: () => null, startOf: () => null };
  return {
    app, race, road, keys, stays, parts, read: () => parts.map(el => el.text).join(' '),
    result: createResult(race, { follow() {}, stay: from => stays.push(from) }), line: createLine(race, { reads: () => false }),
    tick(ms) { for (let i = 0; i < ms; i += 50) { now += 50; t.mock.timers.tick(50); } },
  };
}
const DONE = { race: 'r1', track: 'change', ms: 90000, place: 3, count: 4, best: true, before: 0, rank: 1, medal: '', coins: 0, lost: null, beat: [] };

test('the card shows the key that closes it, and that key puts it away and does nothing else for a moment', t => {
  const y = yard(t);
  y.result.show(DONE);
  assert.match(y.read(), /N Close/);
  assert.equal(y.result.open, true);
  y.result.shut();
  assert.equal(y.result.open, false); assert.deepEqual(y.stays, ['change'], 'the way back in stays');
  assert.equal(y.result.holds, true, 'a second press opens nothing');
  y.tick(1000);
  assert.equal(y.result.holds, false);
});

test('no button nobody can press: without its key it is only there for a free mouse', t => {
  const y = yard(t);
  y.keys.delete('race.shut');
  y.result.show(DONE);
  assert.doesNotMatch(y.read(), /Close|x/);
  y.app.input.locked = false;
  y.tick(200);
  assert.match(y.read(), /\bx\b/);
});

test('driving on closes the card: a new press at once, a foot that was still down a little later, the brake never', t => {
  const { result, race, tick } = yard(t), { cart } = race.drive;
  cart.gas = 1;
  result.show(DONE);
  tick(3000);
  assert.ok(result.open, 'whoever comes over the line with the pedal down can still read it');
  cart.gas = 0; tick(300); cart.gas = -1; tick(300);
  assert.ok(result.open, 'braking is not driving on');
  cart.gas = 1; tick(300);
  assert.ok(!result.open);
  result.show(DONE);
  tick(10000);
  assert.ok(result.open);
  tick(1500);
  assert.ok(!result.open, 'nobody drives behind it for long');
});

test('"Again" stays for as long as somebody sits in the cart, however far away, and on foot only near the start', t => {
  const { line, road, app, race, read, tick } = yard(t);
  let again = 0;
  line.offer('Small Change again', road, () => again++);
  tick(300); line.go();
  assert.equal(again, 0, 'a press that was meant for the card, which has just gone by itself, starts nothing');
  app.player.x = 600; app.player.vx = 20;
  tick(60000);
  assert.match(read(), /Y Small Change again/); assert.ok(line.open);
  line.go();
  assert.equal(again, 1);
  line.offer('Small Change again', road, () => again++);
  race.drive.active = false;
  tick(400);
  assert.ok(!line.open); assert.equal(read(), '');
});
