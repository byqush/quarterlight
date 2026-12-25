// What the host says to everybody, on the page of somebody who hears it: when the sign hangs, and what is on it. Without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaid } from '../client/said.js';
import { MSG } from '../shared/ids.js';

const kids = list => list.flat(9).filter(k => k !== null && k !== undefined);
const node = (tag, props, ...more) => ({ tag, more: kids(more), classList: { add() {} }, append(...x) { this.more.push(...x); }, remove() {} });
const words = n => (typeof n === 'string' ? n : n.more.map(words).join(' ')).trim();

/** A page with only what the sign needs. doing: what this player is in the middle of. */
function page(t, { panel = false, tab = new Map() } = {}) {
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: k => tab.get(k) ?? null, setItem: (k, v) => tab.set(k, v) } });
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1e12 });
  const p = { doing: new Set(), signs: [], toasts: [], ended: 0, closing: { at: null } };
  createSaid({ closing: p.closing, app: {
    ui: {
      h: node, icon: () => node('svg'), anyOpen: () => panel, occupied: (...but) => [...p.doing].find(x => !but.includes(x)) ?? '',
      toast: (text, o) => p.toasts.push({ text, ...o }),
      banner(run) { const layer = node('div'); run({ layer, end: () => { p.ended++; } }); p.signs.push(words(layer)); },
    },
    net: { now: () => Date.now(), on: (type, fn) => { if (type === MSG.said) p.say = fn; else p.close = at => { p.closing.at = at; fn({ at }); }; } }, store: { get: () => ({ id: 'nina' }) },
  } });
  p.hear = (text, id = 'marta', at = Date.now()) => p.say({ id, by: 'Marta', text, at });
  return p;
}

test('the sign names who speaks and hangs for ten seconds; whoever said it sees none', t => {
  const p = page(t);
  p.hear('Supper at eight.');
  p.hear('Me again.', 'nina');
  assert.deepEqual(p.signs, ['Marta, who runs this place Supper at eight.']);
  t.mock.timers.tick(9900);
  assert.equal(p.ended, 0);
  t.mock.timers.tick(100);                                  // it goes dark,
  t.mock.timers.tick(400);                                  // and is gone
  assert.equal(p.ended, 1);
});

test('in a race, a round or a fight it waits for the end, and says how late it is', t => {
  for (const busy of ['race', 'round', 'fight']) {
    const p = page(t);
    p.doing.add(busy);
    p.hear('Supper at eight.');
    t.mock.timers.tick(125000);
    assert.deepEqual([p.signs, p.toasts], [[], []], busy);
    p.doing.clear();
    p.doing.add('build');                                   // building is no reason to miss it
    t.mock.timers.tick(600);
    assert.equal(p.signs.length, 1, busy);
    assert.match(p.signs[0], /Marta, who runs this place, 2 min(utes)? ago Supper at eight\./);
    t.mock.timers.reset();
  }
});

test('the seconds before the server stops are never hidden behind it', t => {
  const p = page(t);
  p.hear('Supper at eight.');
  p.close(Date.now() + 10000);
  t.mock.timers.tick(400);
  assert.equal(p.ended, 1, 'the sign makes room');
  p.hear('Good night.');
  assert.deepEqual([p.signs.length, p.toasts.map(x => x.text)], [1, ['Marta, who runs this place: Good night.']]);
  t.mock.timers.tick(20000);
  assert.equal(p.ended, 1, 'and ends once');
});

test('whoever reads a page gets it beside the page, for as long', t => {
  const p = page(t, { panel: true });
  p.doing.add('panel');
  p.hear('Supper at eight.');
  assert.equal(p.signs.length, 0);
  assert.equal(p.toasts[0].text, 'Marta, who runs this place: Supper at eight.');
  assert.ok(p.toasts[0].ms >= 10000);
});

test('told again after a break it hangs only for somebody who has missed it, also after F5', t => {
  const tab = new Map(), p = page(t, { tab }), at = Date.now();
  p.hear('Supper at eight.', 'marta', at);
  p.hear('Supper at eight.', 'marta', at);
  assert.equal(p.signs.length, 1, 'the line broke, the page did not');
  t.mock.timers.tick(3000);
  t.mock.timers.reset();
  const early = page(t, { tab });                           // F5 while it hangs
  early.hear('Supper at eight.', 'marta', at);
  assert.equal(early.signs.length, 1);
  t.mock.timers.tick(10400);
  t.mock.timers.reset();
  const late = page(t, { tab });                            // F5 when it has been read
  late.hear('Supper at eight.', 'marta', at);
  assert.deepEqual([late.signs, late.toasts], [[], []]);
  late.hear('Bring chairs.', 'marta', at + 60000);
  assert.equal(late.signs.length, 1);
});
