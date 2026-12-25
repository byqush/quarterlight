// The end of the Hunt: refused with three, exactly one world with four, whatever happens in between; and one coin that the plaque follows. Owner: W13.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CITY, MSG, PROP } from '../shared/ids.js';
import { COIN, GIFT, HOLDER, THING, TRACE } from '../shared/defs/traces.js';
import { LAST } from '../server/traces/book.js';
import { server } from '../../../tools/testkit.mjs';

const ONLY = ['core', 'hub', 'hunt', 'accounts'];
const answers = (k, id) => k.worlds.list({ owner: id }).filter(w => w.template === 'hunt:answer');

/** Somebody in the city with these quarters, standing before the plaque. */
async function guest(s, name, quarters) {
  const c = await s.client({ name }), k = s.kernel, { id } = k.users.byName(name);
  await c.enter(CITY);
  quarters.forEach((q, i) => {
    if (q === 'fourth') k.use('hunt').gift(id, { id: 'baker', name: 'The baker' }, 'Eat something.');
    else k.db.run('INSERT INTO hunt_quarters (user_id, quarter, at, place) VALUES (?, ?, ?, 1)', id, q, 1000 + i);
  });
  const player = k.rooms.playerOf(id), [plaque] = player.room.props.all(PROP.plaque);
  const stand = () => player.teleport(plaque.x + 2, plaque.y, plaque.z);
  stand();
  return { c, id, player, plaque, room: player.room, stand, look: () => c.request('prop.use', { id: plaque.id }), answer: (n = 'A lighthouse', line = 'For whoever comes late.') => c.request(MSG.finale, { name: n, line }) };
}
const FOUR = ['nerve', 'memory', 'craft', 'fourth'];

test('three quarters are refused, and nothing rises', async () => {
  const s = await server({ only: ONLY });
  try {
    const ann = await guest(s, 'Ann', FOUR.slice(0, 3));
    assert.equal((await ann.look()).kind, 'panel');
    await assert.rejects(ann.answer(), /four/);
    assert.equal(ann.room.props.all(THING.last).length, 0);
    assert.equal(answers(s.kernel, ann.id).length, 0);
    assert.equal(ann.room.state.get(HOLDER) ?? null, null, 'the coin still lies on the glass');
  } finally { await s.stop(); }
});

test('four quarters, two clicks: one public world, one coin, and the second person is told the truth', async () => {
  const s = await server({ only: ONLY }), k = s.kernel;
  try {
    const ann = await guest(s, 'Ann', FOUR), bob = await guest(s, 'Bob', FOUR), ended = [];
    k.bus.on('hunt:finale', e => ended.push(e.userId));
    await assert.rejects(ann.answer(), /gone down/, 'nobody answers from the other end of the city');
    const up = await ann.look();
    assert.equal(up.kind, 'cabinet');
    assert.equal((await ann.look()).prop, up.prop, 'it does not rise twice');
    const wait = await bob.look();
    assert.deepEqual([wait.kind, wait.name], ['wait', 'Ann']);
    await assert.rejects(ann.answer('fucking lighthouse'), /name/);
    await assert.rejects(ann.answer('   a  '), /2 characters|at least two letters/);
    assert.equal(answers(k, ann.id).length, 0);

    const [one, two] = await Promise.all([ann.answer(), ann.answer('Something else')]);
    assert.deepEqual(one, two);
    assert.deepEqual([one.name, one.place, one.first, one.holds], ['A lighthouse', 1, true, true]);
    const [world, ...more] = answers(k, ann.id);
    assert.equal(more.length, 0);
    assert.deepEqual([world.visibility, world.blurb, [...world.tags]], ['public', 'Ida Arkwright and Ann. For whoever comes late.', ['answer']]);
    assert.deepEqual(await ann.answer('A third time'), one);
    assert.equal(ann.room.props.get(up.prop).data.name, 'A lighthouse', 'everybody can read it');
    assert.equal(k.inventory.count(ann.id, COIN), 1);
    assert.equal(ann.room.state.get(HOLDER).name, 'Ann');

    // She is taken there, hears once what came out of it, and he gets next.
    await bob.c.next(TRACE.turn, null, 12000);
    const told = await ann.c.next(TRACE.done, null, 12000);
    assert.deepEqual([told.here, told.name, told.tape], [true, 'A lighthouse', LAST.text], 'she has the last word');
    assert.equal((await ann.c.request(MSG.page, {})).finale.tape.text, LAST.text, 'and it can be played again');
    assert.equal(k.rooms.playerOf(ann.id).room.world.id, world.id);
    assert.deepEqual(k.rooms.playerOf(ann.id).room.state.get(GIFT), { from: 'The baker', line: 'Eat something.' }, 'whoever gave the fourth quarter stands in it, too');

    bob.stand();
    for (let i = 0; i < 60 && (await bob.look()).kind !== 'cabinet'; i++) await new Promise(r => setTimeout(r, 200));
    const later = await bob.answer('A lighthouse', '');
    assert.deepEqual([later.place, later.first], [2, false]);
    assert.equal(k.inventory.count(bob.id, COIN), 0);
    assert.notEqual(answers(k, bob.id)[0].slug, world.slug, 'two answers may have the same name');
    assert.deepEqual(ended, [ann.id, bob.id]);

    // The coin changes hands, its new holder changes their name.
    k.inventory.move(k.inventory.list(ann.id).find(i => i.item === COIN).id, bob.id);
    assert.equal(bob.room.state.get(HOLDER).name, 'Bob');
    k.inventory.remove(bob.id, COIN);
    assert.deepEqual(bob.room.state.get(HOLDER).id, null);
  } finally { await s.stop(); }
});

test('stepping back keeps nothing standing, walking away neither', async () => {
  const s = await server({ only: ONLY });
  try {
    const ann = await guest(s, 'Ann', FOUR);
    await ann.look();
    await ann.c.request(TRACE.leave, {});
    await assert.rejects(ann.answer(), /gone down/);
    await new Promise(r => setTimeout(r, 2200));
    assert.equal(ann.room.props.all(THING.last).length, 0);
    ann.stand();
    await ann.look();
    ann.player.teleport(ann.plaque.x + 30, ann.plaque.y, ann.plaque.z);
    await new Promise(r => setTimeout(r, 3400));
    assert.equal(ann.room.props.all(THING.last).length, 0);
  } finally { await s.stop(); }
});

test('the lights go out between the world and the end: it goes on, and there is still one world and one coin', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'hunt-finale-'));
  let s = await server({ only: ONLY, data }), id = null;
  try {
    const ann = await guest(s, 'Ann', FOUR);
    id = ann.id;
    await ann.look();
    // The world is saved, and the process ends in the very next line.
    const real = s.kernel.db.tx;
    s.kernel.bus.on('world:create', () => { s.kernel.db.tx = () => { throw new Error('the lights go out'); }; });
    await assert.rejects(ann.answer());
    s.kernel.db.tx = real;
    assert.equal(answers(s.kernel, id).length, 1);
    assert.equal(s.kernel.db.get('SELECT COUNT(*) AS n FROM hunt_finale').n, 0);
    await s.stop();

    s = await server({ only: ONLY, data });
    const k = s.kernel, back = await s.client({ name: 'Ann', cookie: ann.c.cookie });
    await back.enter(CITY);
    assert.equal(k.users.byName('Ann').id, id);
    const told = await back.next(TRACE.done, null, 8000);
    assert.deepEqual([told.here, told.name, told.place, told.first], [false, 'A lighthouse', 1, true]);
    assert.equal(answers(k, id).length, 1);
    assert.equal(k.inventory.count(id, COIN), 1);
    const again = k.rooms.playerOf(id), [plaque] = again.room.props.all(PROP.plaque);
    again.teleport(plaque.x + 2, plaque.y, plaque.z);
    assert.equal((await back.request('prop.use', { id: plaque.id })).kind, 'done');
    assert.equal(k.db.get('SELECT line FROM hunt_finale').line, 'For whoever comes late.');
    // Her last tape is not lost with the way there: it waits in that world, and plays once.
    assert.equal(told.tape, '');
    await back.enter(told.world);
    const there = await back.next(TRACE.done, null, 8000);
    assert.deepEqual([there.here, there.tape], [true, LAST.text]);
    assert.equal(k.use('hunt').quarters(id).length, 4);
    await back.enter(CITY); back.clear(); await back.enter(told.world);
    assert.equal((await back.next(TRACE.done, null, 8000)).tape, LAST.text, 'whoever was torn away in the middle hears it again');
    await back.request(TRACE.told, {});
    await back.enter(CITY); back.clear(); await back.enter(told.world);
    await assert.rejects(back.next(TRACE.done, null, 3200), undefined, 'and whoever has heard it does not');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('a crash before the coin was in the bag is made good at the next start', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'hunt-coin-'));
  let s = await server({ only: ONLY, data });
  try {
    const ann = await guest(s, 'Ann', FOUR), { db } = s.kernel;
    await ann.look(); await ann.answer();
    // As if everything after the end had never been written.
    db.run("DELETE FROM kv WHERE module = 'hunt' AND scope = 'global' AND key IN ('coin', 'holder')");
    db.run('DELETE FROM item_keys WHERE item = ?', COIN); db.run('DELETE FROM stacks WHERE item = ?', COIN);
    await s.stop();
    s = await server({ only: ONLY, data });
    assert.equal(s.kernel.inventory.count(ann.id, COIN), 1);
    await s.stop();
    s = await server({ only: ONLY, data });
    assert.equal(s.kernel.inventory.count(ann.id, COIN), 1, 'and never a second one');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('whoever holds the coin leaves for good: it goes to the next one, or back on the glass, and there is never a second one', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'hunt-back-'));
  let s = await server({ only: ONLY, data });
  try {
    const k = s.kernel, coins = () => k.db.get('SELECT COUNT(*) AS n FROM stacks WHERE item = ?', COIN).n, gone = p => p.c.http('POST', '/api/account/delete', { name: k.users.get(p.id).name });
    const ann = await guest(s, 'Ann', FOUR), bob = await guest(s, 'Bob', FOUR), cleo = await guest(s, 'Cleo', FOUR);
    await ann.look();
    assert.equal((await ann.answer()).first, true);
    k.db.run("INSERT INTO hunt_finale VALUES (?, 2, NULL, '', ?)", bob.id, k.now());
    k.db.run("UPDATE kv SET value = '2' WHERE module = 'hunt' AND scope = 'global' AND key = 'place.finale'");       // as if Bob had answered, without waiting for the cabinet
    await gone(ann);
    assert.deepEqual([coins(), k.inventory.count(bob.id, COIN), bob.room.state.get(HOLDER).name], [1, 1, 'Bob']);
    assert.match((await bob.c.next('notice', d => /coin/.test(d.text), 8000)).text, /yours now/);
    await gone(bob);
    assert.deepEqual([coins(), cleo.room.state.get(HOLDER).id], [0, null], 'on the glass again');
    cleo.stand();
    for (let i = 0; i < 80 && (await cleo.look()).kind !== 'cabinet'; i++) await new Promise(r => setTimeout(r, 200));
    const done = await cleo.answer();
    assert.deepEqual([done.place, done.first, coins(), cleo.room.state.get(HOLDER).name], [3, true, 1, 'Cleo'], 'the third one, and the coin is hers');

    // An account that took the coin along before it knew the way back.
    k.db.run('DELETE FROM stacks WHERE item = ?', COIN);
    for (let i = 0; i < 2; i++) {
      await s.stop();
      s = await server({ only: ONLY, data });
      assert.equal(s.kernel.inventory.count(cleo.id, COIN), 1);
    }
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('nobody inherits the place of somebody who has left, and "the first ever" is said once', async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    const k = s.kernel, hunt = k.use('hunt'), firsts = [], who = {};
    k.bus.on('hunt:quarter', e => { if (e.first) firsts.push(e.userId); });
    for (const name of ['Ann', 'Bob', 'Cat', 'Dan']) who[name] = await s.client({ name });
    const gift = name => hunt.gift(who[name].me.id, { id: 'baker', name: 'The baker' }), place = name => k.db.get("SELECT place FROM hunt_quarters WHERE user_id = ? AND quarter = 'fourth'", who[name].me.id).place;
    const gone = name => who[name].http('POST', '/api/account/delete', { name });
    gift('Ann'); gift('Bob'); await gone('Ann'); gift('Cat');
    assert.deepEqual([place('Bob'), place('Cat')], [2, 3]);
    k.db.run("DELETE FROM kv WHERE module = 'hunt' AND key LIKE 'place.%'");            // a server whose rows are older than the counter
    await gone('Bob'); await gone('Cat'); gift('Dan');
    assert.equal(place('Dan'), 4);
    assert.deepEqual(firsts, [who.Ann.me.id]);
  } finally { await s.stop(); }
});

test('what is found and what is paid for it are saved together, or neither', async () => {
  const s = await server({ only: ['core', 'economy', 'hunt'] });
  try {
    const k = s.kernel, hunt = k.use('hunt'), { id } = (await s.client({ name: 'Ann' })).me, { grant } = k.wallet, heard = [], baker = { id: 'baker', name: 'The baker' };
    for (const e of ['hunt:clue', 'hunt:quarter']) k.bus.on(e, () => heard.push(e));
    const before = k.wallet.balance(id);
    k.wallet.grant = () => { throw Object.assign(new Error('the disk is full'), { errcode: 13 }); };
    assert.throws(() => hunt.clue(id, 'first'), /full/);
    assert.throws(() => hunt.gift(id, baker), /full/);
    k.wallet.grant = grant;
    assert.deepEqual([k.db.get('SELECT COUNT(*) AS n FROM hunt_traces').n, hunt.quarters(id), heard], [0, [], []]);
    assert.deepEqual([hunt.clue(id, 'first'), hunt.gift(id, baker)], [true, true], 'and it can be found again');
    assert.equal(k.wallet.balance(id), before + 40);
  } finally { await s.stop(); }
});
