// Names for colours, and the unfinished look that waits in the browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COLORS } from '../shared/dyes.js';
import { NAME_COLORS, colourName, isNamed } from '../shared/colours.js';
import { SLOTS } from '../shared/closet.js';
import { pack, unpack } from '../client/mirror/keep.js';
import { SKINS, DREAM_SKINS, HAIR_COLORS, DREAM_HAIR, EYE_COLORS, normalizeRecipe, randomRecipe } from '../../../client/kernel/avatars-recipe.js';

const FIELDS = { dyes: COLORS, 'names above heads': NAME_COLORS, skin: [...SKINS, ...DREAM_SKINS], hair: [...HAIR_COLORS, ...DREAM_HAIR], eyes: EYE_COLORS };

test('every colour of a field has a name of its own, and no two in a field share one', () => {
  const editor = fs.readFileSync(new URL('../client/mirror/editor.js', import.meta.url), 'utf8');
  const own = [...editor.matchAll(/\[\s*('#[0-9a-f]{6}'(?:,\s*'#[0-9a-f]{6}')+)\s*\]/g)].map(m => m[1].match(/#[0-9a-f]{6}/g));
  assert.equal(own.length, 5, 'the coats and the lights of editor.js');
  for (const [field, list] of [...Object.entries(FIELDS), ...own.map((list, i) => [`editor ${i}`, list])]) {
    for (const c of list) assert.ok(isNamed(c), `${field}: ${c} has no name`);
    const names = list.map(colourName);
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], `${field}: a name twice`);
  }
});

test('a colour without a name is called after its neighbour, never by its code', () => {
  assert.equal(colourName('#FF7A3D'), 'Ember');
  assert.equal(colourName('#39d5c3'), 'Like Teal');
  for (const odd of [null, '', 'red', '#12', {}]) assert.equal(colourName(odd), 'Some colour');
});

test('names above heads are called as on the account page', () => {
  const page = fs.readFileSync(new URL('../../accounts/client/card-edit.js', import.meta.url), 'utf8');
  const theirs = [...page.matchAll(/\['(#[0-9a-f]{6})', '([^']+)'\]/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(NAME_COLORS.map(c => [c, colourName(c)]), theirs);
});

const wear = Object.fromEntries(SLOTS.map(s => [s.id, null])), { worn, ...look } = randomRecipe(5);

test('an unfinished first look comes back whole, however long it took', () => {
  const what = { draft: { look, wear: { ...wear, hat: { item: 'avatars:lamp-cap', stack: 'abc' } } }, first: true, tab: 'hair', sign: { colour: NAME_COLORS[3], initials: 'VER' } };
  assert.deepEqual(unpack(pack(what, 0), normalizeRecipe, 1e12), what);
});

test('a change of clothes is forgotten after a day', () => {
  const text = pack({ draft: { look, wear }, first: false, tab: 'closet', sign: null }, 1000);
  assert.equal(unpack(text, normalizeRecipe, 1000 + 3600e3).tab, 'closet');
  assert.equal(unpack(text, normalizeRecipe, 1000 + 25 * 3600e3), null);
});

test('broken notes do no harm', () => {
  for (const text of ['', 'null', '[]', '{', '{"first":true}', '{"first":true,"look":{"kind":7}}']) assert.equal(unpack(text, normalizeRecipe), null);
  const odd = unpack(JSON.stringify({ first: true, look: { kind: 'dragon', skin: 'x' }, wear: { hat: 5, nose: { item: 'a' }, top: { item: 'b', stack: 9 } }, sign: { colour: 'red', initials: 'abcdef' }, tab: {} }), normalizeRecipe);
  assert.equal(odd.draft.look.kind, 'human');
  assert.deepEqual(odd.draft.wear, { ...wear, top: { item: 'b', stack: null } });
  assert.deepEqual(odd.sign, { colour: null, initials: 'ABC' });
  assert.equal(odd.tab, null);
});
