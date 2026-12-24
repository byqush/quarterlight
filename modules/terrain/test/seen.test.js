// What judges could not see, or saw too much of: a pane of clear glass, and the soil on the side of a half step. Looks at real pixels.
// QL_KERNEL=<folder> tries other kernel files, as --base does in speed.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openBrowser, openPlayer } from '../../../tools/lib-browser.mjs';
import { server as startKit } from '../../../tools/testkit.mjs';
import { patched, setView } from './speed.mjs';

const FLOOR = 8;

/** Colours of a part of the picture in the middle of the screen, as [r, g, b] per pixel. */
async function pixels(player, [x, y, width, height]) {
  const png = await player.page.screenshot({ clip: { x, y, width, height } });
  return player.app(async (_, base64) => {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0)), image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, image.width, image.height), out = [];
    for (let i = 0; i < data.length; i += 4) out.push([data[i], data[i + 1], data[i + 2]]);
    return out;
  }, png.toString('base64'));
}

test('a finished window of clear glass is told from a hole at ten metres, and a half step of grass is green', async () => {
  const server = await startKit({ only: ['core', 'terrain'] });
  let browser = null;
  try {
    const { kernel } = server, num = name => kernel.reg.blocks.get(`core:${name}`).num, half = 1 << 10;                 // shape 1: a slab
    const world = await kernel.worlds.create({ name: 'Panes', template: 'core:studio', ownerId: null, size: [4, 2, 4], visibility: 'public' }), room = await kernel.rooms.open(world.id, { keep: true });
    const box = (x0, y0, z0, x1, y1, z1, c) => { const cells = []; for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells.push(x, y, z, c); room.edit(cells); };
    box(30, FLOOR, 40, 50, FLOOR + 6, 40, num('plaster-dusk'));
    box(39, FLOOR + 2, 40, 41, FLOOR + 4, 40, 0);
    box(20, FLOOR, 70, 60, FLOOR, 72, num('grass') | half);
    browser = await openBrowser({});
    const player = await openPlayer(patched(browser, process.env.QL_KERNEL), server, { world: world.slug ?? world.id, size: [800, 600], quality: 2, hud: false, still: true });
    const look = async view => { await player.app(setView, view); await player.wait(app => app.voxels._stats().waiting === 0, 30000); await new Promise(go => setTimeout(go, 900)); };
    await player.app(app => app.engine.env.override('seen', { time: 12.5, clouds: 0, wind: [0, 0] }, { priority: 1000, fade: 0 }));

    // The hole is 3 m wide and 10 m away: 128 of 600 pixels at 70 degrees, a little more at less.
    await look({ eye: [40.5, FLOOR + 3.5, 30], look: [40.5, FLOOR + 3.5, 40] });
    const place = [345, 245, 110, 110], hole = await pixels(player, place);
    box(39, FLOOR + 2, 40, 41, FLOOR + 4, 40, num('glass'));
    await new Promise(go => setTimeout(go, 600));
    await look({ eye: [40.5, FLOOR + 3.5, 30], look: [40.5, FLOOR + 3.5, 40] });
    const pane = await pixels(player, place);
    // An even veil over the picture is what nobody noticed. Counted are pixels that differ from the usual change of the pane: streaks and lines.
    const change = pane.map((p, i) => p[0] + p[1] + p[2] - hole[i][0] - hole[i][1] - hole[i][2]), usual = [...change].sort((a, b) => a - b)[change.length >> 1];
    const marks = change.filter(c => Math.abs(c - usual) > 24).length / change.length;

    await look({ eye: [40, FLOOR + 0.6, 67], look: [40, FLOOR + 0.25, 70] });
    // The film of the evening is warm, so grass is where green nearly reaches red. Soil has a third less.
    const side = await pixels(player, [340, 288, 120, 24]), green = side.filter(([r, g]) => g > r * 0.88).length / side.length;
    assert.deepEqual(player.errors, []);
    console.log(`marks on the pane ${marks.toFixed(3)}, green on the half step ${green.toFixed(2)}`);
    assert.ok(marks > 0.07, `only ${(marks * 100).toFixed(1)} % of the pane shows that it is there`);
    assert.ok(green > 0.7, `only ${(green * 100).toFixed(0)} % of the side of a slab of grass is green`);
  } finally {
    await browser?.close().catch(() => {});
    await server.stop();
  }
});
