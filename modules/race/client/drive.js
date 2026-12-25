// Driving: my own cart, what the hands do with it, and everything that has to be said about it. How carts look: drive/body.js, the eye: drive/camera.js,
// marks and sparks: drive/effects.js, how a cart moves: shared/drive.js. Owner: W14.1.
import { ORDER } from '../../../shared/constants.js';
import { CART, MSG, STATE } from '../shared/ids.js';
import { giveUpText } from '../shared/defs/control.js';
import { DRIVE, FEEL } from '../shared/defs/drive.js';
import { createCart, knockCart, meetCarts, placeCart, pushCart, stepCart } from '../shared/drive.js';
import { axesOf, yawOf } from '../shared/ribbon.js';
import { onTrack } from '../shared/track.js';
import { createBodies } from './drive/body.js';
import { createChase } from './drive/camera.js';
import { createEffects } from './drive/effects.js';

const WAIT = 500;                            // ms: whoever loses the wheel because the server puts them somewhere gets it back within this time
const RESCUE = 2500;                         // ms the server has for putting somebody back into the cart it still has them in
const ASTRAY = 4;                            // metres (and what one drives in half a second) my picture may be away from what the server believes
const LOST = { air: 1.9, ground: 1.7, jump: 0.6 };      // seconds off the road in a race until one is put back; jump: on the ground after a jump from a way that nobody tells about
const SURE = 4500;                           // ms in which a second press gives up a race: as long as the question can be read
const PRAISE = 760;                          // ms from a perfect start to the word about it: before that the last number of the countdown stands in its place
const REACH = 16;                            // metres around me in which other carts matter

export function create(race) {
  const { app } = race, { THREE } = app.engine, { player, net, input, ents } = app, cart = createCart(), old = { x: 0, y: 0, z: 0, q: new THREE.Quaternion() };
  const drawn = { x: 0, y: 0, z: 0, q: [0, 0, 0, 1], vx: 0, vy: 0, vz: 0 }, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), wish = { gas: 0, steer: 0, drift: false, tow: false }, ax = {};
  let id = null, hold = 0, off = null, offCam = null, waiting = 0, pedalAt = 0, pedal = false, kicked = true, asked = 0, away = 0, high = false, trigger = false, sureAt = -1e9, whirl = 0, whirled = 0, scraped = 0, buzz = 0;

  const drive = {
    /** The state of my own cart (shared/drive.js), only true while `active`. */
    cart,
    /** Is the question whether one wants to give up still to be read? Then nothing else speaks. */
    get asks() { return performance.now() - sureAt < SURE; },
    /** That question, with the names of the keys on the device in use. */
    question: () => giveUpText(input.glyph('race.leave'), input.device === 'touch' ? '' : input.glyph('race.next')),
    get active() { return id !== null; },
    get id() { return id; },
    /** Server time until which it is held (the grid), 0 when free. */
    get hold() { return hold; },
    /** Where it is drawn in this frame: x y z q. */
    drawn,
    leave: () => race.ask(MSG.leave),
    back() { const t = performance.now(); if (id === null || t - asked < 400) return; asked = t; race.ask(MSG.back); },
    /** Something on the road knocks my cart: push [x, y, z] in metres per second is added, spin: seconds without steering. For the obstacles of the Mile. */
    hit({ push = [0, 0, 0], spin = 0 } = {}) {
      if (id === null || net.now() < hold) return;
      const hard = Math.hypot(...push);
      knockCart(cart, { push, spin });
      if (spin > 0) { whirl = spin; whirled = 0; }
      chase.jolt(hard + spin * 6); input.rumble(Math.min(1, 0.35 + hard / 16), 0.6, 260);
      app.bus.emit('race:bump', { kind: 'hit', hard });
    },
    /** A cart left this world, body.js says so. */
    gone(ent) { if (ent.id === id) drop(); },
  };
  race.drive = drive;                                    // the files below look at it while they are made
  const effects = createEffects(race), chase = createChase(race, drive), bodies = createBodies(race, drive, effects);

  // ── the hands ───────────────────────────────────────────────────────────
  const held = name => (input.held(name) ? 1 : 0);
  /** How far a trigger of the gamepad is pulled, or fallback when the browser does not say. */
  function pull(button, fallback) {
    if (!fallback) return 0;
    for (const pad of navigator.getGamepads?.() ?? []) { const b = pad?.connected ? pad.buttons[button] : null; if (b && b.value > 0) return Math.min(1, b.value * 1.1); }
    return fallback;
  }
  /** Keys are full on or off, a stick steers by its angle: whoever pushes it to the side still means the pedal. */
  function hands() {
    const { move } = input, gas = held('race.gas'), brake = held('race.brake');
    if (gas || brake) trigger = true;
    if (input.device === 'keys') { wish.gas = held('forward') - held('back'); wish.steer = held('right') - held('left'); } else {
      const far = Math.hypot(move.x, move.z);
      wish.steer = Math.sign(move.x) * Math.min(1, Math.abs(move.x) * 1.15) ** 1.35;
      wish.gas = trigger && input.device === 'pad' ? 0 : move.z > 0.55 ? -1 : far > 0.25 && move.z < 0.45 ? 1 : 0;
    }
    if (gas || brake) wish.gas = pull(7, gas) - pull(6, brake);
    wish.drift = input.held('race.drift') || input.held('jump');
    if (app.ui.anyOpen()) { wish.gas = wish.steer = 0; wish.drift = false; }
    const down = wish.gas > 0.5;
    if (down && !pedal) pedalAt = net.now();
    pedal = down;
  }

  // ── others near me ──────────────────────────────────────────────────────
  const others = Array.from({ length: 12 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 })), rivals = new Set();
  let near = 0, racing = false;
  /** In a race only those of the same race can be touched; outside of one everybody who is in none, and the carts that stand about. */
  function sides() {
    rivals.clear();
    racing = !!race.run;
    const all = race.races();
    for (const r of racing ? all.filter(x => x.id === race.run.race) : all) for (const p of r.racers ?? []) if (!p.out && !(p.house && p.ms) && (racing || r.phase !== 'done')) rivals.add(p.id);
  }
  app.bus.on('race:run', sides);
  app.bus.on('state', ({ key }) => { if (STATE.isRace(key)) sides(); });
  function lookRound() {
    near = 0;
    for (const e of bodies.carts) {
      if (e.id === id || near === others.length || Math.abs(e.x - cart.x) > REACH || Math.abs(e.y - cart.y) > REACH || Math.abs(e.z - cart.z) > REACH) continue;
      const who = e.owner ?? e.state.house;
      if (racing ? !rivals.has(who) : e.state.house || who && rivals.has(who)) continue;
      const o = others[near++];
      o.x = e.x; o.y = e.y; o.z = e.z; o.vx = e.vx; o.vy = e.vy; o.vz = e.vz;
    }
  }

  // ── my own cart ─────────────────────────────────────────────────────────
  function keep() { old.x = cart.x; old.y = cart.y; old.z = cart.z; old.q.fromArray(cart.q); }
  function step(dt) {
    keep();
    hands();
    const now = net.now();
    if (now < hold) { cart.gas = wish.gas; cart.steer += (wish.steer - cart.steer) * Math.min(1, dt * 9); }          // on the grid one may rev and turn the wheels
    else if (net.online) {
      let start = false;
      if (!kicked && pedal && Math.abs(pedalAt - hold) <= DRIVE.start) { pushCart(cart, FEEL.start, 'start'); kicked = start = true; perfect(); } else if (now > hold + DRIVE.start) kicked = true;
      app.physics.colliders.seek(now);
      const hard = near ? meetCarts(cart, others, near, dt, wish) : (wish.tow = false, 0);
      stepCart(cart, wish, race.layout().road, app.physics._space, dt);
      if (start) cart.gave = 'start';                      // the step itself has wiped that away
      tell(hard, dt);
    }
    axesOf(cart.q, ax);
    const [right, up, back] = DRIVE.seat;
    player.x = cart.x + ax.ux * up - ax.tx * back + right; player.y = cart.y + ax.uy * up - ax.ty * back; player.z = cart.z + ax.uz * up - ax.tz * back;
    player.vx = cart.vx; player.vy = cart.vy; player.vz = cart.vz;
    player.yaw = yawOf(cart.q);
  }
  /** What happened in this step, for the hands, the eye and everybody who listens. */
  function tell(hard, dt) {
    const bump = (kind, how) => app.bus.emit('race:bump', { kind, hard: how });
    scraped -= dt; buzz -= dt;
    if (hard > 1.5) { chase.jolt(hard); input.rumble(Math.min(1, hard / 12), 0.4, 140); bump('cart', hard); }
    if (cart.bump > 2) {
      chase.jolt(cart.bump); input.rumble(Math.min(1, 0.15 + cart.bump / 16), 0.5, 170);
      if (scraped <= 0 || cart.bump > 6) { scraped = 0.16; effects.scrape(cart, cart.lean ? cart.rubs : 0, cart.bump); bump('wall', cart.bump); }
    }
    if (cart.rub > 0.1) { effects.grind(cart, dt); chase.jolt(cart.rub * 3.4); if (buzz <= 0) { buzz = 0.1; input.rumble(0.12 + 0.3 * cart.rub, 0.35 * cart.rub, 130); } }
    if (cart.landed > 2) { chase.land(cart.landed); input.rumble(Math.min(1, cart.landed / 14), 0.3, 180); bump('land', cart.landed); }
    if (cart.gave) { input.rumble(0.45, 0.8, 240); app.bus.emit('race:push', { why: cart.gave, seconds: cart.boost }); }
    if (cart.drift && buzz <= 0 && cart.on !== 'air') { buzz = 0.12; input.rumble(0, 0.12 + 0.3 * cart.charge, 130); }
    astray(dt);
  }
  /** Off the road in a race: a word at once, and after a moment one is put back without asking. */
  function astray(dt) {
    const track = racing && race.run ? race.track(race.run.track) : null, below = cart.on === 'road' ? cart.ribbon : cart.on === 'air' ? cart.spot.ribbon : null;
    const lost = track && race.layout().road && !(below && onTrack(track, race.run, below));
    if (cart.on === 'road') high = !!track?.branches.some(b => b.alone && b.ribbon === cart.ribbon);
    away = lost ? away + dt : 0;
    if (!high && away > 0.5 && away - dt <= 0.5) app.tryUse('shell')?.hint?.('race.off', 'Off the road. [[race.back]] puts you back.', { once: false, ms: 2600, still: () => id !== null });
    if (away > (cart.on === 'air' ? LOST.air : high ? LOST.jump : LOST.ground) || cart.air > 5) { away = 0; cart.air = 1e-6; drive.back(); }
  }
  /** Said over the road ahead, so that the cart drives towards it, and low, under the lights. */
  function perfect() {
    const of = id;
    setTimeout(() => {
      if (id === null || id !== of) return;
      axesOf(cart.q, ax);
      const far = 9 + cart.speed * 0.8;
      app.fx.label('PERFECT START', [cart.x + ax.tx * far, cart.y + ax.ty * far + 2.8, cart.z + ax.tz * far], { color: '#ffd27a', ms: 1200, rise: 0.4, size: 1.3 });
    }, PRAISE);
  }

  // ── in and out ──────────────────────────────────────────────────────────
  function take(d) {
    const again = id !== null;
    clearTimeout(waiting); waiting = 0;
    if (off) { const release = off; off = null; release(); }
    id = d.id; hold = d.hold || 0; kicked = !hold; away = 0; high = false; whirl = 0; asked = 0;
    placeCart(cart, d.at);
    keep();
    if (hold <= net.now()) hold = 0;
    off = player.control('race', { step, exit() { off = null; if (id !== null && !waiting) waiting = setTimeout(rescue, WAIT); } });
    chase.cut();
    if (again && offCam) { sides(); return; }
    trigger = false; pedal = false;
    offCam = app.camera.push('race.chase', { update: chase.update }, { blend: 450, priority: 10 });
    app.ui.root.classList.add('race-drive-on');
    sides();
    app.bus.emit('race:seat', { on: true });
  }
  /**
   * The body was moved by somebody else, by the server that did not believe a jump for example, and no seat has come after it. The server still has me in
   * this cart, so it puts both back onto the road. Only when it knows of no cart does one stand on foot; without this a race ended without a word.
   */
  function rescue() {
    waiting = setTimeout(drop, RESCUE);
    net.request(MSG.back).catch(() => { if (!off) drop(); });
  }
  function drop() {
    const was = id !== null, release = off;
    clearTimeout(waiting); waiting = 0;
    id = null; off = null; hold = 0; near = 0;
    release?.(); offCam?.(); offCam = null;
    app.ui.root.classList.remove('race-drive-on');
    if (was) app.bus.emit('race:seat', { on: false });
  }
  net.on(MSG.seat, d => { if (d.id) take(d); else drop(); });
  app.bus.on('world:leave', drop);
  /** The server did not believe a movement: its place counts. Its news are a little old, so a small distance only means that. */
  app.bus.on('ent:correct', ({ ent }) => {
    if (ent.id !== id || !off || Math.hypot(ent.x - cart.x, ent.y - cart.y, ent.z - cart.z) < ASTRAY + Math.abs(cart.speed) * 0.5) return;
    placeCart(cart, { x: ent.x, y: ent.y, z: ent.z, q: ent.q });
    keep();
    chase.cut();
  });

  app.engine.onUpdate(dt => {
    if (id === null) return;
    const k = off ? app.engine.alpha : 1;
    drawn.x = old.x + (cart.x - old.x) * k; drawn.y = old.y + (cart.y - old.y) * k; drawn.z = old.z + (cart.z - old.z) * k;
    qa.copy(old.q).slerp(qb.fromArray(cart.q), k);
    // Somebody who was knocked spins like a top and ends up looking where they looked before.
    if (whirl > 0) { whirled = Math.min(1, whirled + dt / whirl); if (whirled >= 1) whirl = 0; else qa.multiply(qb.setFromAxisAngle(UP, (1 - (1 - whirled) ** 2) * Math.PI * 2 * Math.max(1, Math.round(whirl)))); }
    qa.toArray(drawn.q);
    drawn.vx = cart.vx; drawn.vy = cart.vy; drawn.vz = cart.vz;
    ents.drive(id, drawn);
    lookRound();
  }, ORDER.PLAYER + 10);

  // ── keys ────────────────────────────────────────────────────────────────
  const active = () => id !== null, group = 'Driving';
  input.action('race.gas', { label: 'Pedal', group, keys: [], pad: 'RT', when: active, priority: 20 });
  input.action('race.brake', { label: 'Brake, backwards', group, keys: [], pad: 'LT', when: active, priority: 20 });
  input.action('race.drift', { label: 'Drift, hold it in a bend', group, keys: ['Space'], pad: 'RB', when: active, priority: 20, touch: { label: 'Drift', order: 1, place: 0 } });
  input.action('race.back', { label: 'Back onto the road', group, keys: ['KeyR'], pad: 'Y', when: active, priority: 20, touch: { label: 'Back', order: 2, place: 1 } }, { down: () => drive.back() });
  // Beside something that can be used, a sign for example, the key uses it; everywhere else it opens the door.
  input.action('race.leave', { label: 'Get out', group, keys: ['KeyE'], pad: 'X', when: () => id !== null && (racing || !app.interact.current()), priority: 10, touch: { label: 'Out', order: 3, place: 2 } }, { down: getOut });
  input.action('race.horn', { label: 'Horn', group, keys: ['KeyQ'], pad: 'LS', when: active, priority: 20, touch: { label: 'Horn', order: 4, place: 3 } }, { down() { race.garage.horn?.(app.store.get('me')?.id); net.send(MSG.horn); } });
  net.on(MSG.horn, d => race.garage.horn?.(d.user));

  function getOut() {
    const t = performance.now();
    if (racing && race.run && t - sureAt > SURE) { sureAt = t; app.ui.toast(drive.question(), { kind: 'warn', ms: SURE }); return; }
    sureAt = -1e9;
    drive.leave();
  }

  return { api: drive };
}
