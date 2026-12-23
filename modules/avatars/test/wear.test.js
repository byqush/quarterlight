import test from 'node:test';
import assert from 'node:assert/strict';
import { WEARABLES } from '../shared/wearables.js';
import { createWear, PIECES } from '../client/wear/index.js';
import { definePiece, pieceOf, fits } from '../../../client/kernel/avatars-pieces.js';
import { sculpt, MAX_TRIANGLES } from '../../../client/kernel/avatars-figure.js';
import { PARTS } from '../../../client/kernel/avatars-recipe.js';
import { BONES } from '../../../client/kernel/avatars-rig.js';

createWear({ avatars: { piece: definePiece } });

const SLOTS = { hat: 14, face: 7, neck: 6, top: 7, outer: 8, hands: 4, bottom: 4, shoes: 5, back: 5 };
const RARITIES = { common: 22, uncommon: 16, rare: 12, epic: 7, legendary: 3 };
const tally = key => WEARABLES.reduce((o, w) => ({ ...o, [w[key]]: (o[w[key]] ?? 0) + 1 }), {});
const wear = (...items) => Object.fromEntries(items.map(w => [w.slot, { id: w.id, c: w.data.colors }]));
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Runs fn and returns everything that was logged as an error meanwhile. */
function errorsOf(fn) {
  const real = console.error, seen = [];
  console.error = (...a) => seen.push(a.map(String).join(' '));
  try { fn(); } finally { console.error = real; }
  return seen;
}

function sound(figure, label) {
  const m = figure.mesh, n = m.pos.length / 3;
  assert.ok(m.triangles <= MAX_TRIANGLES, `${label}: ${m.triangles} triangles`);
  assert.ok(m.pos.every(Number.isFinite) && m.nor.every(Number.isFinite), `${label}: a number is missing`);
  assert.ok(n < 65536 && m.idx.every(i => i < n), `${label}: an index points nowhere`);
  for (let i = 0; i < m.skin.length; i += 4) assert.ok(m.skin[i] < BONES && m.skin[i + 1] < BONES, `${label}: unknown bone`);
}

test('sixty wearables, each with a shape for the same place on the body', () => {
  assert.equal(WEARABLES.length, 60);
  assert.equal(new Set(WEARABLES.map(w => w.id)).size, 60);
  assert.equal(new Set(WEARABLES.map(w => w.title)).size, 60);
  assert.deepEqual(Object.keys(PIECES).sort(), WEARABLES.map(w => w.id.slice(8)).sort());
  assert.deepEqual(tally('slot'), SLOTS);
  assert.deepEqual(tally('rarity'), RARITIES);
  for (const w of WEARABLES) {
    assert.equal(pieceOf(w.id).slot, w.slot, w.id);
    assert.equal(w.kind, 'wearable');
    assert.ok(w.data.colors.length >= 1 && w.data.colors.length <= 3 && w.data.colors.every(c => /^#[0-9a-f]{6}$/.test(c)), w.id);
    assert.ok(w.blurb.length > 10 && w.blurb.length <= 90, `${w.id}: ${w.blurb.length} letters`);
    if (w.data.starter) assert.ok(w.price === 0 && w.tradable === false, w.id);
    else assert.ok(w.price >= 20 && w.price <= 1500 && w.tradable, w.id);
  }
  const dearest = r => Math.max(...WEARABLES.filter(w => w.rarity === r).map(w => w.price)), cheapest = r => Math.min(...WEARABLES.filter(w => w.rarity === r).map(w => w.price));
  const order = Object.keys(RARITIES);
  for (let i = 1; i < order.length; i++) assert.ok(cheapest(order[i]) > dearest(order[i - 1]), `${order[i]} must cost more than ${order[i - 1]}`);
});

test('every piece fits every build and kind, stays in the budget and changes the figure', () => {
  const errors = errorsOf(() => {
    for (const { id: kind } of PARTS.kind) for (const { id: build } of PARTS.build) {
      const plain = sculpt({ kind, build }).mesh;
      for (const w of WEARABLES) {
        const label = `${w.id} on ${kind} ${build}`, figure = sculpt({ kind, build, worn: wear(w) });
        sound(figure, label);
        if (fits(kind, pieceOf(w.id))) assert.ok(!same(figure.mesh.pos, plain.pos), `${label} looks like nothing`);
      }
    }
  });
  assert.deepEqual(errors, []);
});

test('every colour of every piece can be dyed', () => {
  for (const w of WEARABLES) {
    const before = sculpt({ worn: wear(w) }).mesh;
    w.data.colors.forEach((_, i) => {
      const c = w.data.colors.map((v, k) => k === i ? '#11ee55' : v), after = sculpt({ worn: { [w.slot]: { id: w.id, c } } }).mesh;
      assert.ok(same(before.pos, after.pos), `${w.id}: a colour must not change the shape`);
      let changed = 0;
      for (let v = 0; v < after.col.length; v += 4) if (after.col[v] !== before.col[v] || after.col[v + 1] !== before.col[v + 1] || after.col[v + 2] !== before.col[v + 2]) changed++;
      assert.ok(changed >= 6, `${w.id}: colour ${i + 1} drives ${changed} points`);
    });
  }
});

test('whole outfits, every hair under every hat, and bulky neighbours stay sound', () => {
  const by = slot => WEARABLES.filter(w => w.slot === slot), errors = errorsOf(() => {
    for (let i = 0; i < 40; i++) {
      const outfit = Object.keys(SLOTS).map((slot, k) => by(slot)[(i * (k + 1) + k) % SLOTS[slot]]), kind = PARTS.kind[i % 6].id, build = PARTS.build[i % 5].id;
      sound(sculpt({ kind, build, hair: { style: PARTS.hair[i % 16].id }, face: { beard: 'full' }, worn: wear(...outfit) }), outfit.map(w => w.id).join(' '));
    }
    for (const hat of by('hat')) for (const { id } of PARTS.hair) sound(sculpt({ hair: { style: id }, worn: wear(hat) }), `${id} under ${hat.id}`);
    for (const outer of [...PARTS.outer.map(o => ({ outer: { style: o.id } })), ...by('outer').map(w => ({ worn: wear(w) }))]) {
      for (const w of [...by('back'), ...by('neck'), ...by('top'), ...by('hands')]) sound(sculpt({ ...outer, worn: { ...outer.worn, ...wear(w) } }), `${w.id} with ${JSON.stringify(outer)}`);
    }
  });
  assert.deepEqual(errors, []);
});

test('a broken colour list never undresses anybody', () => {
  const errors = errorsOf(() => { for (const w of WEARABLES) for (const c of [[], ['#123456'], ['red', null, 7]]) sound(sculpt({ worn: { [w.slot]: { id: w.id, c, f: 'nothing' } } }), w.id); });
  assert.deepEqual(errors, []);
});
