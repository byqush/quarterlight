// Building with two thumbs: what a finger means, that a tap hits what it touches, that a gliding thumb never builds, and that every button can be hit and read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { entry } from '../client/place/gap.js';
import { waysOf } from '../client/thumbs/index.js';
import { HOLD_MS, REST_MS, TAP_PX, WALK_TAP_MS, createReading, inCorner } from '../client/thumbs/reading.js';
import { studio } from './try.mjs';

const W = 844, H = 390;
/** A reading that writes down what it was told. what: what lies under every finger. */
function reader(what = 'face') {
  const log = [], r = createReading({ touch: () => what, ring: f => log.push(f ? 'ring' : 'no ring'), tap: f => log.push(`tap ${f.x0},${f.y0}`), hold: () => log.push('hold'), deaf: () => log.push('deaf'), drop: (f, { cancelled, ms }) => log.push(cancelled ? 'cancelled' : `drop ${ms}`) });
  return { log, r };
}
/** So much time goes by, with a picture every 16 ms. */
const rest = (r, from, to) => { for (let t = from; t < to; t += 16) r.tick(t); r.tick(to); };
/** One finger from a to b in ms, with a look every 16 ms, as the engine does it. */
function swipe(r, [x0, y0], [x1, y1], ms, wait = 0) {
  r.down(1, x0, y0, 0, W, H);
  for (let t = 0; t < wait; t += 16) r.tick(t);
  for (let t = 0; t <= ms; t += 16) { const k = Math.min(1, t / Math.max(1, ms)); r.move(1, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); r.tick(wait + t); }
  r.move(1, x1, y1);
  r.up(1, wait + ms);
}

test('a finger that has moved builds nothing, however short, long, fast or slanted its way was', () => {
  for (const what of ['face', 'air']) for (const far of [TAP_PX, 20, 60, 300]) for (let a = 0; a < 360; a += 15) for (const ms of [30, 90, 200, 380, 900]) {
    const { log, r } = reader(what), k = a * Math.PI / 180;
    swipe(r, [500, 200], [500 + Math.cos(k) * (far + 0.5), 200 + Math.sin(k) * (far + 0.5)], ms);
    assert.ok(!log.some(l => /^(tap|hold|drop)/.test(l)) || (ms > HOLD_MS && far <= 20), `${far} px at ${a} degrees in ${ms} ms: ${log}`);
  }
  // there and back again is a look around as well
  const { log, r } = reader();
  r.down(1, 500, 200, 0, W, H); r.move(1, 530, 200); r.move(1, 500, 200); r.up(1, 120);
  assert.deepEqual(log, []);
});

test('a tap, a hold and a thumb that rests', () => {
  let { log, r } = reader();
  r.down(1, 500, 200, 0, W, H); r.move(1, 505, 203); rest(r, 0, 90); r.up(1, 100);
  assert.deepEqual(log, ['tap 500,200'], 'a tremble is allowed, and the first place counts');

  ({ log, r } = reader());
  r.down(1, 500, 200, 0, W, H); rest(r, 0, HOLD_MS - 5);
  assert.equal(r.held, false);
  rest(r, HOLD_MS, HOLD_MS + 20);
  assert.equal(r.held, true, 'as soon as the ring is full, not later');
  r.move(1, 700, 100); r.down(2, 600, 300, 500, W, H); r.up(2, 560);
  assert.deepEqual(log, ['ring', 'hold'], 'a second finger looks around and builds nothing');
  r.up(1, 900);
  assert.deepEqual(log, ['ring', 'hold', 'drop 900']);

  ({ log, r } = reader());
  r.down(1, 500, 200, 0, W, H); rest(r, 0, HOLD_MS + 20); r.cancel();
  assert.deepEqual(log.at(-1), 'cancelled');
  r.up(1, 700);
  assert.deepEqual(log.at(-1), 'cancelled', 'and nothing comes after it');

  ({ log, r } = reader('air'));
  r.down(1, 500, 200, 0, W, H); rest(r, 0, REST_MS); r.up(1, REST_MS);
  assert.deepEqual(log, [], 'with nothing under it there is nothing to hold');

  ({ log, r } = reader('grip'));
  r.down(1, 500, 200, 0, W, H);
  assert.deepEqual(log, ['hold'], 'an arrow is taken at once');
});

test('a finger on something too far away is told so once, and one whose tool knows only taps may take its time', () => {
  let { log, r } = reader('far');
  r.down(1, 500, 200, 0, W, H); rest(r, 0, HOLD_MS + 20);
  assert.deepEqual(log, ['deaf'], 'when the ring would have been full, and without a ring');
  assert.equal(r.held, false);
  rest(r, HOLD_MS + 20, 900); r.up(1, 900);
  assert.deepEqual(log, ['deaf'], 'not a second time when it goes up');
  r.down(1, 500, 200, 2000, W, H); r.up(1, 2080);
  assert.deepEqual(log, ['deaf', 'tap 500,200'], 'a tap there is answered by the tool');
  log.length = 0;
  swipe(r, [500, 200], [600, 200], 200);
  assert.deepEqual(log, [], 'and looking around over far hills says nothing');

  ({ log, r } = reader('view'));
  r.down(1, 500, 200, 0, W, H); rest(r, 0, 900); r.up(1, 900);
  assert.deepEqual(log, ['tap 500,200'], 'wires and machines: a slow finger is a tap as well');
  r.down(1, 500, 200, 0, W, H); rest(r, 0, REST_MS); r.up(1, REST_MS + 50);
  assert.deepEqual(log, ['tap 500,200'], 'and a resting thumb is none');
});

test('a picture that hangs makes no hold out of a glide, and no nothing out of a tap', () => {
  let { log, r } = reader();
  r.down(1, 500, 200, 0, W, H); r.tick(16); r.tick(700); r.tick(707); r.move(1, 540, 180); r.tick(716); r.up(1, 730);
  assert.deepEqual(log, [], 'two pictures come at once after the pause, and only then the way of the finger');
  ({ log, r } = reader());
  r.down(1, 500, 200, 0, W, H); r.tick(16); r.tick(900); r.up(1, 70);
  assert.deepEqual(log, ['tap 500,200'], 'it was up again after 70 ms, whenever that is heard of');
  ({ log, r } = reader());
  r.down(1, 500, 200, 0, W, H); for (let t = 0; t <= HOLD_MS + 220; t += 110) r.tick(t);
  assert.equal(r.held, true, 'and with nine pictures a second a hold is one soon after its ring is full');
});

test('two thumbs: the newest finger means it, and the thumb at the stick never does', () => {
  let { log, r } = reader();
  r.down(1, 600, 200, 0, W, H); r.down(2, 650, 210, 40, W, H); r.up(1, 90); r.up(2, 120);
  assert.deepEqual(log, ['tap 650,210']);
  assert.equal(inCorner(80, 330, W, H), true); assert.equal(inCorner(500, 330, W, H), false); assert.equal(inCorner(80, 100, W, H), false);
  assert.equal(inCorner(100, 520, H, W), false, 'upright a wall is held there'); assert.equal(inCorner(100, 600, H, W), true);
  ({ log, r } = reader());
  r.down(1, 80, 330, 0, W, H); for (let t = 0; t < 1000; t += 16) r.tick(t); r.up(1, 1000);
  assert.deepEqual(log, ['deaf'], 'it waits there before it walks, and whoever wanted to hold is told');
  r.down(1, 80, 330, 0, W, H); r.up(1, REST_MS + 1);
  assert.deepEqual(log, ['deaf'], 'a thumb that only lay there hears nothing');
  r.down(1, 80, 330, 0, W, H); for (let t = 0; t < 600; t += 16) r.tick(t); r.move(1, 80, 280); r.up(1, 900);
  assert.deepEqual(log, ['deaf'], 'and one that walks does not either');
  log.length = 0;
  r.down(1, 80, 330, 2000, W, H); r.up(1, 2000 + WALK_TAP_MS - 20);
  assert.deepEqual(log, ['tap 80,330'], 'a quick tap counts there too');
});

test('a hole is touched where the line enters it, and the switch takes its words from the tool', () => {
  assert.deepEqual(entry([0.5, 1.5, -4], [0, 0, 1], [0, 1, 0]), { t: 4, axis: 2 });
  assert.equal(entry([1.5, 1.5, -4], [0, 0, 1], [0, 1, 0]), null, 'past it');
  assert.equal(entry([0.5, 1.5, 0.5], [0, 0, 1], [0, 1, 0]), null, 'from inside');
  assert.equal(entry([0.5, 1.5, 4], [0, 0, 1], [0, 1, 0]), null, 'behind');
  assert.deepEqual(waysOf([{ keys: ['build.main'], text: 'Raise, hold for more' }, { keys: ['build.alt'], text: 'Lower' }]), ['Raise', 'Lower']);
  assert.equal(waysOf([{ keys: ['build.main'], text: 'Set the mirror' }]), null);
});

/** Fingers on the glass of a page, as the browser itself makes them. */
async function hands(page) {
  const cdp = await page.context().newCDPSession(page), down = new Map(), wait = ms => page.waitForTimeout(ms);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const send = (type, ids = [...down.keys()]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : ids.map(id => ({ id, x: down.get(id)[0], y: down.get(id)[1] })) });
  const press = (id, x, y) => { down.set(id, [x, y]); return send('touchStart'); };
  const move = async (id, x, y, ms = 120) => { const [a, b] = down.get(id), n = Math.max(2, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { down.set(id, [a + (x - a) * i / n, b + (y - b) * i / n]); await send('touchMove'); await wait(12); } };
  /** The same without waiting for the page: a finger goes on while the picture hangs. On a busy computer a flick would otherwise creep like a finger that holds. */
  const glide = async (id, x, y, ms) => { const [a, b] = down.get(id), n = Math.round(ms / 12), all = []; for (let i = 1; i <= n; i++) { down.set(id, [a + (x - a) * i / n, b + (y - b) * i / n]); all.push(send('touchMove')); await wait(12); } await Promise.all(all); };
  const lift = async id => { down.delete(id); await (down.size ? send('touchMove') : send('touchEnd')); };
  return { press, move, glide, lift, async tap(x, y, ms = 50) { await press(1, x, y); await wait(ms); await lift(1); await wait(90); }, async swipe(a, b, ms) { const on = press(1, ...a); await glide(1, ...b, ms); await on; await lift(1); await wait(60); } };
}

/** Every button that can be pressed right now: its words, its place, what lies over it. */
const buttons = page => page.evaluate(() => [...document.querySelectorAll('[data-hud="build.thumbs"] button:not(.is-word), .shell-dock-key, .touch-key')].filter(b => b.checkVisibility({ visibilityProperty: true }) && b.offsetWidth).map(b => {
  const r = b.getBoundingClientRect(), at = [[0.5, 0.5], [0.12, 0.5], [0.88, 0.5], [0.5, 0.15], [0.5, 0.85]].map(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y));
  return { text: b.textContent.trim(), x: r.left, y: r.top, w: r.width, h: r.height, own: b.closest('[data-hud="build.thumbs"]') !== null, free: at.every(el => b.contains(el)), by: at.filter(el => !b.contains(el)).map(el => el && `${el.tagName} ${el.className}`)[0], tray: b.closest('.build-tray') !== null };
}));

for (const [name, size] of [['sideways', [844, 390]], ['upright', [390, 844]], ['sideways on a small phone', [667, 375]], ['upright on a small phone', [360, 640]]]) {
  test(`a phone held ${name}: every button is large, has a word, lies free and leaves the middle alone`, { timeout: 240000 }, async () => {
    await studio(async ({ page, app, shot }) => {
      const { tap } = await hands(page), [w, h] = size;
      await tap(w * 0.6, h * 0.12);                                        // the sky: nothing is built, but the game knows that there are fingers
      await page.waitForFunction(() => document.querySelector('#ui').classList.contains('build-glass'));
      const press = async text => { const b = (await buttons(page)).find(x => x.text === text); assert.ok(b, `${text} is there`); await tap(b.x + b.w / 2, b.y + b.h / 2); await page.waitForTimeout(250); };
      const look = async (what, tray = false) => {
        const all = await buttons(page);
        if (process.env.PICTURES) await shot(`.tmp/f-thumb/test-${w}-${what}.png`);
        for (const b of all) {
          const say = `${what}: "${b.text}" ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)}`;
          assert.ok(b.text.length > 1, `${say} has a word`);
          if (b.own) assert.ok(b.h >= 43.9 && b.w >= 43.9, `${say} is as large as a finger`);
          assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5 || tray, `${say} is in the picture`);
          assert.ok(b.free || tray && !b.tray, `${say} lies under nothing, but there is ${b.by}`);
          if (!tray) assert.ok(b.x + b.w <= w / 3 || b.x >= w * 2 / 3 || b.y + b.h <= h / 3 || b.y >= h * 2 / 3, `${say} is not in the middle`);
        }
        for (const text of ['Take back', 'Bring back', 'Done']) assert.ok(all.some(b => b.text === text && b.free), `${what}: ${text} is in sight`);
        return all;
      };
      const texts = (await look('blocks')).map(b => b.text);
      for (const text of ['Blocks', 'Cube', 'Place', 'Take away']) assert.ok(texts.includes(text), text);
      await press('Blocks');
      const tools = (await look('tools', true)).map(b => b.text);
      for (const text of ['Brush', 'Select', 'Symmetry', 'Things', 'Blueprints', 'Earth']) assert.ok(tools.includes(text), text);
      await press('Close');
      await press('Cube');
      const shapes = (await look('shapes', true)).map(b => b.text);
      for (const text of ['Slab', 'Stairs', 'Corner', 'Turn', 'Upside down', 'Close']) assert.ok(shapes.includes(text), text);
      await tap(w * 0.6, h * 0.3);
      assert.deepEqual(await app(a => [document.querySelector('.build-tray').hidden, document.querySelector('.build-thumb-large .build-thumb-word').textContent]), [true, 'Blocks'], 'a finger beside a tray only closes it');
      for (const id of ['brush', 'things', 'select', 'earth', 'symmetry']) { await app((a, t) => a.use('build').use(t), id); await page.waitForTimeout(350); await look(id); }
      await press('Done');
      assert.equal(await app(a => a.store.get('mode')), 'play');
    }, { only: ['core', 'build', 'shell'], size, view: 'third', touch: true });
  });
}

const FLOOR = 8;
test('a tap hits what lies under the finger, also at the edge and near the feet, and a swipe never builds', { timeout: 240000 }, async () => {
  for (const [size, view] of [[[844, 390], 'third'], [[390, 844], 'third'], [[844, 390], 'first']]) await studio(async ({ page, app }) => {
    const { tap, swipe, press, move, glide, lift } = await hands(page), [w, h] = size;
    await tap(w * 0.6, 20);
    await app(a => { a.player.pitch = -0.75; a.player.yaw = 0.3; });
    await page.waitForTimeout(400);
    // The cell that the picture shows there, worked out from the camera alone and not by the module: the line meets the floor of the studio in one point.
    // What has changed since the beginning, from one layer below the floor upwards: a hole in the ground counts as much as a block too many.
    await app((a, y) => { const { world } = a.voxels, see = () => { const m = new Map(); for (let x = 30; x < 100; x++) for (let z = 30; z < 100; z++) for (let v = y - 2; v < y + 5; v++) m.set([x, v, z].join(), world.get(x, v, z)); return m; }, was = see(); window.changed = () => [...see()].filter(([k, n]) => was.get(k) !== n).map(([k]) => k); }, FLOOR);
    const changed = () => page.evaluate(() => window.changed());
    const under = (x, y) => app((a, q) => {
      const { camera, THREE, canvas } = a.engine, from = camera.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(q.x / canvas.clientWidth * 2 - 1, 1 - q.y / canvas.clientHeight * 2, 0.5).unproject(camera).sub(from).normalize();
      const t = (q.floor - from.y) / dir.y, p = from.addScaledVector(dir, t);
      return document.elementFromPoint(q.x, q.y) === canvas && t > 0 && t < 40 ? [Math.floor(p.x), q.floor, Math.floor(p.z)].join() : null;
    }, { x, y, floor: FLOOR });
    let hit = 0;
    for (const [kx, ky] of [[0.5, 0.5], [0.004, 0.45], [0.996, 0.6], [0.3, 0.35], [0.75, 0.4], [0.02, 0.97], [0.12, 0.8], [0.48, 0.62], [0.62, 0.7], [0.4, 0.25]]) {
      const x = Math.round(kx * w), y = Math.round(ky * h), want = await under(x, y);
      if (!want) continue;                                                 // a button lies there
      if (await app((a, c) => { const p = a.player, [cx, , cz] = c.split(',').map(Number); return Math.abs(cx + 0.5 - p.x) < 0.9 && Math.abs(cz + 0.5 - p.z) < 0.9; }, want)) continue;       // the own feet stand there
      await tap(x, y);
      await page.waitForFunction(() => window.changed().length > 0, null, { timeout: 3000 }).catch(() => {});          // what is there then is compared
      assert.deepEqual(await changed(), [want], `${size} ${view}: the finger at ${x}, ${y}`);
      hit++;
      await app(a => a.input.press('build.undo'));
      await page.waitForFunction(() => window.changed().length === 0);
    }
    assert.ok(hit >= 6, `${hit} places were tried`);

    // Looking around and walking: short (just more than the tremble of a tap, in px and not in parts of a narrow picture), long, slanted,
    // on both halves of the picture, also begun on a button.
    for (const way of ['main', 'alt']) {
      if (way === 'alt') { await tap(...await page.evaluate(() => { const r = document.querySelector('.build-thumb-way.is-alt').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })); }
      for (const [a, b, ms] of [[[0.6, 0.5], [0.6 + (TAP_PX + 2) / w, 0.5], 60], [[0.6, 0.5], [0.95, 0.3], 200], [[0.8, 0.3], [0.5, 0.6], 700], [[0.6, 0.4], [0.6, 0.6], 100], [[0.15, 0.6], [0.2, 0.4], 300], [[0.45, 0.5], [0.52, 0.58], 80]]) {
        await swipe([a[0] * w, a[1] * h], [b[0] * w, b[1] * h], ms);
      }
      // The picture hangs just as the finger has come down, as it does on a small phone: the glide arrives late, and is a glide all the same.
      for (let i = 0; i < 4; i++) {
        await press(1, (0.5 + i * 0.05) * w, 0.5 * h);
        await page.evaluate(() => { setTimeout(() => { const end = performance.now() + 500; while (performance.now() < end); }, 0); });
        await glide(1, (0.65 + i * 0.05) * w, 0.42 * h, 100); await lift(1); await page.waitForTimeout(80);
      }
      const at = await page.evaluate(() => { const r = document.querySelector('.build-thumb-large').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await swipe(at, [at[0] + 60, at[1] - 80], 250);
      assert.equal(await page.evaluate(() => document.querySelector('.build-tray').hidden), true, 'and a button that was slid over is not pressed');
      assert.deepEqual(await changed(), [], `${size} ${view}: no swipe has built or taken anything`);
    }

    // Hold, drag, let go: a line. When building ends in between, no more than the block of the press stands, and it can be taken back.
    await app(a => { a.player.pitch = -0.75; a.player.yaw = 0; a.player.vx = a.player.vz = 0; });
    await page.evaluate(() => document.querySelector('.build-thumb-way.is-main').click());
    await page.waitForTimeout(500);
    for (const stop of [true, false]) {
      await press(1, w * 0.5, h * 0.42); await page.waitForTimeout(650);
      await move(1, w * 0.72, h * 0.42, 300); await page.waitForTimeout(150);
      if (stop) await app(a => a.use('build').stop());
      await lift(1); await page.waitForTimeout(200);
      const drawn = (await changed()).map(c => c.split(',').map(Number));
      if (!stop) {
        assert.ok(drawn.length >= 2, `${size} ${view}: a line of ${drawn.length}`);
        assert.deepEqual([...new Set(drawn.map(c => c[1]))], [FLOOR], 'on the ground');
        continue;
      }
      assert.ok(drawn.length <= 1, 'nothing goes on after building has ended');
      await app((a, n) => { a.use('build').start(); if (n) a.input.press('build.undo'); }, drawn.length);
      await page.waitForFunction(() => window.changed().length === 0);
      await page.waitForTimeout(300);
    }
  }, { only: ['core', 'build', 'shell'], size, view, touch: true });
});

test('a block out of a wall, and the window goes into the hole that was tapped', { timeout: 120000 }, async () => {
  await studio(async ({ page, app }) => {
    const { tap } = await hands(page);
    await tap(500, 20);
    await app(a => { const cells = [], n = a.use('build').selected().def.num; for (let x = 62; x < 71; x++) for (let y = 8; y < 12; y++) cells.push(x, y, 65, n); a.use('build').edit(cells); a.player.yaw = 0; a.player.pitch = 0; });
    await page.waitForTimeout(500);
    const at = () => app(a => { const { camera, THREE } = a.engine, v = new THREE.Vector3(66.5, 9.5, 66).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
    const what = () => app(a => [65, 64, 66].map(z => a.voxels.world.get(66, 9, z) & 1023)), way = i => page.evaluate(k => document.querySelectorAll('.build-thumb-way')[k].click(), i);
    await way(1); await tap(...await at()); await page.waitForTimeout(200);
    assert.deepEqual(await what(), [0, 0, 0], 'the block is out');
    await way(0); await tap(...await at()); await page.waitForTimeout(200);
    const [filled, behind, before] = await what();
    assert.ok(filled > 0 && behind === 0 && before === 0, 'and the next one stands in its place, neither behind nor before the wall');
  }, { only: ['core', 'build', 'shell'], size: [844, 390], touch: true });
});

test('no button moves away from a thumb, the switch never hides on its wrong half, and the ring fills with reduced motion too', { timeout: 120000 }, async () => {
  await studio(async ({ page, app }) => {
    const { tap, press, lift, swipe } = await hands(page), wait = ms => page.waitForTimeout(ms);
    await tap(500, 20);
    const left = () => page.evaluate(() => Math.round(document.querySelector('.build-thumb-large.is-tools').getBoundingClientRect().left)), use = async id => { await app((a, t) => a.use('build').use(t), id); await wait(350); };
    const button = async text => { const b = (await buttons(page)).find(q => q.text === text); assert.ok(b, `${text} is there`); await tap(b.x + b.w / 2, b.y + b.h / 2); await wait(300); };
    const lit = () => page.evaluate(() => ['main', 'alt'].find(w => document.querySelector(`.build-thumb-way.is-${w}`).getAttribute('aria-pressed') === 'true'));
    const home = await left();
    for (const id of ['brush', 'select', 'things', 'symmetry', 'earth', 'ground', 'blocks']) { await use(id); assert.equal(await left(), home, `"Tools" stays where it was with ${id}`); }

    await app(a => { a.player.pitch = -0.6; a.player.yaw = 0; });
    await use('ground');
    await button('Paint with this');
    assert.equal(await lit(), 'alt');
    await tap(520, 200); await wait(200);
    assert.equal(await lit(), 'main', 'one tap chooses the paint, and then one paints');
    await button('Paint with this'); await button('Options'); await button('Roughen'); await button('Close');
    assert.equal(await lit(), 'main', 'there is no other half any more, so nobody is left on it');
    await button('Options');
    const from = (await buttons(page)).find(b => b.text === 'Done');
    await swipe([from.x + from.w / 2, from.y + from.h / 2], [from.x - 80, from.y + 50], 200); await wait(300);
    await button('Close');
    assert.equal(await app(() => document.querySelector('.build-tray').hidden), true, 'a finger that glided off another button before does not take Close away');
    await use('blocks');

    await page.evaluate(() => document.querySelector('#ui').classList.add('calm'));
    await press(1, 520, 200); await page.waitForFunction(() => !document.querySelector('.build-ring').hidden);
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.build-ring')).animationDuration), '0.27s');
    await lift(1);
  }, { only: ['core', 'build', 'shell', 'terrain'], size: [844, 390], view: 'third', touch: true });
});

test('with a mouse nothing of all that is there', { timeout: 120000 }, async () => {
  await studio(async ({ page, app }) => {
    const see = () => page.evaluate(() => [document.querySelector('[data-hud="build.thumbs"]').checkVisibility(), document.querySelector('.build-bar').checkVisibility(), document.querySelector('.build-bar').contains(document.querySelector('.build-strip')), document.querySelector('#ui').classList.contains('build-glass')]);
    assert.deepEqual(await see(), [false, true, true, false]);
    const { tap } = await hands(page);
    await tap(640, 480); await page.waitForTimeout(400);
    assert.deepEqual(await see(), [true, false, false, true], 'a finger brings the buttons');
    await page.keyboard.press('x'); await page.waitForTimeout(500);
    assert.deepEqual(await see(), [false, true, true, false], 'a key brings the bar back');
  }, { size: [1280, 720], touch: true });
});
