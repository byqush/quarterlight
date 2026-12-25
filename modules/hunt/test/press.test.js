// No press without an answer: a note in the hand and the quarter one cannot give yet, in the browser, with nothing but the pieces they need. Owner: L13.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGift } from '../client/journal/gift.js';
import { createPaper } from '../client/traces/paper.js';

const node = () => ({ classList: { add() {}, remove() {}, contains: () => false }, append() {}, remove() {}, replaceChildren() {} });

test('Escape puts a note away, and only the next one goes on to the menu', t => {
  const heard = [];
  globalThis.window = { addEventListener: (type, fn, capture) => { assert.deepEqual([type, capture], ['keydown', true]); heard.push(fn); } };
  globalThis.document = { activeElement: null };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  let open = false;
  const paper = createPaper({ app: { ui: { h: node, root: node(), anyOpen: () => open }, player: { x: 0, y: 0, z: 0 }, input: { device: 'keys', glyph: () => 'E' }, audio: { play() {} }, bus: { on() {} } } });
  /** True when the key was caught before the interface hears it. */
  const escape = () => { let caught = false; heard[0]({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() { caught = true; } }); return caught; };
  assert.equal(escape(), false, 'nothing in the hand');
  paper.open({ id: 'coat', kind: 'note', title: '', text: '' }, { x: 0, y: 0, z: 0 });
  open = true; assert.equal(escape(), false, 'a panel in front of it goes first');
  open = false; assert.equal(escape(), true);
  assert.equal(escape(), false, 'it is put away, the next one is for the menu');
});

test('whoever has not answered the telephone sees the button, and hears where to begin', async () => {
  let entry = null;
  const said = [], went = [], asked = [];
  const go = { world: 'overglass', mark: 'ida-first' }, place = { here: () => here, go: to => went.push(to) };
  let here = true;
  const app = {
    ui: { h: node, icon() {}, hud: () => ({ show() {} }), playerMenu(e) { entry = e; }, toast: text => said.push(text), confirm: async text => { asked.push(text); return true; }, dialog: () => assert.fail('not yet') },
    input: { action() {} }, net: { on() {} }, bus: { on() {} }, store: { on() {}, get: () => null }, players: { get: () => null }, engine: { onUpdate() {} },
  };
  createGift({ app, page: { started: false, holds: true, next: { go } } }, { place });
  assert.equal(entry.when({ id: 'bob', me: false, extra: {} }), true);
  await entry.run({ id: 'bob', name: 'Bob' });
  assert.deepEqual([said, went.length], [['First answer the telephone on the terrace.'], 1]);
  here = false;
  entry.run({ id: 'bob', name: 'Bob' });
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual([asked.length, went.length], [1, 2], 'in another world the way there is asked about first');
});
