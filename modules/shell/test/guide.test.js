// What the guide says and how much room it takes, played on a stage of cardboard: a clock that is moved by hand, and an app that only remembers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create } from '../client/first/index.js';
import { nearness } from '../client/hud/marks.js';
import { ORDER } from '../../../shared/constants.js';
import { MSG } from '../shared/ids.js';
import { OWN_DOOR, STEPS, VISIT, VISIT_BOOK, nextStep, stepOf } from '../shared/steps.js';

const ALL = STEPS.map(s => s.id), CITY = { id: 'w_city', slug: 'overglass', system: true, marks: {} }, MINE = { id: 'w_mine', slug: 'mine' }, OTHER = { id: 'w_other', slug: 'other' };
const door = (world, x) => ({ id: `d-${world}`, type: 'core:portal', x, y: 0, z: 0, scale: 1, data: { world } });
const ownDoor = x => ({ id: 'own', type: OWN_DOOR.prop, x, y: 0, z: 0, scale: 1, data: { accent: '#ffd27a' } });
const phone = x => ({ id: 'tel', type: 'hunt:machine', x, y: 0, z: 0, data: { trace: 'first' } });

/** done: steps taken already. props: what stands in the world. The clock starts at zero and only wait() moves it. */
function stage(t, { world = CITY, done = [], state = 'on', props = [], lit = [], seen = false, liked = false, pins = false } = {}) {
  let clock = 0, tick = null;
  t.mock.method(performance, 'now', () => clock);
  const bus = {}, sent = [], bigs = [], values = { mode: 'play', world, role: world === MINE ? 'owner' : 'visitor' }, classes = new Set();
  const out = { line: null, sent, bigs, values, classes, prompt: null, marks: new Set(), speaking: false, held: false, still: true, asked: false };
  const now = { state, done: [...done], lit, seen, liked };
  const TOUR = () => ({ ...now, done: [...now.done], steps: ALL, step: now.state === 'on' ? nextStep(STEPS, now.done, values.role === 'owner' ? 'home' : '')?.id ?? null : null, home: { id: MINE.id, name: 'Mine' }, paid: false, novisit: ['overglass', CITY.id, MINE.id] });
  const app = {
    ui: { h: () => ({}), icon: () => ({}), panel() {}, anyOpen: () => false, root: { classList: { contains: c => classes.has(c) }, querySelector: q => (out.asked && q === '.social-ask' ? {} : null) }, _filming: () => classes.has('cinema') },
    net: { on(id, fn) { out.push = () => fn(TOUR()); }, request(id, d) { sent.push([id, d]); if (id === MSG.did && d.step === OWN_DOOR.id) now.seen = true; return Promise.resolve(TOUR()); } },
    store: { get: k => values[k] }, travel: { busy: false }, bus: { on: (evt, fn) => { bus[evt] = fn; } }, log: { warn() {}, error() {} },
    engine: { onUpdate(fn, order) { assert.equal(order, ORDER.UI); tick = fn; } },
    player: { x: 0, y: 0, z: 0, mode: 'walk', alive: true }, fx: { burst() {} }, audio: { play() {} },
    interact: { current: () => out.prompt, add: () => () => {} },
    input: { glyph: id => id, actions: () => [['panel.atlas', 'KeyM'], ['build.toggle', 'KeyB']].map(([id, key]) => ({ id, defaults: [key] })) },
    props: { all: type => (type ? props.filter(p => p.type === type) : props) }, reg: { props: { get: type => ({ title: 'Telescope', size: [1, 1, 1], use: type === 'core:telescope', tags: [] }) }, kind: () => ({ has: () => true }) },
    tryUse: name => (name === 'worlds' ? { page() {}, atlas() {}, create() {} } : name === 'build' ? { start() {} } : name === 'accounts' && pins ? {} : null),
  };
  const shell = { app, tour: null, goal: null, floor: { get speaking() { return out.speaking; }, look() {}, free: () => out.still }, marked: id => out.marks.has(id), held: () => out.held, calm: () => true, api: { objective(text, more) { out.line = text ? { text, ...more } : null; }, big: (...a) => bigs.push(a) } };
  create(shell).start();
  out.app = app;
  out.shell = shell;
  out.now = now;
  /** Lets time go by, ten looks a second. */
  out.wait = async ms => { for (const end = clock + ms; clock < end;) { clock += 100; for (let i = 0; i < 8; i++) tick(); await null; } };
  out.enter = async () => { bus['world:enter']({ world: values.world }); await new Promise(setImmediate); await out.wait(2000); };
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

test('whoever builds in the world of a friend is not told all the time to go home', async t => {
  const s = stage(t, { world: OTHER, done: ALL.filter(id => id !== 'block' && id !== 'coin'), liked: true });
  await s.enter();
  assert.deepEqual([s.line.text, s.line.form], [stepOf('block').away, 'full']);
  s.values.mode = 'build';
  await s.wait(300);
  assert.equal(s.line.form, 'dots');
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

test('after the last step the way leads to one\'s own door, one sentence is said there, and never again', async t => {
  const s = stage(t, { state: 'finished', done: ALL, lit: [MINE.id], props: [door(MINE.id, 5), ownDoor(30)] });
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
  await s.wait(3000);
  assert.equal(s.line, null);
  await s.wait(10000);
  assert.equal(s.line.text, stepOf('walk').away, 'whoever lets it ring is not left alone: everybody arrives four metres from it, and may not know yet how to walk');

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
  for (const [pins, words] of [[true, stepOf('block').away], [false, stepOf('world').done]]) {
    const s = stage(t, { done: ['walk', 'use', 'look', 'door'], pins });
    await s.enter();
    s.now.done.push('world');
    s.push();
    await s.wait(300);
    if (pins) { assert.equal(s.line, null, 'first its sign'); await s.wait(5100); }
    assert.equal(s.line.text, words);
  }
});

test('in the world of somebody else one may look around first', async t => {
  const s = stage(t, { world: OTHER, done: ['walk', 'use', 'look', 'door'] });
  await s.enter();
  assert.deepEqual([s.line.text, s.line.keys], [VISIT.away, []], 'nothing is promised that does not stand here');
  await s.wait(45000);
  assert.equal(s.line.text, stepOf('world').away, 'then the guide goes on');
  const book = { id: 'b', type: VISIT_BOOK.prop, x: 9, y: 0, z: 0 }, slot = { id: 's', type: VISIT.prop, x: 20, y: 0, z: 0 };
  for (const [props, words] of [[[book], VISIT_BOOK], [[book, slot], VISIT]]) {
    const v = stage(t, { world: OTHER, done: ['door'], props });
    await v.enter();
    assert.deepEqual([v.line.text, v.line.label, !!v.line.at()], [words.say, words.label, true]);
  }
  const fan = stage(t, { world: OTHER, done: ['walk', 'use', 'look', 'door'], liked: true });
  await fan.enter();
  assert.equal(fan.line.text, stepOf('world').away, 'whoever gave a heart knows how it is done');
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
