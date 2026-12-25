// No press without an answer: a note in the hand and the quarter one cannot give yet, in the browser, with nothing but the pieces they need. Owner: L13.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGift } from '../client/journal/gift.js';
import { THING, TRACE } from '../shared/defs/traces.js';
import { create as createFinale } from '../client/finale.js';
import { createPanes } from '../client/journal/panes.js';
import { createPaper } from '../client/traces/paper.js';
import { createVoice } from '../client/traces/voice.js';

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

test('the journal never opens by itself: the coin is lit with its key beside it until somebody opens it, and the next thing is said when nobody is busy', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let now = 1000, busy = 'reading', news = null, turn = null, learning = false;
  t.mock.method(performance, 'now', () => now);
  const wait = ms => { for (let i = 0; i < ms; i += 400) { now += 400; t.mock.timers.tick(400); } };
  const kept = new Map(), bus = {}, said = [], marks = [], opened = [], made = [];
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, v) => kept.set(key, v) };
  t.after(() => { delete globalThis.localStorage; });
  const h = (sel, props, ...kids) => { const on = new Set(), el = { sel, hidden: !!props?.hidden, kids, onclick: props?.onclick, get firstChild() { return el.kids[0]; }, append(...k) { el.kids.push(...k); }, replaceChildren(...k) { el.kids = k; }, classList: { add: c => on.add(c), remove: c => on.delete(c), toggle: (c, yes) => (yes ? on.add(c) : on.delete(c)), contains: c => on.has(c) } }; made.push(el); return el; };
  const app = {
    travel: { busy: false }, player: { grounded: true, vx: 0, vz: 0 },
    ui: { h, root: { dataset: {}, classList: { contains: () => false } }, anyOpen: () => false, hud: ({ mount }) => { mount(h('div')); return { show() {} }; }, occupied: () => busy, _sign: () => ({ cap: 'J' }) },
    input: { device: 'keys' }, store: { get: key => (key === 'mode' ? 'play' : key === 'world' ? { slug: 'overglass' } : { id: 'ann' }) }, bus: { on: (e, fn) => { bus[e] = fn; } }, tryUse: () => ({ learning: () => learning, objective: (text, o) => { said.push(text); if (o.at) marks.push(o.label); return () => {}; } }),
  };
  const hunt = { app, page: null, onPage: fn => { turn = page => { hunt.page = page; fn(page); }; }, onNews: fn => { news = fn; }, journal: page => opened.push(page) };
  createPanes(hunt);
  const coin = made.find(e => /panes/.test(e.sel)), key = made.find(e => /journal-key/.test(e.sel)), lit = () => [coin.classList.contains('is-new'), key?.hidden === false];
  turn({ started: true, traces: [{ id: 'first', text: 'Hello?' }], quarters: [], next: { text: 'Below the terrace.' } });
  news({ kind: 'clue', id: 'first', first: true });
  wait(20000);
  assert.deepEqual([opened, said, lit()], [[], [], [true, true]], 'somebody reads: nothing is said over it');
  assert.equal(key.kids.at(-1).kids[0], 'J');
  busy = ''; wait(800);
  assert.deepEqual([opened, said, lit()], [[], ['Below the terrace. More in the Journal:'], [true, true]]);
  wait(60000);
  assert.deepEqual([opened, lit()], [[], [true, true]], 'and it stays lit');
  bus['panel:open']({ id: 'hunt.journal' });
  assert.deepEqual(lit(), [false, false]);
  bus['panel:close']({ id: 'hunt.journal' });
  turn(hunt.page); assert.deepEqual(lit(), [false, false], 'what was read stays read');
  turn({ ...hunt.page, traces: [...hunt.page.traces, { id: 'coat' }] }); assert.deepEqual(lit(), [true, true]);

  // One guide at a time: during the first steps the lit coin has to do, and the line comes when they are over, once, with its mark
  learning = true; said.length = marks.length = 0;
  hunt.page.next.go = { world: 'overglass', point: [1, 2, 3], label: 'The Repair Shop' };
  news({ kind: 'clue', id: 'coat' }); wait(60000);
  assert.deepEqual([said, lit()], [[], [true, true]]);
  busy = 'panel'; learning = false; wait(20000);
  assert.deepEqual(said, [], 'nor over a panel');
  busy = ''; wait(60000);
  assert.deepEqual([said, marks], [['Below the terrace. More in the Journal:'], ['The Repair Shop']]);
});

test('another tape during her last one: what waited for its end goes on, and only a tape that was heard to its end counts as told', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [], tape = { stop() {} };
  const app = { audio: { play() {}, loop: () => tape }, tryUse: () => ({ caption() {} }), bus: { on() {} } }, hunt = { app }, voice = createVoice(hunt);
  const play = name => hunt.say('One word. And two.', { after: () => calls.push(`${name} heard`), cut: () => calls.push(`${name} cut`) });
  play('last'); t.mock.timers.tick(500);
  play('other');
  assert.deepEqual(calls, [], 'not while the other one is still being started');
  t.mock.timers.tick(1); assert.deepEqual(calls, ['last cut']);
  t.mock.timers.tick(30000); t.mock.timers.tick(5000); assert.deepEqual(calls, ['last cut', 'other heard']);
  play('third'); voice.hush(); t.mock.timers.tick(30000);
  assert.deepEqual(calls.slice(2), ['third cut'], 'a note that is held up ends it as well');
});

test('after that the recorder in her last world works, and the first block is asked for', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : any), apply: () => any, construct: () => any, set: () => true });
  const loose = own => new Proxy(own, { get: (o, k) => o[k] ?? any }), nets = new Map(), models = new Map(), said = [], sent = [], used = [];
  const app = loose({
    net: { on: (type, fn) => nets.set(type, fn), request: async type => { sent.push(type); } }, bus: { on() {} }, store: { get: () => null }, audio: { play() {}, loop: () => ({ stop() {} }) },
    tryUse: name => (name === 'shell' ? { objective: text => { said.push(text); return () => {}; }, caption() {} } : null), voxels: { onEdit: () => () => {} },
    props: { model: (type, def) => models.set(type, def), use: async id => { used.push(id); return { text: 'Hello again.' }; } },
    ui: loose({ banner: turn => { if (typeof turn === 'function') turn({ end() {} }); return () => {}; } }),
  });
  const hunt = { app, page: null, calm: () => true, onPage() {} }, recorder = () => models.get(THING.tape).use({ id: 'tape', x: 0, y: 0, z: 0, yaw: 0 });
  createVoice(hunt); createFinale(hunt);
  nets.get(TRACE.done)({ here: true, name: 'A lighthouse', tape: 'You came. Good.' });
  t.mock.timers.tick(1000);
  await recorder();
  assert.deepEqual(used, [], 'it does not talk over her');
  hunt.say('Another tape, played in the journal.');
  t.mock.timers.tick(10);
  assert.deepEqual(said, ['The rest is empty. Place the first block.']);
  assert.ok(!sent.includes(TRACE.told), 'she was not heard to the end, so she speaks again at the next visit');
  await recorder();
  assert.deepEqual(used, ['tape']);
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
