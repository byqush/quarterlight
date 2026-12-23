// The promise of the whole place in one test: make a world, build in it, show it to somebody, keep strangers' hands off it, and find it again tomorrow.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TMP, sleep } from '../tools/lib-args.mjs';
import { server } from '../tools/testkit.mjs';
import { play } from '../tools/play.mjs';

const data = path.join(TMP, `building-test-${process.pid}`);
let s = null;
after(async () => { await s?.stop(); fs.rmSync(data, { recursive: true, force: true }); });

const HERE = [68, 40, 60];                                     // on the platform of the template "One Lamp"
const LAMP = [HERE[0] + 1.5, HERE[1] + 0.5, HERE[2] + 0.5];    // the air beside the block

test('a world of my own: built, seen, protected and still there after a restart', async () => {
  s = await server({ data });
  let slug = '', teal = 0, brick = 0;
  await play({ server: s, name: 'Ann', quality: 1 }, async ({ app, wait, second }) => {
    const { kernel } = s, id = await app(a => a.store.get('me').id);
    ({ slug } = await kernel.worlds.create({ name: 'Lamp of Ann', template: 'core:void', ownerId: id, visibility: 'public' }));
    teal = kernel.reg.blocks.get('core:neon-teal').num;
    brick = kernel.reg.blocks.get('core:brick-red').num;

    await app((a, w) => a.travel.to(w), slug);
    await wait(() => window.QL_READY);
    assert.equal(await app(a => a.store.get('role')), 'owner');
    assert.equal(await app(a => a.player.can('build')), true);
    const bob = await second('Bob', { world: slug });
    assert.equal(await bob.app(a => a.player.can('build')), false);

    const light = p => p.app((a, at) => [...a.voxels.light(...at)], LAMP), dark = await light(bob);
    const [x, y, z] = HERE;
    await app((a, cells) => a.voxels.edit(cells), [x, y, z, teal, x, y + 1, z, brick]);
    assert.equal(await app((a, at) => a.voxels.get(...at), HERE), teal, 'the builder sees it at once');
    await bob.wait((a, [at, cell]) => a.voxels.get(...at) === cell, 3000, [HERE, teal]);
    for (const who of [{ app }, bob]) {
      for (let i = 0; i < 40 && (await light(who))[1] < dark[1] + 0.3; i++) await sleep(50);
      const now = await light(who);
      assert.ok(now[1] > dark[1] + 0.3 && now[1] > now[0], `the lamp shines teal: ${dark} became ${now}`);
    }

    const guess = await bob.app((a, at) => { a.voxels.edit([...at, 0]); return a.voxels.get(...at); }, HERE);
    assert.equal(guess, 0, 'the page answers before the server does');
    await bob.wait((a, [at, cell]) => a.voxels.get(...at) === cell, 3000, [HERE, teal]);
    await bob.wait(() => /owner/i.test([...document.querySelectorAll('.toast')].map(t => t.innerText).join(' ')), 3000);      // and it says why
    assert.equal(kernel.rooms.ofUser(id).voxels.get(...HERE), teal);

    await app((a, at) => a.voxels.edit([at[0], at[1] + 1, at[2], 0]), HERE);
    await bob.wait((a, at) => a.voxels.get(at[0], at[1] + 1, at[2]) === 0, 3000, HERE);
  });

  await s.stop();
  s = await server({ data });
  const cy = await s.client({ name: 'Cy' });
  await cy.enter(slug);
  assert.equal(cy.cell(...HERE), teal);
  assert.equal(cy.cell(HERE[0], HERE[1] + 1, HERE[2]), 0);
  assert.equal((await cy.edit([...HERE, 0])).ok, false);
});
