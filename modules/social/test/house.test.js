// The rules of the house that no single part owns: who may know where somebody is, and what others are told about a person.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { server } from '../../../tools/testkit.mjs';

let s, k, count = 0;
const circles = {}, muted = new Map();

before(async () => {
  s = await server({ only: ['core', 'social'] });
  k = s.kernel;
  // As the accounts module answers: the circle "friends" knows nothing of parties and Rows.
  k._provide(null, 'accounts', {
    allows: (to, what, from) => { const c = circles[`${to} ${what}`] ?? 'everyone'; return c === 'everyone' || (c === 'friends' && k.use('social').friends(to).includes(from)); },
    muted: id => muted.get(id) ?? false,
  });
});
after(() => s?.stop());

const person = async world => {
  const c = await s.client({ name: `Guest ${++count}`, keepChunks: false });
  await c.enter(world ?? 'overglass');
  return c;
};
const world = name => k.worlds.create({ name, template: 'core:studio', ownerId: null, visibility: 'public' });
async function party(a, b) {
  await a.request('social.party.invite', { to: b.me.id });
  const { party: id } = await b.next('social.party.invited', d => !d.off);
  await b.request('social.party.answer', { party: id, yes: true });
}
const mate = (d, c) => d.party?.members.find(m => m.id === c.me.id);

test('a person as others get them never carries the id of a world', async () => {
  const [a, b] = [await person(), await person((await world('Tin Garden')).id)];
  const { person: found } = await a.request('social.friend.find', { name: b.me.name });
  assert.equal(found.online, true);
  assert.equal('worldId' in found, false);
  await party(a, b);
  const seen = mate(await a.next('social.party', d => mate(d, b)), b);
  assert.equal('worldId' in seen, false);
  assert.equal(seen.place.world.name, 'Tin Garden');
});

test('the choice "friends" includes the party, and the switch hides the place from it at once', async () => {
  const [a, b] = [await person(), await person((await world('Quiet Pier')).id)];
  circles[`${b.me.id} where`] = 'friends';
  await party(a, b);
  assert.equal(mate(await a.next('social.party', d => mate(d, b)), b).place.world.name, 'Quiet Pier');

  a.clear();
  await b.request('social.share', { on: false });
  const hidden = mate(await a.next('social.party', d => mate(d, b), 1500), b).place;
  assert.deepEqual([hidden.state, hidden.world, hidden.join], ['online', null, false]);
  assert.equal(k.use('social').shows(a.me.id, b.me.id), false, 'other modules get the same answer');

  a.clear();
  await b.request('social.share', { on: true });
  assert.equal(mate(await a.next('social.party', d => mate(d, b), 1500), b).place.join, true);
});

test('the Row hears of the switch too', async () => {
  const [a, b] = [await person(), await person((await world('Slate Roof')).id)], look = {};
  k.users.get(a.me.id).guest = false;
  k.users.get(a.me.id).role = 'user';
  await a.request('social.row.found', { name: 'The Late Tram', tag: 'TRAM', motto: '', look });
  await a.request('social.row.invite', { to: b.me.id });
  const { row } = await b.next('social.row.invited');
  await b.request('social.row.answer', { row: row.id, yes: true });
  await a.next('social.row', d => d.row?.members.some(m => m.id === b.me.id));
  a.clear();
  await b.request('social.share', { on: false });
  const { places } = await a.next('social.row.places', null, 2500);
  assert.equal(places[b.me.id].world, null);
});

test('whoever is muted reads why, in the words of the accounts module', async () => {
  const a = await person();
  muted.set(a.me.id, { until: 1, reason: 'x', say: 'You are muted for ten minutes. The reason: shouting.' });
  await assert.rejects(a.request('social.say', { channel: 'here', text: 'hello' }), /ten minutes/);
  muted.set(a.me.id, true);
  await assert.rejects(a.request('social.say', { channel: 'here', text: 'hello' }), /still read along/);
});

test('no style of this module begins with a class of state: the page itself is "is-open" while any panel is', () => {
  const folder = new URL('../client/styles/', import.meta.url);
  for (const name of fs.readdirSync(folder)) {
    const css = fs.readFileSync(new URL(name, folder), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors] of css.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)) {
      for (const one of selectors.replace(/\([^()]*\)/g, '').split(',')) assert.doesNotMatch(one.trim(), /^\.is-/, `${name}: ${one.trim()}`);
    }
  }
});

test('lists of people in this world leave out whoever is hidden on this screen', () => {
  const folder = new URL('../client/', import.meta.url);
  for (const name of ['friends-pages.js', 'party-page.js', 'rows-page.js']) assert.doesNotMatch(fs.readFileSync(new URL(name, folder), 'utf8'), /players\.all\(/, `${name} takes kit.around()`);
});
