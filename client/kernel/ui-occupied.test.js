// One answer to "in the middle of what is this player": what the kernel knows, what modules add, and who may leave a word out.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { activeElement: null };
const { createOccupied } = await import('./ui-occupied.js');

function setup() {
  const classes = new Set(), said = [], now = { mode: 'play', open: false };
  const root = { get className() { return [...classes].join(' '); }, classList: { contains: c => classes.has(c) } };
  const app = { travel: { busy: false }, player: { alive: true }, owner: 'race', _report: (owner, err, where) => said.push([owner, err.message, where]) };
  return { classes, said, now, app, hands: createOccupied(app, root, { mode: () => now.mode, anyOpen: () => now.open }) };
}

test('nothing going on is an empty word, and the kernel knows the rest', () => {
  const { classes, now, app, hands } = setup();
  assert.equal(hands.occupied(), '');
  now.open = true; assert.equal(hands.occupied(), 'panel'); now.open = false;
  now.mode = 'build'; assert.equal(hands.occupied(), 'build'); assert.equal(hands.occupied('build'), '', 'whoever talks about building does not wait for its end');
  now.mode = 'travel'; assert.equal(hands.occupied('build'), 'travel'); now.mode = 'play';
  classes.add('worlds-igniting'); assert.equal(hands.occupied(), 'scene'); classes.clear();
  app.player.alive = false; assert.equal(hands.occupied(), 'down');
});

test('a module adds a word, takes it back, and a broken one is named once and left out', () => {
  const { said, hands } = setup();
  let on = false;
  const off = hands.occupies('race', () => on);
  assert.equal(hands.occupied(), '');
  on = true; assert.equal(hands.occupied(), 'race'); assert.equal(hands.occupied('race'), '');
  off(); assert.equal(hands.occupied(), '');
  hands.occupies('fight', () => { throw new Error('oh'); });
  assert.equal(hands.occupied(), ''); assert.equal(hands.occupied(), '');
  assert.deepEqual(said, [['race', 'oh', 'occupies "fight"']]);
});
