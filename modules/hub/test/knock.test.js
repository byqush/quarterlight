// The front doors that do not open: each of them answers, a door under the name of a game says where that game is, and nobody is led to a door that is none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import { GAMES as PLAYED } from '../../arcade/shared/games/index.js';
import coreShared from '../../core/shared/index.js';
import hubShared from '../shared/index.js';
import worlds from '../server/worlds.js';
import { GAMES as MARQUEES } from '../server/city/cabinets.js';
import { WAYS } from '../shared/defs/post.js';
import { FIRST, GAMES, LINES, SHOP_LINES, answer, nameOver } from '../shared/knock.js';
import { createKnock } from '../client/life/knock.js';

const reg = new Registries();
blocks(reg); coreShared(reg); hubShared(reg); worlds(reg);
const SEED = [...'overglass'].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);      // as server/kernel/worlds.js does it: this is the city people see
const def = reg.templates.get('hub:overglass'), w = new WorldBuilder({ reg, size: def.size, seed: SEED, name: 'Overglass' });
def.generate(w);
const all = type => w.props.filter(p => p.type === type).map((p, i) => ({ yaw: 0, data: {}, ...p, id: `${type}${i}` })), doors = all('hub:door').filter(d => !d.data.open), signs = all('hub:sign');

test('every closed door has an answer, and none says the same twice in a row', () => {
  assert.ok(doors.length > 25, `${doors.length} closed doors`);
  const heard = new Set();
  let last = null;
  for (const door of doors) for (let times = 0; times < 4; times++) {
    const name = nameOver(door, signs), text = answer(door, name, times, last);
    assert.ok(text);
    if (!name.game) assert.notEqual(text, last, `twice at ${door.x}, ${door.z}`);
    heard.add(text); last = text;
  }
  assert.ok(LINES.every(l => heard.has(l)) && SHOP_LINES.every(l => heard.has(l)), 'every line is said somewhere');
  assert.equal(answer(doors[0], {}, 0, null), FIRST, 'the first knock tells which doors do open');
});

test('behind a card nobody lives: every shut shop answers as a shop, also one without a name', () => {
  const cards = doors.filter(d => d.data.card), nameless = cards.filter(d => !nameOver(d, signs).shop);
  assert.ok(nameless.length >= 5, `${nameless.length} shops without a name`);
  for (const door of cards) for (let times = 0; times < 4; times++) assert.ok(SHOP_LINES.includes(answer(door, nameOver(door, signs), times, 'x')), `${door.x}, ${door.z}`);
  for (const door of doors.filter(d => !d.data.card && !nameOver(d, signs).game)) assert.ok(LINES.includes(answer(door, nameOver(door, signs), 0, 'x')), `a home at ${door.x}, ${door.z}`);
});

test('under the name of a game a door says where that game is', () => {
  assert.deepEqual(MARQUEES.map(g => g[0]), GAMES, 'the marquees of the cabinet houses');
  for (const game of GAMES) assert.ok(PLAYED.some(p => p.title === game), `${game} is no game of the hall`);
  const under = doors.map(d => nameOver(d, signs).game).filter(Boolean);
  assert.ok(under.includes('HOP THE GAP') && new Set(under).size >= 4, under.join(', '));
  for (const game of GAMES) assert.match(answer(doors[0], { game }, 0, null), new RegExp(`^${game} .*The Tuppenny`));
});

test('the Repair Shop has no false door, and the way to it ends where one can walk in', () => {
  const inside = w.marks['repair-door'][0], front = w.marks['repair-front'][0];
  assert.equal(WAYS.find(way => way.id === 'shop').mark, 'repair-front');
  assert.equal(doors.filter(d => Math.hypot(d.x - inside.x, d.z - inside.z) < 14).length, 0, 'a door on its wall that nobody can open');
  for (let k = 0; k <= 20; k++) {
    const x = front.x + (inside.x - front.x) * k / 20, z = front.z + (inside.z - front.z) * k / 20;
    for (const y of [40, 41]) assert.equal(w.get(Math.floor(x), y, Math.floor(z)), 0, `a wall at ${x.toFixed(1)}, ${y}, ${z.toFixed(1)}`);
  }
});

test('a knock asks for the key last of all, and only of somebody who looks at a closed door from the street', () => {
  let target = null, enter = null;
  const said = [], led = [], player = { x: 0, y: 40, z: 0, yaw: 0, mode: 'walk', eye: () => [player.x, 41.6, player.z], look: () => look };
  let look = [0, 0, -1];
  const things = { 'hub:door': [{ id: 'a', x: 0, y: 40, z: -1.5, yaw: 0, data: {} }, { id: 'b', x: 0.4, y: 40, z: -1, yaw: 0, data: { open: true } }], 'hub:sign': [] };
  const app = { player, props: { all: type => things[type] }, bus: { on: () => () => {} }, audio: { play() {} }, ui: { toast: text => said.push(text) }, interact: { add(t) { target = t; return () => { target = null; }; } } };
  let way = null;
  createKnock({ app, whileInCity(fn) { enter = fn; }, ledTo: () => way, lead: (way, text) => led.push([way.id, text]) });
  const leave = enter();
  assert.ok(target.priority < 0);
  assert.equal(target.at()[2].toFixed(1), '-1.4', 'the closed door, not the open one');
  assert.equal(target.enabled(), true);
  look = [0, 0, 1]; player.yaw = Math.PI; assert.equal(target.enabled(), false, 'with one\'s back to it');
  player.z = 1; player.yaw = 0; look = [0, 0, -1]; target.at(); assert.equal(target.enabled(), true, 'two steps away');
  look = [1, 0, -0.5]; assert.equal(target.enabled(), false, 'two steps away, looking past it');
  look = [0, 0, 1]; player.z = -3; target.at(); assert.equal(target.enabled(), false, 'from inside the house');
  player.x = 0.5; player.z = -1.2; player.yaw = 0; look = [0.98, 0.18, -0.05]; target.at(); assert.equal(target.enabled(), true, 'run up against the door: the crosshair rests on the wall far to the right');
  player.yaw = -Math.PI / 2; assert.equal(target.enabled(), false, 'on the step, looking down the street');
  player.x = 0; player.z = 0; player.yaw = 0; look = [0, 0, -1]; target.at(); target.run(); target.run();
  assert.equal(said.length, 2); assert.notEqual(said[0], said[1]);
  things['hub:sign'].push({ x: 0, y: 64, z: 0, yaw: 0, data: { text: 'HOP THE GAP' } });
  target.run();
  assert.equal(led[0][0], 'tuppenny');
  way = 'stairs'; target.run();
  assert.equal(led.length, 1, 'a knock does not take away the mark somebody follows'); assert.match(said.at(-1), /The Tuppenny.*fingerpost/);
  leave();
  // two doors side by side: the one that is looked at answers, though the other is a little nearer
  things['hub:door'] = [{ id: 'a', x: -1.8, y: 40, z: -1.5, yaw: 0, data: {} }, { id: 'c', x: 2.2, y: 40, z: -1.5, yaw: 0, data: {} }];
  const go = enter();
  look = [0.84, 0, -0.54];
  assert.equal(target.at()[0], 2.2); assert.equal(target.enabled(), true);
  go();
  assert.equal(target, null);
});
