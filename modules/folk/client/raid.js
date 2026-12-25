// The Collectors as a player sees, hears and beats them. Owner: W19.5.
// Meters are props, men are figures that walk by the clock, the needle is a function of the clock: this file only decides what stands before the player
// and asks the server. Shapes are in raid/meter.js, the dial in raid/needle.js, words and counters in raid/strip.js, the letters of the office in raid/letter.js.
// The colour that leaves the street and comes back is grey/ash.js, the first visit of a player's life grey/first.js, the evening everybody wins together great/index.js.
import { BOLT, COLLECTOR_KEY, MSG, PROP, STATE } from '../shared/ids.js';
import { COLLECTOR } from '../shared/people.js';
import { FIRST, REACH, TIME, WIDE, atMeter, meterAt, sees } from '../shared/raid.js';
import { GREAT } from '../shared/great.js';
import { createGreat } from './great/index.js';
import { createAsh } from './grey/ash.js';
import { createFirstVisit } from './grey/first.js';
import { every } from './lib.js';
import { createHooded } from './raid/hooded.js';
import { createLetter } from './raid/letter.js';
import { createMeter } from './raid/meter.js';
import { createNeedle } from './raid/needle.js';
import { advice, createRest } from './raid/rest.js';
import { createStrip } from './raid/strip.js';

const NEAR = 48;                              // metres from a door or a man of the raid within which the sentence is shown
const NEXT_MS = 90000;                        // how long the mark of the next thing stays
const DOOR = 4.5, CLOSE = 4;                  // metres: whoever stands so close to a freed door has a resting key; so close to a meter or a bag nothing small asks for it
const WREN = 'folk-mechanic';

// ── what it sounds like: an office ────────────────────────────────────────
function sounds(audio) {
  const tone = (ctx, out, at, f, gain, d, { type = 'sine', to = 0, a = 0.003, t = 0 } = {}) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), s = at + t;
    o.type = type; o.frequency.setValueAtTime(f, s);
    if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + a + d);
    o.connect(g).connect(out); o.start(s); o.stop(s + a + d + 0.02);
  };
  const hiss = (ctx, out, at, f, gain, d, { type = 'bandpass', q = 1, to = 0, t = 0, a = 0.003 } = {}) => {
    const n = Math.max(1, Math.ceil(ctx.sampleRate * (a + d + 0.02))), buf = ctx.createBuffer(1, n, ctx.sampleRate), data = buf.getChannelData(0), src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), s = at + t;
    let v = 1234567 + Math.round(f);
    for (let i = 0; i < n; i++) { v = Math.imul(v, 1103515245) + 12345 | 0; data[i] = v / 2147483648; }
    fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, s);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, s + d);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + a + d);
    src.buffer = buf; src.connect(fl).connect(g).connect(out); src.start(s);
  };
  const def = (name, o, make) => audio.define(`folk:${name}`, { bus: 'sfx', volume: 0.6, near: 4, far: 34, ...o, make });
  def('bell', { seconds: 1.8, volume: 0.7, caption: 'A desk bell rings' }, (c, o, t) => { for (const [f, g, d] of [[2093, 0.4, 1.3], [4210, 0.16, 0.7], [6340, 0.08, 0.35]]) tone(c, o, t, f, g, d); hiss(c, o, t, 5200, 0.2, 0.03); });
  def('office', { seconds: 2.4, bus: 'ui', volume: 0.45, caption: 'Typewriters, and a door shutter' }, (c, o, t) => {
    for (let i = 0; i < 11; i++) { const s = i * 0.105 + (i % 3) * 0.018; hiss(c, o, t, 2400 + (i * 733) % 900, 0.4, 0.028, { t: s, q: 2.4 }); tone(c, o, t, 190 + (i % 4) * 14, 0.14, 0.03, { type: 'square', t: s }); }
    tone(c, o, t, 1760, 0.3, 0.7, { t: 1.24 }); hiss(c, o, t, 240, 0.5, 0.7, { type: 'lowpass', to: 90, t: 1.5, a: 0.1 });
  });
  def('paper', { seconds: 0.4, bus: 'ui', volume: 0.4, caption: 'A sheet of paper' }, (c, o, t) => { hiss(c, o, t, 2300, 0.34, 0.09, { to: 4200, a: 0.02, q: 0.8 }); hiss(c, o, t, 3600, 0.26, 0.12, { to: 1700, a: 0.02, t: 0.11, q: 0.8 }); });
  def('hood', { seconds: 0.7, caption: 'A heavy cloth falls' }, (c, o, t) => { hiss(c, o, t, 900, 0.5, 0.32, { to: 180, a: 0.09, q: 0.6 }); tone(c, o, t, 96, 0.5, 0.2, { to: 48, t: 0.13 }); });
  def('ratchet', { seconds: 0.5, volume: 0.4, far: 22 }, (c, o, t) => { for (let i = 0; i < 5; i++) { hiss(c, o, t, 3100, 0.34, 0.018, { t: i * 0.062, q: 5 }); tone(c, o, t, 640 + i * 22, 0.1, 0.02, { type: 'square', t: i * 0.062 }); } });
  def('bolt', { seconds: 0.9, volume: 0.7, caption: 'A bolt jumps out' }, (c, o, t) => { hiss(c, o, t, 2600, 0.5, 0.04, { q: 2 }); for (const [f, g, d] of [[1318, 0.34, 0.5], [2960, 0.18, 0.34], [4870, 0.08, 0.2]]) tone(c, o, t, f, g, d, { t: 0.015 }); for (const s of [0.34, 0.47, 0.55]) tone(c, o, t, 3400 - s * 900, 0.09, 0.07, { t: s }); });
  def('slip', { seconds: 0.3, volume: 0.5 }, (c, o, t) => { tone(c, o, t, 210, 0.4, 0.09, { type: 'triangle', to: 120 }); hiss(c, o, t, 1500, 0.24, 0.08, { to: 700, q: 3 }); });
  def('stamp', { seconds: 0.5, volume: 0.8, caption: 'A rubber stamp' }, (c, o, t) => { hiss(c, o, t, 1500, 0.2, 0.03); tone(c, o, t, 150, 0.7, 0.12, { to: 62, t: 0.17 }); hiss(c, o, t, 420, 0.6, 0.07, { type: 'lowpass', t: 0.17 }); });
  def('spill', { seconds: 1.8, volume: 0.7, caption: 'Coins roll out of a bag' }, (c, o, t) => { hiss(c, o, t, 1200, 0.3, 0.12, { to: 2600 }); for (let i = 0; i < 17; i++) { const s = 0.06 + i * 0.045 + (i * i % 7) * 0.02 + i * i * 0.0022; tone(c, o, t, 2500 + (i * 617) % 1900, 0.16 - i * 0.006, 0.12, { t: s }); tone(c, o, t, 5100 + (i * 431) % 1300, 0.05, 0.06, { t: s }); } });
  def('bulb', { seconds: 0.4, volume: 0.42 }, (c, o, t) => { hiss(c, o, t, 4200, 0.2, 0.014, { q: 2 }); tone(c, o, t, 1046, 0.24, 0.24); tone(c, o, t, 2093, 0.07, 0.12); });
  def('lit', { seconds: 2.4, bus: 'ui', volume: 0.5, caption: 'The bulbs burn again' }, (c, o, t) => { [523.3, 659.3, 784, 1046.5].forEach((f, i) => { tone(c, o, t, f, 0.22, 1.5, { t: i * 0.09, a: 0.02 }); tone(c, o, t, f / 2, 0.12, 1.2, { type: 'triangle', t: i * 0.09, a: 0.03 }); }); });
}

export function create(folk) {
  const { app } = folk, meter = createMeter(folk), needle = createNeedle(folk), strip = createStrip(folk);
  const meters = new Map(), men = new Map(), marks = new Map(), pops = [];      // meters: prop id -> { id, prop, left, at, doorAt }; pops: bulbs that will catch
  const focus = { kind: '', id: null, man: null }, spot = [0, 0, 0], rest = createRest();
  const ash = createAsh(folk), first = createFirstVisit(folk, { meters, men }), great = createGreat(folk, { men }), hooded = createHooded(folk, { meters, visit: () => first.visit() });
  /** Are men out whose bags one may pull? */
  const out = () => raid?.phase === 'on' || great.out();
  let raid = null, here = false, entered = 0, busy = 0, still = 0, nextOff = null, nextUntil = 0, paid = null, ended = '', cut = false, aside = false, rang = false;      // still: for so many pictures the key has no sign. cut: the line is gone, or the room is being compared after that

  sounds(app.audio);
  createLetter(folk);
  /** One thing at a time: whoever has a visit of their own learns at that door what a meter is. A raid beside it has no strip, no line, no marks and no end for them until it is over. Another matter is whoever has rung for it, or lends a hand in it. */
  const rests = () => !great.on() && !rang && (first.called() || Boolean(first.visit()?.mine)) && !raid?.helpers.some(p => p.id === me());
  const shell = () => app.tryUse('shell'), me = () => app.store.get('me')?.id ?? null, now = () => folk.now();
  const doorAt = p => app.props.all('core:portal').find(d => Math.hypot(d.x - p.x, d.z - p.z) < 0.5) ?? null;
  const far = (x, z) => Math.hypot(app.player.x - x, app.player.z - z);

  // ── hoods ───────────────────────────────────────────────────────────────
  /** Under a hood the lamp of the door is out. The door is asked to look at itself again when the hood is gone. */
  function dim(m) { const door = doorAt(m.prop); if (door) app.voxels.emitter(`core.door:${door.id}`, null); }
  function relight(m) { const door = doorAt(m.prop); if (door) app.bus.emit('prop:update', { prop: door, patch: {} }); }

  function hang(prop) {
    if (meters.has(prop.id)) return;
    const m = { id: prop.id, prop, left: prop.data.left, of: prop.data.of, first: Boolean(prop.data.first), at: meterAt(prop) };
    meters.set(prop.id, m);
    marks.get(prop.id)?.();
    if (prop.data.post) return;                                            // at a cable of the great evening there is no door, and the whole city is dark
    dim(m);
    hooded.look();
    ash.hood(prop.id, [prop.x, prop.y, prop.z], api.fresh());
    if (api.fresh()) app.audio.play('folk:hood', { at: [prop.x, prop.y + 4, prop.z] });
    if (prop.data.first && prop.data.first === me()) return;               // a first visit leads there by itself, and one mark is enough
    const at = [m.at[0], prop.y + 2.5, m.at[2]];                          // over the meter, not over the door: whoever walks towards it must not end up in the doorway
    marks.set(prop.id, shell()?.marker?.({ id: `folk.meter:${prop.id}`, at: () => ((raid?.phase === 'on' || far(prop.x, prop.z) < 60) && !great.on() && !aside && !(prop.data.first && first.called()) ? at : null), label: 'Meter', kind: 'danger' }));
  }
  function fall(prop) {
    const m = meters.get(prop.id);
    if (!m) return;
    meters.delete(prop.id); hooded.look();
    marks.get(prop.id)?.(); marks.delete(prop.id);
    if (focus.id === prop.id) focus.kind = '';
    if (needle.id === prop.id) needle.show(null);
    if (!here || app.travel.busy) return;
    if (prop.data.post ? far(m.at[0], m.at[2]) < REACH.bolt + 1 : far(prop.x, prop.z) < DOOR) {      // for everybody who stands there, whoever had the last bolt, also while the line was gone
      const [x, z] = prop.data.post ? [m.at[0], m.at[2]] : [prop.x, prop.z];
      rest.begin(prop.data.post ? 'cable' : 'door', now(), x, z);
      set('rest', null); quiet();
    }
    if (cut) { ash.drop(prop.id, false); relight(m); return; }            // nobody has seen how it ended, or the server only has to hang it again: no victory for that
    ash.drop(prop.id, true);
    if (far(prop.x, prop.z) < 90) meter.drop(prop);
    app.audio.play('folk:hood', { at: [prop.x, prop.y + 3, prop.z] });
    if (prop.data.post) return;
    // one bulb after the other along the edge of the marquee, then the light on the pavement
    const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), steady = !folk.flashes(), n = steady ? 5 : 13;
    for (let i = 0; i < n; i++) { const x = -1.75 + 3.5 * i / (n - 1), y = i % 2 ? 3.58 : 4.63; pops.push({ t: now() + 520 + i * (steady ? 180 : 75), i, at: [prop.x + x * c + 0.72 * s, prop.y + y, prop.z - x * s + 0.72 * c], m: i === n - 1 ? m : null }); }
  }
  function pop(p) {
    if (folk.flashes()) app.fx.burst('sparkle', p.at, { color: '#ffd27a' });
    app.audio.play('folk:bulb', { at: p.at, rate: 0.8 + p.i * 0.045 });
    if (p.m) { relight(p.m); app.audio.play('marquee:ignite', { at: p.at }); }
  }

  // ── the men ─────────────────────────────────────────────────────────────
  function setMan(no, leg) {
    const man = men.get(no);
    if (leg?.busy && !great.on()) ash.man(no, leg.p.at(-1)); else ash.drop(no, false);    // where he works, the colour goes first
    if (!leg) { if (man) { man.off?.(); man.figure.remove(); men.delete(no); if (focus.id === no) focus.kind = ''; hooded.look(); } return; }      // the last one may take the clock of this file with him, so the doors are asked here
    if (man) {
      const { figure } = man, had = man.leg.bag;
      man.leg = leg;
      figure.go(leg);
      if (man.bag) man.bag.visible = leg.bag;
      if (had && !leg.bag) figure.play('shrug');
      return;
    }
    const made = { no, leg, bag: null, next: 0, at: [0, 0, 0], off: null };
    made.figure = folk.figures.add({
      id: `collector-${no}`, name: `No. ${no}`, trade: 'Collector', recipe: COLLECTOR, leg, kind: 'collector',
      onNear(avatar) { made.bag = meter.bag(); made.bag.visible = made.leg.bag; avatar.anchor('back').add(made.bag); },
    });
    // his own cross only while no hood marks the same place
    made.off = shell()?.marker?.({
      id: `folk.man:${no}`, label: `No. ${no}`, kind: 'danger',
      at: () => { const p = made.figure.pose; if (!made.leg.bag || raid?.phase !== 'on' || aside) return null; for (const m of meters.values()) if (Math.hypot(m.at[0] - p.x, m.at[2] - p.z) < 5) return null; made.at[0] = p.x; made.at[1] = p.y + 2.5; made.at[2] = p.z; return made.at; },
    });
    men.set(no, made);
  }

  // ── what stands before me ───────────────────────────────────────────────
  function set(kind, id, man = null) { focus.kind = kind; focus.id = id; focus.man = man; }
  const look = every(90, () => {
    const { player } = app, yaw = player.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), resting = rest.state(now(), player.x, player.z);
    if (resting === 'all' && focus.kind === 'rest') return;
    focus.kind = ''; focus.man = null;
    if (!here || player.mode === 'seat' || player.building) { needle.show(null); return; }
    find(player, fx, fz);
    // He may walk off in the moment of the press, and then the door behind him must not get it
    if (focus.kind === 'bag' || focus.kind === 'talk') rest.had(focus.kind === 'bag', now(), player.x, player.z, focus.id);
    else if (!focus.kind && resting && (rest.kind !== 'gone' || rest.cord || left(rest.no))) set('rest', null);
    else if (!focus.kind && hooded.faced()) set('rest', null);              // one looks at the meter from beside its door: a few steps more, and the key has its bolts
    needle.show(focus.kind === 'meter' ? meters.get(focus.id) : null);
  });
  /** Is he on his way, or without a bag by now? Whoever only stood before him and turns away has a free key. */
  function left(no) { const man = men.get(no); return !man || !man.leg.bag || !man.figure.pose.there; }
  function find(player, fx, fz) {
    let best = Infinity;
    if (out()) for (const man of men.values()) {
      const p = man.figure.pose, dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
      if (!man.leg.bag || !p.there || d > REACH.bag || Math.abs(p.y - player.y) > 2 || (dx * fx + dz * fz) / (d || 1) < 0.35) continue;
      const seen = sees(man.leg.yaw, p.x, p.z, player.x, player.z), cost = d + (seen ? 10 : 0);
      if (cost < best) { best = cost; set(seen ? 'talk' : 'bag', man.no, man); }
    }
    if (focus.kind !== 'bag') {
      const watched = focus.kind === 'talk' && !focus.man.leg.busy;
      let near = Infinity;
      if (!watched) for (const m of meters.values()) {
        const d = atMeter(m.at, player.x, player.z, fx, fz, m.first || raid?.phase === 'on' || great.out());      // as far as the sentence of a raid promises it, whichever way one looks
        if (d < near && Math.abs(m.prop.y - player.y) < 3) { near = d; set('meter', m.id); }
      }
    }
    if (!focus.kind && great.out()) for (const man of men.values()) {      // in the dark the cord is easy to find: from farther away and from the corner of an eye, as long as nothing else wants the key
      const p = man.figure.pose, dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
      if (man.leg.bag && p.there && d < Math.min(best, WIDE.bag) && Math.abs(p.y - player.y) < 2 && (dx * fx + dz * fz) / (d || 1) > WIDE.look && !sees(man.leg.yaw, p.x, p.z, player.x, player.z)) { best = d; set('bag', man.no, man); }
    }
    if (!focus.kind) for (const man of men.values()) {                       // a first visit: he has no bag, but one can ask him what he wants. Within reach of the meter the line asks for its bolts, and so does the key
      if (!man.leg.first) continue;
      const p = man.figure.pose, dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
      if (d <= REACH.bag && Math.abs(p.y - player.y) <= 2 && (dx * fx + dz * fz) / (d || 1) >= 0.6) set('why', man.no, man);
    }
  }
  /** A resting key has no sign. It stays away a few pictures longer, because the kernel looks only at every fourth what comes next, and until then the sign would be empty. */
  function quiet() {
    const was = still > 0;
    still = focus.kind === 'rest' ? 5 : Math.max(0, still - 1);
    if (still > 0 !== was) app.ui.root.classList.toggle('folk-still', !was);
  }

  async function turnBolt(m) {
    const at = now();
    if (strip.stamped) { needle.say('He is still stamping your card. One moment.', 'bad'); return; }
    if (at < busy) return;
    busy = at + TIME.press + 10;
    try {
      const a = await folk.ask('bolt', { meter: m.id, at });
      if (a.seen) return;
      if (a.hit) needle.say(a.together ? 'Four hands, one bolt. It is out.' : a.left ? `Out it jumps. ${a.left} to go.` : 'That was the last one.', 'good');
      else { busy = now() + TIME.slip; app.audio.play('folk:slip', { at: m.at }); needle.say('Missed. Press while the needle is in the light.', 'bad'); }
    } catch (err) { app.audio.play('folk:slip', { at: m.at }); if (needle.id) needle.say(err.message, 'bad'); else app.ui.toast(err.message, { kind: 'warn' }); }
  }
  async function reachFor(no) {
    if (strip.stamped) { app.ui.toast('He is still stamping your card. One moment.', { kind: 'warn' }); return; }
    await folk.try('bag', { no });
  }
  async function askWhy(no) { try { await app.net.request(FIRST.talk, { no }); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } }
  const LABEL = { bag: 'Pull the cord of his bag', talk: 'Speak to him', why: 'Ask what he wants', meter: 'Loosen a bolt' };
  /** look() has decided already what the key is for. So the point lies right before the eyes: a door at the elbow must not get it because somebody glances aside. */
  function before() {
    if (!focus.kind) return null;
    const eye = app.player.eye(), dir = app.player.look();
    for (let i = 0; i < 3; i++) spot[i] = eye[i] + dir[i] * 0.5;
    return spot;
  }
  app.interact.add({
    id: 'folk:raid', priority: 3, range: 4.6, at: before,
    label: () => LABEL[focus.kind] ?? '', enabled: () => focus.kind !== '',
    run() { if (focus.kind === 'meter') { const m = meters.get(focus.id); if (m) turnBolt(m); } else if (focus.kind === 'bag' || focus.kind === 'talk') reachFor(focus.id); else if (focus.kind === 'why') askWhy(focus.id); else if (rest.kind === 'gone') reachFor(rest.no); },      // the server says why his bag cannot be had right now
  });

  // The kernel looks only at every fourth picture whose the key is. Whoever presses in between still had the door: somebody beside the one with the last bolt.
  app.input.action('folk.rest', { label: 'Nothing, while the key rests', group: 'Playing', keys: ['KeyE'], pad: 'X', hidden: true, priority: 5, when: () => (still > 0 && app.interact.current()?.id !== 'folk:raid') || hooded.covers(app.interact.current()?.id) }, {});

  // ── what happens ────────────────────────────────────────────────────────
  const HEAR = {
    ring({ by }) {
      rang ||= by === app.store.get('me')?.name;
      const bell = app.props.all(PROP.bell)[0];
      app.audio.play('folk:bell', bell ? { at: [bell.x, bell.y, bell.z] } : {});
      if (bell && far(bell.x, bell.z) < 30) shell()?.caption?.('Thank you for ringing. Somebody will be with you, and with your doors, at once.', { who: 'Amalgamated Amusements', ms: 5200 });
      else app.ui.toast(`${by} has rung the bell of the Collectors.`, { icon: 'bell' });
    },
    bolt({ meter: id }) {
      const m = meters.get(id);
      if (!m) return;
      app.audio.play('folk:bolt', { at: m.at });
      app.fx.burst('sparks', m.at, { color: '#ffd27a', count: 10, dir: [Math.sin(m.prop.yaw), 0.5, Math.cos(m.prop.yaw)] });
    },
    again({ meter: id, no }) {
      const m = meters.get(id);
      if (!m) return;
      app.audio.play('folk:ratchet', { at: m.at });
      if (needle.id === id) needle.say(`No. ${no} has screwed one back in. Take his bag, then he goes.`, 'bad');
    },
    meter({ by }) { if (!raid && by.length) app.ui.toast(`${by.length > 2 ? `${by.length} people` : by.join(' and ')} took a meter off. The door is lit again.`, { kind: 'good', icon: 'lightbulb' }); },
    bag({ no, user, by, with: eyes }) {
      const man = men.get(no), p = man?.figure.pose;
      if (!p) return;
      const at = [p.x + Math.sin(man.leg.yaw) * 0.4, p.y + 1, p.z + Math.cos(man.leg.yaw) * 0.4];
      app.audio.play('folk:spill', { at });
      for (let i = 0; i < 4; i++) setTimeout(() => { if (here) app.fx.burst('coin', at, { count: 14 }); }, i * 140);
      if (user === me()) { rest.begin('bag', now(), app.player.x, app.player.z); if (focus.kind !== 'meter') { set('rest', null); quiet(); } }
      if (user === me()) app.ui.toast(eyes ? `The cord is open. ${eyes} kept him busy.` : 'The cord is open. He goes home to fill in a form.', { kind: 'good' });
      else if (eyes && eyes === app.store.get('me')?.name) app.ui.toast(`He only had eyes for you. ${by} pulled the cord.`, { kind: 'good' });
    },
    seen({ no, user }) {
      const p = men.get(no)?.figure.pose;
      app.audio.play('folk:stamp', p ? { at: [p.x, p.y + 1.2, p.z] } : {});
      if (user !== me()) return;
      needle.show(null);
      strip.card(no);
      const alone = (app.players.near([app.player.x, app.player.y, app.player.z], 20).length ?? 1) < 2;
      app.ui.toast(alone ? 'He has seen you. Wait until he turns to the meter, then pull the cord from behind.' : 'He has seen you, and he stays with you for a moment. Now a friend can pull the cord from behind.', { ms: 5200 });
    },
    paid(d) { paid = d; finish(); },
    later({ coins, left }) { app.ui.toast(`The door you worked on burns again.${coins ? ` ${coins} coins and a brass bolt for you.` : ' A brass bolt for you.'} ${left ? `${left === 1 ? 'One more meter hangs' : `${left} more meters hang`} in the city.` : 'That was the last meter in the city.'}`, { kind: 'good', ms: 6500 }); },
  };
  app.net.on(MSG.raid, d => { if (here && Object.hasOwn(HEAR, d.what)) HEAR[d.what](d); });

  const names = list => (list.length > 3 ? `${list.slice(0, 3).join(', ')} and ${list.length - 3} more` : list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '');
  /** One thing that comes next, close enough to walk there. */
  function whatNext(won) {
    if (!won) return { text: meters.size ? 'Some meters still hang. Take them off in peace: the crosses show you where.' : null };
    const items = app.store.get('items', []), bolts = items.filter(i => i.item === BOLT).reduce((n, i) => n + i.qty, 0), wren = folk.mark(WREN), pet = items.some(i => i.item.startsWith('folk:pet-'));
    if (!wren) return { text: null };
    return { at: [wren.x, wren.y + 2.3, wren.z], label: 'Wren Tully', text: pet ? `Next: Wren Tully, the mechanic, takes brass bolts for another small machine. You have ${bolts}.` : 'Next: Wren Tully, the mechanic, has a small machine that would follow you anywhere. Go and see her.' };
  }
  /** The end is shown once, with what one has earned: the pay may arrive a moment before or after the state. */
  function finish() {
    if (!raid || !['won', 'gone'].includes(raid.phase)) return;
    if (aside) { ended = raid.id; return; }
    const won = raid.phase === 'won', mine = raid.helpers.find(p => p.id === me()), helped = raid.helpers.filter(p => p.bolts + p.bags + p.looks > 0).map(p => p.name);
    if (won && ended !== raid.id && raid.at > entered) {
      app.audio.play('folk:lit');
      app.ui.banner('The doors are lit', { sub: `Thanks to ${names(helped)}`, tone: 'bulb', ms: 4200 });
    }
    ended = raid.id;
    strip.say(null);
    const did = mine ? [mine.bolts && `${mine.bolts} bolt${mine.bolts > 1 ? 's' : ''}`, mine.bags && `${mine.bags} bag${mine.bags > 1 ? 's' : ''}`, mine.looks && (mine.looks > 1 ? `kept a Collector busy ${mine.looks} times` : 'kept a Collector busy')].filter(Boolean).join(', ') : '';
    const got = paid && mine ? [paid.coins && `${paid.coins} coins`, paid.bolts && `${paid.bolts} brass bolt${paid.bolts > 1 ? 's' : ''} to keep`].filter(Boolean).join(' and ') : '', then = mine ? whatNext(won) : { text: won ? null : whatNext(false).text };
    strip.end({ won, head: won ? 'The doors are lit' : 'They have gone home', by: helped.length ? (won ? `Relit by ${names(helped)}.` : `${names(helped)} stood up to them.`) : 'Nobody was there to stop them.', mine: did ? `You: ${did}.${got ? ` ${got[0].toUpperCase()}${got.slice(1)}.` : ''}` : '', count: great.missing(), then: great.near() ? null : then.text });
    nextOff?.(); nextOff = null;
    if (then.at) { nextOff = shell()?.marker?.({ id: 'folk.wren', at: then.at, label: then.label, kind: 'goal' }) ?? null; nextUntil = now() + NEXT_MS; }
  }

  /** What to do now, for whoever is near. */
  function sentence() {
    if (!raid || !['warn', 'on'].includes(raid.phase)) return null;
    if (raid.phase === 'warn') { const o = folk.mark('amalgam-office'); return o && far(o.x, o.z) < NEAR ? `${raid.men} Collectors are putting on their caps. Follow them to the doors.` : null; }
    let near = raid.helpers.some(p => p.id === me());
    for (const m of meters.values()) near ||= far(m.at[0], m.at[2]) < NEAR;
    for (const man of men.values()) near ||= far(man.figure.pose.x, man.figure.pose.z) < NEAR;
    if (!near) return null;
    const doors = raid.doors.filter(d => !d.done).length;
    if (!raid.bags) return `No bag is left. Loosen the bolts of ${doors === 1 ? 'the last meter' : `${doors} meters`}.`;
    if (!doors) return raid.bags === 1 ? 'The doors are free. One bag is still full: pull the cord from behind.' : `The doors are free. ${raid.bags} bags are still full: pull the cords from behind.`;
    if (!meters.size) return 'Follow them. They stop at the nearest lit doors.';
    let mine = null, d = 9;
    for (const m of meters.values()) { const l = far(m.at[0], m.at[2]); if (l < d) { d = l; mine = m; } }
    return advice(men.values(), mine?.at ?? null, app.player.x, app.player.z);
  }

  function know(value) {
    const before = raid;
    raid = value;
    if (!raid) { rang = false; if (before) { strip.hide(); paid = null; } return; }
    if (before?.id !== raid.id) paid = null;
    aside = rests();
    if (raid.phase === 'warn' && before?.id !== raid.id) app.audio.play('folk:office');
    if (raid.phase === 'won' || raid.phase === 'gone') finish(); else if (!aside) strip.run(raid, meters.size);
  }

  // ── all the time ────────────────────────────────────────────────────────
  const slow = every(400, () => {
    hooded.look();
    const was = aside;
    aside = rests();
    if (raid?.phase === 'warn' || raid?.phase === 'on') {
      if (aside !== was) { if (aside) strip.hide(); else strip.run(raid, meters.size); }
      strip.say(aside ? null : sentence());
    }
    else if (raid && now() > raid.until && ended === raid.id) strip.hide();
    if (nextOff && now() > nextUntil) { nextOff(); nextOff = null; }
    if (nextOff) { const w = folk.mark(WREN); if (w && far(w.x, w.z) < 6) { nextOff(); nextOff = null; } }
    for (const m of meters.values()) dim(m);                                // the door lights its lamp again whenever it hears news of its world
    for (const man of men.values()) {                                       // the sound and the gesture of somebody at work
      if (!man.leg.busy || !man.figure.pose.there || now() < man.next || far(man.leg.p.at(-1)[0], man.leg.p.at(-1)[2]) > 24) continue;
      man.next = now() + 1900;
      man.figure.play('point');
      app.audio.play('folk:ratchet', { at: [man.figure.pose.x, man.figure.pose.y + 1.2, man.figure.pose.z] });
    }
  });
  app.engine.onUpdate(dt => {
    if (here) first.update(dt);
    if (!here || (!raid && !meters.size && !men.size && !pops.length && !nextOff && !focus.kind && !still)) return;
    look(dt); quiet(); slow(dt); hooded.update(dt);
    needle.update();
    strip.tick(raid?.until ?? 0, now());
    while (pops.length && now() >= pops[0].t) pop(pops.shift());
  });

  app.bus.on('net:lost', () => { cut = true; });
  app.bus.on('net:back', () => { cut = false; });
  app.bus.on('prop:add', ({ prop }) => { if (prop.type === PROP.meter) hang(prop); });
  app.bus.on('prop:update', ({ prop }) => { const m = prop.type === PROP.meter && meters.get(prop.id); if (m) m.left = prop.data.left; });
  app.bus.on('prop:remove', ({ prop }) => { if (prop.type === PROP.meter) fall(prop); });
  app.bus.on('state', ({ key, value }) => { if (key === STATE.raid) know(value); else if (key === GREAT.state) great.know(value); else if (key === GREAT.count) great.count(value); else if (key.startsWith(COLLECTOR_KEY)) setMan(Number(key.slice(COLLECTOR_KEY.length)), value); });
  app.bus.on('world:enter', ({ first: newcomer }) => {
    here = true; entered = now();
    for (const prop of app.props.all(PROP.meter)) hang(prop);
    const state = app.store.get('state') ?? {};
    great.enter(state, newcomer);
    for (const [key, leg] of Object.entries(state)) if (key.startsWith(COLLECTOR_KEY)) setMan(Number(key.slice(COLLECTOR_KEY.length)), leg);
    know(state[STATE.raid] ?? null);
    first.enter();
    const office = folk.inCity() && folk.mark('amalgam-office');
    if (!office) return;
    const sign = [office.x + Math.sin(office.yaw) * 7, office.y + 3.4, office.z + Math.cos(office.yaw) * 7];
    shell()?.marker?.({ id: 'folk.office', at: () => (raid || first.called() || great.near() || great.on() || far(office.x, office.z) < 9 ? null : sign), label: 'Amalgam office', kind: 'place', range: 70 });
  });
  app.bus.on('world:leave', () => {
    here = false; raid = null; paid = null; aside = rang = false; nextOff = null;
    for (const man of men.values()) man.figure.remove();
    men.clear(); meters.clear(); marks.clear(); pops.length = 0; focus.kind = ''; rest.clear(); still = Math.min(still, 1); quiet();
    needle.show(null); strip.hide(); meter.clear(); ash.clear(); hooded.clear(); first.leave(); great.leave();
  });

  const api = {
    /** Was something hung just now, before our eyes? Then the cloth falls instead of hanging there already. */
    fresh: () => here && now() - entered > 2500,
    /** Is a meter or a bag so close that the key belongs to it, whatever else could be stroked here? */
    near() {
      for (const m of meters.values()) if (far(m.at[0], m.at[2]) < CLOSE) return true;
      for (const { leg, figure: { pose: p } } of men.values()) if (leg.bag && far(p.x, p.z) < CLOSE) return true;
      return false;
    },
    ash, first, great,
  };
  return api;
}
