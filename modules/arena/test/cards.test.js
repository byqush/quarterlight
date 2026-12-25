// The two cards on which one goes down again, in a window made of paper: friends press at nearly the same time, and nobody's press may be lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MSG, STATE, TELL } from '../shared/ids.js';

/** As much of an element as the cards touch. */
class Paper {
  constructor(tag, props, kids) { this.tag = tag; this.props = props ?? {}; this.dataset = {}; this.hidden = false; this.classList = { contains: () => false }; this.replaceChildren(...kids); }
  replaceChildren(...kids) { this.kids = []; this.append(...kids); }
  append(...kids) { for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) this.kids.push(k); }
  get textContent() { return this.kids.map(k => k.textContent ?? String(k)).join(''); }
  set textContent(text) { this.kids = [text]; }
  all() { return [this, ...this.kids.flatMap(k => k.all?.() ?? [])]; }
  contains(el) { return this.all().includes(el); }
  querySelector() { return null; }
  animate() {}
  focus() {}
}
const h = (tag, props, ...kids) => new Paper(tag, props, kids);

/** A page that stands up in the yard and has just been told how its visit ended. */
async function page(t) {
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
  globalThis.document ??= { activeElement: null };
  const on = new Map(), tells = new Map(), sent = [], cards = {}, nothing = () => {};
  const listen = map => (key, fn) => map.set(key, [...map.get(key) ?? [], fn]), say = map => (key, data) => { for (const fn of map.get(key) ?? []) fn(data); };
  const ui = {
    h, icon: () => h('svg'), root: h('div'), anyOpen: () => Object.values(cards).some(c => c.isOpen), toast: nothing, hud: () => ({ show: nothing }),
    closeAll() { for (const c of Object.values(cards)) c.close(); },
    panel: ({ id, mount }) => (cards[id] = { el: h('div'), isOpen: false, open() { this.isOpen = true; this.end = mount(this.el); }, close() { if (this.isOpen) { this.isOpen = false; this.end?.(); } } }),
  };
  const app = {
    ui, bus: { on: listen(on) }, net: { on: listen(tells), request: async (what, data) => { sent.push([what, data]); return {}; }, now: () => now }, input: { action: nothing, glyph: () => '' }, props: { model: nothing, all: () => [] },
    audio: { play: nothing, music: { intensity: nothing } }, engine: { onUpdate: nothing }, player: { x: 0, y: 0, z: 0 }, players: { get: () => null }, store: { get: () => null }, tryUse: () => null,
  };
  const arena = { app, me: () => ({ id: 'bob', bout: null, state: null }), inYard: () => true, calm: () => true, flashes: () => false, now: () => now };
  const out = (await import('../client/fight/out.js')).createOut(arena);
  arena.fight = out;
  (await import('../client/pit.js')).create(arena).start();
  const buttons = card => cards[card].el.all().filter(e => e.tag.startsWith('button'));
  return {
    out, cards, sent, tell: say(tells), wait(ms) { now += ms; t.mock.timers.tick(ms); },
    async people(n) { say(on)('state', { key: STATE.pit, value: { phase: n ? 'rest' : 'open', wave: 0, until: now + 6000, left: 0, total: 0, people: n, ready: [], boss: null, best: null } }); await null; await null; },
    labels: card => buttons(card).map(b => b.textContent),
    /** detail as a browser gives it: 0 for Enter and the gamepad, 1 for a click. */
    press: (card, label, detail) => buttons(card).find(b => b.textContent === label).props.onclick({ detail }),
  };
}
const RESULT = { what: 'result', wave: 3, best: 3, record: false, broke: 4, take: 0, plate: null, paid: 0, capped: false, late: false, others: 0 };

for (const [card, how] of [['arena.pit', 'walked'], ['arena.out', 'out']]) {
  const open = async (t, more) => {
    const p = await page(t);
    p.tell(TELL.pit, { ...RESULT, how, ...more });
    if (how === 'out') p.out.show({ bout: 'pit', kind: 'meter', name: 'Meter', by: null });
    p.wait(1200);
    assert.equal(p.cards[card].isOpen, true);
    return p;
  };

  test(`${card}: a friend goes down, and the press that comes with it takes one down as well`, async t => {
    for (const detail of [0, 1]) {
      const p = await open(t, {});
      await p.people(1);
      p.wait(30);
      await p.press(card, 'Back down', detail);
      assert.deepEqual(p.sent, [[MSG.pit, { do: 'down' }]], detail ? 'a click' : 'Enter');
      t.mock.restoreAll(); t.mock.timers.reset();
    }
  });

  test(`${card}: when a button comes or goes a click rests for a moment, Enter does not`, async t => {
    const p = await open(t, { late: true, best: 5 });
    assert.ok(p.labels(card).includes('From wave 6'));
    await p.people(1);
    assert.ok(!p.labels(card).includes('From wave 6'), 'they are down there already, at a wave of their own');
    p.wait(30);
    await p.press(card, 'Back down', 1);
    assert.deepEqual(p.sent, [], 'this click was meant for the button that stood there before');
    await p.press(card, 'Back down', 0);
    assert.deepEqual(p.sent, [[MSG.pit, { do: 'down' }]]);
  });
}
