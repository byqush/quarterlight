// The coin is shared: whoever stands there reads who lights the world, the party of the owner goes along to the city, and one arrival is one message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { TIME } from '../server/ignite.js';
import { TELL } from '../shared/messages.js';

test('worlds: the coin while others stand beside', async t => {
  const s = await server({ only: ['core', 'worlds', 'social'] }), { kernel } = s;
  t.after(() => s.stop());
  const where = c => kernel.rooms.ofUser(c.me.id)?.world.id, body = c => kernel.rooms.playerOf(c.me.id), hub = kernel.worlds.bySlug('overglass').id;
  const [ann, ben, cy] = await Promise.all(['Ann', 'Ben', 'Cy'].map(name => s.client({ name })));
  const all = [ann, ben, cy], moves = c => c.got('social.party.move').filter(d => d.world?.id === hub);
  await ann.request('social.party.invite', { to: ben.me.id });
  await ben.request('social.party.answer', { party: (await ben.next('social.party.invited', d => !d.off)).party, yes: true });
  /** A new world of Ann with all three in it, and nothing said yet. */
  async function meet(name) {
    const { id } = await kernel.worlds.create({ name, template: 'core:studio', ownerId: ann.me.id, seed: 3, visibility: 'public' });
    for (const c of all) await c.enter(id);
    await ben.request('social.party.stay').catch(() => {});
    await sleep(50);
    for (const c of all) c.clear();
    return id;
  }

  await t.test('everybody hears whose coin it is, and the party goes along without the countdown', async () => {
    const id = await meet('Lantern Corner');
    await ann.request('worlds.ignite', { world: id });
    const [mine, theirs] = await Promise.all([ben.next(TELL.lit), cy.next(TELL.lit)]);
    assert.deepEqual([mine.by.name, mine.card.name, mine.along, theirs.along], ['Ann', 'Lantern Corner', true, false]);
    await ann.enter('overglass');
    assert.equal((await ben.next(TELL.ride)).card.id, id);
    await sleep(150);
    assert.deepEqual([moves(ben).length, cy.got(TELL.ride).length], [0, 0], 'nobody is asked twice for the same way');
    const name = ben.next(TELL.ignited, d => d.card.id === id);
    await ben.request('worlds.see', { world: id, go: true });
    assert.equal(where(ben), hub);
    assert.ok(Math.hypot(body(ben).x - body(ann).x, body(ben).z - body(ann).z) < 3.5, 'beside the owner');
    assert.equal((await name).by.name, 'Ann');
    assert.equal(where(cy), id, 'who is no party of hers stays');
    await cy.request('worlds.see', { world: id, go: true });
    assert.equal(where(cy), hub);
  });

  await t.test('an owner who lands when the name is up already still brings the party, and for them it goes up once more', async () => {
    const id = await meet('Late Quay'), { wait } = TIME, risen = c => c.got(TELL.ignited).filter(d => d.card.id === id).length;
    await cy.enter('overglass');
    TIME.wait = 100;                                                              // a page that was loaded anew in the middle of the ceremony takes longer than that
    try { await ann.request('worlds.ignite', { world: id }); } finally { TIME.wait = wait; }
    assert.equal((await ben.next(TELL.lit)).along, true);
    await cy.next(TELL.ignited, d => d.card.id === id);
    await sleep(100);
    assert.equal(risen(ann) + risen(ben), 0, 'neither of them was there');
    await ann.enter('overglass');
    assert.equal((await ben.next(TELL.ride)).card.id, id, 'nobody who was told "You go along" is left behind');
    const { at } = await ann.next(TELL.ignited, d => d.card.id === id);
    await ben.request('worlds.see', { world: id, go: true });
    assert.equal((await ben.next(TELL.ignited, d => d.card.id === id)).at, at, 'they see it at the same moment');
    assert.equal(where(ben), hub);
    assert.deepEqual([moves(ben).length, risen(cy)], [0, 0], 'no question of the party, and nobody else is told twice');
    await ann.enter(id); await ann.enter('overglass');
    await sleep(150);
    assert.deepEqual([ben.got(TELL.ride).length, risen(ann)], [0, 0], 'once');
  });

  await t.test('whoever stays is not taken, and the owner hears it', async () => {
    const id = await meet('Long Pier');
    await ann.request('worlds.ignite', { world: id });
    await ben.next(TELL.lit);
    await ben.request('worlds.see', { world: id, go: false });
    await ann.next('notice', d => /Ben stays behind this time/.test(d.text));
    await cy.request('worlds.see', { world: id, go: false });
    await ann.enter('overglass');
    await sleep(150);
    assert.deepEqual([where(ben), ben.got(TELL.ride).length], [id, 0]);
    assert.ok(!ann.got('notice').some(d => /Cy/.test(d.text)));
  });

  await t.test('who does not travel with the party is only offered the way', async () => {
    const id = await meet('Salt Yard');
    await ben.request('social.party.follow', { on: false });
    await ann.request('worlds.ignite', { world: id });
    assert.equal((await ben.next(TELL.lit)).along, false);
  });

  await t.test('an invitation is told only to an owner who is not there', async () => {
    const { id } = await kernel.worlds.create({ name: 'Small Den', template: 'core:studio', ownerId: ann.me.id, seed: 3 });
    const { invites: [{ code }] } = await ann.request('worlds.invite', { world: id, role: 'visitor', days: 2 }), notes = () => ann.got('notice').filter(d => /with your invitation/.test(d.text)).length;
    await ann.enter(id);
    ann.clear();
    await ben.request('worlds.redeem', { code });
    await sleep(80);
    assert.equal(notes(), 0, 'she sees him come');
    await ann.enter('overglass');
    await cy.request('worlds.redeem', { code });
    await sleep(80);
    assert.equal(notes(), 1);
  });
});
