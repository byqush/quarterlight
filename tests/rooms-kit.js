// What the tests of rooms share: a small module of its own, a server that runs only that, and people in a world.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { server, sleep } from '../tools/testkit.mjs';
import { BODY } from '../shared/constants.js';
import { makeCell } from '../shared/cells.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(ROOT, '.tmp'), { recursive: true });
export const TMP = mkdtempSync(join(ROOT, '.tmp', 'server-rooms-'));
test.after(() => rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

export const GROUND = 8;                        // feet stand at this height in the test worlds
export const SPAWN = [64, GROUND, 64];

export const files = {
  'module.json': JSON.stringify({ id: 'kit', title: 'Kit' }),
  'shared/index.js': `
    export default function (reg) {
      reg.props.addAll([
        { id: 'kit:lamp', title: 'Lamp', category: 'Test', size: [1, 3, 1], data: { color: '#ffffff', on: true }, schema: { color: 'color', on: 'bool' } },
        { id: 'kit:button', title: 'Button', category: 'Test', size: [1, 1, 1], use: 'Press', range: 3, data: { presses: 0 } },
        { id: 'kit:picky', title: 'Picky', category: 'Test', size: [1, 1, 1] },
        { id: 'kit:secret', title: 'Secret', category: 'Test', size: [1, 1, 1], hidden: true },
      ]);
    }`,
  'server/worlds.js': `
    const ground = w => ({ top: w.block('core:grass'), under: w.block('core:dirt'), base: w.block('core:stone') });
    const flat = w => { w.terrain(() => ${GROUND}, ground(w)); w.spawn(${SPAWN}, 1); w.mark('corner', 20, ${GROUND}, 20); w.mark('_secret', 100, ${GROUND}, 100); };
    export default function (reg) {
      reg.templates.addAll([
        { id: 'kit:flat', title: 'Flat', blurb: 'Flat.', version: 1, size: [4, 2, 4], generate: flat },
        { id: 'kit:hub', title: 'Hub', blurb: 'Home.', version: globalThis.KIT_HUB ?? 1, size: [4, 2, 4], system: { slug: 'overglass', name: 'Overglass' },
          generate(w) { flat(w); w.prop('kit:button', 60, ${GROUND}, 60); } },
        { id: 'kit:hills', title: 'Hills', blurb: 'Hills.', version: 1, size: [8, 3, 8],
          generate(w) { w.terrain((x, z) => 40 + w.noise.fbm2(x / 90, z / 90, 4) * 22, { ...ground(w), water: w.block('core:water'), level: 34 }); } },
      ]);
    }`,
  'server/index.js': `
    export default { setup(k) {
      const seen = globalThis.KIT = { opened: 0, removed: 0, ticks: 0 };
      k.props.handle('kit:button', {
        open() { seen.opened++; }, remove() { seen.removed++; }, tick() { seen.ticks++; },
        use(room, prop, player, payload) { room.props.update(prop.id, { data: { presses: prop.data.presses + 1 } }); return { by: player.name, payload }; },
      });
      k.props.handle('kit:picky', { place: () => false });
      k.ents.define('kit:cart', { maxSpeed: 20 });
      k.net.on('kit.slow', { room: true }, ctx => {
        const off = ctx.room.onTick(() => { const t = performance.now(); while (performance.now() - t < 6); });
        ctx.room.after(2500, off);
        return {};
      });
    } };`,
};
export const MODULES = join(TMP, 'modules');
for (const [name, text] of Object.entries(files)) {
  mkdirSync(dirname(join(MODULES, 'kit', name)), { recursive: true });
  writeFileSync(join(MODULES, 'kit', name), text);
}

export const start = (opts = {}) => server({ modulesDir: MODULES, ...opts });
export const until = async (fn, what, ms = 4000) => {
  const end = performance.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (performance.now() > end) assert.fail(`waited ${ms} ms for ${what}`);
    await sleep(20);
  }
};
/** A world of Ann's own, with everybody named in it. */
export async function meeting(s, names = ['Ann'], opts = {}) {
  const people = [];
  for (const name of names) people.push(await s.client({ name }));
  const world = await s.kernel.worlds.create({ name: `Garden ${s.kernel.worlds.list().length}`, template: 'kit:flat', ownerId: people[0].me.id, visibility: 'public', ...opts });
  for (const p of people) await p.enter(world.slug);
  return { world, people, room: s.kernel.rooms.byWorld(world.id)[0] };
}
export const stone = s => makeCell(s.kernel.reg.blocks.get('core:stone').num);
/** Walks like a browser: 20 reports a second along x. */
export async function walk(c, metres, speed = BODY.sprint, opts = {}) {
  const step = speed / 20, { x, y, z } = c.you;
  let done = 0;
  for (let next = performance.now(); done < metres; next += 50) {
    done = Math.min(metres, done + step);
    c.move(x + done, y, z, { vx: speed, ...opts });
    await sleep(Math.max(0, next + 50 - performance.now()));
  }
}
export const refusals = c => c.got('you.warp').filter(w => w.reason === 'refused').length;
