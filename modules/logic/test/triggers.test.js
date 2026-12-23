// Triggers and answers, used by clients that press, step and leave like people do; at the end one browser that arrives late.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import blocks from '../../../shared/blocks.js';
import { SHAPE, cellBoxes, cellNum, cellShape } from '../../../shared/cells.js';
import { Registries } from '../../../shared/registry.js';
import { sleep } from '../../../tools/testkit.mjs';
import core from '../../core/shared/index.js';
import logic from '../shared/index.js';
import { createPlan } from '../shared/kit.js';
import hold from '../shared/kits/hold.js';
import { stage, stagePlay } from './stage.js';

const Y = 8, PACE = 8;                   // floor of the studio, metres per second
const FAR = [100, Y, 100];               // where nobody disturbs a trigger

async function withStage(fn, opts) { const st = await stage(opts); try { await fn(st); } finally { await st.stop(); } }
async function guest(st, name, at = FAR) {
  const c = await st.s.client({ name });
  await c.enter(st.world.slug);
  await st.walk(c, ...at);
  return c;
}
/** Runs a client along points on the floor, 20 reports a second. */
async function run(c, ...points) {
  for (const [x, z] of points) {
    const from = { ...c.you }, dx = x - from.x, dz = z - from.z, far = Math.hypot(dx, dz), steps = Math.max(1, Math.ceil(far / PACE / 0.05));
    for (let i = 1; i <= steps; i++) { await sleep(50); c.move(from.x + dx * i / steps, Y, from.z + dz * i / steps, { vx: dx / far * PACE, vz: dz / far * PACE }); }
  }
}
/** Everything a trigger says from now on, as "port value name". Levels are only noted when they change. */
function listen(st, prop) {
  const node = st.engine.node(prop), out = node.out.bind(node), heard = [], levels = new Map();
  node.out = (port, value = 1, player = null) => {
    if (typeof value === 'boolean') { if (levels.get(port) !== value) heard.push(`${port} ${value} ${player?.name ?? '-'}`); levels.set(port, value); } else heard.push(`${port} ${value} ${player?.name ?? '-'}`);
    return out(port, value, player);
  };
  return { heard, take: () => heard.splice(0) };
}
const press = (c, prop) => c.request('prop.use', { id: prop.id });
const team = (st, c, side) => { st.room.players.get(c.me.id).data.logicGame = side ? { cabinet: 'none', team: side } : null; };

test('buttons: who pressed, the rest, too far away, and who may', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', [51, Y, 51]);
  await st.walk(ann, 50, Y, 51);
  for (const type of ['logic:button', 'logic:button-wall']) {
    const b = st.put(type, 50, Y, 50, { data: { rest: 0.5 } }), { take } = listen(st, b);
    await press(bob, b);
    assert.deepEqual(take(), ['pressed 1 Bob'], type);
    for (let i = 0; i < 5; i++) await press(ann, b);
    assert.deepEqual(take(), [], 'the cap is still down');
    assert.equal(st.shown(b).n, 1);
    await sleep(560);
    await press(ann, b);
    assert.deepEqual(take(), ['pressed 1 Ann']);

    // a long rest is explained, and a wright who shortens it does not have to wait it out
    st.room.props.update(b.id, { data: { rest: 60 } });
    await sleep(560);
    await press(bob, b);
    await assert.rejects(press(ann, b), /Not yet\. \d+ seconds/);
    st.room.props.update(b.id, { data: { rest: 0.2, color: '#38d6c4' } });
    await sleep(260);
    take();
    await press(ann, b);
    assert.deepEqual(take(), ['pressed 1 Ann'], 'colour and rest changed in use');

    await st.walk(bob, 60, Y, 60);
    await sleep(260);
    for (let i = 0; i < 4; i++) await assert.rejects(press(bob, b), /too far/i);
    assert.deepEqual(take(), []);
    await st.walk(bob, 51, Y, 51);

    st.room.props.update(b.id, { data: { who: 'builders' } });
    await assert.rejects(press(bob, b), /Only builders/);
    st.room.props.update(b.id, { data: { who: 'team-b' } });
    team(st, bob, 'a');
    await assert.rejects(press(bob, b), /Teal/);
    team(st, bob, 'b');
    await press(bob, b);
    assert.deepEqual(take(), ['pressed 1 Bob']);
    team(st, bob, null);
    st.room.props.update(b.id, { data: { who: 'players' } });
    await assert.rejects(press(bob, b), /Join at the cabinet/);
    st.room.props.remove(b.id);
  }
}));

test('a lever stays where it was left, also over a restart, and its lamp with it', async () => {
  const data = path.resolve('.tmp', 'W06.3', `data-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  let st = await stage({ data });
  try {
    const lever = st.put('logic:lever', 50, Y, 50), lamp = st.put('logic:lamp', 52, Y, 50), screen = st.put('logic:screen', 54, Y, 50), { take } = listen(st, lever);
    st.wire(lever, 'on', lamp, 'light');
    await st.walk(st.ann, 50, Y, 51);
    assert.equal(st.shown(lamp).on, false);
    await press(st.ann, lever);
    assert.deepEqual(take(), ['on true Ann']);
    await st.until(() => st.shown(lamp).on === true, 1000, 'the lamp');
    st.room.props.update(lever.id, { scale: 1.5 });
    assert.equal(st.shown(lever).on, true, 'its size changes, its position does not');
    for (let i = 0; i < 3; i++) st.kernel.use('logic').feed(st.room, screen.id, 'show');
    const { slug } = st.world;
    await st.stop();

    st = await stage({ data });
    const world = st.kernel.worlds.bySlug(slug), room = await st.kernel.rooms.open(world.id, { keep: true }), shown = p => room.state.get(`logic.s.${p.id}`, {});
    assert.deepEqual([shown(lever).on, shown(lamp).on], [true, true]);
    assert.equal(shown(screen).v, 3);
    st.kernel.use('logic').feed(room, screen.id, 'show');
    assert.equal(shown(screen).v, 4, 'it goes on counting where it was');
    room.props.update(lever.id, { data: { start: true } });
    await sleep(200);
    room.props.update(lever.id, { data: { start: false } });
    await st.until(() => shown(lever).on === false, 1000, 'the new setting of the wright');
    room.close();
  } finally { await st.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('a plate counts people, and lets go when somebody leaves the room on it', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob'), plate = st.put('logic:plate', 50, Y, 50, { data: { people: 2 } }), { take } = listen(st, plate);
  await st.walk(ann, 50.4, Y, 50);
  await st.until(() => st.shown(plate).n === 1, 2000, 'one person');
  assert.equal(st.shown(plate).on, false);
  assert.ok(!take().some(s => /true|stepped/.test(s)), 'one is not enough');
  await st.walk(bob, 49.6, Y, 50);
  await st.until(() => st.shown(plate).on, 2000, 'both');
  assert.deepEqual(take(), ['on true Bob', 'stepped 1 Bob']);
  await bob.enter('overglass');
  await st.until(() => !st.shown(plate).on, 3000, 'the plate to let go');
  assert.deepEqual(take(), ['on false -', 'left 1 -'], 'nobody is named who is gone');
  assert.equal(st.shown(plate).n, 1);
  st.room.props.update(plate.id, { data: { people: 1 } });
  await st.until(() => st.shown(plate).on, 1000, 'one is enough now');
  st.room.props.update(plate.id, { data: { who: 'team-a' } });
  await st.until(() => !st.shown(plate).on, 1000, 'a stranger to the team to weigh nothing');
  team(st, ann, 'a');
  await st.until(() => st.shown(plate).on, 1000, 'the team');
  await st.walk(ann, 50, Y + 2, 50);
  await st.until(() => !st.shown(plate).on, 1000, 'jumping off');
}));

test('a zone: two people, one signal each, once per person, builders only', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob'), zone = st.put('logic:zone', 50, Y, 50, { yaw: 0.6, data: { w: 4, h: 3, d: 4 } }), { take } = listen(st, zone);
  await st.walk(ann, 50, Y, 50);
  await st.until(() => st.shown(zone).n === 1, 2000);
  assert.deepEqual(take(), ['people 1 Ann', 'inside true Ann', 'entered 1 Ann']);
  await st.walk(bob, 51, Y, 50);
  await st.until(() => st.shown(zone).n === 2, 2000);
  assert.deepEqual(take(), ['people 2 Bob', 'entered 1 Bob']);
  await st.walk(ann, ...FAR);
  await st.until(() => st.shown(zone).n === 1, 2000);
  assert.deepEqual(take(), ['people 1 Ann', 'left 1 Ann'], 'somebody is still inside');
  await bob.enter('overglass');
  await st.until(() => st.shown(zone).n === 0, 3000);
  assert.deepEqual(take(), ['people 0 -', 'inside false -', 'left 1 -']);

  st.room.props.update(zone.id, { data: { once: true } });
  for (let i = 0; i < 2; i++) {
    await st.walk(ann, 50, Y, 50);
    await st.until(() => st.shown(zone).n === 1, 2000);
    await st.walk(ann, ...FAR);
    await st.until(() => st.shown(zone).n === 0, 2000);
  }
  assert.equal(take().filter(s => s === 'entered 1 Ann').length, 1);
  st.room.props.update(zone.id, { data: { once: false, who: 'builders' } });
  await bob.enter(st.world.slug);
  await st.walk(bob, 50, Y, 50);
  await st.walk(ann, 50, Y, 51);
  await st.until(() => st.shown(zone).n === 1, 2000);
  await st.tick(3);
  assert.deepEqual(take().filter(s => s.startsWith('entered')), ['entered 1 Ann'], 'a visitor is nobody to it');
}));

test('a beam breaks at the body, also for a runner, and not for a jump, a switch or a teleport', () => withStage(async st => {
  const { ann } = st, beam = st.put('logic:beam', 48, Y, 50, { data: { length: 5 } }), lever = st.put('logic:lever', 40, Y, 40, { data: { start: true } }), { take } = listen(st, beam);
  await st.walk(ann, 51, Y, 50);
  await st.until(() => st.shown(beam).on, 2000, 'the beam to break');
  assert.ok(Math.abs(st.shown(beam).at - 3) < 0.05, `${st.shown(beam).at} m`);
  assert.deepEqual(take(), ['broken true Ann', 'cut 1 Ann']);
  await st.walk(ann, 51, Y, 53);
  await st.until(() => !st.shown(beam).on, 2000);
  assert.equal(st.shown(beam).at, undefined);
  assert.deepEqual(take(), ['broken false Ann']);
  await run(ann, [51, 47], [51, 53]);
  await st.tick(3);
  assert.equal(take().filter(s => s === 'cut 1 Ann').length, 2, 'there and back');
  await run(ann, [55, 53], [55, 47]);
  await st.walk(ann, 51, Y, 53);
  await st.walk(ann, 51, Y, 46);
  await st.walk(ann, 51, Y + 1.2, 50);
  await st.tick(3);
  assert.deepEqual(take(), [], 'past the post, teleported, and above the light');
  st.wire(lever, 'on', beam, 'run');
  await st.tick(3);
  assert.notEqual(st.shown(beam).off, true);
  st.engine.out(lever, 'on', false);
  await st.until(() => st.shown(beam).off, 2000, 'the switch');
  await st.walk(ann, 51, Y, 50);
  await st.tick(3);
  assert.deepEqual(take(), []);
  const far = `logic.beam:${beam.id}`;
  assert.equal(st.room.colliders.solids.get(far).boxes.length, 1, 'the second post is as solid as the first');
  st.room.props.remove(beam.id);
  await st.tick(2);
  assert.ok(!st.room.colliders.solids.has(far), 'and goes with it');
}));

test('the arrival bell greets the newcomer by name, and counts', () => withStage(async st => {
  const bell = st.put('logic:arrival', 50, Y, 50), say = st.put('logic:announcer', 52, Y, 50, { data: { text: 'Hello {name}', to: 'one' } }), screen = st.put('logic:screen', 54, Y, 50), { take } = listen(st, bell);
  st.wire(bell, 'arrived', say, 'say'); st.wire(bell, 'people', screen, 'show');
  await st.tick(4);
  assert.deepEqual(take(), [], 'whoever was here before the bell does not arrive');
  const bob = await st.s.client({ name: 'Bob' });
  await bob.enter(st.world.slug);
  assert.equal((await bob.next('logic.say', () => true, 5000)).text, 'Hello Bob');
  assert.equal(st.shown(screen).v, 2);
  assert.deepEqual(take(), ['people 2 Bob', 'arrived 1 Bob']);
  await bob.enter('overglass');
  await st.until(() => st.shown(screen).v === 1, 3000);
  assert.ok(take().includes('left 1 -'));
}));

test('lamp, chime, cannon, screen and announcer do what the wires say', () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob'), { feed } = st.kernel.use('logic'), at = [50, 52, 54, 56, 58];
  const [lamp, chime, cannon, screen, say] = ['lamp', 'chime', 'confetti', 'screen', 'announcer'].map((t, i) => st.put(`logic:${t}`, at[i], Y, 50));
  const button = st.put('logic:button', 100, Y, 101, { data: { rest: 0.2 } });
  for (const p of [chime, cannon]) {
    const input = p === chime ? 'play' : 'fire';
    for (let i = 0; i < 10; i++) feed(st.room, p.id, input);
    assert.equal(st.shown(p).n, 1, 'ten at once are one');
    await sleep(300);
    feed(st.room, p.id, input);
    assert.equal(st.shown(p).n, 2);
  }
  st.room.props.update(lamp.id, { data: { start: true, color: '#38d6c4' } });
  await st.until(() => st.shown(lamp).on, 1000, 'the setting, which decides without a wire');

  // a wire with pulses counts, a number is shown as it is, clear begins again
  st.wire(button, 'pressed', screen, 'show');
  for (let i = 0; i < 3; i++) st.engine.out(button, 'pressed');
  await st.until(() => st.shown(screen).v === 3, 1000, 'three pulses');
  feed(st.room, screen.id, 'clear');
  assert.equal(st.shown(screen).v, 0);
  st.engine.out(button, 'pressed');
  await st.until(() => st.shown(screen).v === 1, 1000, 'counting from zero');

  const zone = st.put('logic:zone', 90, Y, 20);
  st.graph.unlink({ from: button.id, out: 'pressed', to: screen.id, in: 'show' });
  st.wire(zone, 'people', screen, 'show');
  for (const [value, seen] of [[12.345, 12.35], [-7, -7], [1e12, 999999999]]) { st.engine.out(zone, 'people', value); await st.until(() => st.shown(screen).v === seen, 1000, `${value} as ${seen}`); }

  // words: for one, for all, and never as anything but text
  st.room.props.update(say.id, { data: { text: '<b>{name}</b> was here', to: 'one' } });
  st.wire(button, 'pressed', say, 'say');
  await press(bob, button);
  assert.equal((await bob.next('logic.say')).text, '<b>Bob</b> was here');
  await assert.rejects(ann.next('logic.say', () => true, 400), undefined, 'Ann was not meant');
  st.room.props.update(say.id, { data: { text: 'Go!', to: 'all' } });
  await sleep(1050);
  await press(bob, button);
  assert.deepEqual((await Promise.all([ann.next('logic.say'), bob.next('logic.say')])).map(d => d.text), ['Go!', 'Go!']);
}));

test('the announcer lets the words be cleaned', () => withStage(async st => {
  const say = st.put('logic:announcer', 50, Y, 50, { data: { text: 'a rude thing', to: 'all' } }), { feed } = st.kernel.use('logic'), accounts = st.kernel.use('accounts'), { clean } = accounts, asked = [];
  accounts.clean = text => { asked.push(text); return { ok: true, text: 'a kind thing' }; };
  try {
    feed(st.room, say.id, 'say');
    assert.equal((await st.ann.next('logic.say')).text, 'a kind thing');
    assert.deepEqual(asked, ['a rude thing']);
    accounts.clean = () => ({ ok: false, reason: 'Not here.' });
    await sleep(1050);
    feed(st.room, say.id, 'say', 1, st.room.players.get(st.ann.me.id));
    assert.match((await st.ann.next('notice', d => /announcer/.test(d.text))).text, /keeps quiet\. Not here\./);
    assert.equal(st.ann.got('logic.say').length, 0, 'refused words go to nobody');
    assert.equal(st.shown(say).n, 1);
  } finally { accounts.clean = clean; }
}, { only: ['core', 'logic', 'accounts'] }));

// ── Hold the Lamp ───────────────────────────────────────────────────────────
const reg = new Registries();
blocks(reg); core(reg); logic(reg);

test('Hold the Lamp is the same for both teams', () => {
  const plan = createPlan(hold, reg), [w, h, d] = plan.size, grid = new Map(), key = (x, y, z) => x + w * (z + d * y);
  for (let i = 0; i < plan.cells.length; i += 4) if (plan.cells[i + 3]) grid.set(key(plan.cells[i], plan.cells[i + 1], plan.cells[i + 2]), plan.cells[i + 3]);
  const hard = new Map(reg.blocks.all().map(b => [b.num, b.solid !== false]));
  const form = (x, y, z) => { const c = grid.get(key(x, y, z)); return !c || !hard.get(cellNum(c)) ? 'air' : cellShape(c); };
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w / 2; x++) assert.equal(form(x, y, z), form(w - 1 - x, y, z), `${x}, ${y}, ${z} has no twin`);
  // whatever has a body stands on both sides; only the cabinet by the door is alone
  const bodies = plan.props.filter(p => reg.props.get(p.type).colliders !== 'none' && p.x !== w / 2 && p.type !== 'logic:game');
  for (const p of bodies) assert.ok(bodies.some(q => q.type === p.type && Math.abs(q.x - (w - p.x)) < 1e-6 && q.y === p.y && q.z === p.z), `${p.type} at ${p.x}, ${p.z} has no twin`);

  const span = (x, y, z) => { const c = grid.get(key(x, y, z)); if (!c || !hard.get(cellNum(c))) return null; if ([SHAPE.PANEL, SHAPE.POST].includes(cellShape(c))) return [0, 1]; const b = cellBoxes(c); return [Math.min(...b.map(v => v[1])), Math.max(...b.map(v => v[4]))]; };
  const free = (x, z, y0, y1) => { for (let y = Math.floor(y0 + 1e-6); y < y1; y++) { const s = span(x, y, z); if (s && y + s[0] < y1 && y + s[1] > y0 + 1e-6) return false; } return true; };
  const floors = (x, z) => { const out = []; for (let y = 0; y < h; y++) { const s = span(x, y, z); if (s && free(x, z, y + s[1], y + s[1] + 1.8)) out.push(y + s[1]); } return out; };
  /** Steps from a cell to every other cell, for somebody who walks and climbs one metre at most. */
  function steps(from) {
    const seen = new Map([[from.join(), 0]]), queue = [from];
    for (const [x, y, z] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= d) continue;
      for (const ny of floors(nx, nz)) {
        const id = [nx, ny, nz].join();
        if (seen.has(id) || ny - y > 1.02 || !free(x, z, y, Math.max(y, ny) + 1.8) || !free(nx, nz, ny, Math.max(y, ny) + 1.8)) continue;
        seen.set(id, seen.get([x, y, z].join()) + 1);
        queue.push([nx, ny, nz]);
      }
    }
    return seen;
  }
  const lamp = plan.props.find(p => p.type === 'logic:hold'), pads = plan.props.filter(p => p.type === 'logic:team-pad'), ways = [];
  for (const p of pads) {
    const x = Math.floor(p.x < w / 2 ? p.x : p.x - 1e-6), seen = steps([x, p.y, Math.floor(p.z)]);
    ways.push([seen.get([p.x < w / 2 ? 14 : 17, lamp.y, 14].join()), seen.get([p.x < w / 2 ? 15 : 16, 1, 30].join())]);
  }
  assert.equal(pads.length, 2);
  assert.ok(ways[0].every(n => n > 5), `the lamp and the door can be reached: ${ways}`);
  assert.deepEqual(ways[0], ways[1]);
  assert.equal(Math.hypot(pads[0].x - lamp.x, pads[0].z - lamp.z), Math.hypot(pads[1].x - lamp.x, pads[1].z - lamp.z));
});

test('Hold the Lamp, played: the wall counts who stands in the light', { timeout: 60000 }, () => withStage(async st => {
  const { ann } = st, bob = await guest(st, 'Bob', [60, Y, 100]);
  await st.walk(ann, 64, Y, 62);
  await ann.request('logic.kit', { kit: 'hold', at: [64, Y - 1, 58], rot: 0 });
  const find = (type, test = () => true) => st.room.props.all().find(p => p.type === type && test(p));
  await st.until(() => find('logic:hold') && st.graph.wires.size >= 10, 4000, 'the kit');
  const cab = find('logic:game'), lamp = find('logic:hold');
  for (const c of [ann, bob]) { await st.walk(c, cab.x, cab.y, cab.z + 1.6); await c.request('logic.join', { id: cab.id }); }
  const side = c => st.room.players.get(c.me.id).data.logicGame?.team, screen = title => find('logic:screen', p => p.data.title === title);
  assert.notEqual(side(ann), side(bob));
  const mine = side(ann) === 'a' ? 'EMBER' : 'TEAL', other = side(ann) === 'a' ? 'TEAL' : 'EMBER';
  await st.walk(ann, lamp.x + 1, lamp.y, lamp.z);
  await st.until(() => st.shown(screen(mine)).v >= 2, 20000, 'the lobby to end and two points on the wall');
  assert.equal(st.shown(screen(other)).v || 0, 0);
  assert.equal(st.room.props.all().filter(p => p.type === 'logic:lamp' && st.shown(p).on).length, 2, 'the lamps of one side');
}));

// ── in the browser ──────────────────────────────────────────────────────────
test('who comes late sees how it stands and hears nothing; models stay small; a lamp lights the room', { timeout: 180000 }, () => stagePlay({ quality: 1 }, async ({ st, app, wait }) => {
  const put = (type, x, data) => st.put(`logic:${type}`, x, Y, 50, { data }), P = {
    button: put('button', 52, { label: 'GO' }), wall: put('button-wall', 54), lever: put('lever', 56), plate: put('plate', 58), zone: put('zone', 62, { show: true }), beam: put('beam', 66, { length: 4 }), bell: put('arrival', 72),
    lamp: put('lamp', 74), chime: put('chime', 76), say: put('announcer', 78, { text: '<i>late</i>', to: 'all' }), screen: put('screen', 82, { title: 'SCORE' }), cannon: put('confetti', 86),
  };
  const bob = await st.s.client({ name: 'Bob' }), { feed } = st.kernel.use('logic'), spot = [74, Y + 0.5, 51.5];
  await bob.enter(st.world.slug);
  st.room.players.get(bob.me.id).teleport(58, Y, 50);
  await bob.next('you.warp');
  bob.move(58, Y, 50);
  await wait(1200);
  const cost = await app((a, ids) => ids.map(id => { let tris = 0, calls = 0; a.props.view(id).traverse(o => { if (!o.isMesh) return; calls++; const g = o.geometry; tris += (g.index ?? g.attributes.position).count / 3; }); return [a.props.get(id).type, calls, Math.round(tris)]; }), Object.values(P).map(p => p.id));
  for (const [type, calls, tris] of cost) assert.ok(calls <= 3 && tris <= 1500, `${type}: ${calls} calls, ${tris} triangles`);
  const light = () => app((a, p) => a.voxels.light(...p)[0], spot), dark = await light();

  st.wire(P.lever, 'on', P.lamp, 'light');
  st.engine.node(P.lever).behaviour.use(st.engine.node(P.lever), st.room.players.get(bob.me.id));
  feed(st.room, P.chime.id, 'play'); feed(st.room, P.cannon.id, 'fire'); feed(st.room, P.say.id, 'say');
  for (let i = 0; i < 7; i++) feed(st.room, P.screen.id, 'show');
  await st.until(() => st.shown(P.lamp).on && st.shown(P.plate).on, 3000, 'lamp and plate');
  await wait(900);
  assert.equal(await app(() => document.querySelector('.logic-say p')?.textContent), '<i>late</i>');
  assert.equal(await app(() => document.querySelector('.logic-say i')), null, 'words are never markup');
  assert.ok(await light() > dark + 0.1, 'the lamp lights what stands around it');

  // out and in again: Bob keeps the room open meanwhile
  await app(a => { const { play } = a.audio; window.heard = []; a.audio.play = (id, ...more) => { window.heard.push(id); return play.call(a.audio, id, ...more); }; return a.travel.to('overglass'); });
  await wait(1500);
  await app((a, slug) => { window.heard.length = 0; return a.travel.to(slug); }, st.world.slug);
  await wait(1500);
  const sees = await app((a, ids) => Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, a.store.get('state')[`logic.s.${id}`] ?? null])), Object.fromEntries(Object.entries(P).map(([k, p]) => [k, p.id])));
  assert.deepEqual([sees.lever.on, sees.lamp.on, sees.plate.on, sees.screen.v], [true, true, true, 7]);
  await wait(1200);                                               // the bell gives a newcomer a moment before it rings
  assert.deepEqual(await app(() => window.heard.filter(id => id.startsWith('logic:'))), ['logic:arrival'], 'only the bell rings, once, for her own arrival: the rest is no news');
  assert.equal(await app(() => document.querySelectorAll('.logic-say').length), 0);
  assert.ok(await light() > dark + 0.1, 'the lamp burns for a latecomer too');
  st.room.props.remove(P.lamp.id);
  await wait(700);
  assert.ok(Math.abs(await light() - dark) < 0.05, 'and its light goes with it');
}));
