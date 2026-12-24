// What has to come along or come back: the light of a machine that is moved, the place a moved band sounds from, and the record somebody had on before the lanes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBusker } from '../client/make/busker.js';
import { createMachines } from '../client/make/machines.js';
import { create as createLanes } from '../client/lanes.js';
import { MSG, PROP } from '../shared/ids.js';

/** Takes every call and every property, and does nothing. */
const any = () => { const it = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? () => [][Symbol.iterator]() : it), apply: () => it, construct: () => it, set: () => true }); return it; };
const over = given => { const rest = any(); return new Proxy(given, { get: (o, key) => (key in o ? o[key] : rest) }); };

/** An app without a screen. It remembers lights and what plays, by the rules of client/kernel/audio-music.js. */
function stage(t) {
  const bus = {}, models = {}, lights = new Map(), panels = {}, values = { me: { id: 'me' }, world: { id: 'w_1' }, state: {} }, base = { id: 'music:build' };
  let asked = null;
  for (const [name, value] of Object.entries({ window: { addEventListener() {}, removeEventListener() {} }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, matchMedia: () => ({ matches: false }) })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (old) Object.defineProperty(globalThis, name, old); else delete globalThis[name]; });
  }
  const now = {}, music = {
    play(id) { asked = id ? { id } : null; }, stop() { asked = { id: '' }; },
    now: () => Object.assign(now, { id: (asked ?? base).id, world: base.id, own: !!asked }),
  };
  const app = over({
    engine: over({ onUpdate() {} }), store: { get: key => values[key] }, props: over({ model: (id, def) => { models[id] = def; }, get: id => ({ id }) }), physics: { ray: () => null },
    voxels: over({ emitter(id, at) { if (at) lights.set(id, at); else lights.delete(id); } }), net: { now: () => 1e9, on() {}, request: id => Promise.resolve(id === MSG.open ? { side: 0, song: 'first-coin', players: [{ id: 'me', level: 'easy' }], mine: {}, top: [] } : {}) },
    bus: { on(evt, fn) { (bus[evt] ??= []).push(fn); return () => { bus[evt].splice(bus[evt].indexOf(fn), 1); }; }, emit(evt, e) { for (const fn of [...bus[evt] ?? []]) fn(e); } }, audio: over({ ready: true, volume: () => 1, music }), input: over({ actions: () => [], device: 'keys' }),
    ui: over({ panel(def) {
      let off = null;
      const it = { get isOpen() { return !!off; }, open() { off = def.mount(any()); }, close() { const f = off; off = null; f?.(); } };
      return (panels[def.id] = it);
    } }),
  });
  return { app, club: over({ app, calm: () => true, flashes: () => true }), models, lights, panels, music, base, bus: app.bus };
}
const player = over({ color: () => '#ff7a3d', also: () => () => {} });
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 2);

test('a machine that is moved takes its light along', t => {
  const s = stage(t), prop = { id: 'p_1', type: PROP.sequencer, x: 60, y: 8, z: 72, yaw: 0, scale: 1, data: { on: true, channel: 'ember' } }, id = `club:seq:${prop.id}`;
  createMachines(s.club, player);
  s.bus.emit('prop:update', { prop: Object.assign(prop, { x: 50 }), patch: { x: 50 } });
  assert.ok(near(s.lights.get(id), [50, 9, 73]), `${s.lights.get(id)}`);
  s.bus.emit('prop:update', { prop: Object.assign(prop, { x: 30 }), patch: { x: 30, y: 8, z: 72, yaw: 0, scale: 1, data: prop.data } });
  assert.ok(near(s.lights.get(id), [30, 9, 73]), 'also when its data comes along, as after a broken line');
  prop.data.on = false;
  s.bus.emit('prop:update', { prop, patch: { x: 50 } });
  assert.equal(s.lights.has(id), false, 'a machine that stands still has none');
});

test('a band that is moved sounds and shines where it stands', t => {
  const s = stage(t), prop = { id: 'p_1', type: PROP.busker, x: 10, y: 8, z: 10, yaw: 0, scale: 1, data: { tune: 0 } }, id = `club:busker:${prop.id}`, heard = [];
  createBusker(s.club, player);
  const view = s.models[PROP.busker].build(any(), prop.data, prop);
  assert.ok(near(s.lights.get(id), [10, 9, 11]));
  s.bus.emit('prop:update', { prop: Object.assign(prop, { x: 40 }), patch: { x: 40 } });
  assert.ok(near(s.lights.get(id), [40, 9, 11]), 'the light');
  s.app.audio.play = (sound, o) => heard.push(o.at);
  s.models[PROP.busker].data(over({ userData: {}, add() {} }), prop);
  assert.ok(near(heard[0], [40, 9, 10]), 'the sound');
  assert.ok(view);
});

test('the record somebody has chosen for themselves comes back after the lanes and after the Timing page', async t => {
  const s = stage(t), table = { id: 'p_1', x: 0, y: 0, z: 0, yaw: 0, scale: 1 }, plays = () => s.music.now().id;
  createLanes(s.club).start();
  const sit = async () => { s.models[PROP.lanes].use(table); await new Promise(setImmediate); assert.equal(plays(), 'club:song-first-coin'); };
  const timing = s.panels['club.timing'];

  s.music.play('music:race');
  timing.open(); assert.equal(plays(), '', 'the ticks need silence'); timing.close();
  assert.equal(plays(), 'music:race', 'after the page');
  await sit(); s.bus.emit('respawn', {});
  assert.equal(plays(), 'music:race', 'after the lanes');
  await sit(); timing.open(); timing.close();
  assert.equal(plays(), 'club:song-first-coin', 'still at the table');
  timing.open(); s.bus.emit('respawn', {});
  assert.equal(plays(), 'music:race', 'up from the table with the page open');
  assert.equal(timing.isOpen, false);

  s.music.play('');
  await sit(); s.bus.emit('respawn', {});
  assert.deepEqual([plays(), s.music.now().own], ['music:build', false], 'whoever chose nothing hears the music of the world');

  s.music.play('music:race');
  await sit(); s.bus.emit('world:leave', {});
  assert.deepEqual([plays(), s.music.now().own], ['music:build', false], 'a record does not go along into another world');
  s.music.play('music:race');
  timing.open(); s.bus.emit('world:leave', {}); timing.close();
  assert.equal(s.music.now().own, false, 'nor from the page');
});
