// The Repair Shop and Memory: who may lift the shutter, what the switch answers, who earns the quarter, and that nobody is told the answer. Owner: W13.3.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { server, sleep } from '../../../tools/testkit.mjs';
import { CORNER, FLOOR, MEMORY, ROOMS, X0, inBox } from '../shared/defs/memory.js';
import { MSG, SLUG } from '../shared/ids.js';
import { SOLUTION, THINGS } from '../server/memory/answers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ONLY = { only: ['core', 'hunt'] };
const middle = ({ box: [x0, z0, x1, z1] }) => [(x0 + x1) / 2, 8, (z0 + z1) / 2];
const id = (s, name) => s.kernel.users.byName(name).id;
const player = (s, name) => s.kernel.rooms.playerOf(id(s, name));
const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) { const v = fn(); if (v) return v; } throw new Error(`waited in vain for ${fn}`); };

/** Puts somebody into the middle of the rooms, as if they had walked there. */
async function visit(s, name, client, rooms = ROOMS) {
  for (const r of rooms) { client.clear(); player(s, name).teleport(...middle(r), 0); await client.next(MEMORY.seen, d => d.rooms.includes(r.id)); }
}
async function use(s, name, client, type, index = 0) {
  const p = player(s, name), prop = p.room.props.all(type)[index];
  p.teleport(prop.x, 8, prop.z, 0);
  return client.request('prop.use', { id: prop.id });
}
async function lift(s, name, client) {
  await use(s, name, client, 'hunt:shutter');
  await until(() => player(s, name)?.room.instance.startsWith('evening'));
}
/** Presses E on a thing until it stands on this choice. */
async function set(s, name, client, key, want) {
  const t = THINGS[key];
  if (t.each) { await use(s, name, client, t.type, want); return; }
  for (let at = t.start; at !== want; at = (at + 1) % t.choices.length) await use(s, name, client, t.type);
}
async function pull(s, name, client) {
  return use(s, name, client, 'hunt:switch');
}

test('the shutter knows who has been in all four rooms', async () => {
  const s = await server(ONLY);
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter(SLUG.shop);
    await assert.rejects(use(s, 'Ann', ann, 'hunt:shutter'), /do not know her yet.*none of her four rooms/);
    await visit(s, 'Ann', ann, ROOMS.slice(0, 2));
    await assert.rejects(use(s, 'Ann', ann, 'hunt:shutter'), err => /two of her four rooms/.test(err.message) && ROOMS.slice(2).every(r => err.message.includes(r.name)) && !err.message.includes(ROOMS[0].name));
    // behind the shutter of the common copy there is nothing, and nobody stays there
    player(s, 'Ann').teleport(...middle(CORNER), 0);
    await until(() => !inBox(CORNER.box, player(s, 'Ann').x, player(s, 'Ann').z));
    assert.equal(player(s, 'Ann').room.instance, 'main');
    assert.equal(player(s, 'Ann').room.props.all().filter(p => p.type.startsWith('hunt:evening')).length, 0);
    // the sea gives back whoever does not find a ladder
    player(s, 'Ann').teleport(X0 + 30, FLOOR - 4, 75, 0);
    assert.match((await ann.next(MEMORY.told, null, 8000)).text, /back on the planks/);
    assert.deepEqual([player(s, 'Ann').y, player(s, 'Ann').z], [FLOOR, 64.5]);
    await visit(s, 'Ann', ann, ROOMS.slice(2));
    await lift(s, 'Ann', ann);
    assert.equal(player(s, 'Ann').room.props.all('hunt:shutter').length, 0);
    assert.ok(inBox(CORNER.box, player(s, 'Ann').x, player(s, 'Ann').z));
  } finally { await s.stop(); }
});

test('a wrong try is kind, the third names one thing, tries need time, and what is right earns the quarter for everybody who knows her', async () => {
  const s = await server(ONLY);
  try {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), cleo = await s.client({ name: 'Cleo' }), api = s.kernel.use('hunt');
    for (const c of [ann, bob, cleo]) await c.enter(SLUG.shop);
    await visit(s, 'Ann', ann); await visit(s, 'Bob', bob); await visit(s, 'Cleo', cleo, ROOMS.slice(0, 1));
    for (const [name, x] of [['Ann', 0], ['Bob', 1], ['Cleo', -1]]) player(s, name).teleport(CORNER.shutter[0] + x, 8, CORNER.shutter[1] + 2, 0);
    for (const c of [bob, cleo]) c.clear();
    await lift(s, 'Ann', ann);
    for (const c of [bob, cleo]) await c.request(MSG.along, { id: (await c.next(MSG.come)).id });
    const room = await until(() => player(s, 'Ann').room.players.size === 3 && player(s, 'Ann').room);

    // three wrong tries
    const heard = [];
    for (let i = 0; i < 3; i++) {
      ann.clear();
      await pull(s, 'Ann', ann);
      heard.push(await ann.next(MEMORY.wrong));
      if (!i) await assert.rejects(pull(s, 'Bob', bob), /still settling/);
      await sleep(4050);
    }
    assert.deepEqual(heard.map(w => !!w.more), [false, false, true]);
    assert.ok(Object.values(THINGS).some(t => t.bother === heard[2].more));
    for (const w of heard) assert.deepEqual(Object.keys(w).sort(), ['line', 'more']);
    assert.deepEqual(api.quarters(id(s, 'Ann')), []);

    // two hands on one thing
    await use(s, 'Bob', bob, THINGS.clock.type);
    await assert.rejects(use(s, 'Ann', ann, THINGS.clock.type), /Bob has a hand on it/);
    await sleep(650);
    for (let at = (THINGS.clock.start + 1) % THINGS.clock.choices.length; at !== SOLUTION.clock; at = (at + 1) % THINGS.clock.choices.length) await use(s, 'Bob', bob, THINGS.clock.type);
    for (const key of ['cups', 'chair', 'lamp', 'coin']) await set(s, 'Ann', ann, key, SOLUTION[key]);
    assert.equal(room.props.all('hunt:tag').length, 0);
    ann.clear(); cleo.clear();
    await pull(s, 'Ann', ann);
    await ann.next(MEMORY.right);
    await assert.rejects(use(s, 'Bob', bob, THINGS.cups.type), /how she had it/);

    // Bob leaves while the lamps are still coming on: it is his all the same
    await bob.enter(SLUG.shop, { instance: 'main' });
    assert.deepEqual(api.quarters(id(s, 'Bob')), ['memory']);
    assert.deepEqual(api.quarters(id(s, 'Ann')), [], 'first the lamps, then the quarter');
    await until(() => api.quarters(id(s, 'Ann')).includes('memory'), 12000);
    assert.equal(room.props.all('hunt:left-quarter').length, 1);
    // Cleo helped, but does not know her yet. When she does, it is hers
    assert.match((await cleo.next(MEMORY.told, null, 12000)).text, /Your own quarter waits/);
    assert.deepEqual(api.quarters(id(s, 'Cleo')), []);
    await visit(s, 'Cleo', cleo, ROOMS.slice(1));
    player(s, 'Cleo').teleport(...middle(CORNER), 0);
    await until(() => api.quarters(id(s, 'Cleo')).includes('memory'));
  } finally { await s.stop(); }
});

test('a stopped server costs nobody their work', async () => {
  const data = path.join(HERE, '..', '..', '..', '.tmp', 'W13.3', `data-${process.pid}`);
  let s = await server({ ...ONLY, data });
  try {
    const ann = await s.client({ name: 'Ann', password: 'correct horse' });
    await ann.enter(SLUG.shop); await visit(s, 'Ann', ann); await lift(s, 'Ann', ann);
    await set(s, 'Ann', ann, 'cups', 1);
    await s.stop();
    s = await server({ ...ONLY, data });
    const again = await s.client({ name: 'Ann', password: 'correct horse' });
    await again.enter(SLUG.shop);
    player(s, 'Ann').teleport(...middle(CORNER), 0);                 // where the browser puts her down again: behind the shutter of the common copy
    const room = await until(() => player(s, 'Ann')?.room.instance.startsWith('evening') && player(s, 'Ann').room);
    assert.deepEqual(room.props.all(THINGS.cups.type)[0].data.n, THINGS.cups.choices[1].data.n);
    assert.equal(room.props.all('hunt:tag').length, Object.keys(THINGS).length - 1);
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('the answer stands in one file, and nothing that is served or sent names it', async () => {
  const root = path.join(HERE, '..'), files = [];
  (function walk(dir) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) if (f.isDirectory()) walk(path.join(dir, f.name)); else files.push(path.join(dir, f.name)); })(root);
  const holds = files.filter(f => /\bSOLUTION\s*=/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(root, f).replaceAll('\\', '/'));
  assert.deepEqual(holds.filter(f => !/^server\/(?!memory)/.test(f)), ['server/memory/answers.js']);       // other trials keep their own
  const hour = THINGS.clock.choices[SOLUTION.clock].data.time;
  for (const f of files.filter(f => /[\\/](client|shared)[\\/]/.test(f))) assert.ok(!fs.readFileSync(f, 'utf8').includes(hour), `${f} names the hour`);

  const s = await server(ONLY);
  try {
    assert.ok((await fetch(`${s.url}/modules/hunt/server/memory/answers.js`)).status >= 400);
    const ann = await s.client({ name: 'Ann' });
    await ann.enter(SLUG.shop); await visit(s, 'Ann', ann); await lift(s, 'Ann', ann);
    const { room } = player(s, 'Ann');
    assert.deepEqual(Object.keys(room.state.all()).filter(k => k.startsWith('hunt')), []);
    for (const p of room.props.all()) assert.ok(!/\b(right|correct|answer|solution|choice)/i.test(JSON.stringify(p.data)), p.type);
    const page = JSON.stringify(await ann.request(MSG.page, {}));
    for (const word of [hour, 'cups?', 'chair', 'glass', 'clock']) assert.doesNotMatch(page, new RegExp(`\\b${word}\\b`, 'i'));
  } finally { await s.stop(); }
});

test('every fact can be seen in at least three of her rooms, and nothing there says otherwise', async () => {
  const s = await server(ONLY);
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter(SLUG.shop);
    const all = player(s, 'Ann').room.props.all(), right = key => THINGS[key].choices[SOLUTION[key]].data, count = { clock: 0, cups: 0, chair: 0, lamp: 0, coin: 0 };
    for (const r of ROOMS) {
      const here = type => all.filter(p => p.type === `hunt:${type}` && inBox(r.box, p.x, p.z)), say = `${r.id}: `;
      for (const p of here('clock')) { assert.equal(p.data.time, right('clock').time, say + 'clock'); count.clock++; }
      for (const p of here('cups')) { assert.equal(p.data.n, right('cups').n, say + 'cups'); count.cups++; }
      // the chair looks at the door of its room: the doorway is wide, so a little to the side is still at it
      for (const p of here('seat')) { const to = Math.atan2(r.door[0] - p.x, r.door[1] - p.z), off = Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)); assert.ok(Math.abs(off) < 0.35, `${say}chair is ${off.toFixed(2)} off`); count.chair++; }
      const burning = here('lamp').filter(p => p.data.on);
      if (here('lamp').length) { assert.equal(here('lamp').length, 3, say + 'lamps'); assert.deepEqual(burning.map(p => p.data.kind), [THINGS.lamp.each[SOLUTION.lamp].kind], say + 'lamp'); count.lamp++; }
      count.coin += here('cabinet').filter(p => p.data.coin).length;
    }
    for (const [key, n] of Object.entries(count)) assert.ok(n >= 3 && n <= 4, `${key} is seen in ${n} rooms`);
  } finally { await s.stop(); }
});
