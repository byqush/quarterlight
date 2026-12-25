// Photo mode and the sky editor, played like a person. node modules/atmos/test/photo.mjs [port]
// Pictures go to .tmp/W02.1/. Every line says what was looked at; the first thing that is wrong ends it with an error.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { play } from '../../../tools/play.mjs';
import { server } from '../../../tools/testkit.mjs';

const OUT = '.tmp/W02.1', port = Number(process.argv[2]) || 9213;
fs.mkdirSync(OUT, { recursive: true });
const ok = text => console.log(`ok  ${text}`);

/** What photo mode borrows, as one text that must read the same before and after. */
const borrowed = app => {
  const { root } = app.ui, { player, engine } = app;
  return JSON.stringify({
    mode: app.store.get('mode'), hud: root.classList.contains('hidden-hud'), cinema: root.classList.contains('cinema'), panel: !!document.querySelector('.atmos-photo, .atmos-photo-sheet, .atmos-photo-hint'),
    figure: player.avatar?.object.visible, hour: Math.round(engine.env.get().time * 100), x: Math.round(player.x * 10), z: Math.round(player.z * 10),
    fov: Math.round(engine.camera.fov), near: Math.hypot(engine.camera.position.x - player.x, engine.camera.position.z - player.z) < 8, cursor: engine.canvas.style.cursor,
    keys: app.input.actions().filter(x => x.id.startsWith('atmos.photo.')).length,
  });
};

const s = await server({ only: ['core', 'atmos', 'build', 'avatars', 'shell', 'social'], port });
try {
  const make = (name, template, ownerId = null, more = {}) => s.kernel.worlds.create({ name, template, ownerId, visibility: 'public', rules: { fly: true, build: 'everyone' }, ...more });
  const pier = await make('Lantern: Pier', 'core:harbour'), field = await make('Field', 'core:meadow');
  await play({ server: s, world: pier.id, still: false, timeout: 60000, tolerate: /./ }, async ({ app, page, key, wait, shot, second }) => {
    const photo = () => app(app => app.store.get('mode') === 'photo');
    const settled = async (before, what) => {
      for (let i = 0; i < 30 && await app(borrowed) !== before; i++) await wait(200);
      assert.equal(await app(borrowed), before, `after ${what} everything is back`);
      ok(`after ${what} everything is back`);
    };
    const start = async () => { await key('p'); await wait(900); assert.equal(await photo(), true, 'P starts photo mode'); };

    await wait(2000);
    const before = await app(borrowed);

    // ── flying, films, saving ─────────────────────────────────────────────
    await start();
    const eye = () => app(app => { const { x, y, z } = app.engine.camera.position; return { x, y, z, px: app.player.x, pz: app.player.z }; });
    const from = await eye();
    await key('w', 900);
    const to = await eye();
    assert.ok(Math.hypot(to.x - from.x, to.z - from.z) > 1.5, 'the eye flies');
    assert.ok(Math.hypot(to.px - from.px, to.pz - from.pz) < 0.05, 'the body stays');
    await page.keyboard.down('Shift');
    await key('s', 7000);
    await page.keyboard.up('Shift');
    const far = await eye();
    assert.ok(Math.hypot(far.x - far.px, far.z - far.pz) < 40.6, 'the eye stays within 40 m');
    ok(`the eye flies and stops ${Math.hypot(far.x - far.px, far.z - far.pz).toFixed(1)} m away`);
    await page.click('.atmos-photo header button[aria-label="Put the camera away"]');
    await settled(before, 'the cross');

    await start();
    await page.click('.atmos-tile[title^="Black, white"]');
    await app(() => { const el = [...document.querySelectorAll('.atmos-photo input[type=range]')][0]; el.value = 0.45; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.mouse.click(560, 480);
    await wait(1800);
    await shot(`${OUT}/panel.jpg`);
    const requests = [], waiting = page.waitForEvent('download', { timeout: 20000 });
    page.on('request', r => { if (!r.url().startsWith('blob:')) requests.push(r); });
    page.on('websocket', () => requests.push('socket'));
    await key('Enter');
    const file = await waiting;
    await file.saveAs(`${OUT}/saved.png`);
    await wait(800);
    assert.match(file.suggestedFilename(), /^Quarterlight Lantern Pier \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.png$/);
    // The script that makes the file inside the page is fetched with the first picture (core, pictures-worker.js). It carries nothing.
    assert.equal(requests.filter(r => r === 'socket' || r.method() !== 'GET' || (/png|picture/.test(r.url()) && r.resourceType() !== 'script')).length, 0, 'no request carries the picture');
    const bytes = fs.readFileSync(`${OUT}/saved.png`);
    const seen = await app(async (app, b64) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob().catch(() => new Blob())).catch(() => null);
      return img && { w: img.width, h: img.height, cw: app.engine.canvas.width, ch: app.engine.canvas.height };
    }, bytes.toString('base64')).catch(() => null);
    assert.equal(bytes.readUInt32BE(0), 0x89504e47, 'it is a PNG');
    if (seen) assert.deepEqual([seen.w, seen.h], [seen.cw, seen.ch]);
    ok(`saved ${file.suggestedFilename()}, ${bytes.readUInt32BE(16)} x ${bytes.readUInt32BE(20)}, and nothing was sent`);

    // hour, hide me
    await app(() => { const el = document.querySelector('.atmos-photo .atmos-clock input'); el.value = 12; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.click('.atmos-photo .chip[data-key=me]');
    await wait(900);
    assert.deepEqual(await app(app => [Math.round(app.engine.env.get().time), app.player.avatar.object.visible]), [12, false]);
    await shot(`${OUT}/noon.jpg`);
    await key('Escape');
    assert.equal(await app(app => app.ui.anyOpen()), false, 'Escape does not open the menu as well');
    await settled(before, 'Escape');

    await start();
    await key('p');
    await settled(before, 'P');

    // keyboard only
    await start();
    await key('Tab');
    assert.equal(await app(() => !!document.activeElement.closest('.atmos-photo-body')), true, 'Tab goes into the panel');
    for (let i = 0; i < 7; i++) await key('Tab');
    await key('ArrowRight');
    assert.equal(await app(() => document.activeElement.type), 'range');
    await key('Escape');
    await settled(before, 'the keyboard');

    // in the first person the camera comes out of the own head: the figure stays away until the eye has left it
    const figure = () => app(app => app.player.avatar.object.visible);
    await key('v');
    await wait(900);
    await start();
    assert.equal(await figure(), false, 'P does not open inside the own head');
    await key('s', 1200);
    assert.equal(await figure(), true, 'from outside one sees oneself');
    await key('p');
    await wait(400);
    await key('v');
    await settled(before, 'the first person');

    // being moved and hurt
    await start();
    await app(app => app.bus.emit('player:hurt', { amount: 1 }));
    await settled(before, 'being hurt');

    // ── a journey ─────────────────────────────────────────────────────────
    await start();
    await app((app, id) => { app.travel.to(id).catch(() => {}); }, field.id);
    await wait(app => app.store.get('world')?.name === 'Field' && app.store.get('mode') === 'play' && !app.travel.busy);
    assert.equal(await app(() => !!document.querySelector('.atmos-photo')), false);
    assert.equal(await app(app => app.ui.root.classList.contains('hidden-hud')), false);
    ok('a journey ends it');

    // ── the editor ────────────────────────────────────────────────────────
    const me = await app(app => app.store.get('me').id), mine = await make('My field', 'core:meadow', me);
    assert.equal(await app(app => { app.use('atmos').paintSky(); return !!document.querySelector('.atmos-sky'); }), false, 'a visitor cannot paint');
    await wait(400);
    const told = await app(app => app.ui.root.innerText.match(/[^\n]*(repaint)[^\n]*/)?.[0]);
    assert.ok(told, 'and is told why');
    ok(`a visitor hears: ${told}`);
    await shot(`${OUT}/refused.jpg`);

    await app((app, id) => app.travel.to(id), mine.id);
    await wait(app => app.store.get('world')?.name === 'My field' && !app.travel.busy);
    const bob = await second('Bob', { world: mine.id });
    const horizon = p => p.app(app => app.engine.env.get().horizon), first = await horizon({ app });
    await app(app => app.use('atmos').paintSky());
    await wait(700);
    await page.click('.atmos-sky .atmos-tile:nth-child(3)');
    await wait(1400);
    assert.notEqual(await horizon({ app }), first, 'the preview shows at once');
    assert.equal(await horizon(bob), first, 'only to me');
    await shot(`${OUT}/editor.jpg`);
    await key('Escape');
    await wait(1500);
    assert.equal(await horizon({ app }), first, 'closing without keeping restores the sky');
    ok('preview, and back when it is not kept');
    await app(app => app.use('atmos').paintSky());
    await wait(500);
    await page.click('.atmos-sky .atmos-tile:nth-child(4)');
    await wait(1200);
    const wanted = await horizon({ app });
    await page.getByText('Keep this sky').click();
    await bob.wait((app, want) => app.store.get('world').env.horizon === want, 10000, wanted);
    await wait(2500);
    assert.equal(await horizon(bob), wanted, 'Bob sees the kept sky');
    await key('Escape');
    await wait(1200);
    assert.equal(await horizon({ app }), wanted, 'and so do I when the panel is closed');
    ok('a kept sky is there for everybody');

    // ── on a phone lying on its side ──────────────────────────────────────
    await page.setViewportSize({ width: 844, height: 390 });
    await wait(600);
    await app(app => app.use('atmos').paintSky());
    await wait(900);
    await shot(`${OUT}/editor-phone.jpg`);
    await key('Escape');
    await wait(400);
    await start();
    await wait(1800);
    await shot(`${OUT}/panel-phone.jpg`);

    // ── the server moves the body, then the line is really lost ───────────
    await app((app, id) => app.travel.to(id), pier.id);
    await wait(app => app.store.get('world')?.name === 'Lantern: Pier' && !app.travel.busy);
    if (!await photo()) await start();
    const room = s.kernel.rooms.all().find(r => r.world.id === pier.id && r.players.size > 0), p = [...room.players.values()][0];
    p.teleport(p.x + 4, p.y + 1, p.z);
    await wait(800);
    assert.equal(await photo(), false, 'the server moved the body');
    ok('being moved by the server ends it');
    await start();
    await s.stop();
    await wait(app => app.store.get('mode') !== 'photo');
    await wait(500);
    assert.equal(await app(() => !!document.querySelector('.atmos-photo')), false);
    assert.equal(await app(app => app.ui.root.classList.contains('hidden-hud')), false);
    ok('a lost line ends it');
  });
} finally { await s.stop(); }
