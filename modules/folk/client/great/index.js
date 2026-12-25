// Every lamp at once, as a player lives through it: the call, the walk to the coin, the dark, the three cables, one press for everybody, the fall, the minute, and the
// one lamp that goes out. The server says which act it is (GREAT.state) and what is won; everything one sees is worked out here from that state and the shared clock,
// so whoever comes late, presses F5 or has lost the line for a moment stands in the same evening as everybody else. Owner: L19.
import { GREAT, GUEST, LANTERN, NIGHT, PRESS, SHOW, SPAN, STANDS, glow, script, turns } from '../../shared/great.js';
import { ORDER } from '../../../../shared/constants.js';
import { personOf } from '../../shared/people.js';
import { every } from '../lib.js';
import { REACH } from '../../shared/raid.js';
import { chances } from '../raid/rest.js';
import { createHud } from './hud.js';
import { createNight } from './night.js';
import { createPlaque } from './plaque.js';
import { createScene } from './scene.js';
import { sounds } from './sounds.js';

const HUSH = 'folk:hush';                     // the empty street of grey/ash.js
const STEPS = 4, STEP = 0.075;                // so many notes lead to the light, and how far apart they are in a round
const LAMPS_OUT = [0.02, 0.16, 0.3, 0.43, 0.55, 0.66, 0.76, 0.85, 0.93, 1];              // of the way to the coin: a street is heard going dark
const LIGHTS_ON = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const LOOKS = Math.atan2(GUEST.x, GUEST.z);   // from there to the coin
const GAP = { x: 35.5, z: 20.5 };             // from the coin: the ring has no door there
const HALFWAY = { 4: ['Four out, four to go. Outlook: loud.'], 1: ['One left. All hands.'] };      // bolts that are left -> what Odile Wick says to it
const ARRIVED = 9000;                         // ms: the city lights up for whoever arrives, and that comes first
const LATE = 2500;                            // ms: whoever comes later than this after a moment does not hear it any more
const names = ids => { const list = ids.map(id => personOf(id)?.name).filter(Boolean); return list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? ''; };

/** men: the Collectors of client/raid.js, by number. */
export function createGreat(folk, { men }) {
  const { app } = folk, { root } = app.ui, night = createNight(folk), scene = createScene(folk), hud = createHud(folk, () => { if (mayPress()) press(); }), plaque = createPlaque(folk);
  const shell = () => app.tryUse('shell'), now = () => folk.now(), me = () => app.store.get('me')?.id ?? null, pools = [], wires = [], done = new Set(), spot = [0, 0, 0];
  let state = null, count = null, glass = null, bed = null, quiet = false, busy = 0, step = 0, inside = false, card = null;      // card: takes the question back
  sounds(app.audio);
  app.engine._later?.([() => night.sample()]);

  const far = (x, z) => Math.hypot(app.player.x - x, app.player.z - z);
  const here = () => Boolean(state && glass);
  const mainCity = () => folk.inCity() && count?.main !== false;

  /** Something that happens once in this evening, at a server time. key: its name. */
  const plan = [];                                                           // { key, at, fn }, in their order; next: the first that is still to come
  let next = 0;
  const once = (key, at, fn) => { if (!done.has(key)) plan.push({ key, at, fn }); };
  /** Does what is due. What is long over is only crossed off. */
  function moments(t) {
    while (next < plan.length && plan[next].at <= t) {
      const { key, at, fn } = plan[next++];
      done.add(key);
      if (t - at < LATE) fn();
    }
  }

  // ── the call ────────────────────────────────────────────────────────────
  function invite(title, text, seconds) {
    if (mainCity() || card) return;
    const yes = async () => {
      card = null;
      const { at } = await app.net.request(GREAT.hello, {}).catch(() => ({}));
      app.travel.to('overglass', { instance: 'main', ...(at && { at, yaw: LOOKS }) }).catch(err => app.ui.toast(err.message, { kind: 'warn' }));
    }, gone = () => { card = null; };
    const social = app.tryUse('social');
    if (social?.ask) card = social.ask({ id: 'folk.great', icon: 'lamp', tone: 'bulb', title, text, yes: 'Come', no: 'Not now', seconds, onYes: yes, onNo: gone, onGone: gone });
    else app.ui.toast(`${title}. ${text}`, { icon: 'lamp', ms: 9000 });
  }
  const CALL = ['Every lamp at once', 'Every door is counted. Odile Wick asks everybody to Overglass.'], BEGUN = ['Every lamp at once', 'The lamps of Overglass go out now. Every hand is needed at the coin.'];
  /** A sign for everybody in the city. It may have to wait behind another one, and by then it must still be true. */
  const sign = (still, title, opts) => app.ui.banner(({ end }) => { if (still()) app.ui.banner(title, opts); end(); });
  let came = 0;                                                              // when this page came into the city
  let told = false;                                                          // has this page said that the bell can be rung?
  let newcomer = false;                                                      // in the city for the first time ever: the first steps come first, and the bell can be rung tomorrow, too
  function announce() {
    if (told) return;
    told = true;
    sign(() => count?.left === 0 && !state, CALL[0], { sub: 'Ring the bell of the Amalgam office, and it begins', tone: 'bulb', ms: 5200 });
    app.audio.play('hub:lamp-catch');
  }
  /** Whoever has just come into the city was not here when it was said, and may find it dark. */
  function arrived() {
    came = now();
    const place = glass, on = () => ['dark', 'cables', 'meter'].includes(state?.phase) && far(glass.x, glass.z) > 45;
    setTimeout(() => {
      if (!place || glass !== place) return;
      if (on()) sign(on, CALL[0], { sub: 'Amalgam meters the whole city. Every hand is needed at the coin', tone: 'ember', ms: 4600 });
      else if (!state && !newcomer && mainCity() && count?.left === 0 && !(count.rest > now())) announce();
    }, ARRIVED);
  }
  const HEAR = {
    call() { if (!mainCity()) invite(...CALL, 60); else if (now() - came > ARRIVED) announce(); },      // on arrival `arrived` says it
    begin({ by, again }) {
      if (card) { card(); card = null; }
      if (mainCity()) sign(() => !state || state.phase === 'gather', BEGUN[0], { sub: again ? 'It goes on where it stopped' : by ? `${by} asks everybody to the coin` : 'Amalgam has lost its patience. Everybody to the coin', tone: 'ember', ms: 4600 }); else invite(...BEGUN, 90);
    },
    hands({ user, n, need, out }) {
      hud.hands(n, need);
      if (user !== me()) { app.audio.play('folk:great-press', { volume: 0.5 }); app.players.get(user)?.avatar?.play('cheer'); }      // one sees whose hand it was
      // the people of the city press with whoever presses
      for (const [i, id] of ['odile', ...(state?.who ?? [])].entries()) setTimeout(() => { folk.figures?.get(id)?.play('cheer'); app.audio.play('folk:great-press', { volume: 0.3, rate: 0.9 + i * 0.07 }); }, 60 + i * 70);
      if (out && need > 1) hud.answer(`${n} hands in one moment.`, 'good');
    },
    /** late: it was paid while they were away, or the server went down in the light. */
    paid({ coins, lamp, late }) {
      const got = [coins && `${coins} coins`, lamp && 'a small lamp to wear'].filter(Boolean).join(' and ');
      if (late) { app.ui.toast(`The great evening is won, and you had a hand in it.${got ? ` You have ${got}.` : ''} Your name stands on the plaque at the coin.`, { kind: 'good', icon: 'lamp', ms: 9000 }); return; }
      if (lamp) app.ui.toast('One small lamp is yours. You find it in your Wardrobe.', { kind: 'good', icon: 'lamp', ms: 7000 }); else if (!coins) app.ui.toast('Your name stands on the plaque once more.', { kind: 'good', icon: 'lamp' });
    },
    tried() { /* the coins have a message of their own, and there is nothing else to say about it */ },
  };
  app.net.on(GREAT.message, d => { if (Object.hasOwn(HEAR, d.what)) HEAR[d.what](d); });

  // ── one press ───────────────────────────────────────────────────────────
  const mayPress = () => here() && state.phase === 'meter' && far(glass.x, glass.z) < PRESS && now() > state.from - 400 && app.player.mode !== 'seat';
  async function press() {
    const at = now(), [a, b] = glow(state.id, state.left), t = turns(state.from, state.left, at), k = t % 1;
    if (at < busy || at < state.from) return;
    busy = at + 360;
    app.audio.play('folk:great-press');
    try {
      const r = await app.net.request(GREAT.press, { at });
      hud.hands(r.n, r.need);
      if (r.hit) hud.answer(r.out ? 'Out it jumps.' : 'In the light. It takes more hands in the same moment.', 'good');
      else hud.answer(k < a ? 'Too early. Wait for the light.' : k > b ? 'Too late. The needle comes round again.' : 'Missed. The needle comes round again.', 'bad');
    } catch (err) { hud.answer(err.message, 'bad'); }
  }
  app.interact.add({
    id: 'folk:great', priority: 3, range: 4.6, label: 'Press together', enabled: mayPress, run: press,
    at() { if (!mayPress()) return null; const eye = app.player.eye(), dir = app.player.look(); for (let i = 0; i < 3; i++) spot[i] = eye[i] + dir[i] * 0.5; return spot; },
  });

  // ── what one hears ──────────────────────────────────────────────────────
  function sound(want) {                                                     // '', 'hush' or 'minute'
    if (want === (bed?.id ?? '')) return;
    bed?.off(); bed = null;
    if (want) bed = { id: want, off: app.engine.env.override('folk.great.bed', { ambience: want === 'hush' ? HUSH : 'folk:great-minute' }, { priority: 26, fade: want === 'hush' ? 0.3 : 3 }) };
    app.audio.music.intensity(want ? 0 : 0.5);
  }
  /** The needle comes round: four notes climb, and the fifth is the moment itself. */
  function tick() {
    const { id, left, from } = state, t = turns(from, left, now()), k = t % 1, [a] = glow(id, left), n = t > 0 ? Math.floor((k - a) / STEP) + STEPS : -1;
    if (n !== step) { step = n; if (n >= 0 && n < STEPS) app.audio.play('folk:great-step', { rate: [1, 1.122, 1.26, 1.498][n], volume: 0.6 + n * 0.13 }); }
    const lit = hud.dial(far(glass.x, glass.z) < PRESS ? state : null, now());
    if (lit && !inside) app.audio.play('folk:great-now');
    inside = lit;
  }

  // ── what to do now ──────────────────────────────────────────────────────
  function guide() {
    if (!state) {
      const office = mainCity() && !newcomer && folk.mark('amalgam-office');
      hud.say(office && count?.left === 0 && !(count.rest > now()) && !app.store.get('state')?.['folk.raid'] ? 'Every door is counted. Ring the bell of the Amalgam office.' : null, office ? { at: [office.x, office.y + 3.4, office.z], label: 'Amalgam office' } : {});
      return;
    }
    const { phase } = state, near = far(glass.x, glass.z) < 45;
    // from the terrace one's own door stands right in the way to the coin, and whoever runs through a door is out of the evening: so the mark leads between two of them
    const coin = { at: app.player.x > glass.x + 30 ? [glass.x + GAP.x, glass.y + 3, glass.z + GAP.z] : [glass.x + 12, glass.y + 3, glass.z], label: 'The coin' };
    if (phase === 'gather') { hud.say(near ? 'Stay here and look at the city.' : 'Come to the coin.', near ? {} : coin); return; }
    if (phase === 'dark') { hud.say(now() - state.at < NIGHT.meter + 1200 ? ' ' : cables(), {}); return; }
    if (phase === 'cables') { const s = nearest(); hud.say(cables(), !near ? coin : s && far(s.x, s.z) > 7 ? { at: [s.x, glass.y + 4.6, s.z], label: 'Cable' } : {}); return; }
    if (phase === 'meter') { hud.say(!near ? 'Come to the coin.' : app.players.all().length > 1 ? 'One needle for everybody. Press together while it is in the light.' : `One needle for everybody. Press while it is in the light: ${state.who.length ? 'the others press' : 'Odile Wick presses'} with you.`, near ? {} : coin); return; }
    if (phase === 'lost') { hud.say(count?.left === 0 ? `Time is up. The lamps come back, and in ${Math.round(SPAN.rest / 60000)} minutes the bell can be rung again.` : 'Time is up. The lamps come back.'); return; }
    hud.say(now() - state.at > SHOW.plaque && state.by.length ? 'The names stand on the plaque at the coin.' : ' ', now() - state.at > SHOW.plaque ? plaqueAt() : {});
  }
  function plaqueAt() { const p = app.props.all(GREAT.plaque)[0]; return p && far(p.x, p.z) > 4 ? { at: [p.x, p.y + 2, p.z], label: 'Plaque' } : {}; }
  function nearest() {
    let best = null, d = Infinity;
    STANDS.forEach((s, i) => { if (state.stands[i]) return; const x = glass.x + s.x, z = glass.z + s.z, l = far(x, z); if (l < d) { d = l; best = { x, z }; } });
    return best;
  }
  function cables() {
    const left = state.stands.filter(t => !t).length, s = nearest();
    if (!left) return ' ';
    if (s && far(s.x, s.z) < 9) {                                            // what can be done from where one stands, and nothing else
      const can = chances(men.values(), s.x, s.z, 7, app.player.x, app.player.z);
      if (can.bolts && far(s.x, s.z) > REACH.bolt) return can.cord ? 'He is looking away. Pull his cord, or go up to the cable.' : 'Go up to the cable and loosen the bolts.';
      return !can.bolts ? 'Pull the cord of his bag from behind.' : can.cord ? 'He is looking away. Loosen the bolts, or pull his cord.' : 'Loosen the bolts. Press while the needle is in the light.';
    }
    return left === 3 ? 'Three cables hold the Great Meter. Take the first one off.' : left === 2 ? 'One third of the city burns again. Two cables still hold.' : 'One cable still holds.';
  }

  // ── every moment of it ──────────────────────────────────────────────────
  const SAID = { true: script(true), false: script(false) };
  function speak(who, text, act) {
    const f = folk.figures?.get(who), ms = 2600 + text.length * 55;
    f?.say(text, ms);
    if (act) f?.play(act);
    if (far(glass.x, glass.z) < 90) shell()?.caption?.(text, { who: personOf(who)?.name ?? '', ms });
  }
  /** What this act has in store. Made anew with every news from the server; what has been is in `done`. */
  function prepare() {
    const { phase, at, stands } = state, { audio } = app;
    plan.length = next = 0;
    acts(phase, at, stands, audio);
    plan.sort((a, b) => a.at - b.at);
  }
  function acts(phase, at, stands, audio) {
    if (phase === 'dark') {
      LAMPS_OUT.forEach((k, i) => once(`off${i}`, at + k * NIGHT.lamps, () => audio.play('folk:great-off', { volume: 0.25 + i * 0.075, rate: 1.15 - i * 0.035 })));
      once('hang', at + NIGHT.lamps, () => audio.play('folk:great-hang'));
      once('land', at + NIGHT.meter, () => { app.camera?.shake?.(folk.calm() ? 0 : 0.5); for (const s of [1, -1]) app.fx.burst('dust', [glass.x + s * 8, glass.y + 9, glass.z], { count: 20, scale: 3 }); });
      once('who', at + NIGHT.meter + 2600, () => { if (state.who.length) app.ui.toast(`${names(state.who)} ${state.who.length > 1 ? 'have' : 'has'} come out to help and ${state.who.length > 1 ? 'keep the Collectors' : 'keeps a Collector'} talking.`, { icon: 'users', ms: 6500 }); });
    }
    stands.forEach((cut, i) => { if (cut && cut >= at) once(`cut${cut}`, cut, () => { const s = STANDS[i], p = [glass.x + s.x, glass.y + 3, glass.z + s.z]; audio.play('folk:great-cable', { at: p }); app.fx.burst('sparks', p, { count: 40 }); audio.play('hub:lights-rise', { volume: 0.5 }); }); });
    if (phase !== 'light') return;
    once('fall', at, () => audio.play('folk:great-fall'));
    once('ground', at + SHOW.ground, () => { app.camera?.shake?.(folk.calm() ? 0 : 1); for (let i = 0; i < 8; i++) app.fx.burst('dust', [glass.x + (i % 2 ? 9 : -9), glass.y + 0.5, glass.z - 7 + Math.floor(i / 2) * 4.6], { count: 22, scale: 2.4 }); });
    once('light', at + SHOW.wave, () => audio.play('folk:great-light'));
    LIGHTS_ON.forEach((k, i) => once(`on${i}`, at + SHOW.wave + k * (SHOW.lit - SHOW.wave), () => audio.play('hub:relay', { volume: 0.7 - i * 0.05, rate: 1.1 - i * 0.03 })));
    // paper lamps rise with the light, ring by ring, and then all over the city for as long as it lasts
    LIGHTS_ON.forEach((k, i) => once(`ring${i}`, at + SHOW.wave + 700 + k * (SHOW.lit - SHOW.wave), () => { for (let n = 0; n < 6; n++) lamps(i + n / 6 * Math.PI * 2, 15 + i * 9, 3 + i * 2.4, 4); }));
    for (let i = 0; i < 80; i++) once(`up${i}`, at + SHOW.lit + i * 740, () => { for (let n = 0; n < 10; n++) lamps(i * 2.4 + n * 0.63, 14 + (i * 7 + n * 23) % 90, 2 + (i * 5 + n * 11) % 28, 4); });
    for (const [i, [t, who, text, act]] of SAID[state.first].entries()) once(`say${i}`, at + t, () => speak(who, text, act));
    once('puff', at + SHOW.puff, () => { audio.play('folk:great-puff'); app.fx.burst('smoke', [glass.x + LANTERN.x, glass.y + LANTERN.y + 0.4, glass.z + LANTERN.z], { count: 12, scale: 1.8 }); });      // small, but one sees from afar where it was
    once('relit', at + SHOW.relit + 1500, () => audio.play('hub:lamp-catch', { volume: 0.6 }));
  }

  // ── all the time ────────────────────────────────────────────────────────
  function minute(on) { if (on !== quiet) { quiet = on; root.classList.toggle('folk-minute', on); } }
  const lamps = (a, r, y, count) => app.fx.burst('lantern', [glass.x + Math.sin(a) * r, glass.y + y, glass.z + Math.cos(a) * r], { count, scale: 1.7 });
  function draw() {
    const t = now(), { phase, at } = state;
    scene.draw(state, glass, t);
    scene.pools(state, glass, pools); scene.wires(glass, wires);
    night.draw(state, glass, t, pools, wires);
    moments(t);
    if (phase === 'meter') tick(); else { hud.dial(null); inside = false; }
    hud.strip(state, t);
    const lit = phase === 'light' ? t - at : -1;
    minute(lit > 0 && lit < SHOW.puff + 9000);
    sound(phase === 'gather' ? '' : phase === 'light' ? (lit < SHOW.wave + 1200 ? 'hush' : lit < SHOW.puff ? 'minute' : '') : night.dark > 0.5 ? 'hush' : '');
  }
  const slow = every(300, guide);
  app.engine.onUpdate(dt => {
    if (!glass) return;
    slow(dt);
    if (state) draw();
  }, ORDER.CAMERA + 20);

  function know(value) {
    const before = state;
    state = value;
    root.classList.toggle('folk-evening', Boolean(state));
    if (state && before?.id !== state.id) done.clear();
    if (state) {
      if (glass) prepare();
      if (before?.id === state.id && state.left < before.left && glass) {   // a bolt is out, before our eyes
        scene.out(state.left);
        const [text] = HALFWAY[state.left] ?? [];
        if (text && state.phase === 'meter') speak('odile', text, 'cheer');
      }
      return;
    }
    plan.length = next = 0;
    if (before?.phase === 'light') plaque.written = true;
    scene.clear(); night.clear(); hud.clear(); sound(''); minute(false); step = 0; inside = false;
  }

  return {
    know,
    count(value) { count = value; if (value?.left) told = false; plaque.rest = value?.rest ?? 0; },
    /** Doors that are missing, as one sentence for the end of a visit, or null. */
    missing() { if (!count) return null; const n = count.left; return n ? `${n === 1 ? 'One more door' : `${n} more doors`}, and Amalgam loses its patience.` : 'That was the last door. Amalgam has lost its patience.'; },
    /** So close that nothing else needs to be said about what comes next. */
    near: () => count?.left === 0,
    on: () => Boolean(state),
    /** Are Collectors out whose bags one may pull? */
    out: () => state?.phase === 'dark' || state?.phase === 'cables',
    enter(all, first) {
      newcomer = Boolean(first);
      glass = folk.inCity() ? folk.mark('glass') : null;
      if (glass && card) { card(); card = null; }
      this.count(all[GREAT.count] ?? null);
      done.clear();
      know(all[GREAT.state] ?? null);
      arrived();
      if (glass) app.net.request(GREAT.names, {}).then(a => { plaque.written = a.evenings.length > 0; }, () => {});
      if (!mainCity()) app.net.request(GREAT.hello, {}).then(a => { if (a.on && a.on !== 'light' && a.on !== 'lost') invite(...BEGUN, 60); else if (a.ready) invite(...CALL, 60); }, () => {});
    },
    leave() { know(null); glass = null; count = null; },
    /** For tests. */
    look: () => ({ state, night: night.state() }),
  };
}
