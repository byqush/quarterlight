// Where is the race? Every open world of the house says what one does there, is found with the words people type, has a poster, and a place in the sky where
// its name can be read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { arrange, nextLight, view } from '../client/atlas/layout.js';
import { posterOf } from '../client/core/posters.js';
import { HOUSE, houseAt, houseOf, means } from '../shared/house.js';
import { TAGS } from '../shared/messages.js';

/** What somebody types, and the place that must stand first. */
const ASKED = {
  race: 'chutes', races: 'chutes', racing: 'chutes', kart: 'chutes', 'go kart': 'chutes', drive: 'chutes', driving: 'chutes', cars: 'chutes', 'where is the race?': 'chutes', 'where\'s the race': 'chutes', 'how do I race': 'chutes', 'unwinding mile': 'chutes', Chutes: 'chutes',
  fight: 'breakers', arena: 'breakers', fighting: 'breakers', battle: 'breakers', 'The Breakers': 'breakers',
  club: 'float', dance: 'float', dancing: 'float', music: 'float', party: 'float',
  arcade: 'tuppenny', games: 'tuppenny', game: 'tuppenny', play: 'tuppenny', 'play a game': 'tuppenny',
  climb: 'proving-stairs', jump: 'proving-stairs', parkour: 'proving-stairs', story: 'repair-shop', puzzle: 'first-light', quiet: 'night-bus', film: 'picture-house', movies: 'picture-house',
};

test('worlds: the atlas knows where the race is', async t => {
  const s = await server({}), { kernel: k } = s;
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), list = d => ann.request('worlds.list', { tab: 'bright', ...d }), slugs = answer => answer.cards.map(card => card.slug);
  await ann.enter('overglass');

  await t.test('the table names exactly the open worlds of the house', () => {
    const open = k.worlds.list({ visibility: 'public', system: true }).map(x => x.slug).sort();
    assert.deepEqual(HOUSE.map(x => x.slug).sort(), open);
    // Every browser gets the table, so a world somebody should find by themselves must not stand in it.
    const text = JSON.stringify(HOUSE).toLowerCase();
    for (const x of k.worlds.list({ system: true })) if (x.visibility !== 'public') assert.ok(!text.includes(x.slug) && !text.includes(x.name.toLowerCase()), x.slug);
    for (const x of HOUSE) {
      assert.match(x.does, /^[A-Z][a-z]+$/, x.slug);
      assert.ok(x.tags.length && x.tags.every(tag => TAGS.includes(tag)), x.slug);
      assert.equal(typeof posterOf({ system: true, slug: x.slug }), 'function', `${x.slug} has a poster`);
    }
  });

  await t.test('with any word a normal person would type', async () => {
    for (const [search, slug] of Object.entries(ASKED)) assert.equal(slugs(await list({ search }))[0], slug, search);
    const cy = await s.client({ name: 'Cy' });                                                    // nobody may ask this fast for long
    await cy.enter('overglass');
    for (const [tag, slug] of [['race', 'chutes'], ['club', 'float'], ['fight', 'breakers'], ['game', 'tuppenny'], ['story', 'repair-shop']]) assert.equal(slugs(await cy.request('worlds.list', { tab: 'bright', tag }))[0], slug, tag);
    assert.equal((await list({ search: 'raccoon' })).total, 0);
    assert.equal((await list({ search: '???' })).total, 0, 'nothing to go by is not everything');
  });

  await t.test('and before the brightest worlds of players', async () => {
    const bob = await s.client({ name: 'Bob' }), list = d => bob.request('worlds.list', { tab: 'bright', ...d });          // nobody may ask this fast for long
    await bob.enter('overglass');
    for (let i = 0; i < 3; i++) (await k.worlds.create({ name: `Race Track ${i}`, template: 'core:void', ownerId: ann.me.id, visibility: 'public', size: [1, 1, 1], tags: ['race'] })).glow = 0.9;
    const halls = HOUSE.filter(x => x.hall).map(x => x.slug);
    assert.deepEqual(slugs(await list({})).slice(0, 5), halls);
    assert.deepEqual(slugs(await list({ search: 'race' })).slice(0, 2), ['chutes', 'race-track-2']);
    assert.deepEqual(slugs(await list({ search: 'race track 0' })), ['race-track-0']);
    (await k.worlds.create({ name: 'My Track', template: 'core:void', ownerId: ann.me.id, visibility: 'public', size: [1, 1, 1] })).glow = 0.1;
    assert.equal(slugs(await list({ search: 'my track' }))[1], 'my-track', 'its own name brings a world before brighter ones, small words or not');
    assert.equal(slugs(await list({ sort: 'glow' }))[0], 'race-track-2', 'who asks for an order gets that order');
    assert.deepEqual(slugs(await list({ tab: 'house' })), HOUSE.map(x => x.slug));
    await k.worlds.create({ name: 'Still Dark', template: 'core:void', ownerId: ann.me.id, visibility: 'public', size: [1, 1, 1] });
    const all = slugs(await list({ limit: 60 }));
    assert.ok(all.indexOf('still-dark') > all.indexOf('proving-stairs'), 'a dark sign stands behind every lit one');
    const one = (await bob.request('worlds.card', { world: 'chutes' })).card;
    assert.deepEqual([houseOf(one).does, one.tags], ['Race', ['race', 'game']]);
  });

  await t.test('a player\'s world is never taken for a place of the house', () => {
    assert.equal(houseOf({ slug: 'chutes', system: false }), null);
    assert.equal(posterOf({ slug: 'chutes', system: false }), null);
  });
});

test('worlds: part of a word is enough, another word is not', () => {
  const race = houseAt('chutes');
  for (const word of ['rac', 'race', 'races', 'racer', 'karts']) assert.ok(means(race, word), word);
  for (const word of ['cartoon', 'racket', 'trace']) assert.ok(!means(race, word), word);
});

/** Pixels each name is wide at the usual size of letters, measured in the browser. */
const WIDE = { tuppenny: 90, chutes: 72, breakers: 85, float: 60, 'repair-shop': 105, 'proving-stairs': 117, 'first-light': 67, 'picture-house': 118, 'light-library': 110, 'night-bus': 89, 'desire-lines': 79, 'round-the-clock': 140, 'model-room': 106 };

test('worlds: every name of the house can be read in the sky', () => {
  const lights = [{ id: 'hub', slug: 'overglass', name: 'Overglass', hub: true }, ...HOUSE.filter(x => x.at).map(({ slug }) => ({ id: slug, slug, name: slug }))]
    .map(l => ({ ...l, house: true, lit: true, glow: 0 }));
  assert.equal(lights.length, HOUSE.length, 'every place but the city itself stands somewhere');
  const sky = arrange(lights);
  // Windows as they are on a large screen, a laptop and a phone: width, height without the roofs, how far out the first look may go. The numbers are those of sky.js.
  for (const [w, h, least] of [[1550, 672, 0.22], [1320, 520, 0.22], [366, 582, 0.32]]) {
    const eye = view(sky, w, h, least, 1.05), line = 14.7, r = Math.min(92, Math.max(24, 46 * 1.15 * eye.z ** 0.55)), boxes = [['Overglass', -r - 40, -r - 4, r + 40, r + line * 1.9]];
    for (let i = 1; i < sky.n; i++) {
      const half = WIDE[lights[i].slug] / 2 + 7, edge = w / 2 - half - 4, x = Math.min(edge, Math.max(-edge, sky.x[i] * eye.z)), y = sky.y[i] * eye.z + 9.3 * 1.35 * Math.min(1.7, Math.max(0.72, eye.z ** 0.3));
      boxes.push([lights[i].name, x - half, y, x + half, y + line * 1.15 * 1.8]);
      assert.ok(boxes.at(-1)[4] < h / 2 - 10, `${lights[i].name} stands behind the roofs in a window of ${w} by ${h}`);
    }
    for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(a[1] >= b[3] || b[1] >= a[3] || a[2] >= b[4] || b[2] >= a[4], `${a[0]} lies on ${b[0]} in a window of ${w} by ${h}`);
  }
  const seen = new Set([0]), open = [0];
  while (open.length) { const i = open.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = nextLight(sky, i, sky.x[i], sky.y[i], dx, dy); if (j >= 0 && !seen.has(j)) { seen.add(j); open.push(j); } } }
  assert.equal(seen.size, sky.n, 'and every one is reached with the arrow keys');
});
