// Every way a race ends that nobody in it has chosen: what the driver hears about it, and what the others read. Given up, offline and a server that goes away: control.test.js. Owner: L14.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MSG, PROP, STATE } from '../shared/ids.js';
import { network, openEnds, snapPiece } from '../shared/defs/kit.js';
import { server, sleep } from '../../../tools/testkit.mjs';

// ── a stand-in for the page ───────────────────────────────────────────────
class El {
  constructor(kids = []) { this.kids = []; this.style = {}; this.classList = { add() {}, remove() {}, toggle() {} }; this.append(...kids); }
  append(...kids) { this.kids.push(...kids.flat().filter(k => k instanceof El || typeof k === 'string')); }
  replaceChildren(...kids) { this.kids = []; this.append(...kids); }
  get text() { return this.kids.map(k => k.text ?? k).filter(Boolean).join(' | '); }
  remove() {} matches() { return false; }
}
globalThis.document = { fonts: { load: async () => {} }, head: { append() {} }, createElement: () => ({}) };
const { create } = await import('../client/control.js');

/** client/control.js with just enough around it to hear what it says. run(d) is what the server sent; answers everything that was said, in words. */
function page(me, states = {}) {
  const said = [], on = new Map(), none = () => {}, h = (tag, props, ...kids) => new El(kids);
  const bus = { on: (name, fn) => on.set(name, [...on.get(name) ?? [], fn]), emit: (name, d) => { for (const fn of on.get(name) ?? []) fn(d); } };
  const ui = { h, icon: none, root: new El(), anyOpen: () => false, panel: () => ({}), closeAll: none, hud: () => ({ remove: none, show: none }), toast: text => said.push(text), banner: put => put({ layer: { append: el => said.push(el.text) }, end: none, hold: none }) };
  const app = { ui, bus, store: { get: () => me }, tryUse: () => null, input: { device: 'keys', glyph: () => 'E', wins: () => false, action: none }, audio: { play: none }, interact: { add: () => none }, fx: { burst: none }, log: console,
    player: { mode: 'seat', x: 0, y: 0, z: 0, vx: 0, vz: 0 }, props: { all: () => [], define: none, model: none }, ents: { all: () => [] }, engine: { THREE, onUpdate: () => none }, net: { on: none, request: async () => ({}) }, url: x => x };
  const race = { app, run: null, now: () => Date.now(), races: () => [], raceOf: id => states[id], track: id => ({ id, title: 'Round' }), startOf: () => null, ask: none, calm: () => true, garage: {}, drive: {}, inChutes: () => false };
  create(race);
  return { said, run(d) { race.run = d.race ? d : null; bus.emit('race:run', { run: race.run, why: d.why ?? '', track: d.track ?? '' }); if (!d.race) bus.emit('world:leave', {}); return said; } };
}

test('the page: a road somebody changed is no giving up, and time that ran out while one was offline is told as that', t => {
  const every = globalThis.setInterval;
  globalThis.setInterval = (...a) => every(...a).unref();                                // a page looks round for as long as it is open, and this one is never closed
  t.after(() => { globalThis.setInterval = every; });
  const run = { race: 'r1', track: 't', startAt: Date.now() - 5000, splits: [] }, racers = [{ id: 'ann', name: 'Ann', ms: 0, out: '' }], began = () => { const p = page({ id: 'ann' }, { r1: { id: 'r1', phase: 'run', goAt: run.startAt, racers } }); p.run(run); return p; };
  assert.deepEqual(began().run({ race: null, why: 'road', track: 't' }), [], 'the sentence of the server is enough');
  assert.match(began().run({ race: null, why: 'quit', track: 't' }).join(), /You are out of this race.*GIVEN UP/s);
  assert.match(began().run({ race: null, why: 'time', track: 't' }).join(), /TIME IS UP \| A race ends after 8 minutes/);
  assert.match(page({ id: 'ann' }).run({ race: null, why: 'time', track: 't' }).join(), /TIME IS UP \| It ran out while you were offline/);
});

test('in a world of builders: every end says what really happened, and a new role ends nothing', { timeout: 90000 }, async () => {
  const s = await server({ only: ['core', 'race'] }), { kernel: k } = s, { straight, bend, start } = PROP;
  try {
    const world = await k.worlds.create({ name: 'Ring', template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone', fly: true } });
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), pieces = [], laid = [];
    for (const c of [ann, bob]) { await c.enter(world.slug); c.move(c.you.x, c.you.y, c.you.z); }
    for (const type of [straight, bend, straight, bend, straight, bend, straight, bend]) {
      const p = { id: `t${pieces.length}`, type, scale: 1, x: 44, y: 8, z: 72, yaw: 0, data: {} };
      if (pieces.length) { const net = network(pieces), e = openEnds(net).filter(o => o.prop === pieces.at(-1)).at(-1), to = snapPiece(type, { x: e.x, y: e.y, z: e.z, yaw: 0 }, net, { flip: 0, magnet: 3 }); Object.assign(p, { x: to.x, y: to.y, z: to.z, yaw: to.yaw }); }
      pieces.push(p);
    }
    const put = async ({ type, x, y, z, yaw, data }) => (await bob.request('prop.place', { type, x, y, z, yaw, ...(data && { data }) })).prop;
    for (const p of pieces) laid.push(await put(p));
    const arch = await put({ type: start, x: pieces[0].x, y: 8.3, z: pieces[0].z, yaw: 0, data: { laps: 1, name: 'Round' } }), track = `w-${arch.id}`;
    const room = () => k.rooms.ofUser(bob.me.id), body = c => room().players.get(c.me.id), races = () => room().data.raceControl, stateOf = race => room().state.get(STATE.race(race));
    const stand = async (c, dx) => { const at = [arch.x + dx, 8.6, arch.z + 3 + dx]; body(c).teleport(...at, 0); await sleep(80); c.move(...at); await sleep(80); };
    const out = d => d.race === null, words = c => c.got('notice').map(d => d.text), ROAD = 'Somebody changed the road, so this race is over.';
    /** Ann and Bob in one race, on the way unless grid is set. */
    const both = async (grid = false) => {
      await ann.request(MSG.quit); await bob.request(MSG.quit);
      await stand(ann, 0); await stand(bob, 1);
      const { race } = await ann.request(MSG.open, { track });
      await bob.request(MSG.join, { race });
      if (!grid) { for (const c of [ann, bob]) await c.request(MSG.ready); await sleep(stateOf(race).goAt - k.now() + 300); assert.equal(stateOf(race).phase, 'run'); }
      ann.clear(); bob.clear();
      return race;
    };
    const outs = race => Object.fromEntries(stateOf(race).racers.map(r => [r.name, r.out]));
    const hole = async () => { await bob.request('prop.remove', { ids: [laid[5].id] }); await sleep(200); }, mend = async () => { laid[5] = await put(laid[5]); await sleep(150); };

    // Somebody takes a piece out of the road, on the grid and on the way.
    for (const grid of [true, false]) {
      const race = await both(grid);
      await hole();
      assert.deepEqual(await ann.next(MSG.run, out), { race: null, why: 'road', track });
      assert.deepEqual(words(ann), [ROAD]);
      if (!grid) assert.deepEqual(outs(race), { Ann: 'road', Bob: 'road' });
      assert.equal(races().busy(ann.me.id), false);
      await mend();
    }

    // The same, and time that runs out, while the line is broken: it is said when the line is back.
    let race = await both();
    await ann.drop(); await hole(); await ann.reconnect();
    assert.equal((await ann.next(MSG.run, out)).why, 'road');
    await sleep(100);
    assert.deepEqual(words(ann), [ROAD]);
    await mend();
    race = await both();
    await ann.drop(); races().racerOf(body(ann)).race.endsAt = k.now(); await sleep(200); await ann.reconnect();
    assert.equal((await ann.next(MSG.run, out)).why, 'time');

    // Somebody who is still on their way to the grid is not put onto a road that is not there any more, and hears of no new race on it when the others have started already.
    for (const started of [false, true]) {
      await ann.request(MSG.quit); await bob.request(MSG.quit); await stand(ann, 0); await stand(bob, 1);
      ({ race } = await bob.request(MSG.open, { track }));
      const g = races().racerOf(body(bob)).race;
      await ann.enter('overglass');
      const { send } = k.rooms, way = Promise.withResolvers();
      k.rooms.send = async (...a) => { await way.promise; return send(...a); };
      try {
        const came = ann.request(MSG.join, { race });
        await sleep(100);
        if (started) { g.openUntil = g.goAt = k.now(); await sleep(150); }
        assert.equal(g.phase, started ? 'run' : 'open');
        ann.clear();
        await hole();
        way.resolve();
        await came;
      } finally { k.rooms.send = send; }
      await sleep(100); ann.move(ann.you.x, ann.you.y, ann.you.z); await sleep(200);
      assert.deepEqual(words(ann), [ROAD]); assert.equal(ann.got(MSG.run).length, 0); assert.equal(ann.got(MSG.seat).length, 0); assert.equal(races().busy(ann.me.id), false);
      await mend();
    }

    // A new builder keeps the picture. Whoever is none any more gets the world anew, with the cart and the race.
    race = await both();
    const cart = races().racerOf(body(ann)).cart;
    ann.clear();
    k.worlds.setRole(world.id, ann.me.id, 'editor');
    await ann.next('world.role');
    assert.equal(ann.got('world.enter').length + ann.got(MSG.seat).length, 0);
    k.worlds.setRole(world.id, ann.me.id, 'visitor');
    await ann.next('world.enter');
    assert.equal((await ann.next(MSG.seat, d => d.id)).id, cart.id); assert.equal((await ann.next(MSG.run)).race, race);
    assert.ok(races().busy(ann.me.id)); assert.equal(words(ann).length, 0);

    // The world is put back to a saved state: another room, the same people, and no race in it.
    const saved = k.worlds.snapshot(world.id, 'before');
    await both();
    await k.worlds.restore(world.id, saved);
    await sleep(200);
    for (const c of [ann, bob]) assert.deepEqual(words(c), ['This world was put back as it was before, so your race is over.']);
    assert.equal(room().ents.all('race:cart').length, 0);

    // Sent away is not given up, for those who go on.
    race = await both();
    k.worlds.setRole(world.id, ann.me.id, 'banned');
    await sleep(200);
    assert.deepEqual(outs(race), { Ann: 'left', Bob: '' });
  } finally { await s.stop(); }
});
