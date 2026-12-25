// The list of favours in the browser: whoever was chosen stays chosen, the great evening is free of all of it, and a panel that is drawn again keeps the focus. Owner: L19.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create as createFavours } from '../client/favours.js';
import { createPanel } from '../client/favours/panel.js';

/** Whatever nobody has asked for by name: it can be read, called and made, and does nothing. */
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
const loose = o => new Proxy(o, { get: (t, k) => (k in t ? t[k] : nothing) });

/** One page: the marks that hang, and what the server and the player can do to it. A second one with the same storage is what F5 makes. */
function page(kept) {
  globalThis.sessionStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, v) => kept.set(key, String(v)), removeItem: key => kept.delete(key) };
  const marks = new Map(), heard = {}, updates = [], on = {}, shown = [], signs = [], world = { id: 'w', slug: 'overglass' };
  const out = { marks, talks: null, evening: false, city: true, shown, signs };
  const app = loose({
    store: loose({ get: (key, other) => (key === 'world' ? world : key === 'mode' ? 'play' : other ?? null) }), player: { x: 0, y: 0, z: 0, mode: 'walk' }, players: loose({ get: () => null }), props: loose({ all: () => [] }),
    bus: loose({ on(name, fn) { on[name] = fn; } }), engine: loose({ onUpdate(fn) { updates.push(fn); } }), travel: { busy: false, home: async () => {} },
    tryUse: name => (name === 'shell' ? { marker(m) { marks.set(m.id, m.label); return () => marks.delete(m.id); } } : null),
    ui: loose({ hud: d => { d.mount(nothing); return { show: yes => { out.card = yes; } }; }, banner: fn => signs.push(fn) }),
  });
  const list = { open: [], today: 0, most: 6, people: [] };
  const folk = loose({ app, inCity: () => out.city, evening: () => out.evening, calm: () => true, mark: () => ({ x: 1, y: 0, z: 1 }), ask: async () => list, hear: (name, fn) => { heard[name] = fn; }, street: null, figures: null, raid: null, talk: { with: () => out.talks } });
  const favours = createFavours(folk);
  favours.start();
  return Object.assign(out, {
    choose: id => favours.seek(id), says: (name, d) => heard[name](d), wait: () => { for (const fn of updates) fn(1); }, names: () => [...marks.values()],
    async travel(there) { on['world:leave']?.(); marks.clear(); out.city = !there; on['world:enter']?.(); await new Promise(setImmediate); },
  });
}
const DONE = { title: 'Across to First Light', who: 'lull', thanks: 'Aye.', coins: 10, next: { kind: 'ask', who: 'pell' } };

test('whoever was chosen stays chosen until one has talked to them: through another world, F5, and a favour that is done meanwhile', async t => {
  t.after(() => { delete globalThis.sessionStorage; });
  const kept = new Map();
  let p = page(kept);
  await p.choose('juno');
  assert.deepEqual(p.names(), ['Juno Fennimore']);
  await p.travel(true);
  p.says('done', DONE);                                                      // the way through that world was a favour of its own, and somebody else is named as the next one
  await p.travel(false);
  assert.deepEqual(p.names(), ['Juno Fennimore'], 'a suggestion takes nobody away who was chosen');
  p = page(kept); await p.travel(false);
  assert.deepEqual(p.names(), ['Juno Fennimore'], 'F5');
  p.says('done', DONE);
  assert.deepEqual(p.names(), ['Juno Fennimore']);
  p.talks = 'juno'; p.wait();
  assert.deepEqual(p.names(), [], 'they have talked');
  p.talks = null;
  p.says('done', DONE);
  assert.deepEqual(p.names(), ['Old Pell'], 'and now the next one may have the mark');
  await p.choose('juno');
  assert.deepEqual(p.names(), ['Juno Fennimore'], 'somebody else was chosen');
});

test('while every lamp is at stake no favour is on the screen, neither card nor mark nor thanks, and all of it comes back', async t => {
  t.after(() => { delete globalThis.sessionStorage; });
  const p = page(new Map()), open = [{ id: 'x', who: 'coco', title: 'Wear it on purpose', hint: '', goal: 1, n: 0, to: [], where: { mark: 'mirror' } }];
  await p.travel(false);                                                      // the first answer of the server has come
  p.says('favours', { open, today: 0, most: 6 });
  await p.choose('juno');
  p.wait();
  assert.deepEqual([p.names(), p.card], [['Wear it on purpose', 'Juno Fennimore'], true]);
  p.evening = true; p.wait();
  assert.deepEqual([p.names(), p.card], [[], false]);
  p.says('favours', { open, today: 0, most: 6 }); p.says('done', DONE);
  assert.deepEqual([p.names(), p.card, p.signs.length], [[], false, 0], 'also when there is news');
  p.evening = false; p.wait();
  assert.deepEqual([p.names(), p.card, p.signs.length], [['Wear it on purpose', 'Juno Fennimore'], true, 1]);
});

test('the panel keeps the focus where it was when it is drawn again, and begins at the first person who asks', t => {
  /** Just enough of a page: a tree, its attributes, and who has the focus. */
  const doc = globalThis.document = { activeElement: null };
  t.after(() => { delete globalThis.document; });
  const node = (sel, attrs, ...kids) => {
    const el = {
      sel, attrs: attrs ?? {}, kids: kids.flat(9).filter(k => k && typeof k === 'object'), dataset: { keep: attrs?.['data-keep'] },
      hasAttribute: name => el.attrs[name] !== undefined, matches: () => true, focus() { doc.activeElement = el; }, replaceChildren(...list) { el.kids = list.flat(9).filter(k => k && typeof k === 'object'); if (!el.contains(doc.activeElement)) doc.activeElement = null; },
      all: () => el.kids.flatMap(k => [k, ...(k.all?.() ?? [])]), contains: other => other === el || el.all().includes(other), querySelectorAll: () => el.all().filter(k => k.attrs?.['data-keep']),
    };
    return el;
  };
  let def = null, list = { open: [], today: 0, most: 6 };
  const app = { ui: { h: node, icon: () => node('i'), panel(d) { def = d; return { open() {} }; } }, input: { device: 'pad' }, store: { get: () => ({ id: 'w', slug: 'overglass' }) } };
  const panel = createPanel({ app, inCity: () => true, face: async () => null }, { get: () => list, current: () => null, refresh() {}, nameOf: id => id, show() {}, giveUp() {} });
  const body = node('div'), at = () => doc.activeElement?.dataset.keep, person = (id, asks) => ({ id, asks, word: '', points: 0 });
  def.mount(body);
  body.querySelectorAll().find(el => el.hasAttribute('data-autofocus')).focus();              // the kernel does that when a panel opens
  assert.equal(at(), 'who:odile');
  list = { ...list, people: [person('odile', false), person('juno', true), person('osric', true)] }; panel.refresh();
  assert.equal(at(), 'who:juno', 'nobody has moved yet, and she is the first one who asks');
  body.querySelectorAll().find(el => el.dataset.keep === 'who:osric').focus(); panel.refresh();
  assert.equal(at(), 'who:osric');
  const c = { id: 'folk:tea', who: 'imani', title: 'Tea', hint: '', goal: 1, n: 0, to: [], where: { mark: 'mirror' } };
  list = { ...list, open: [c] }; panel.refresh();
  assert.equal(at(), 'who:osric');
  body.querySelectorAll().find(el => el.dataset.keep === 'drop:folk:tea').focus();
  list = { ...list, open: [] }; panel.refresh();
  assert.equal(at(), 'who:juno', 'what was given up is gone, and the focus is not');
});
