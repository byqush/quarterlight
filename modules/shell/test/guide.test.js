// What the guide says and how much room it takes, played on a stage of cardboard: a clock that is moved by hand, and an app that only remembers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create } from '../client/first/index.js';
import { nearness } from '../client/hud/marks.js';
import { ORDER } from '../../../shared/constants.js';
import { MSG } from '../shared/ids.js';
import { signOf } from '../../../client/kernel/ui-signs.js';
import { HOMELESS, OWN_DOOR, STEPS, VISIT_SHOP, WORKSHOP, nextStep, stepOf } from '../shared/steps.js';

const ALL = STEPS.map(s => s.id), CITY = { id: 'w_city', slug: 'overglass', system: true, marks: {} }, MINE = { id: 'w_mine', slug: 'mine' }, OTHER = { id: 'w_other', slug: 'other' };
const door = (world, x) => ({ id: `d-${world}`, type: 'core:portal', x, y: 0, z: 0, scale: 1, data: { world } });
const ownDoor = x => ({ id: 'own', type: OWN_DOOR.prop, x, y: 0, z: 0, scale: 1, data: { accent: '#ffd27a' } });
const thing = (id, x, more = {}) => ({ id, type: 'core:telescope', x, y: 0, z: 0, scale: 1, ...more });
const awayOf = id => stepOf(id).away.replace('{home}', 'Mine');
const phone = x => ({ id: 'tel', type: 'hunt:machine', x, y: 0, z: 0, data: { trace: 'first' } });

/** What the other modules say with app.ui.occupies, and the class each of them goes by. */
const HANDS = { 'is-racing': 'race', 'race-drive-on': 'drive', 'arena-fights': 'fight', 'motion-runs': 'flight', 'hunt-traces-reading': 'reading', 'folk-called': 'raid' };

/** done: steps taken already. props: what stands in the world. The clock starts at zero and only wait() moves it. */
function stage(t, { world = CITY, done = [], state = 'on', props = [], lit = [], seen = false, pins = false, kept = new Map(), home = true, walls = () => false } = {}) {
  let clock = 0, tick = null;
  t.mock.method(performance, 'now', () => clock);
  const listeners = [], bus = { on(evt, fn) { (bus[evt] ??= []).push(fn); }, emit(evt, e) { for (const fn of bus[evt] ?? []) fn(e); } }, held = new Set(), kinds = { set kind(k) { app.ui.root.dataset.device = k; } };
  globalThis.addEventListener = (evt, fn) => { if (evt === 'keydown') listeners.push(fn); };
  const sent = [], bigs = [], values = { mode: 'play', world, role: world === MINE ? 'owner' : 'visitor' }, classes = new Set();
  const out = { line: null, sent, bigs, values, classes, prompt: null, marks: new Set(), speaking: false, held: false, still: true, asked: false };
  const now = { state, done: [...done], lit, seen, hush: 0 };
  const TOUR = () => ({ ...now, done: [...now.done], steps: ALL, step: now.state === 'on' ? nextStep(STEPS, now.done, values.role === 'owner' ? 'home' : '')?.id ?? null : null, home: home ? { id: MINE.id, name: 'Mine' } : null, paid: false, novisit: ['overglass', CITY.id, MINE.id] });
  const app = {
    ui: { h: () => ({}), icon: () => ({}), panel() {}, anyOpen: () => false, occupied: (...but) => Object.entries(HANDS).find(([name, word]) => classes.has(name) && !but.includes(word))?.[1] ?? '', _dock: () => [{ action: 'panel.atlas', label: 'Atlas' }, { action: 'build.toggle', label: 'Build' }], _menuLabel: () => 'Something', _sign: (id, device) => signOf(app, id, device), root: { dataset: { device: 'keys' }, matches: q => q.split(', ').some(c => classes.has(c.slice(1))), addEventListener: (evt, fn) => { out.tap = () => fn({ target: { closest: () => ({}) } }); }, classList: { contains: c => classes.has(c) }, querySelector: q => (out.asked && q === '.social-ask' ? {} : null) }, _filming: () => classes.has('cinema') },
    net: { on(id, fn) { out.push = () => fn(TOUR()); }, request(id, d) { sent.push([id, d]); if (id === MSG.did && d.step === OWN_DOOR.id) now.seen = true; else if (id === MSG.did && stepOf(d.step) && !now.done.includes(d.step)) now.done.push(d.step); return Promise.resolve(TOUR()); } },
    store: { get: k => values[k] }, travel: { busy: false }, bus, log: { warn() {}, error() {} },
    engine: { get camera() { return out.lens && { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...out.lens, 1] } }; }, onUpdate(fn, order) { assert.equal(order, ORDER.UI); tick = fn; } },
    player: { x: 0, y: 0, z: 0, mode: 'walk', alive: true, eye: () => [app.player.x, app.player.y + 1.6, app.player.z] }, voxels: { world: { raycast: (o, d, max) => (walls(o, d, max) ? { t: 1 } : null) } }, fx: { burst() {} }, audio: { play() {} },
    interact: { current: () => out.prompt, add: () => () => {}, prefer(fn) { out.wanted = fn; } },
    input: { get device() { return app.ui.root.dataset.device === 'pad' ? 'pad' : 'keys'; }, glyph: id => id, held: id => held.has(id), actions: () => [['panel.atlas', 'KeyM'], ['build.toggle', 'KeyB', 'RS'], ['panel.keep', 'KeyL'], ['panel.wardrobe', 'KeyK'], ['interact.use', 'KeyE', 'X']].map(([id, key, pad = null]) => ({ id, defaults: [key], pad })) },
    props: { all: type => (type ? props.filter(p => p.type === type) : props), get: id => props.find(p => p.id === id) }, reg: { props: { get: type => ({ title: 'Telescope', size: [1, 1, 1], use: type === 'core:telescope', tags: type === 'core:portal' ? ['door', 'portal'] : [] }) }, kind: () => ({ has: () => true }) },
    tryUse: name => (name === 'worlds' ? { page() {}, atlas() {}, create() {} } : name === 'build' ? { start() {} } : name === 'accounts' && pins ? {} : null),
  };
  const shell = { app, memory: { get: (k, or = null) => kept.get(k) ?? or, set: (k, v) => kept.set(k, v) }, tour: null, goal: null, floor: { get speaking() { return out.speaking; }, look() {}, free: () => out.still }, marked: id => out.marks.has(id), held: () => out.held, calm: () => true, api: { objective(text, more) { out.line = text ? { text, ...more } : null; }, big: (...a) => bigs.push(a) } };
  create(shell).start();
  out.app = app;
  out.hand = kinds;
  /** Presses the use key as the kernel does it: the thing answers at once, and a panel that opens lets go of every key. */
  out.use = (opens = false) => { held.add('interact.use'); if (opens) { bus.emit('panel:open', { id: 'x' }); held.clear(); } else for (const fn of listeners) fn({}); held.clear(); };
  out.tried = () => sent.filter(([id, d]) => id === MSG.did && d.step === 'use').length;
  out.shell = shell;
  out.now = now;
  /** Lets time go by, ten looks a second. */
  out.wait = async ms => { for (const end = clock + ms; clock < end;) { clock += 100; for (let i = 0; i < 8; i++) tick(); await null; } };
  out.enter = async () => { bus.emit('world:enter', { world: values.world }); await new Promise(setImmediate); await out.wait(2000); };
  return out;
}

test('in one\'s own world the block comes first, with words for the moment the tools are out', async t => {
  const s = stage(t, { world: MINE, done: ['world'] });
  await s.enter();
  assert.equal(s.line.text, stepOf('block').say);
  assert.deepEqual(s.line.keys, ['build.toggle']);
  s.values.mode = 'build';
  await s.wait(15000);
  assert.deepEqual([s.line.text, s.line.form, s.line.keys], [stepOf('block').making, 'full', ['build.main']], 'the one sentence that belongs to building stays');
});

test('whoever plays without a mouse is told how one turns, until a mouse moves', async t => {
  const s = stage(t);
  s.app.input.mouse = false;
  await s.enter();
  assert.match(s.line.text, /turn\.left and turn\.right turn you\.$/);
  s.app.input.mouse = true;
  await s.wait(2000);
  assert.doesNotMatch(s.line.text, /turn you/, 'a mouse says it by itself');
});

test('in the world of somebody else nobody is told what else there is to do, only that a step counted', async t => {
  for (const done of [['walk', 'use', 'look'], ['walk', 'use', 'look', 'door'], ALL.filter(id => id !== 'coin')]) {
    const s = stage(t, { world: OTHER, done });
    await s.enter();
    await s.wait(40000);
    assert.equal(s.line, null, done.join());
    s.values.mode = 'build';
    await s.wait(3000);
    assert.equal(s.line, null, 'nor while they build with a friend');
  }
  const s = stage(t, { world: OTHER, done: ['walk', 'use', 'look'] });
  await s.enter();
  s.now.done.push('door');
  s.push();
  await s.wait(300);
  assert.equal(s.line.text, stepOf('door').done);
  await s.wait(3500);
  assert.equal(s.line, null);
});

test('each step is said twice in an evening, also over F5, and a drive in between does not begin it anew', async t => {
  const kept = new Map(), done = ['walk', 'use', 'look', 'door'], words = stepOf('world').away, visit = async s => { s.values.world = CITY; await s.enter(); await s.wait(12000); };
  const s = stage(t, { done, kept });
  await visit(s);
  assert.deepEqual([s.line.text, s.line.form], [words, 'short'], 'it has been read');
  s.classes.add('race-drive-on');
  await s.wait(2000);
  assert.equal(s.line, null);
  s.classes.delete('race-drive-on');
  await s.wait(2000);
  assert.deepEqual([s.line.text, s.line.form], [words, 'short'], 'no new line after a drive');
  s.values.world = OTHER;
  await s.enter();
  const again = stage(t, { done, kept });
  await visit(again);
  assert.equal(again.line.text, words, 'a second time');
  again.values.world = OTHER;
  await again.enter();
  await visit(again);
  assert.equal(again.line, null, 'and no third time');
  again.now.done.push('world');
  again.push();
  await again.wait(6000);
  assert.equal(again.line.text, awayOf('block'), 'the next step is another matter');
  const hasty = stage(t, { done });
  for (let i = 0; i < 4; i++) { hasty.values.world = CITY; await hasty.enter(); assert.equal(hasty.line.text, words, 'what nobody had the time to read has not been said'); hasty.values.world = OTHER; await hasty.enter(); }
  const lame = stage(t, { kept: new Map([['first.told', { at: Date.now(), n: { walk: 5 } }]]) });
  await lame.enter();
  assert.equal(lame.line.text, stepOf('walk').away, 'whoever cannot walk yet needs the keys');
});

test('after the end of the Hunt nobody is given anything to do, and it goes on later', async t => {
  const s = stage(t, { world: MINE, done: ['walk', 'use', 'look', 'door'] });
  await s.enter();
  s.now.done.push('world');
  s.now.hush = 600000;
  s.push();
  await s.wait(300);
  assert.equal(s.line, null, 'no praise over her last words');
  s.now.hush = 500000;
  await s.enter();
  await s.wait(480000);
  assert.equal(s.line, null);
  await s.wait(30000);
  assert.equal(s.line.text, stepOf('block').say);
});

test('whoever has chosen a way at the fingerpost or in the journal is not shown another one', async t => {
  const s = stage(t, { done: ['walk', 'use', 'look'], lit: [MINE.id], props: [door('w_9', 30), ownDoor(40)] });
  s.marks.add('hub.post');
  await s.enter();
  assert.equal(s.line, null);
  s.marks.clear();
  s.marks.add('hunt.journal');
  await s.wait(300);
  assert.equal(s.line, null);
  s.marks.clear();
  await s.wait(300);
  assert.equal(s.line.text, OWN_DOOR.say);
});

test('where no other door stands, the atlas is the way, and one\'s own door is none', async t => {
  const s = stage(t, { world: MINE, done: ALL.filter(id => id !== 'door'), props: [door('overglass', 9), door(MINE.id, 12)] });
  await s.enter();
  assert.deepEqual([s.line.text, s.line.keys, s.line.at], [stepOf('door').away, ['panel.atlas'], null]);
});

test('in a trial of the Hunt the guide holds its tongue, and goes on outside', async t => {
  const s = stage(t, { world: { id: 'w_chute', slug: 'shut-chute', system: true }, done: ['walk'] });
  await s.enter();
  assert.equal(s.line, null);
  s.now.done.push('use');
  s.push();
  await s.wait(20000);
  assert.equal(s.line, null, 'no praise either');
  s.values.world = CITY;
  await s.enter();
  assert.equal(s.line.text, stepOf('use').done, 'what was done in there is praised out here');
  await s.wait(3500);
  assert.equal(s.line.text, stepOf('look').away);
});

test('in a race or a fight the guide holds its tongue, and goes on afterwards', async t => {
  const s = stage(t, { done: ['walk', 'use'] });
  await s.enter();
  assert.equal(s.line.text, stepOf('look').away);
  s.held = true;
  await s.wait(300);
  assert.equal(s.line, null, 'no step 4 of 7 over the road');
  s.now.done.push('look');
  s.push();
  await s.wait(60000);
  assert.equal(s.line, null, 'nor praise');
  s.held = false;
  await s.wait(1000);
  assert.equal(s.line.text, stepOf('look').done, 'it is said when the race is over');
  await s.wait(3500);
  assert.equal(s.line.text, stepOf('door').away);
});

test('a line that has been read draws back, and comes again with the next step', async t => {
  const s = stage(t, { done: ['walk'], props: [{ id: 't', type: 'core:telescope', x: 20, y: 0, z: 0 }] });
  await s.enter();
  assert.equal(s.line.form, 'full');
  await s.wait(12000);
  assert.equal(s.line.form, 'dots', 'the mark in the world says the rest');
  assert.ok(s.line.at());
  s.now.done.push('use');
  s.push();
  await s.wait(300);
  assert.equal(s.line.text, stepOf('use').done);
  await s.wait(3500);
  assert.deepEqual([s.line.text, s.line.form], [stepOf('look').away, 'full']);
  await s.wait(12000);
  assert.deepEqual([s.line.form, s.line.short], ['short', stepOf('look').title], 'without a mark a few words stay');
});

test('while somebody is asked something the line keeps its words, and has its time afterwards', async t => {
  const s = stage(t, { done: ['walk'], props: [{ id: 't', type: 'core:telescope', x: 20, y: 0, z: 0 }] });
  await s.enter();
  s.asked = true;
  await s.wait(30000);
  assert.equal(s.line.form, 'full', 'nobody reads two things at once, and on a phone held sideways the question hides the line');
  s.asked = false;
  await s.wait(3000);
  assert.equal(s.line.form, 'full');
  await s.wait(12000);
  assert.equal(s.line.form, 'dots');
});

test('somebody who stands where one arrives does not swallow the very first sentence', async t => {
  const s = stage(t);
  s.prompt = { id: 'folk:stranger' };
  await s.enter();
  await s.wait(15000);
  assert.deepEqual([s.line.text, s.line.form, s.line.keys], [stepOf('walk').away, 'full', ['walk']]);
  s.app.player.mode = 'seat';
  await s.wait(300);
  assert.equal(s.line.form, 'dots', 'whoever sits is not told to walk');
});

test('nothing covers what somebody builds or is about to use', async t => {
  const s = stage(t, { done: ['walk'], props: [{ id: 't', type: 'core:telescope', x: 20, y: 0, z: 0 }] });
  await s.enter();
  s.values.mode = 'build';
  await s.wait(300);
  assert.deepEqual([s.line.form, s.line.at], ['dots', null], 'no mark before a wall');
  s.values.mode = 'play';
  await s.wait(300);
  assert.equal(s.line.form, 'full', 'it has not been read yet');
  s.prompt = { id: 'x' };
  await s.wait(300);
  assert.equal(s.line.form, 'dots');
  assert.ok(s.line.at, 'the sign may belong to something on the way');
  s.app.player.x = 15.4;
  await s.wait(300);
  assert.equal(s.line.at, null, 'no mark over the name of what is at hand');
  assert.deepEqual([nearness(3), nearness(4), nearness(7), nearness(20)], [0, 0, 1, 1]);
  assert.ok(nearness(5.5) > 0 && nearness(5.5) < 1);
});

test('a scene ends the praise that came before it', async t => {
  const s = stage(t, { done: [] });
  await s.enter();
  s.now.done.push('walk');
  s.push();
  await s.wait(300);
  assert.equal(s.line.text, stepOf('walk').done);
  s.classes.add('cinema');
  await s.wait(300);
  assert.equal(s.line, null);
  s.classes.delete('cinema');
  await s.wait(1000);
  assert.notEqual(s.line.text, stepOf('walk').done);
});

test('praise is said once: a voice that begins finds the line empty after it, and a sign that covers it does not bring it back', async t => {
  const praise = stepOf('walk').done, walked = async () => {
    const s = stage(t, { done: [], props: [thing('post', 4)] });
    await s.enter();
    s.now.done.push('walk');
    s.push();
    await s.wait(300);
    assert.equal(s.line.text, praise);
    return s;
  };
  const s = await walked();
  s.now.done.push('use');                              // she picks up the telephone, which is the next step, and the voice begins
  s.push();
  s.speaking = true;
  await s.wait(1500);
  assert.equal(s.line.text, praise, 'it has its moment');
  await s.wait(1200);
  assert.equal(s.line, null, 'and does not stand over the voice');
  await s.wait(20000);
  assert.equal(s.line, null);
  s.speaking = false;
  await s.wait(300);
  assert.notEqual(s.line?.text, praise);

  for (const [read, again] of [[1500, false], [400, true]]) {
    const b = await walked();
    await b.wait(read - 300);
    b.classes.add('has-banner');
    await b.wait(4000);
    b.classes.delete('has-banner');
    await b.wait(100);
    assert.equal(b.line?.text === praise, again, again ? 'nobody could read it yet' : 'it had been read');
    await b.wait(3000);
    assert.notEqual(b.line?.text, praise);
  }
});

test('after the last step the way leads to one\'s own door, one sentence is said there, and never again', async t => {
  const s = stage(t, { state: 'finished', done: ALL, lit: [MINE.id], props: [door(MINE.id, -9), ownDoor(30)] });
  await s.enter();
  assert.deepEqual([s.line.text, s.line.label, s.line.at()[0]], [OWN_DOOR.say, OWN_DOOR.label, 30], 'the one under the coin, not the one in the ring');
  s.marks.add('worlds:door');
  await s.wait(300);
  assert.equal(s.line, null, 'modules/worlds is showing the door in the ring: one mark for one door');
  s.marks.clear();
  s.shell.goal = 'mile';
  await s.wait(300);
  assert.equal(s.line, null, 'somebody asked for the way to something else');
  s.shell.goal = null;
  await s.wait(300);
  assert.equal(s.line.text, OWN_DOOR.say);
  s.app.player.x = 25;
  await s.wait(200);
  assert.equal(s.line.text, OWN_DOOR.done);
  assert.ok(s.sent.some(([id, d]) => id === MSG.did && d.step === OWN_DOOR.id));
  await s.wait(8000);
  assert.equal(s.line, null);
  s.app.player.x = 0;
  await s.enter();
  assert.equal(s.line, null);
});

test('whoever sent the guide away hears nothing of a door either', async t => {
  const s = stage(t, { state: 'skipped', done: ALL, lit: [MINE.id], props: [ownDoor(30)] });
  await s.enter();
  assert.equal(s.line, null);
});

test('the telephone rings first, and the guide waits, but not for ever', async t => {
  const s = stage(t, { props: [phone(4)] });
  await s.enter();
  assert.equal(s.line, null, 'it has not begun to ring yet, and it will');
  s.marks.add('hunt.ringing');
  await s.wait(300);
  assert.deepEqual([s.line.text, s.line.keys, s.line.form], [stepOf('walk').ring, ['walk'], 'full'], 'everybody arrives four metres from it, and may not know yet how to walk');
  await s.wait(30000);
  assert.equal(s.line.text, stepOf('walk').ring, 'as long as it rings');
  s.app.player.x = 1.5;
  await s.wait(300);
  assert.equal(s.line, null, 'whoever stands before it has read enough');
  assert.ok(s.sent.some(([id, d]) => id === MSG.did && d.step === 'walk'), 'and the few steps there count as having walked');
  s.marks.clear();
  s.speaking = true;
  await s.wait(3000);
  assert.equal(s.line, null, 'nor does anything else come while it is listened to');

  const w = stage(t, { done: ['walk'], props: [phone(4)] });
  await w.enter();
  w.marks.add('hunt.ringing');
  await w.wait(3000);
  assert.equal(w.line, null, 'to somebody who can walk the bell says enough');
  await w.wait(10000);
  assert.equal(w.line.text, stepOf('use').ring, 'but whoever lets it ring is not left alone');

  const p = stage(t, { props: [phone(2)] });
  await p.enter();
  p.marks.add('hunt.ringing');
  await p.wait(20000);
  assert.equal(p.line, null, 'whoever stands before it is about to pick it up');
  p.marks.clear();
  p.speaking = true;
  await p.wait(9000);
  assert.equal(p.line, null, 'nobody writes over a voice');
  p.speaking = false;
  await p.wait(300);
  assert.equal(p.line.text, stepOf('walk').away);

  const far = stage(t, { props: [phone(80)] });
  await far.enter();
  assert.equal(far.line.text, stepOf('walk').away);
});

test('a badge is praise enough', async t => {
  for (const [pins, words] of [[true, awayOf('block')], [false, stepOf('world').done]]) {
    const s = stage(t, { done: ['walk', 'use', 'look', 'door'], pins });
    await s.enter();
    s.now.done.push('world');
    s.push();
    await s.wait(300);
    if (pins) { assert.equal(s.line, null, 'first its sign'); await s.wait(5100); }
    assert.equal(s.line.text, words);
  }
});

test('whatever answers the use key is a thing tried: a panel, a word, a tap on its sign; a door is not', async t => {
  const post = thing('post', 4), gate = door('w_x', 5);
  for (const [what, act] of [['a panel', s => s.use(true)], ['a word', s => s.use()], ['a finger', s => s.tap()]]) {
    const s = stage(t, { done: ['walk'], props: [post, gate] });
    await s.enter();
    s.prompt = { id: 'prop:d-w_x' };
    act(s);
    await s.wait(500);
    assert.equal(s.tried(), 0, `${what}: a door`);
    s.prompt = { id: 'prop:post' };
    act(s);
    act(s);
    await s.wait(500);
    assert.equal(s.tried(), 1, what);
    assert.equal(s.line.text, stepOf('use').done, `${what}: and it is said`);
  }
  const cat = stage(t, { done: ['walk'] });
  await cat.enter();
  cat.prompt = { id: 'folk:cat' };
  cat.use();
  assert.equal(cat.tried(), 1, 'somebody or something that is no prop');
  const menu = stage(t, { done: ['walk'], props: [post] });
  await menu.enter();
  menu.prompt = { id: 'prop:post' };
  menu.app.bus.emit('panel:open', { id: 'menu' });
  await menu.wait(300);
  assert.equal(menu.tried(), 0, 'the menu was opened, and nothing was used');
});

test('the praise for a thing waits until its page has been read', async t => {
  const s = stage(t, { done: ['walk'], props: [thing('post', 4)] });
  await s.enter();
  s.prompt = { id: 'prop:post' };
  s.use(true);
  s.app.ui.anyOpen = () => true;
  await s.wait(30000);
  s.app.ui.anyOpen = () => false;
  await s.wait(300);
  assert.equal(s.line.text, stepOf('use').done);
});

test('a telephone that rings on is no new call after a page that was read, and does not swallow the praise', async t => {
  const s = stage(t, { done: ['walk'], props: [thing('post', 4), phone(20)] });
  s.marks.add('hunt.ringing');
  await s.enter();
  await s.wait(14000);
  s.prompt = { id: 'prop:post' };
  s.use(true);
  s.app.ui.anyOpen = () => true;
  await s.wait(30000);
  s.app.ui.anyOpen = () => false;
  await s.wait(300);
  assert.equal(s.line?.text, stepOf('use').done);
});

test('beside the telephone the guide waits for a hand on it, and a hand on the telescope is not the one it means', async t => {
  const s = stage(t, { done: ['walk'], props: [thing('scope', 1), phone(2)] });
  s.marks.add('hunt.ringing');
  s.prompt = { id: 'prop:tel' };
  await s.enter();
  await s.wait(20000);
  assert.equal(s.line, null, 'it is about to be picked up');
  assert.equal(s.wanted(), 'prop:tel', 'and the key means it, whatever stands beside it');
  s.prompt = { id: 'prop:scope' };
  s.use();
  await s.wait(300);
  assert.deepEqual([s.tried(), s.line.text], [0, stepOf('use').ring], 'the story begins with that call');
  s.prompt = { id: 'prop:tel' };
  s.use();
  s.marks.clear();
  await s.wait(3000);
  assert.deepEqual([s.tried(), s.line.text], [1, stepOf('use').done]);
});

test('the key means the thing the sentence asks for, and nothing as long as nothing is said', async t => {
  const s = stage(t, { done: ['walk'], props: [thing('post', 4)] });
  assert.equal(s.wanted(), null);
  await s.enter();
  assert.deepEqual([s.line.at()[0], s.wanted()], [4, 'prop:post']);
  s.held = true;
  await s.wait(300);
  assert.equal(s.wanted(), null, 'a round has the word');
  const w = stage(t, { props: [thing('post', 4)] });
  await w.enter();
  assert.equal(w.wanted(), null, 'a walk is about no thing');
});

test('the mark points at what can be seen and reached: not through a wall, not under a roof one does not stand under', async t => {
  const up = d => d[1] === 1, behind = x => (o, d, max) => !up(d) && o[0] + (d[0] / Math.hypot(...d)) * max > x && o[0] < x;
  const at = async opts => { const s = stage(t, { done: ['walk'], ...opts }); await s.enter(); return s.line.at?.()[0] ?? null; };
  const near = thing('near', 6), out = thing('out', 20);
  assert.equal(await at({ props: [near, out] }), 6);
  assert.equal(await at({ props: [near, out], walls: (o, d) => up(d) && o[0] === 6 }), 20, 'the near one is in a house');
  assert.equal(await at({ props: [near, out], walls: (o, d) => up(d) && o[0] < 10 }), 6, 'and so is the player');
  assert.equal(await at({ props: [out, thing('side', -30)], walls: behind(10) }), -30, 'a wall stands before the near one');
  assert.equal(await at({ props: [out], walls: behind(10) }), null, 'none is better than one behind a wall');
  const corner = stage(t, { done: ['walk'], props: [near, out], walls: (o, d) => !up(d) && o[2] === 3 && d[0] < 10 });
  corner.lens = [-2, 2, 3];
  await corner.enter();
  assert.equal(corner.line.at()[0], 20, 'the eye sees round the corner, the picture does not');
  let wall = false;
  const s = stage(t, { done: ['walk'], props: [out, thing('side', -30)], walls: (...a) => wall && behind(10)(...a) });
  await s.enter();
  await s.wait(2000);
  wall = true;
  await s.wait(3000);
  assert.equal(s.line.at()[0], 20, 'a post in the way for a moment does not turn anybody around');
  await s.wait(9000);
  assert.equal(s.line.at()[0], -30);
});

test('the first door has something behind it, can be seen, and no meter hangs on it', async t => {
  const at = async (props, walls) => { const s = stage(t, { done: ['walk', 'use', 'look'], props, walls }); await s.enter(); return s.line.at?.()[0] ?? null; };
  const sample = door('show:core:snow', 5), lit = door('w_9', 30), far = door('w_8', 60);
  assert.equal(await at([sample, lit, far]), 30, 'an empty sample is no first visit');
  assert.equal(await at([sample]), 5, 'and better than none');
  assert.equal(await at([lit, far, { id: 'm', type: 'folk:meter', x: 30, y: 0, z: 1 }]), 60);
  assert.equal(await at([lit, door('w_7', -50)], (o, d) => d[0] > 1), -50, 'one that can be seen');
  assert.equal(await at([lit], (o, d) => d[0] > 1), 30);
});

test('a door with a name behind it is called by it, and the mark hangs before the house until the door can be seen', async t => {
  const city = { ...CITY, marks: { 'arcade-front': [{ x: 120, y: 0, z: 0 }, { x: 135, y: 0, z: 0 }] } }, s = stage(t, { world: city, done: ['walk', 'use', 'look'], props: [door('tuppenny', 150)], walls: (o, d) => d[0] > 20 });
  await s.enter();
  assert.deepEqual([s.line.text, s.line.label, s.line.at()[0]], [stepOf('door').named.replace('{place}', 'The Tuppenny'), 'The Tuppenny', 135], 'the one of them that is nearest to the door');
  s.app.player.x = 131;
  await s.wait(2000);
  assert.equal(s.line.at()[0], 150, 'before the entrance the way goes on inside');
  const two = stage(t, { world: { ...CITY, marks: {} }, done: ['walk', 'use', 'look'], props: [door('tuppenny', 150), { ...door('chutes', 190), z: 120 }] });
  await two.enter();
  for (const [x, z, name] of [[120, 60, 'The Tuppenny'], [190, 90, 'The Tuppenny'], [190, 118, 'The Chutes']]) {
    Object.assign(two.app.player, { x, z });
    await two.wait(3000);
    assert.equal(two.line.label, name, `at ${x}, ${z}`);
  }
  const other = stage(t, { world: city, done: ['walk', 'use', 'look'], props: [door('w_9', 30)] });
  await other.enter();
  assert.deepEqual([other.line.text, other.line.label], [stepOf('door').say, 'A lit door'], 'the world of a stranger is one of many');
});

test('the first door leads to something to play, past the quiet ones, and those come before the empty samples', async t => {
  const at = async (props, more) => { const s = stage(t, { done: ['walk', 'use', 'look'], props, ...more }); await s.enter(); return s.line.at?.()[0] ?? null; };
  const bus = door('w_bus', 10), hall = door('tuppenny', 150), race = door('chutes', -140), stairs = door('proving-stairs', 20);
  assert.equal(await at([bus, stairs, hall]), 150);
  assert.equal(await at([bus, stairs, hall, race]), -140, 'the nearer one of the two');
  assert.equal(await at([bus, hall], { walls: (o, d) => d[0] > 100 }), 150, 'it stands in a hall, and nobody sees it from the terrace');
  assert.equal(await at([bus, stairs]), 20);
  assert.equal(await at([bus, door('show:core:snow', 5)]), 10);
});

test('the door in the ring with the name of one\'s world counts as one\'s own, and only the one under the coin is pointed at', async t => {
  const s = stage(t, { state: 'finished', done: ALL, lit: [MINE.id], props: [door(MINE.id, 5), ownDoor(30)] });
  s.app.player.x = -20;
  await s.enter();
  assert.equal(s.line.at()[0], 30);
  s.app.player.x = 1;
  await s.wait(300);
  assert.equal(s.line, null);
  assert.ok(s.sent.some(([id, d]) => id === MSG.did && d.step === OWN_DOOR.id));
  s.app.player.x = -20;
  await s.enter();
  assert.equal(s.line, null, 'and nobody is sent to the other one after that');
});

test('a dark world is called by its name, and in the city its door is the way', async t => {
  const done = ALL.filter(id => id !== 'coin'), s = stage(t, { done, props: [door('w_9', 5), ownDoor(30)] });
  await s.enter();
  assert.deepEqual([s.line.text, s.line.label, s.line.at()[0], s.line.keys], ['Mine is still dark. Your door leads there: drop a coin in.', OWN_DOOR.label, 30, ['interact.use']]);
  const other = stage(t, { done });
  await other.enter();
  assert.deepEqual([other.line.text, other.line.keys, other.line.at], ['Mine is still dark. Go there and drop a coin in.', ['panel.atlas'], null], 'a city without that door');
  const second = stage(t, { done, lit: ['w_old'], seen: true, props: [ownDoor(30)] });
  await second.enter();
  assert.equal(second.line.at, null, 'the door leads to the lit one, and that is not the one we speak of');
});

test('a hand without a button for it reads the way through the menu', async t => {
  for (const kind of ['pad', 'touch']) {
    const s = stage(t, { world: MINE, done: ALL.filter(id => id !== 'coin') });
    s.hand.kind = kind;
    await s.enter();
    assert.ok(s.line.text.endsWith('Menu, then World settings.'), s.line.text);
    assert.deepEqual(s.line.keys, []);
    await s.wait(12000);
    assert.deepEqual([s.line.form, s.line.short], ['short', 'Menu, then World settings'], 'the way stays when the sentence draws back');
    s.hand.kind = 'keys';
    await s.wait(300);
    assert.deepEqual([s.line.text, s.line.keys], [stepOf('coin').say, ['panel.keep']]);
  }
  const s = stage(t, { done: ['world'], home: false });
  s.now.done = ALL.filter(id => id !== 'coin');
  s.hand.kind = 'pad';
  await s.enter();
  assert.equal(s.line.text, `${HOMELESS} Menu, then Make a world.`);
  const far = stage(t, { done: ALL.filter(id => id !== 'coin') });
  far.hand.kind = 'pad';
  await far.enter();
  assert.equal(far.line.text, `${awayOf('coin')} Menu, then Go to Mine.`, 'the button with its name, not the whole atlas');
  const dock = stage(t, { done: ['walk', 'use', 'look', 'door'] });
  dock.hand.kind = 'touch';
  await dock.enter();
  assert.deepEqual([dock.line.text, dock.line.keys], [stepOf('world').away, ['panel.atlas']], 'the dock of a phone has a key for the atlas');
});

test('whoever walks into the Repair Shop early hears one sentence, and then the house has the word', async t => {
  const SHOP = { id: 'w_shop', slug: WORKSHOP, system: true }, done = ['walk', 'use', 'look', 'door'];
  const s = stage(t, { world: SHOP, done });
  await s.enter();
  assert.deepEqual([s.line.text, s.line.at], [VISIT_SHOP.away, null]);
  await s.wait(25000);
  assert.equal(s.line, null, 'it has been read');
  const walker = stage(t, { world: SHOP, done });
  await walker.enter();
  walker.app.player.z = -15;
  await walker.wait(500);
  assert.equal(walker.line, null, 'behind a doorway the memory speaks');
  walker.app.player.z = 0;
  await walker.wait(3000);
  assert.equal(walker.line, null, 'and it is not said twice');
  const racer = stage(t, { world: SHOP, done });
  racer.held = true;
  racer.shell.held = () => true;
  await racer.enter();
  assert.equal(racer.line, null);
  const old = stage(t, { world: SHOP, done: ALL, state: 'finished', seen: true });
  await old.enter();
  assert.equal(old.line, null, 'whoever knows the way around is told nothing');
});

test('while somebody races, fights, flies a course or reads a letter there is no line', async t => {
  for (const name of ['race-drive-on', 'is-racing', 'arena-fights', 'motion-runs', 'hunt-traces-reading']) {
    const s = stage(t, { done: ['walk', 'use'] });
    await s.enter();
    assert.ok(s.line, name);
    s.classes.add(name);
    await s.wait(300);
    assert.equal(s.line, null, name);
    s.classes.delete(name);
    await s.wait(1000);
    assert.ok(s.line, name);
  }
  const s = stage(t, { done: ['walk'] });
  await s.enter();
  assert.ok(s.line.priority < 0, 'whoever else has something to say comes first, also with the lowest word');
});

test('the last sign says once what a wright is', async t => {
  const s = stage(t, { world: OTHER, done: ALL.slice(1) });
  await s.enter();
  s.now.done = ALL;
  s.now.state = 'finished';
  s.push();
  await s.wait(6000);
  assert.equal(s.bigs.length, 1);
  assert.match(s.bigs[0][1], /somebody who builds worlds/);
});

test('one celebration at a time: the prize comes with the last sign, the badge for the tour when it has been quiet after it', async t => {
  const s = stage(t, { world: OTHER, done: ALL.slice(1), seen: true }), told = () => s.sent.filter(([id, d]) => id === MSG.did && ['sign', 'rest'].includes(d.step)).map(([, d]) => d.step);
  await s.enter();
  assert.deepEqual(told(), []);
  s.now.done = ALL;
  s.now.state = 'finished';
  s.classes.add('has-banner');                                       // the badge of the last step
  s.push();
  await s.wait(6000);
  assert.deepEqual([s.bigs.length, told()], [0, []], 'the badge of the last step comes first');
  s.classes.delete('has-banner');
  await s.wait(5000);
  assert.deepEqual([s.bigs.length, told()], [1, ['sign']]);
  s.classes.add('has-banner');
  await s.wait(20000);
  s.classes.delete('has-banner');
  await s.wait(3000);
  s.still = false;                                                    // a message in the corner
  await s.wait(20000);
  assert.deepEqual(told(), ['sign'], 'neither behind the sign nor over a message');
  s.still = true;
  await s.wait(9000);
  assert.deepEqual(told(), ['sign', 'rest']);
  await s.wait(30000);
  assert.deepEqual(told(), ['sign', 'rest'], 'once');
});
