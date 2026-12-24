// The wiring tool: words and pairs of ports, who may touch wires, trying by hand, watching, and a yard in which every spark can be reached.
import test from 'node:test';
import assert from 'node:assert/strict';
import blocks from '../../../shared/blocks.js';
import { cellBoxes, cellNum, cellShape, SHAPE } from '../../../shared/cells.js';
import { Registries } from '../../../shared/registry.js';
import core from '../../core/shared/index.js';
import logic from '../shared/index.js';
import { createPlan } from '../shared/kit.js';
import hunt from '../shared/kits/hunt.js';
import { brief, isArea, matches, misfit, nameOf, pairs, sentence, sizeOf, slack, tryPort } from '../client/wiring/words.js';
import { stage, stagePlay } from './stage.js';

const reg = new Registries();
blocks(reg); core(reg); logic(reg);
const gadget = id => reg.kind('gadgets').get(`logic:${id}`);

test('two clicks find the ports a newcomer means, from either end', () => {
  const [best, ...others] = pairs(gadget('button'), gadget('door'));
  assert.deepEqual([best.o, best.i, best.flip], ['pressed', 'toggle', false]);
  assert.equal(others.length, 1);
  assert.deepEqual(pairs(gadget('lamp'), gadget('plate'))[0], { flip: true, o: 'on', i: 'light', kind: 'level', rank: 0 });
  assert.deepEqual(pairs(gadget('button'), gadget('plate')), []);
  assert.match(misfit(gadget('button'), gadget('plate')), /both only tell/);
  assert.match(misfit(gadget('lamp'), gadget('chime')), /both only listen/);
  const left = pairs(gadget('plate'), gadget('door'), { side: 'out', id: 'left' });
  assert.ok(left.length && left.every(p => p.o === 'left' && !p.flip), 'a chosen port stays chosen');
  const open = pairs(gadget('door'), gadget('plate'), { side: 'in', id: 'open' });
  assert.ok(open.length && open.every(p => p.i === 'open' && p.flip));
  assert.deepEqual(pairs(gadget('button'), gadget('plate'), { side: 'out', id: 'pressed' }), []);
  for (const a of reg.kind('gadgets').all()) for (const b of reg.kind('gadgets').all()) assert.ok(pairs(a, b).length <= 9);
});

test('wires in words, sizes, slack and search', () => {
  assert.equal(sentence(gadget('button'), 'pressed', 'Door', gadget('door'), 'toggle'), 'Pressed, then Door: Open or close');
  assert.equal(nameOf({ data: { label: ' GO ' } }, gadget('button')), 'Button "GO"');
  assert.equal(nameOf({ data: { label: '' } }, gadget('button')), 'Button');
  assert.equal(tryPort(gadget('button')).id, 'pressed');
  assert.equal(tryPort(gadget('door')).id, 'toggle');
  assert.equal(tryPort(gadget('beam')).id, 'cut');
  assert.deepEqual(sizeOf(reg.props.get('logic:door'), { w: 6, h: 4 }), [6, 4, reg.props.get('logic:door').size[2]]);
  assert.deepEqual(sizeOf(reg.props.get('logic:zone'), { w: 5, h: 2, d: 7 }), [5, 2, 7]);
  assert.ok(isArea(reg.props.get('logic:zone')) && isArea(reg.props.get('logic:reset')) && !isArea(reg.props.get('logic:door')));
  assert.ok(slack(40, 9, 9, 8) <= 0.91, 'a cable does not lie in the floor');
  assert.equal(slack(10, 8.05, 8.05, 8), 0);
  assert.ok(matches('open DOOR', 'Sliding door', ['open', 'gate']) && !matches('open lamp', 'Sliding door', ['open']));
});

test('the wires to choose from say only what tells them apart', () => {
  const way = (out, input, tells, does) => ({ out, in: input, tells, does });
  assert.deepEqual(brief([way('pressed', 'toggle', 'Pressed', 'Open or close'), way('pressed', 'open', 'Pressed', 'Open')]), ['Open or close', 'Open']);
  assert.deepEqual(brief([way('start', 'light', 'Game starts', 'Light'), way('over', 'light', 'Game over', 'Light')]), ['Game starts', 'Game over']);
  assert.deepEqual(brief([way('start', 'open', 'Game starts', 'Open'), way('over', 'close', 'Game over', 'Close')]), ['Game starts, then: Open', 'Game over, then: Close']);
});

test('only builders wire, cut, try and watch', async () => {
  const st = await stage({ rules: { build: 'editors' } });
  try {
    const { ann } = st, bob = await st.s.client({ name: 'Bob' });
    await bob.enter(st.world.slug);
    const button = st.put('logic:button', 60, 8, 60), door = st.put('logic:door', 60, 8, 56), lamp = st.put('logic:lamp', 66, 8, 60), plate = st.put('logic:plate', 50, 8, 50);
    const wire = { from: button.id, out: 'pressed', to: door.id, in: 'toggle' };
    await assert.rejects(bob.request('logic.wire', wire), /cannot build/);
    await ann.request('logic.wire', wire);
    await ann.request('logic.wire', { from: plate.id, out: 'on', to: lamp.id, in: 'light' });
    for (const [type, d] of [['logic.unwire', wire], ['logic.try', { id: button.id, port: 'pressed' }], ['logic.watch', { on: true }]]) await assert.rejects(bob.request(type, d), /cannot build/, type);
    assert.equal(st.graph.wires.size, 2);
    assert.equal(!!st.shown(door).open, false, 'a stranger opened nothing');

    // what a broken or hostile browser may send
    for (const d of [{}, { from: button.id }, { ...wire, from: 7 }, { ...wire, to: null }, { ...wire, in: 'x'.repeat(5000) }]) await assert.rejects(ann.request('logic.wire', d));
    await assert.rejects(ann.request('logic.wire', { ...wire, to: button.id }), /A machine cannot be wired to itself/);
    await assert.rejects(ann.request('logic.wire', { ...wire, to: 'nobody' }), /no longer there/);
    await assert.rejects(ann.request('logic.try', { id: 'nobody', port: 'pressed' }), /no longer there/);
    await assert.rejects(ann.request('logic.try', { id: button.id, port: 'explode' }), /nothing by this name/);
    await assert.rejects(ann.request('logic.watch', { on: 'yes' }));

    // light runs only for those who look
    const flows = { ann: 0, bob: 0 };
    ann.on?.('logic.flow', () => { flows.ann++; }); bob.on?.('logic.flow', () => { flows.bob++; });
    await ann.request('logic.watch', { on: true });
    assert.deepEqual([...st.graph.watchers], [ann.me.id]);
    const flow = ann.next('logic.flow');
    await ann.request('logic.try', { id: button.id, port: 'pressed' });
    assert.deepEqual((await flow).wires, [[button.id, 'pressed', door.id, 'toggle']]);
    assert.equal(st.shown(door).open, true, 'trying the button is pressing it');

    // a level that is tried goes back by itself; a second try ends it at once
    await ann.request('logic.try', { id: plate.id, port: 'on' });
    assert.equal(st.shown(lamp).on, true);
    await st.until(() => !st.shown(lamp).on, 4000, 'the plate to come up again');
    await ann.request('logic.try', { id: lamp.id, port: 'light' });
    assert.equal(st.shown(lamp).on, true);
    await ann.request('logic.try', { id: lamp.id, port: 'light' });
    assert.equal(st.shown(lamp).on, false);
    await ann.request('logic.try', { id: plate.id, port: 'on' });
    assert.equal(st.shown(lamp).on, true, 'and the wire still works');

    // removed in the middle of a try: nothing breaks, its wires are gone
    st.room.props.remove(plate.id);
    await st.tick(3);
    await st.until(() => st.graph.wires.size === 1, 2000, 'the wire of the plate to go');

    // rights that are taken away take the view with them, and so does leaving
    st.kernel.worlds.setRole(st.world.id, bob.me.id, 'editor');
    await st.until(() => st.kernel.worlds.role(bob.me.id, st.world.id) === 'editor');
    await bob.request('logic.watch', { on: true });
    assert.ok(st.graph.watchers.has(bob.me.id));
    st.kernel.worlds.setRole(st.world.id, bob.me.id, 'visitor');
    await st.until(() => !st.graph.watchers.has(bob.me.id), 2000, 'Bob to stop watching');
    await assert.rejects(bob.request('logic.watch', { on: true }), /cannot build/);
    const { graph } = st;
    await ann.enter('overglass');
    await st.until(() => !graph.watchers.has(ann.me.id), 3000, 'Ann to stop watching');
    await assert.rejects(ann.request('logic.watch', { on: true }), /cannot build/, 'not in the city either');
  } finally { await st.stop(); }
});

test('two people wire one machine in the same blink: nobody loses a wire without a word', async () => {
  const st = await stage({ rules: { build: 'everyone' } });
  try {
    const { ann } = st, bob = await st.s.client({ name: 'Bob' });
    await bob.enter(st.world.slug);
    const button = st.put('logic:button', 60, 8, 60), lamps = [56, 58, 62].map(x => st.put('logic:lamp', x, 8, 56)), wire = lamp => ({ from: button.id, out: 'pressed', to: lamp.id, in: 'light' });
    const ask = (c, lamp, type = 'logic.wire') => c.request(type, { ...wire(lamp), ask: true }), write = (c, { wires }) => c.request('prop.update', { id: button.id, patch: { data: { wires } } }), ends = () => button.data.wires.map(w => lamps.findIndex(l => l.id === w.to)).join();
    const [a, b] = [await ask(ann, lamps[0]), await ask(bob, lamps[1])];          // this is what a page in build mode does
    await write(ann, a);
    await assert.rejects(write(bob, b), /same moment\. Do it once more/);
    assert.equal(ends(), '0', 'the wire of Ann is still there');
    await write(bob, await ask(bob, lamps[1]));
    assert.equal(ends(), '0,1');
    const cut = await ask(ann, lamps[0], 'logic.unwire');
    await write(bob, await ask(bob, lamps[2]));
    await assert.rejects(write(ann, cut), /same moment/);
    await write(ann, await ask(ann, lamps[0], 'logic.unwire'));
    assert.equal(ends(), '1,2');
    await st.tick(2);
    assert.equal(st.graph.wires.size, 2);
    await assert.rejects(write(ann, { wires: [null] }));
    await assert.rejects(ann.request('logic.unwire', { ...wire(lamps[0]), from: 'nobody', ask: true }), /no longer there/);
  } finally { await st.stop(); }
});

test('Stray Sparks: every spark can be reached by walking, one metre jumps at most', () => {
  const plan = createPlan(hunt, reg), [w, h, d] = plan.size, grid = new Map(), key = (x, y, z) => x + w * (z + d * y);
  for (let i = 0; i < plan.cells.length; i += 4) if (plan.cells[i + 3]) grid.set(key(plan.cells[i], plan.cells[i + 1], plan.cells[i + 2]), plan.cells[i + 3]);
  const solidOf = new Map(reg.blocks.all().map(b => [b.num, b.solid !== false]));
  /** Lowest and highest solid point of a cell, or null. Rails and posts count as full: careful is better than right. */
  const span = (x, y, z) => {
    const c = grid.get(key(x, y, z));
    if (!c || !solidOf.get(cellNum(c))) return null;
    if ([SHAPE.PANEL, SHAPE.POST].includes(cellShape(c))) return [0, 1];
    const boxes = cellBoxes(c);
    return [Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[4]))];
  };
  const free = (x, z, y0, y1) => { for (let y = Math.floor(y0 + 1e-6); y < y1; y++) { const s = span(x, y, z); if (s && y + s[0] < y1 && y + s[1] > y0 + 1e-6) return false; } return true; };
  const floors = (x, z) => { const out = []; for (let y = 0; y < h; y++) { const s = span(x, y, z); if (s && free(x, z, y + s[1], y + s[1] + 1.8)) out.push(y + s[1]); } return out; };

  const seen = new Set(), queue = [[16, 1, 30]];
  while (queue.length) {
    const [x, y, z] = queue.shift(), id = `${x},${y},${z}`;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= d) continue;
      for (const ny of floors(nx, nz)) if (ny - y <= 1.02 && free(x, z, y, Math.max(y, ny) + 1.8) && free(nx, nz, ny, Math.max(y, ny) + 1.8)) queue.push([nx, ny, nz]);
    }
  }
  const sparks = plan.props.filter(p => p.type === 'logic:pickup');
  assert.ok(sparks.length >= 28 && sparks.length <= 34, `${sparks.length} sparks`);
  for (const p of sparks) assert.ok(seen.has(`${Math.floor(p.x)},${p.y},${Math.floor(p.z)}`), `the spark at ${p.x}, ${p.y}, ${p.z} cannot be reached`);
  for (let i = 0; i < sparks.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(sparks[i].x - sparks[j].x, sparks[i].y - sparks[j].y, sparks[i].z - sparks[j].z) > 2, 'sparks lie apart');
  // nothing solid stands on a spark, and the way in is free
  for (const p of plan.props) {
    const def = reg.props.get(p.type);
    if (p.type === 'logic:pickup' || def.colliders === 'none') continue;
    for (const c of def.colliders === undefined || def.colliders === 'box' ? [{ c: [0, def.size[1] / 2, 0], h: def.size.map(v => v / 2) }] : def.colliders) {
      const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw), cx = p.x + c.c[0] * cos + c.c[2] * sin, cz = p.z + c.c[2] * cos - c.c[0] * sin;
      for (const s of sparks) if (Math.abs(s.y + 0.7 - p.y - c.c[1]) < c.h[1] + 0.6) assert.ok(Math.hypot(Math.max(0, Math.abs(s.x - cx) - c.h[0]), Math.max(0, Math.abs(s.z - cz) - c.h[2])) > 0.3, `${p.type} stands on a spark at ${s.x}, ${s.z}`);
    }
  }
  assert.ok(plan.props.length < 80 && plan.wires.length === 5);
});

test('played: two clicks connect a button and a door, and nothing of the view stays behind', async () => {
  const size = [1000, 640];
  await stagePlay({ size, quality: 0 }, async ({ st, app, key, look, wait, at, page }) => {
    const button = st.put('logic:button', 62, 8, 57), door = st.put('logic:door', 67, 8, 54), click = () => page.mouse.click(size[0] / 2, size[1] / 2);
    const bar = () => app(() => { const e = document.querySelector('.logic-wiring'); return e && !e.hidden ? e.innerText : ''; }), traces = () => app(a => { let n = 0; a.engine.scene.traverse(o => { if (o.name === 'logic.wires') n++; }); return n; });
    const aim = async p => {
      await app((a, t) => { const eye = a.engine.camera.position, dx = t[0] - eye.x, dy = t[1] - eye.y, dz = t[2] - eye.z; a.player.yaw = Math.atan2(-dx, -dz); a.player.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, p);
      await wait(400);
    };
    await at(64, 8, 62.5);
    await app(a => a.camera.set('first'));
    await look(1);
    await page.evaluate(() => window.addEventListener('mousemove', e => { if (document.pointerLockElement) e.stopImmediatePropagation(); }, true));      // the real mouse of this machine must not turn the head

    await key('n');
    await wait(() => document.querySelector('.logic-bar'), 5000);
    assert.ok(await traces() > 0);
    await aim([62, 8.7, 57]); await click(); await wait(200);
    await aim([67, 9.4, 54]); await click();
    await st.until(() => button.data.wires?.length === 1, 4000, 'the wire');
    assert.deepEqual([button.data.wires[0].to, button.data.wires[0].i], [door.id, 'toggle']);

    // a machine that goes while a cable hangs on it
    const lamp = st.put('logic:lamp', 62, 8, 53.5);
    await wait(500);
    await aim([62, 8.2, 53.5]); await aim([62, 8.7, 57]); await click(); await wait(200);
    assert.match(await bar(), /let go/i);
    st.room.props.remove(button.id);
    await wait(500);
    assert.doesNotMatch(await bar(), /let go/i);
    st.room.props.remove(lamp.id);

    await key('n');
    await wait(400);
    assert.deepEqual([await bar(), await traces(), st.graph.watchers.size], ['', 0, 0]);

    // and the button really opens the door
    const again = st.put('logic:button', 62, 8, 57);
    st.wire(again, 'pressed', door, 'toggle');
    [...st.room.players.values()][0].teleport(62, 8, 58.6, 0);            // by the server: a jump of the browser alone is refused
    await wait(500);
    await key('e');
    await st.until(() => st.shown(door).open, 4000, 'the door to open');

    await key('n');
    await wait(300);
    await app(a => a.travel.to('overglass'));
    await wait(a => a.store.get('world')?.slug === 'overglass' && window.QL_READY, 30000);
    assert.deepEqual([await bar(), await traces()], ['', 0]);
  });
});

test('played in build mode: taking back takes back the wire, the name and the machine, and not the wall from before', { timeout: 180000 }, async () => {
  const size = [1000, 640];
  await stagePlay({ size, quality: 0, only: ['core', 'build', 'logic'] }, async ({ st, app, key, wait, at, page }) => {
    st.put('logic:button', 62, 8, 57); st.put('logic:door', 67, 8, 54);
    const click = () => page.mouse.click(size[0] / 2, size[1] / 2), button = () => st.room.props.all('logic:button')[0], wires = () => (button()?.data.wires ?? []).map(w => w.i).join();
    const aim = async p => { await app((a, t) => { const eye = a.engine.camera.position, dx = t[0] - eye.x, dy = t[1] - eye.y, dz = t[2] - eye.z; a.player.yaw = Math.atan2(-dx, -dz); a.player.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, p); await wait(400); };
    const undo = () => page.keyboard.press('Control+z'), wall = () => [50, 51].every(x => st.room.voxels.get(x, 20, 50));
    await page.evaluate(() => window.addEventListener('mousemove', e => { if (document.pointerLockElement) e.stopImmediatePropagation(); }, true));
    await at(64, 8, 62.5);
    await app(a => {
      const build = a.use('build'), brick = a.voxels.info.defs.findIndex(d => /brick/i.test(d?.title ?? ''));
      a.camera.set('first'); build.start(); build.edit([50, 20, 50, brick, 51, 20, 50, brick]); build.use('logic.wires');
    });
    await wait(500);
    await click(); await wait(300);                                  // the first click only takes the pointer
    await aim([62, 8.7, 57]); await click(); await wait(200); await aim([67, 9.4, 54]); await click();
    await st.until(() => wires() === 'toggle', 4000, 'the wire');
    await undo();
    await st.until(() => wires() === '' && st.graph.wires.size === 0, 4000, 'the wire to go');
    await page.keyboard.press('Control+y');
    await st.until(() => st.graph.wires.size === 1, 4000, 'the wire to come back');

    await aim([62, 8.7, 57]); await key('e'); await wait(600);
    const press = text => app((a, t) => [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.includes(t)).at(-1).click(), text);
    await app(() => document.querySelector('button[aria-label^="Cut the wire"]').click());
    await st.until(() => wires() === '' && st.graph.wires.size === 0, 4000, 'the wire to be cut');
    await press('Done'); await wait(300);
    await undo();
    await st.until(() => wires() === 'toggle' && st.graph.wires.size === 1, 4000, 'the wire that was cut to come back');
    await aim([62, 8.7, 57]); await key('e'); await wait(600);
    await app(() => { const i = document.querySelector('#logic-field-label'); i.focus(); i.value = 'GO'; i.dispatchEvent(new Event('input', { bubbles: true })); i.blur(); });
    await st.until(() => button().data.label === 'GO', 4000, 'the name');
    await press('Take it away');
    await st.until(() => !button(), 4000, 'the machine to go');
    await wait(300);
    await undo();
    await st.until(() => button()?.data.label === 'GO' && st.graph.wires.size === 1, 5000, 'the machine with its name and its wire');
    await undo();
    await st.until(() => button().data.label === '', 4000, 'the name to go');
    assert.equal(wires(), 'toggle');
    assert.ok(wall(), 'the wall was never touched');
  });
});
