// The lamps of the shelf at the end of a wire, what a blinking one costs, and a click that never stays without an answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { sleep } from '../../../tools/testkit.mjs';
import { Registries } from '../../../shared/registry.js';
import { LIMIT } from '../../build/shared/ids.js';
import { REACH } from '../client/placer.js';
import { createSteady } from '../client/triggers/steady.js';
import { pairs, portless } from '../client/wiring/words.js';
import { stage, stagePlay } from './stage.js';

const Y = 8;

test('every lamp anybody finds on the shelf has a switch, whichever module it belongs to and whichever comes first', async () => {
  const modules = new URL('../../', import.meta.url), ids = readdirSync(modules).filter(id => existsSync(new URL(`${id}/shared/index.js`, modules)));
  const LATE = ['club', 'worlds'];                                 // these come after us, core before
  for (const order of [ids.toSorted((a, b) => LATE.includes(a) - LATE.includes(b)), ids.toSorted((a, b) => LATE.includes(b) - LATE.includes(a))]) {
    const reg = new Registries();
    for (const id of order) (await import(new URL(`${id}/shared/index.js`, modules))).default?.(reg);
    const lamps = reg.props.all().filter(d => ['Lamps', 'Lights'].includes(d.category) && !d.hidden), button = reg.kind('gadgets').get('logic:button');
    assert.ok(lamps.length >= 8, `${lamps.length} lamps`);
    for (const { id, title } of lamps) {
      const g = reg.kind('gadgets').get(id);
      assert.equal(g?.title, title, `${id} is a gadget`);
      assert.deepEqual(pairs(button, g).map(p => p.i), ['light'], `a button and ${id}`);
    }
  }
});

test('a button switches a street lamp: at once after both were put down, tried by hand, copied with its button, and lit again without the wire', async () => {
  const st = await stage({ only: ['core', 'club', 'logic'] });
  try {
    const { ann } = st, button = st.put('logic:button', 60, Y, 60), lamp = st.put('core:lamp-street', 64, Y, 56), wire = { from: button.id, out: 'pressed', to: lamp.id, in: 'light' };
    const off = p => st.shown(p).off === true;
    await ann.request('logic.wire', wire);                         // no waiting for the engine to find a thing of another module
    await st.until(() => off(lamp), 1000, 'the lamp to wait for its button');
    st.engine.out(button, 'pressed');
    assert.equal(off(lamp), false);
    st.engine.out(button, 'pressed');
    assert.equal(off(lamp), true);

    // both once more, eight metres on: the new button switches the new lamp
    const twin = st.put('logic:button', 60, Y, 68, { data: { wires: structuredClone(button.data.wires) } }), other = st.put('core:lamp-street', 64, Y, 64);
    await st.until(() => twin.data.wires[0].to === other.id, 3000, 'the copy to find its own lamp');
    await st.until(() => off(other));
    st.engine.out(twin, 'pressed');
    assert.deepEqual([off(lamp), off(other)], [true, false]);

    await ann.request('logic.unwire', wire);
    assert.equal(off(lamp), false, 'a lamp without a wire shines');
    await ann.request('logic.try', { id: lamp.id, port: 'light' });
    assert.equal(off(lamp), true, 'trying shows something');
    await st.until(() => !off(lamp), 3000, 'the end of the trial');

    const never = st.put('club:lamp-beat', 70, Y, 70);
    await st.until(() => st.engine.node(never), 3000, 'the lamp to be found');
    assert.equal(st.room.state.get(`logic.s.${never.id}`, null), null, 'of a lamp nobody has switched nothing is sent');
    await ann.enter('overglass');
    const city = st.kernel.rooms.all().find(r => r.world.slug === 'overglass');
    await sleep(1200);
    assert.ok(city.props.all('core:lamp-street').length > 0);
    assert.equal([...city.data.logic.nodes.values()].filter(n => n.def.lamp).length, 0, 'the lamps of the city are only lamps');
  } finally { await st.stop(); }
});

test('a lamp that blinks throws its light a few times and then keeps it; somebody at a switch gets it at once', () => {
  let t = 0, job = null, on = false;
  const cast = [], steady = createSteady({ now: () => t, wait: (fn, ms) => (job = { fn, at: t + ms }), stop: j => { if (j === job) job = null; } });
  const flip = ms => { t += ms; if (job && t >= job.at) { const { fn } = job; job = null; fn(); } on = !on; steady.flip('a', on, () => cast.push(on)); };
  for (let i = 0; i < 6; i++) flip(1500);
  assert.equal(cast.length, 6, 'slowly: every time');
  cast.length = 0;
  t += 5000;
  for (let i = 0; i < 41; i++) flip(250);
  assert.ok(cast.length <= 4, `41 flips, ${cast.length} times the light of the room`);
  assert.equal(cast.at(-1), true, 'and while it blinks the room is lit');
  if (on) flip(250);
  t = job.at;
  job.fn();
  assert.equal(cast.at(-1), false, 'at rest the room is as dark as the lamp');
});

test('a click that connects nothing says why and what would', () => {
  assert.equal(portless(null), 'Nothing here takes a wire. Look at a machine or a lamp.');
  assert.equal(portless({ title: 'Bench' }), 'No wire fits the bench. Look at a machine or a lamp.');
  assert.equal(portless({ title: 'Street clock', light: {} }), 'There is no switch on the street clock. Look at a machine or a lamp.');
  assert.equal(portless({ title: 'Gravity lamp' }), 'No wire fits the gravity lamp. Look at a machine or another lamp.');
  assert.match(portless({ title: 'The great sign of Ida' }), /fits the great sign of Ida\./);
  assert.equal(REACH, LIMIT.reach, 'a machine is put down from as far away as everything else');
});

test('played in build mode: a lamp takes the wire and goes dark, a bench says that it takes none, and a Spark lands from the air without leaving the bar', { timeout: 180000 }, async () => {
  const size = [1000, 640];
  await stagePlay({ size, quality: 0, only: ['core', 'build', 'logic'] }, async ({ st, app, key, wait, at, page }) => {
    const button = st.put('logic:button', 62, Y, 57), lamp = st.put('core:lamp-street', 66, Y, 54);
    st.put('core:bench', 58, Y, 54); st.put('logic:board', 70, Y, 57);
    const click = (which = 'left') => page.mouse.click(size[0] / 2, size[1] / 2, { button: which }), said = () => app(() => window.said.splice(0)), sparks = () => st.room.props.all('logic:pickup').length;
    const aim = async p => { await app((a, t) => { const eye = a.engine.camera.position, dx = t[0] - eye.x, dy = t[1] - eye.y, dz = t[2] - eye.z; a.player.yaw = Math.atan2(-dx, -dz); a.player.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, p); await wait(400); };
    const strip = () => app(() => document.querySelector('.build-strip').innerText.replace(/\s+/g, ' ')), tool = () => app(a => [a.use('build').active, document.querySelector('.build-doing')?.hidden === false ? document.querySelector('.build-doing').innerText.trim() : '', a.store.get('mode')]);
    await page.evaluate(() => {
      window.addEventListener('mousemove', e => { if (document.pointerLockElement) e.stopImmediatePropagation(); }, true);
      window.said = [];
      new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) for (const e of n.querySelectorAll?.('.toast-text') ?? []) window.said.push(e.textContent); }).observe(document.body, { childList: true, subtree: true });
    });
    await at(64, Y, 62.5);
    await app(a => { a.camera.set('first'); a.use('build').start(); a.use('build').use('logic.wires'); });
    await wait(500);
    await click(); await wait(300);                                // the first click only takes the pointer
    await said();

    await aim([62, 8.7, 57]); await click(); await wait(200);
    await aim([58, 8.5, 54]);
    assert.doesNotMatch(await strip(), /Connect it/, 'nothing is promised over a bench');
    await click(); await wait(150);
    assert.deepEqual(await said(), ['No wire fits the bench. Look at a machine or a lamp.']);
    await aim([66, 10, 54]);
    assert.match(await strip(), /Connect it/);
    await click();
    await st.until(() => button.data.wires?.[0]?.to === lamp.id, 4000, 'the wire');
    const thrown = () => app((a, id) => { const v = a.props.view(id); let n = 0; v.traverse(o => { if (o.isMesh && o.userData.lampLit) n++; }); return n; }, lamp.id);
    await st.until(() => st.shown(lamp).off);
    await wait(900);
    assert.deepEqual(await said(), ['The street lamp listens to its wire now: dark until a signal comes.'], 'nobody thinks that it is broken');
    assert.ok(await thrown() > 0, 'dark glass');
    st.engine.out(button, 'pressed');
    await wait(500);
    assert.equal(await thrown(), 0, 'and lit again');

    // clicks with nothing in the hand, on nothing, and on something that has no ports
    await wait(400); await aim([64, 14, 40]); await click(); await wait(100);
    assert.match((await said()).join(), /A wire starts there/);
    await aim([70, 9.4, 57]); await click(); await wait(100);
    assert.match((await said()).join(), /works by itself/);

    // a Spark from the shelf of machines, eight metres above the floor
    await app(a => { a.player.setMode('fly'); a.player.teleport(64, 17, 80, 0); }); await wait(600);
    const shelf = () => app(() => { const b = document.querySelector('.build-shelf-key'); return [b.querySelector('.build-under').textContent, b.getAttribute('aria-label')]; });
    await app(a => a.use('build').use('blocks'));
    assert.equal((await shelf())[0], 'Shelf', 'the button in the bar says what it opens');
    await app(a => a.use('build').use('logic.wires'));
    assert.equal((await shelf())[0], 'Machines');
    assert.match((await shelf())[1], /^Machines and games/);
    await key('q'); await wait(700);
    await app(() => [...document.querySelectorAll('.logic-machine')].find(b => b.querySelector('strong').textContent === 'Spark').click()); await wait(500);
    await app(a => { a.player.pitch = -0.42; a.player.yaw = 0; }); await wait(400);
    assert.deepEqual(await tool(), [true, 'Spark', 'build'], 'still building, with the Spark in the hand');
    assert.equal((await shelf())[0], 'Machines', 'Q opens the same with a machine in the hand');
    await said();
    await click();
    await st.until(() => sparks() === 1, 4000, 'the Spark to stand there');
    await wait(300);                                               // until the page has heard of it and written it down
    assert.deepEqual(await said(), []);
    await page.keyboard.press('Control+z');
    await st.until(() => sparks() === 0, 4000, 'taking back');
    await click('right'); await wait(400);
    assert.deepEqual(await tool(), [true, '', 'build']);
    assert.match(await strip(), /Machines and games/, 'the tool Wires again');
    assert.equal(st.graph.watchers.size, 1);
    await key('b'); await wait(400);
    assert.deepEqual([await app(a => a.store.get('mode')), st.graph.watchers.size], ['play', 0]);
  });
});
