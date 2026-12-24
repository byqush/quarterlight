// The stranded racer: who has got her going again, what that opens, and whom she knows. Owner: W14.2.
import { MSG, SCHEMA } from '../shared/ids.js';
import { FEN, houseTracks } from '../shared/defs/tracks.js';
import { FEN_KNOWS } from '../shared/defs/fen.js';

export const NEAR = 9, SLOW = 2;             // metres and metres per second. The browser offers it within 8 metres; the rest is for the way of the message
const LOOK = 900;                            // ms: how fast somebody is, is measured over the last reports, because a browser may say anything about its speed

const SPAN = 200;                            // ms over which it is measured: two reports can arrive almost together

export function create(race) {
  const { k } = race, spot = {};
  const ways = new Map();                    // user id -> { gone: metres since `from`, from, at, speed }
  race.on('cart:move', ({ player, from, to, since, now }) => {
    let w = ways.get(player.id);
    if (!w || since - w.at > LOOK) ways.set(player.id, w = { gone: 0, from: since, at: now, speed: 0 });
    w.gone += Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z); w.at = now;
    if (now - w.from >= SPAN) { w.speed = w.gone / (now - w.from) * 1000; w.gone = 0; w.from = now; }
  });
  const forget = ({ player, userId }) => { ways.delete(player?.id ?? userId); };
  race.on('cart:leave', forget);
  k.bus.on('room:leave', forget);

  function speedOf(player, cart, now) {
    const w = ways.get(player.id);
    return Math.max(Math.hypot(cart.vx, cart.vy, cart.vz), w && now - w.at < LOOK ? w.speed : 0);
  }
  const awayFrom = cart => { const p = place(); return Math.hypot(cart.x - p.x, cart.y - p.y, cart.z - p.z); };
  let where = null;
  const place = () => where ??= houseTracks().tracks.get('mile').ribbon.point(FEN.s, FEN.u, 0, spot);

  k.net.on(MSG.help, { schema: SCHEMA.none, rate: [6, 5], room: true }, ({ room, player }) => {
    const run = race.control.runOf?.(player), cart = race.carts.of?.(player);
    if (!run || run.track.id !== 'mile' || !cart || room.now < run.startAt) k.fail('She waits for somebody who is racing on the Mile.');
    if (run.helped) return { helped: true };                                        // once is enough, and asking twice is no mistake
    const far = awayFrom(cart) > NEAR, fast = speedOf(player, cart, room.now) > SLOW;
    if (far && fast) k.fail('You are too far away and too fast. Stop right beside her.');
    if (far) k.fail('You are too far away. Stop right beside her.');
    if (fast) k.fail('You are still rolling. Stop beside her.');
    // Whoever has stopped here as well, in the same race, was pushing too.
    for (const other of room.players.values()) {
      const theirs = other === player ? run : race.control.runOf(other), seat = race.carts.of(other);
      if (!theirs || theirs.race !== run.race || theirs.helped || !seat) continue;
      if (other !== player && (awayFrom(seat) > NEAR || speedOf(other, seat, room.now) > SLOW)) continue;
      theirs.helped = true;
      race.control.tell(other, theirs);
      room.send(MSG.helped, { user: other.id });
    }
    return { helped: true };
  });

  // ── whom she knows ──────────────────────────────────────────────────────
  // Saved per person: 'fen', how often somebody has driven behind her nearly to the end of the chute. By then she has said it all, and the next time she says something else.
  const scope = id => `user:${id}`, heard = new WeakSet();                          // the runs that are counted already
  race.on('cart:move', ({ player }) => {
    const run = race.control.runOf?.(player);
    if (!run?.helped || !run.branch || heard.has(run) || run.gate < run.track.branches.find(b => b.id === run.branch).gates.length - 3) return;
    heard.add(run);
    k.store.set(scope(player.id), 'fen', k.store.get(scope(player.id), 'fen', 0) + 1);
  });
  k.net.on(FEN_KNOWS, { schema: SCHEMA.none, rate: [6, 5] }, ({ user }) => ({ times: k.store.get(scope(user.id), 'fen', 0) }));
}
