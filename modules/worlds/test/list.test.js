// The list of the atlas while the connection is gone: it says so at once and fills itself when the connection is back. No browser: a page of plain objects is enough for this.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFLINE, createList } from '../client/atlas/list.js';

function el(tag, more, ...kids) {
  const node = {
    tag, kids: [], value: '', dataset: {}, className: '', ...more, style: {},
    append(...list) { node.kids.push(...list.flat(9).filter(x => x !== null && x !== undefined && x !== false)); },
    replaceChildren(...list) { node.kids = []; node.append(...list); },
    setAttribute() {}, removeAttribute() {}, querySelector: () => null, contains: () => false, closest: () => null,
    get children() { return node.kids; }, set textContent(text) { node.kids = [text]; },
  };
  node.append(...kids);
  return node;
}
const words = node => (typeof node === 'object' ? node.kids.map(words).join(' ') : String(node)).replace(/\s+/g, ' ');

function page(ask) {
  const heard = {}, app = {
    ui: { h: el, icon: () => null }, net: { online: true },
    bus: { on(event, fn) { (heard[event] ??= new Set()).add(fn); return () => heard[event].delete(fn); }, emit(event) { for (const fn of heard[event] ?? []) fn({}); } },
  };
  const box = el('div'), open = (state = {}, tabs = ['bright']) => createList(app, { ask, picture: () => null, say() {} }, box, { state: { tab: 'bright', search: '', tag: null, sort: null, ...state }, tabs, choose() {}, guide: true });
  return { app, open, heard, text: () => words(box) };
}
const card = (slug, name) => ({ id: slug, slug, name, blurb: 'Quiet.', system: true, house: true, lit: true, visibility: 'public', friends: [], people: 0, visits: 0, likes: 0 });
const soon = () => new Promise(done => { setImmediate(done); });

test('worlds: the list says that one is offline, and fills itself afterwards', async () => {
  globalThis.document ??= { activeElement: null };
  let asked = 0, answer = async () => ({ cards: [card('chutes', 'The Chutes'), card('night-bus', 'The Night Bus')], total: 2 });
  const p = page(() => { asked++; return answer(); });
  p.app.net.online = false;
  const list = p.open();
  assert.ok(p.text().includes(OFFLINE), 'at once, not after the time a question may take');
  assert.equal(asked, 0);
  p.app.net.online = true;
  p.app.bus.emit('net:back');
  await soon();
  assert.match(p.text(), /Something to do.*Race The Chutes Take a seat in a cart.*More worlds, the brightest first 1 world.*Quiet The Night Bus/);
  assert.ok(!p.text().includes(OFFLINE));

  p.app.bus.emit('net:back');
  assert.equal(asked, 1, 'a list that is there is not asked for again');
  answer = async () => { p.app.net.online = false; throw Object.assign(new Error('The connection was lost before the answer came. Try again.'), { offline: true }); };
  list.reload();
  await soon();
  assert.ok(p.text().includes(OFFLINE), 'also when it goes in the middle of a question');
  list.stop();
  assert.ok(Object.values(p.heard).every(set => !set.size), 'and nothing listens afterwards');
});

test('worlds: who looks for the race among their own worlds is shown the way to all of them', async () => {
  globalThis.document ??= { activeElement: null };
  const p = page(async (verb, { tab }) => (tab === 'bright' ? { cards: [card('chutes', 'The Chutes')], total: 1 } : { cards: [], total: 0 })), box = p.open({ tab: 'mine', search: 'race' }, ['bright', 'mine']);
  await soon();
  assert.match(p.text(), /Nothing here matches "race"\. Look in all worlds Show all/);
  box.show({ tab: 'bright' });
  await soon();
  assert.match(p.text(), /The Chutes/);
  assert.ok(!p.text().includes('Look in all worlds'));
  box.stop();
});
