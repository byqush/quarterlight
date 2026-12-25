// What a player sees of a ready-made game that was put down a moment ago: one message at a time, a sign as long as the game stands, a mark until somebody plays it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKits } from '../client/kits.js';

/** createKits() with a page that has signs and marks. cleared: how many things make room for a game. */
function page({ cleared = 0 } = {}) {
  const on = new Map(), hung = new Set(), marks = new Map(), said = [], seen = { way: null, on, hung, marks, said, props: new Map([['cab', { x: 1, y: 8, z: 2 }]]) }, none = () => {};
  const emit = (e, d) => { for (const fn of on.get(e) ?? []) fn(d); };
  let next = 1;
  const app = {
    bus: { on: (e, fn) => on.set(e, [...(on.get(e) ?? []), fn]), emit }, audio: { play: none }, fx: { burst: none }, input: { device: 'mouse' }, props: { get: id => seen.props.get(id) },
    ui: {
      banner(title, { sub }) { const sign = `${title}. ${sub}`; hung.add(sign); return () => hung.delete(sign); },
      toast: (text, { icon, instead } = {}) => said.push([text, instead]),
    },
    net: { request: async (kind, { id }) => (kind === 'logic.kit' ? { id: `g${next++}`, cabinet: 'cab', name: 'Stray Sparks', cleared, what: ['Bench'].slice(0, cleared) } : { id, name: 'Stray Sparks', kept: 0, over: 0, things: 0 }) },
    tryUse: name => ({ build: { ways: (kind, w) => { seen.way = w; } }, shell: { marker: d => { marks.set(d.id, d); return () => marks.delete(d.id); } } })[name],
  };
  createKits(app, {}, fn => fn());
  return Object.assign(seen, { emit });
}
const GAME = { kit: 'hunt', at: [0, 7, 0], rot: 0 }, GONE = 'Stray Sparks is gone again. The ground is as it was.', ROOM = 'One thing made room for it: Bench. Taking the game back brings it back.';

test('taken back and brought back, the second message takes the place of the first', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const full = page({ cleared: 1 }), empty = page(), game = { ...GAME }, other = { ...GAME };
  await full.way.forth(game); await full.way.back(game); await full.way.forth(game);
  assert.deepEqual(full.said, [[ROOM, undefined], [GONE, ROOM], [ROOM, GONE]]);
  await empty.way.forth(other); await empty.way.back(other); await empty.way.forth(other);
  assert.deepEqual(empty.said, [[GONE, undefined], ['Stray Sparks is back.', GONE]], 'nothing had to make room, but the message that it is gone does not stand there');
});

test('the big sign goes with the game, and it is one of the platform, which lies over no window', async () => {
  const p = page(), game = { ...GAME };
  await p.way.forth(game);
  assert.deepEqual([...p.hung], ['Stray Sparks. Yours now. Play it, then change it.']);
  await p.way.back(game);
  assert.equal(p.hung.size, 0, 'no sign for a game that is gone');
  await p.way.forth(game);
  p.emit('world:leave', {});
  assert.equal(p.hung.size, 0, 'nor in another world');
});

test('a new game is marked at its cabinet until somebody plays it, it is taken back, or three minutes are over', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = page(), game = { ...GAME }, state = value => p.emit('state', { key: 'logic.game.cab', value });
  await p.way.forth(game);
  const [mark] = p.marks.values();
  assert.deepEqual([mark.label, mark.kind, mark.at().map(Math.round)], ['Stray Sparks', 'goal', [1, 10, 2]]);
  p.props.clear();
  assert.equal(mark.at(), null, 'no mark where no cabinet stands');
  state({ phase: 'lobby' }); p.emit('state', { key: 'logic.game.other', value: { phase: 'on' } });
  assert.equal(p.marks.size, 1, 'nobody has played it yet');
  state({ phase: 'on' });
  assert.equal(p.marks.size, 0, 'played');
  await p.way.forth(game);
  await p.way.back(game);
  assert.equal(p.marks.size, 0, 'taken back');
  await p.way.forth(game);
  t.mock.timers.tick(179000);
  assert.equal(p.marks.size, 1);
  t.mock.timers.tick(1001);
  assert.equal(p.marks.size, 0, 'three minutes');
  await p.way.forth(game);
  p.emit('world:leave');
  assert.equal(p.marks.size + p.hung.size, 0, 'left behind');
});
