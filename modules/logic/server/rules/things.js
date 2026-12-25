// Behaviour of everything that stands around a cabinet: gates, sparks, hold points, team pads, fall zones and best lists.
import { BODY, FLAGS } from '../../../../shared/constants.js';
import { again, lies, take } from './sparks.js';

const NEAR = 0.85, HIGH = 0.9;           // metres around a spark, and its height above the ground
const PAD = [1.8, 1.8, 0.1];
const TOWER = 3.2;                       // the light of a hold point reaches this high
const EVEN_MS = 5000;                    // so long equal sides may stand in it. Then a hold point throws out everybody who is there, and the light is free again
const UP = 6.5;                          // m/s: a hop, or the ground would eat the throw at once
const outwards = radius => Math.min(16, 7 + radius);      // m/s, out of a wide light with more

/** How close the way of a body came to a point, on the ground. */
function passes({ a, b }, x, z, r) {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, k = l > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)) : 1;
  return (a.x + dx * k - x) ** 2 + (a.z + dz * k - z) ** 2 < r * r;
}

/** Away from a point, whichever way somebody was running. i: the way for whoever stands exactly on it. */
function throwOut(p, player, speed, i) {
  const x = player.x - p.x, z = player.z - p.z, far = Math.hypot(x, z), turn = i * 2.4, dx = far > 0.05 ? x / far : Math.sin(turn), dz = far > 0.05 ? z / far : Math.cos(turn);
  player.allowSpeed(speed + BODY.sprint, 700);
  player.impulse(dx * speed - player.vx, UP - Math.min(0, player.vy), dz * speed - player.vz);
}

export function things(engine, hallOf, who) {
  const hall = g => hallOf(g.room);
  /** Every rule gadget knows its hall, tells it when it comes, moves and goes, and gives it its turn once per tick. */
  const part = (type, more = {}) => engine.gadget(type, {
    ...more,
    setup(g) { hall(g).part(g); more.setup?.(g); },
    moved(g) { hall(g).dirty = true; },
    changed(g, before) { hall(g).dirty = true; more.changed?.(g, before); },
    remove(g) { hall(g).gone(g); more.remove?.(g); },
    tick(g, dt, now) { const h = hall(g); h.step(now); more.tick?.(g, now, h, dt); },
  });

  part('logic:start');
  part('logic:checkpoint');
  part('logic:finish');
  part('logic:board');

  part('logic:pickup', {
    changed(g, before) { if (before.each !== g.data.each) again(g); },
    input(g) { again(g); },
    tick(g, now, h) {
      if (g.pub.off) return;
      const p = g.prop, r = NEAR * Math.max(1, p.scale), y = p.y + HIGH * p.scale, game = h.gameOfPart(g.id);
      for (const player of g.room.players.values()) {
        const t = h.track(player);
        if (!t.known || Math.abs(t.b.x - p.x) > 6 || t.b.y > y + 0.6 || t.b.y + 1.8 < y - 0.5 || !passes(t, p.x, p.z, r) || !lies(g, player.id)) continue;
        if (game) {
          if (!game.players.has(player.id)) continue;
          take(g, player, game);                                   // before the point: the last one may end the game, and that brings all back
          if (!game.point(player, g.data.points, g.id)) { again(g, g.pub.got ? player.id : null); continue; }
        } else take(g, player, null);
        g.out('taken', 1, player);
        game?.emptied?.();
        if (g.pub.off) return;
      }
    },
  });

  part('logic:hold', {
    // side: who holds it. player: who earns the points. even: since when equal sides stand in the light, 0 while they do not
    setup(g) { g.hold = { side: null, since: 0, player: null, even: 0 }; g.out('held', false); },
    tick(g, now, h) {
      const p = g.prop, r = g.data.radius * p.scale + 0.2, game = h.gameOfPart(g.id), hold = g.hold;
      let sides = null, most = null, fight = false;                // sides: name of a side -> { side, first, n people of it in the light }
      const inside = [];
      if (!game || game.phase === 'on') for (const player of g.room.players.values()) {
        if ((player.x - p.x) ** 2 + (player.z - p.z) ** 2 > r * r || player.y < p.y - 0.6 || player.y > p.y + TOWER) continue;
        const P = game?.players.get(player.id);
        if (game && (P?.state !== 'run' || game.cheats(player) || player.flags & FLAGS.AWAY)) continue;       // whoever could not score keeps nobody else from it
        const side = game?.kind === 'together' ? 'all' : P?.team ?? player.id, s = (sides ??= new Map()).get(side);
        inside.push(player);
        if (!s) sides.set(side, { side, first: player, n: 1 });
        else { s.n++; if (player.id === hold.player) s.first = player; }                    // who has stood there longest earns the point
      }
      if (sides) for (const s of sides.values()) if (!most || s.n > most.n) { most = s; fight = false; } else if (s.n === most.n) fight = true;
      const side = fight || !most ? null : most.side, first = side === null ? null : most.first;
      if (!fight) hold.even = 0; else if (!hold.even) hold.even = now;
      else if (game && now - hold.even >= EVEN_MS) { hold.even = now; for (const [i, player] of inside.entries()) throwOut(p, player, outwards(r), i); g.show({ out: (g.pub.out ?? 0) + 1 }); }
      if (side !== hold.side || (fight !== !!g.pub.fight)) {
        hold.side = side; hold.since = now;
        g.out('held', side !== null, first);
        const team = side === 'a' || side === 'b' ? side : null;
        g.show({ by: side === null ? null : side === 'all' || team ? null : side, team, on: side !== null ? true : null, fight: fight ? true : null, since: side !== null ? Math.round(now) : null });
        if (game) game.dirty = true;                               // the panel says it too, see Round.contested
      }
      hold.player = side === null ? null : first.id;
      const every = g.data.every * 1000;
      while (hold.side !== null && now - hold.since >= every) {
        hold.since += every;
        if (game && !game.point(first, 1, g.id)) return;
        g.out('point', 1, first);
      }
    },
  });

  part('logic:team-pad', {
    setup(g) { g.on_ = new Set(); },
    tick(g, now, h) {
      const [w, d, top] = PAD;
      for (const player of g.room.players.values()) {
        const stands = who.standsOn(player, g.prop, w, d, top);
        if (stands === g.on_.has(player.id)) continue;
        if (!stands) { g.on_.delete(player.id); continue; }
        g.on_.add(player.id);
        const game = h.gameOfPart(g.id);
        if (!game || game.pad(player, g.data.team)) g.out('joined', 1, player);
      }
      if (g.on_.size) for (const id of g.on_) if (!g.room.players.has(id)) g.on_.delete(id);
    },
  });

  part('logic:reset', {
    tick(g, now, h) {
      if (!g.on('run', true)) return;
      const { w, h: high, d } = g.data;
      for (const player of g.room.players.values()) {
        if (!who.inBox(player, g.prop, w, high, d) || !who.passes(g.room, player, g.data.who)) continue;
        if (h.catch(player)) g.out('caught', 1, player);
      }
    },
  });
}
