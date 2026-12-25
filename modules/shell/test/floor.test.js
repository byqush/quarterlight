// Who may speak, and when: hints that wait for each other, places where nobody is helped, the moment in which the punch card comes out, and "Show me".
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFloor } from '../client/floor.js';
import { createHints } from '../client/moments/hints.js';
import { create } from '../client/tonight/index.js';
import { along, before, createGoal, throughHouse } from '../client/tonight/goal.js';
import { FIELDS, NAMES, RING, fieldOf } from '../shared/tonight.js';
import { MSG } from '../shared/ids.js';
import { PEOPLE } from '../../folk/shared/people.js';
import { poseAt } from '../../folk/shared/walk.js';

/** An element that takes everything and shows nothing. */
function element(tag = 'div') {
  const el = { tag, kids: [], className: '', style: {}, dataset: {}, isConnected: true, classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, append(...k) { el.kids.push(...k); }, replaceChildren(...k) { el.kids = k; }, remove() { el.gone = true; }, querySelector: () => element(), setAttribute() {}, focus() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }), replaceWith() {}, offsetHeight: 10 };
  return el;
}
const textOf = el => (typeof el === 'string' ? el : Array.isArray(el) ? el.map(textOf).join(' ') : (el?.kids ?? []).map(textOf).join(' '));

/** A browser without a screen, with a clock that is moved by hand. */
function stage(t, { slug = 'overglass', system = true, role = 'visitor', props = [], marks = {}, state = {}, answer = {}, asks = [], calm = true } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  let clock = 100000;
  t.mock.method(performance, 'now', () => clock);
  const classes = new Set(calm ? ['calm'] : []), values = { mode: 'play', role, world: { id: 'w_1', slug, system, marks, name: 'Here' }, state, me: { id: 'me' }, 'logic.game': null };
  const ticks = [], bus = {}, heard = {}, sent = [], lines = [], huds = [], opened = [], asked = [], went = [], kept = new Map(), banners = [];
  let toast = false, open = false, panel = null;
  const h = (tag, attrs, ...kids) => { const el = element(tag); el.attrs = attrs ?? {}; el.kids = kids.flat(3).filter(k => k !== null && k !== undefined && k !== false); return el; };
  const app = {
    ui: {
      h, icon: () => element(), anyOpen: () => open, closeAll() { open = false; panel?.off?.(); if (panel) panel.off = null; }, _filming: () => false, _panels: () => [], toast: text => lines.push(`toast: ${text}`),
      root: { dataset: { device: 'keys' }, classList: { contains: c => classes.has(c) }, querySelector: q => (q.includes('.toast') && toast ? {} : null) },
      hud({ id, mount }) { const el = element(); mount(el); const part = { id, el, remove() { huds.splice(huds.indexOf(part), 1); } }; huds.push(part); return part; },
      panel(def) { panel = def; return { open(data) { open = true; opened.push(data); def.off = def.mount(element(), data); }, close() {} }; },
      confirm: text => { asked.push(text); return Promise.resolve(app.yes); }, banner: run => banners.push(run),
    },
    yes: true,
    net: { on: (id, fn) => { heard[id] = fn; }, request(id, d) { sent.push([id, d]); return Promise.resolve(id === 'folk.favours' ? { people: asks.map(who => ({ id: who, asks: true })) } : app.card); }, now: () => clock },
    card: { fields: FIELDS.map(f => f.id), done: [], shown: true, away: false, full: false, paid: false, quarters: 0, home: null, ...answer },
    store: { get: k => values[k] }, settings: { get: k => (k === 'shell.hints' ? true : null), define() {}, on() {} }, travel: { busy: false, home: () => { went.push('home'); return Promise.resolve(); }, to: id => { went.push(id); return Promise.resolve(); } },
    bus: { on(evt, fn) { (bus[evt] ??= []).push(fn); return () => {}; }, emit(evt, e) { for (const fn of bus[evt] ?? []) fn(e); } }, log: { warn: (...a) => lines.push(a.join(' ')), error() {} }, engine: { onUpdate: fn => ticks.push(fn) },
    player: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, mode: 'walk', grounded: true, alive: true, sprinting: false, can: () => false }, players: { all: () => [], get: () => ({ extra: {} }) },
    input: { device: 'mouse', move: { x: 0, z: 0 }, glyph: id => id, actions: () => ['interact.use', 'view', 'panel.help', 'jump', 'sprint', 'fly', 'crouch', 'shell.people', 'race.drift'].map(id => ({ id, label: id, defaults: ['KeyE'] })), _captured: () => false },
    interact: { current: () => out.prompt }, audio: { play() {}, define() {} }, fx: { burst() {} }, props: { all: type => (type ? props.filter(p => p.type === type) : props) }, tryUse: () => null,
  };
  const memory = { get: (k, or) => (kept.has(k) ? kept.get(k) : or), set: (k, v) => kept.set(k, v) };
  const said = {}, api = { objective(text, more) { said.line = text ? { text, ...more } : null; } };
  const shell = { app, api, memory, floor: createFloor(app), goal: null, tour: { state: 'finished', done: [], novisit: [] }, device: { kind: 'keys', on() {} }, marked: id => out.marked.has(id), unmark: id => out.marked.delete(id), hushed: () => out.hushed, held: () => out.held, taken: () => false, praising: () => false, calm: () => true };
  const out = {
    held: false, hushed: false, marked: new Set(), app, shell, said, lines, huds, opened, asked, went, sent, values, classes, memory, banners, heard,
    toast(on) { toast = on; }, open(on) { open = on; },
    async wait(ms) { for (const end = clock + ms; clock < end;) { clock += 100; t.mock.timers.tick(100); for (let i = 0; i < 8; i++) for (const fn of ticks) fn(0.0125); await null; } },
    async enter() { for (const fn of bus['world:enter'] ?? []) fn({}); await new Promise(setImmediate); },
    async leave() { for (const fn of bus['world:leave'] ?? []) fn({}); },
    hint: () => textOf(huds.find(p => p.id === 'shell.hint')?.el), slip: () => huds.some(p => p.id === 'shell.card'), words: () => textOf(huds.find(p => p.id === 'shell.card')?.el),
  };
  return out;
}
const hints = s => { const all = createHints(s.shell, { tour: () => null, busy: () => false }); all.start(); return all; };

test('in the city a hint lets others finish, elsewhere it comes at once', async t => {
  const s = stage(t), all = hints(s);
  s.shell.floor.take();
  assert.ok(all.hint('tram', 'The tram costs nothing.'));
  await s.wait(8000);
  assert.equal(s.hint(), '', 'somebody has spoken eight seconds ago');
  await s.wait(3000);
  assert.match(s.hint(), /tram costs nothing/);
  await s.leave();
  s.values.world = { ...s.values.world, slug: 'chutes' };
  s.shell.floor.take();
  all.hint('drift', 'Hold it in a bend.');
  await s.wait(400);
  assert.match(s.hint(), /in a bend/, 'in a race it is worth something only now');
});

test('on a phone no sentence names something no thumb can find', async t => {
  const s = stage(t, { slug: 'chutes' }), all = hints(s), plain = s.app.input.actions();
  s.app.input.actions = () => [...plain, { id: 'motion.shoulder', label: 'Look over the other shoulder', defaults: ['KeyX'] }, { id: 'motion.hook', label: 'Coin line', defaults: ['KeyH'], touch: { label: 'Line' } }];
  assert.ok(all.hint('a', '[[motion.shoulder]] looks over the other shoulder.'));
  s.shell.device.kind = 'touch';
  assert.equal(all.hint('b', '[[motion.shoulder]] looks over the other shoulder.'), false);
  assert.ok(all.hint('c', 'Hold [[motion.hook]] and swing.'));
  assert.ok(all.hint('d', '[[panel.help]] knows more.'));
});

test('on a small screen a hint hangs under the top bar, waits for a question, and changes its place with the window', async t => {
  const s = stage(t, { slug: 'chutes' }), all = hints(s), at = () => s.huds.map(p => p.id).filter(id => id.startsWith('shell.hint')), look = s.app.ui.root.querySelector;
  s.shell.device.small = true;
  s.app.ui.root.querySelector = q => (q.includes('.social-ask') ? {} : look(q));
  all.hint('drift', 'Hold it in a bend.');
  await s.wait(1000);
  assert.deepEqual(at(), [], 'one thing at a time');
  s.app.ui.root.querySelector = look;
  await s.wait(400);
  assert.deepEqual(at(), ['shell.hint.small']);
  s.shell.device.small = false;
  await s.wait(400);
  assert.deepEqual(at(), ['shell.hint']);
});

test('with a gamepad no hint names a key', async t => {
  const s = stage(t, { slug: 'chutes' }), all = hints(s);
  s.shell.device.kind = 'pad';
  s.app.ui._sign = id => (id === 'jump' ? { cap: 'A' } : { way: 'Menu, then Help and keys' });
  assert.equal(all.hint('b', '[[panel.help]] knows more.'), false);
  assert.ok(all.hint('c', '[[jump]] jumps.'));
});

test('on a small screen a hint waits for a notice', async t => {
  const s = stage(t, { slug: 'chutes' }), all = hints(s), hangs = () => s.huds.some(p => p.id.startsWith('shell.hint'));
  s.shell.device.small = true;
  s.app.ui.root.querySelector = q => (q.includes('.toast') && s.notice ? {} : null);
  s.notice = true;
  all.hint('drift', 'Hold it in a bend.');
  await s.wait(3000);
  assert.equal(hangs(), false, 'one message at a time');
  s.notice = false;
  await s.wait(1000);
  assert.equal(hangs(), true);
  s.shell.device.small = false;
  s.notice = true;
  await s.wait(1000);
  assert.equal(hangs(), true, 'where there is room both may hang');
});

test('whoever holds a gamepad is told once where the text gets larger, after the first walk, and nobody else is', async t => {
  const s = stage(t, { slug: 'chutes' }), size = { now: 1 }, tour = { state: 'on', done: [], step: 'walk' };
  s.app.settings.get = k => (k === 'shell.hints' ? true : k === 'ui.textSize' ? size.now : null);
  const all = createHints(s.shell, { tour: () => tour, busy: () => false }), told = () => /text can be larger/.test(s.hint());
  const comes = async () => { for (let n = 0; n < 240; n++) { await s.wait(500); if (told()) return true; } return false; };
  all.start();
  assert.equal(await comes(), false, 'not with a keyboard');
  s.shell.device.kind = 'pad';
  s.app.ui._sign = () => ({ cap: 'A' });
  assert.equal(await comes(), false, 'not before the first walk');
  tour.done.push('walk');
  assert.equal(await comes(), true);
  await s.wait(20000);
  assert.equal(await comes(), false, 'once');
  s.memory.set('hints', []);
  size.now = 1.25;
  assert.equal(await comes(), false, 'whoever has chosen a size knows the way');
});

test('in the rounds of the Hunt the shell keeps its advice to itself', async t => {
  for (const [slug, words] of [['shut-chute', false], ['unfinished', false], ['repair-shop', false], ['somewhere', true]]) {
    const s = stage(t, { slug });
    hints(s);
    let any = '';
    for (let i = 0; i < 120; i++) { await s.wait(1000); any += s.hint(); }
    assert.equal(any !== '', words, slug);
    t.mock.reset();
    t.mock.timers.reset();
  }
});

test('in a race or a fight neither a hint nor the card comes out', async t => {
  for (const held of [true, false]) {
    const s = stage(t, { slug: 'somewhere' });
    s.held = held;
    hints(s);
    let any = '';
    for (let i = 0; i < 120; i++) { await s.wait(1000); any += s.hint(); }
    assert.equal(any === '', held);
    t.mock.reset();
    t.mock.timers.reset();
  }
});

test('nobody is sent to a door that Amalgam has covered', async t => {
  const door = { id: 'd', type: 'core:portal', x: 3, y: 0, z: 0, data: { world: 'w_9' } }, hood = { id: 'm', type: 'folk:meter', x: 3, y: 0, z: 1 };
  for (const [props, state, words] of [[[door], {}, true], [[door, hood], {}, false], [[door], { 'folk.raid': { phase: 'on' } }, false]]) {
    const s = stage(t, { props, state }), all = hints(s);
    await s.wait(3000);
    assert.equal(all.situation.door, words);
    t.mock.reset();
    t.mock.timers.reset();
  }
});

test('the card comes out by itself once, when somebody stands still and nobody speaks', async t => {
  const s = stage(t, { answer: { shown: false } });
  create(s.shell).start();
  s.shell.tour.state = 'on';
  await s.enter();
  await s.wait(8000);
  assert.ok(!s.slip(), 'the first steps are not over');
  s.shell.tour.state = 'finished';
  s.app.player.vx = 4;
  await s.wait(5000);
  assert.ok(!s.slip(), 'nobody is stopped while walking');
  s.app.player.vx = 0;
  s.shell.floor.speak(4000);
  await s.wait(4000);
  assert.ok(!s.slip(), 'somebody is speaking');
  await s.wait(5000);
  assert.ok(!s.slip(), 'what was just said may be read to the end');
  await s.wait(3000);
  assert.ok(s.slip());
  await s.wait(20000);
  assert.ok(!s.slip(), 'it goes by itself');
  assert.equal(s.sent.filter(([id, d]) => id === MSG.card && d.did === 'shown').length, 1);
  await s.wait(9000);
  assert.deepEqual([s.slip(), s.opened.length], [false, 0], 'and stays away, and never covered the screen');
});

test('a jump or a page that takes the first card away before it could be read does not count as shown', async t => {
  const disturb = { 'a jump': [s => { s.app.player.mode = 'air'; }, s => { s.app.player.mode = 'walk'; }], 'a page': [s => s.open(true), s => s.open(false)], 'a sign': [s => s.classes.add('has-banner'), s => s.classes.delete('has-banner')] };
  for (const [what, [begin, end]] of Object.entries(disturb)) {
    const s = stage(t, { answer: { shown: false } }), told = () => s.sent.filter(([id, d]) => id === MSG.card && d.did === 'shown').length;
    create(s.shell).start();
    await s.enter();
    await s.wait(10000);
    assert.ok(s.slip(), what);
    await s.wait(1000);
    begin(s);
    await s.wait(300);
    assert.deepEqual([s.slip(), told()], [false, 0], `${what}: it gives way, and nobody has read it`);
    end(s);
    await s.wait(9000);
    assert.ok(s.slip(), `${what}: it comes again`);
    await s.wait(20000);
    assert.deepEqual([s.slip(), told()], [false, 1], what);
    await s.wait(20000);
    assert.ok(!s.slip(), `${what}: and then never more`);
    t.mock.reset();
    t.mock.timers.reset();
  }
});

test('right after the end of the Hunt no card comes out', async t => {
  const s = stage(t, { answer: { shown: false } });
  create(s.shell).start();
  s.hushed = true;
  await s.enter();
  await s.wait(60000);
  assert.ok(!s.slip());
  s.hushed = false;
  await s.wait(3000);
  assert.ok(s.slip());
});

test('a punch waits for a quiet moment, and several come together', async t => {
  const s = stage(t);
  create(s.shell).start();
  await s.enter();
  await s.wait(5000);
  const punch = done => s.heard[MSG.tonight]({ ...s.app.card, done });
  const busy = [['a race', () => { s.app.player.mode = 'seat'; }, () => { s.app.player.mode = 'walk'; }], ['a game', () => { s.values['logic.game'] = {}; }, () => { s.values['logic.game'] = null; }], ['a sign', () => s.classes.add('has-banner'), () => s.classes.delete('has-banner')],
    ['a panel', () => s.open(true), () => s.open(false)], ['a countdown', () => { s.shell.taken = () => true; }, () => { s.shell.taken = () => false; }], ['a fight', () => { s.app.players.get = () => ({ extra: { hp: 80 } }); }, () => { s.app.players.get = () => ({ extra: {} }); }]];
  punch(['arcade']);
  for (const [what, begin, end] of busy) {
    begin();
    await s.wait(4000);
    assert.ok(!s.slip(), what);
    end();
  }
  punch(['arcade', RING, 'heart']);
  await s.wait(2500);
  assert.match(s.words(), /The Tuppenny, A heart/);
  assert.doesNotMatch(s.words(), /ring|Ida|trace/i, 'the middle stays without a word');
  assert.doesNotMatch(s.words(), /own/, 'nobody without a world is sent to its door');
  await s.wait(4000);
  assert.ok(!s.slip(), 'and it is gone again');
  await s.wait(6000);
  assert.ok(!s.slip(), 'each punch is shown once');
});

test('a card that was put away never comes out again', async t => {
  const s = stage(t, { answer: { away: true } });
  create(s.shell).start();
  await s.enter();
  await s.wait(5000);
  s.heard[MSG.tonight]({ ...s.app.card, done: ['arcade'] });
  await s.wait(9000);
  s.heard[MSG.tonight]({ ...s.app.card, done: s.app.card.fields, full: true, paid: true });
  await s.wait(9000);
  assert.deepEqual([s.huds.length, s.opened.length, s.banners.length], [0, 0, 0]);
});

test('the full card gets one moment, and tells the server when it begins', async t => {
  const s = stage(t);
  create(s.shell).start();
  await s.enter();
  await s.wait(5000);
  s.heard[MSG.tonight]({ ...s.app.card, done: s.app.card.fields, full: true });
  await s.wait(6000);
  assert.equal(s.banners.length, 1);
  assert.ok(!s.sent.some(([, d]) => d.did === 'full'), 'the line of signs has not reached it yet');
  s.app.card = { ...s.app.card, done: s.app.card.fields, full: true, paid: true };
  s.banners[0]({ layer: element(), end() {} });
  await s.wait(20000);
  assert.equal(s.sent.filter(([, d]) => d.did === 'full').length, 1);
  assert.deepEqual([s.banners.length, s.slip()], [1, false]);
});

test('F5 before the moment: paid by then, and the moment comes all the same, once', async t => {
  const all = FIELDS.map(f => f.id), full = { done: all, full: true, paid: true };
  const s = stage(t, { answer: full });
  s.memory.set('tonight.told', all.slice(1));
  create(s.shell).start();
  await s.enter();
  await s.wait(6000);
  assert.equal(s.banners.length, 1);
  s.banners[0]({ layer: element(), end() {} });
  await s.wait(20000);
  assert.deepEqual([s.banners.length, s.memory.get('tonight.told').length], [1, all.length]);
});

test('a full card that was seen, or was filled on another computer, stays quiet', async t => {
  for (const told of [FIELDS.map(f => f.id), null]) {
    const s = stage(t, { answer: { done: FIELDS.map(f => f.id), full: true, paid: true } });
    if (told) s.memory.set('tonight.told', told);
    create(s.shell).start();
    await s.enter();
    await s.wait(9000);
    assert.equal(s.banners.length, 0);
    t.mock.timers.reset();
    t.mock.restoreAll?.();
  }
});

test('a mark stands before a thing, and before a house first', () => {
  const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));
  near(before({ x: 10, y: 1, z: 5, yaw: Math.PI / 2 }, 2), [12, 1, 5]);
  near(before({ x: 10, y: 1, z: 5 }), [10, 1, 5]);
  const [out, inside] = throughHouse({ x: 100, y: 0, z: 0, data: { yaw: Math.PI / 2 } }, { x: 110, y: 0, z: 0 });
  assert.ok(out[0] > 120, 'outside the wall that lies across from the door');
  assert.ok(inside[0] > 100 && inside[0] < 104);
});

test('one goal at a time, and arriving takes it away', async t => {
  const marks = { 'arcade-front': [{ x: 40, y: 0, z: 0 }], 'race-display': [{ x: 0, y: 0, z: 40 }] }, s = stage(t, { marks });
  const goal = createGoal(s.shell, { card: () => s.app.card });
  await goal.show('arcade');
  await goal.show('mile');
  assert.equal(s.shell.goal, 'mile');
  assert.equal(s.said.line.text, fieldOf('mile').go);
  assert.equal(s.said.line.at()[2], 40);
  s.app.player.z = 38;
  goal.walk(performance.now());
  assert.equal(s.said.line.at, null, 'the mark is gone');
  assert.equal(goal.current, null);
  goal.walk(performance.now() + 60000);
  assert.deepEqual([s.said.line, s.shell.goal], [null, null]);
});

test('a favour leads to one person by name, walks with them, and ends when one can talk to them', async t => {
  const stand = (x, more) => ({ p: [[x, 0, 0]], t0: 0, v: 0, yaw: 0, act: '', ...more }), state = { 'folk.p.gus': stand(5), 'folk.p.wren': { p: [[20, 0, 0], [20, 0, 40]], t0: 100000, v: 2, yaw: 0, act: '' }, 'folk.raid': null };
  const s = stage(t, { state, asks: ['wren'], marks: { 'folk-mechanic': [{ x: 1, y: 0, z: 1 }] } }), goal = createGoal(s.shell, { card: () => s.app.card }), at = () => s.said.line.at().map(Math.round);
  await goal.show('favour');
  assert.deepEqual([s.said.line.label, s.said.line.text], ['Wren Tully', 'Ask Wren Tully. Somebody always needs a hand.'], 'she has something to ask, he stands nearer and has not');
  assert.deepEqual(at(), [20, 3, 0], 'where she is, not where she is going');
  await s.wait(10000);
  goal.walk(performance.now());
  assert.deepEqual(at(), [20, 3, 20]);
  Object.assign(s.app.player, { x: 20, z: 19 });
  s.prompt = { id: 'prop:bench' };
  goal.walk(performance.now());
  assert.equal(goal.current, 'favour', 'the bench is not her');
  s.prompt = { id: 'folk:wren' };
  goal.walk(performance.now());
  assert.deepEqual([goal.current, s.said.line.at], [null, null]);
  await goal.show('favour');
  s.prompt = null;
  state['folk.p.wren'].busy = true;
  goal.walk(performance.now());
  assert.equal(s.said.line.label, 'Gus Ampersand', 'whoever has no time is not waited for');
  delete state['folk.p.gus'];
  delete state['folk.p.wren'];
  await goal.show('favour');
  assert.equal(goal.current, null);
  assert.match(s.lines.at(-1), /Nobody is out/, 'and nobody is sent to an empty bench');
});

test('the names and the ways of the people are those of modules/folk', () => {
  assert.deepEqual(NAMES, Object.fromEntries(PEOPLE.map(p => [p.id, p.name])));
  for (const leg of [{ p: [[1, 40, 2]], t0: 0, v: 0 }, { p: [[0, 40, 0], [3, 40, 4], [3, 41, 4], [9, 41, 4]], t0: 1000, v: 1.35 }]) for (const now of [0, 1000, 3000, 5200, 8000, 60000]) {
    const { x, y, z } = poseAt(leg, now, {}), at = along(leg, now);
    assert.ok(Math.hypot(at.x - x, at.y - y, at.z - z) < 1e-6, `at ${now}`);
  }
});

test('one way at a time: the one that was chosen last', async t => {
  const s = stage(t, { marks: { 'race-display': [{ x: 0, y: 0, z: 40 }] } }), goal = createGoal(s.shell, { card: () => s.app.card });
  s.marked.add('hub.post');
  await goal.show('mile');
  goal.walk(performance.now());
  assert.deepEqual([goal.current, s.marked.size], ['mile', 0]);
  s.marked.add('hub.post');
  goal.walk(performance.now());
  assert.deepEqual([goal.current, s.marked.size], [null, 1]);
  s.marked.add('hunt.journal');
  await goal.show('mile');
  assert.deepEqual([goal.current, s.marked.size], ['mile', 0], 'the way of the journal is one as well');
});

test('whoever asks for a way sees it at once, also while a Collector has the word, and then he has it again', async t => {
  const s = stage(t, { marks: { 'race-display': [{ x: 0, y: 0, z: 40 }] } }), goal = createGoal(s.shell, { card: () => s.app.card }), GREY = 25, RACE = 30;
  await goal.show('mile');
  assert.ok(s.said.line.priority > GREY && s.said.line.priority < RACE);
  await s.wait(9100);
  goal.walk(performance.now());
  assert.ok(s.said.line.priority < GREY);
  assert.equal(goal.current, 'mile', 'it is not forgotten');
});

test('behind the door the mark goes on without a word, and whoever asks in there is not sent away', async t => {
  const lever = { type: 'arena:lever', x: 0, y: 0, z: 30, yaw: 0 }, boards = [{ type: 'race:board', x: 5, y: 0, z: 0, yaw: 0, data: { track: 'change' } }, { type: 'race:board', x: 60, y: 0, z: 0, yaw: 0, data: { track: 'mile' } }];
  const s = stage(t, { slug: 'overglass', marks: { 'arena-door': [{ x: 0, y: 0, z: 0 }] }, props: [lever, ...boards] }), goal = createGoal(s.shell, { card: () => s.app.card });
  await goal.show('breakers');
  goal.walk(performance.now());
  assert.equal(s.memory.get('tonight.goal').inside, true, 'arrived at the door, and it goes on in there');
  s.values.world = { slug: 'breakers', system: true, marks: {} };
  goal.enter();
  assert.equal(goal.current, 'breakers');
  assert.equal(s.said.line.at()[2], 32.2);
  assert.equal(s.said.line.form, 'dots');
  assert.equal(goal.far('breakers'), 0);
  await goal.show('breakers');
  assert.deepEqual([s.asked.length, s.said.line.form, s.said.line.text], [0, 'full', fieldOf('breakers').inside.say]);
  s.values.world = { slug: 'chutes', system: true, marks: {} };
  await goal.show('mile');
  assert.equal(s.said.line.at()[0], 60, 'the sign of the other race is not meant');
  s.values.world = { slug: 'float', system: true, marks: {} };
  await goal.show('float');
  assert.deepEqual([s.asked.length, s.said.line.at, s.said.line.text], [0, null, fieldOf('float').inside.say]);
});

test('a world without a marquee: the key of the atlas opens the page of this world, once', async t => {
  const s = stage(t, { slug: 'desire-lines' }), pages = [];
  s.app.tryUse = name => (name === 'worlds' ? { page: id => pages.push(id) } : null);
  s.values.world.id = 'w_here';
  const goal = createGoal(s.shell, { card: () => s.app.card });
  await goal.show('heart');
  s.app.bus.emit('panel:open', { id: 'worlds-atlas' });
  s.app.bus.emit('panel:open', { id: 'worlds-atlas' });
  assert.deepEqual(pages, ['w_here']);
});

test('whoever is not in the city is asked first, and finds the mark on the other side', async t => {
  const s = stage(t, { slug: 'somewhere', system: false }), goal = createGoal(s.shell, { card: () => s.app.card });
  s.app.yes = false;
  await goal.show('float');
  assert.deepEqual([s.asked.length, s.went.length], [1, 0]);
  s.app.yes = true;
  await goal.show('float');
  assert.deepEqual(s.went, ['home']);
  s.values.world = { slug: 'overglass', system: true, marks: { 'club-door': [{ x: 9, y: 0, z: 9, data: { yaw: 0 } }], club: [{ x: 9, y: 0, z: 20 }] } };
  goal.enter();
  assert.equal(goal.current, 'float');
  s.values.world = { slug: 'elsewhere', system: true, marks: {} };
  goal.enter();
  assert.equal(goal.current, null, 'the player has decided otherwise');
  assert.equal(s.memory.get('tonight.goal'), null);
});
