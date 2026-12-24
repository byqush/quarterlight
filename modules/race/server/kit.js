// The pieces of road on the server: they click together, the arch starts a race or says what is missing, and a stand always has a cart for the next one. Owner: W14.5.
import { PROP } from '../shared/ids.js';
import { layoutOf } from '../shared/defs/control.js';
import { NUDGE, isPiece, isTrackPart, network, nextNumber, settle, troubleOf } from '../shared/defs/kit.js';

const CHECK = 1;                             // seconds between two looks at a stand
const MOST = 6, ROOM = 24;                   // carts of one stand, and of all stands in a room, that are on the road at the same time
const PAD = 1.7;                             // metres around the middle of a stand in which a cart counts as standing there
const LEFT = 40000, NEAR = 9;                // ms after which a cart nobody needs goes, but not while somebody is so many metres from it
const HIGH = 0.09;                           // metres from the ground to the wheels of a cart on the pad
const SOON = 60;                             // ms after a change until races are looked at: whoever removes ten pieces changes the road once
const ONE_SIZE = 'Parts of a race track have one size, so that they fit together.';
const MOVES = ['x', 'y', 'z', 'yaw'];

export function create(race) {
  const { k } = race, looking = new WeakSet();
  const others = (room, id) => room.props.all().filter(p => p.id !== id && isPiece(p.type));
  const tell = (player, text, kind = 'info') => player?.send('notice', { text, kind });
  const nameOf = text => { const said = String(text ?? '').trim(), c = said && k.tryUse('accounts')?.clean?.(said); return c ? (c.ok === false ? '' : c.text ?? said) : said; };

  // ── putting down and moving ─────────────────────────────────────────────
  /** Only what a person puts down clicks into place; worlds that are built by a program know where their pieces belong. */
  function place(room, prop, player) {
    if (!player) return;
    if (prop.scale !== 1) { prop.scale = 1; tell(player, ONE_SIZE); }
    const pieces = network(others(room, prop.id)), to = settle(prop.type, prop, pieces), why = troubleOf(prop.type, to, pieces, room.voxels.size);
    if (why) k.fail(why);
    Object.assign(prop, { x: to.x, y: to.y, z: to.z, yaw: to.yaw });
    if (prop.type === PROP.start) prop.data.name = nameOf(prop.data.name);
    if (prop.type === PROP.gate && room.props.all(PROP.gate).some(g => g.data.n === prop.data.n)) prop.data.n = Math.min(99, nextNumber(room.props.all(PROP.gate)));
  }
  for (const type of Object.values(PROP)) if (isTrackPart(type) && type !== PROP.start) k.props.handle(type, { place });
  k.props.handle(PROP.start, {
    place,
    use(room, prop, player) {
      const trouble = race.layout(room).problems.find(p => p.id === prop.id);
      if (trouble) k.fail(trouble.text);
      if (!race.control.open) k.fail('Nobody can start a race right now. Try again in a moment.');
      return race.control.open(room, player, `w-${prop.id}`);
    },
  });

  /** A piece somebody has moved a little goes back into its joint. Whoever really wants it elsewhere pulls it farther. */
  k.bus.on('prop:update', ({ room, prop, player, patch }) => {
    if (!isTrackPart(prop.type) && prop.type !== PROP.stand) return;
    const fix = {};
    if (prop.scale !== 1) { fix.scale = 1; tell(player, ONE_SIZE); }
    if (isTrackPart(prop.type) && MOVES.some(key => key in patch)) {
      const to = settle(prop.type, prop, network(others(room, prop.id)), NUDGE);
      for (const key of MOVES) if (Math.abs(to[key] - prop[key]) > 1e-3) fix[key] = to[key];
    }
    if (prop.type === PROP.start && patch.data && nameOf(prop.data.name) !== prop.data.name) fix.data = { name: nameOf(prop.data.name) };
    if (Object.keys(fix).length) { room.props.update(prop.id, fix); race.changed(room); }
  });

  // ── a road that changes under a race ────────────────────────────────────
  for (const name of ['prop:place', 'prop:update', 'prop:remove']) k.bus.on(name, ({ room, prop }) => {
    if (!isTrackPart(prop.type) || looking.has(room)) return;
    looking.add(room);
    room.after(SOON, () => { looking.delete(room); recheck(room); });
  }, { order: 50 });
  function recheck(room) {
    const over = [];
    for (const player of room.players.values()) {
      const r = race.control.races?.racerOf(player);
      if (!r || r.out || r.ms || r.race.room !== room || r.race.track.house) continue;
      const now = race.track(room, r.race.track.id);
      if (!now || now.laps !== r.race.track.laps || layoutOf(now) !== layoutOf(r.race.track)) over.push(player);
    }
    for (const player of over) {
      race.control.races.quit(player.id);
      tell(player, 'Somebody changed the road, so this race is over. The arch starts the next one.');
    }
  }

  // ── the cart stand ──────────────────────────────────────────────────────
  const stands = new Map();                  // live prop -> { carts: Set, x, z, yaw, wait }
  const homeOf = p => ({ x: p.x, y: p.y + HIGH, z: p.z, yaw: p.yaw + Math.PI });          // it looks out of the stand, at whoever comes
  const isHome = (cart, p) => Math.hypot(cart.x - p.x, cart.z - p.z) < PAD && Math.abs(cart.y - p.y - HIGH) < 1.5;
  const near = (room, at, r) => { for (const p of room.players.values()) if (Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z) < r) return true; return false; };

  function look(room, prop, s) {
    for (const cart of s.carts) if (cart.gone) s.carts.delete(cart);
    if (s.x !== prop.x || s.y !== prop.y || s.z !== prop.z || s.yaw !== prop.yaw) {         // the stand was moved: its cart comes along
      for (const cart of s.carts) if (!cart.owner) { cart.remove(); s.carts.delete(cart); } else cart.data.own = true;
      Object.assign(s, { x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw });
    }
    const free = [...s.carts].filter(c => !c.owner && isHome(c, prop));
    for (const extra of free.slice(1)) { s.carts.delete(extra); extra.remove(); }
    const now = k.now();
    for (const cart of s.carts) if (!cart.owner && !isHome(cart, prop) && cart.data.idle && now - cart.data.idle > LEFT && !near(room, cart, NEAR)) { s.carts.delete(cart); cart.remove(); }
    if (free.length || s.carts.size >= MOST) return;
    let all = 0;
    for (const [p, o] of stands) if (o.room === room && p) all += o.carts.size;
    if (all >= ROOM || room.ents.all('race:cart').some(c => isHome(c, prop)) || near(room, { x: prop.x, y: prop.y, z: prop.z }, 1.3)) return;        // nobody gets a cart on their toes
    const cart = race.carts.park?.(room, homeOf(prop));
    if (cart) s.carts.add(cart);
  }
  k.props.handle(PROP.stand, {
    place(room, prop, player) { if (player && prop.scale !== 1) { prop.scale = 1; tell(player, ONE_SIZE); } },
    open(room, prop) {
      const s = { room, carts: new Set(), x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw, wait: 0 };
      stands.set(prop, s);
      look(room, prop, s);
    },
    remove(room, prop) {
      const s = stands.get(prop);
      stands.delete(prop);
      for (const cart of s?.carts ?? []) if (cart.gone) continue; else if (cart.owner) cart.data.own = true; else cart.remove();       // whoever drives keeps it until they get out
    },
    tick(room, prop, dt) {
      const s = stands.get(prop);
      if (!s || (s.wait += dt) < CHECK) return;
      s.wait = 0;
      look(room, prop, s);
    },
  });
  k.bus.on('room:close', ({ room }) => { for (const [prop, s] of stands) if (s.room === room) stands.delete(prop); });

  return { api: { /** Why no race starts at this arch, or ''. */ troubleAt: (room, id) => race.layout(room).problems.find(p => p.id === id)?.text ?? '' } };
}
