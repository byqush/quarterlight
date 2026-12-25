// W11.3: what the toys do on the server. It decides where something stands, how high it flies and with which seed; the browsers only draw it, so
// everybody sees the same thing at the same place and moment. A toy that cannot work here says why and is not used up.
import { hash, rng } from '../../../shared/rng.js';

const SKY = 400;                                 // metres looked upwards
const LEAN = 0.35;                               // how far a shell flies forward for every metre it climbs
const round = v => Math.round(v * 100) / 100;
const point = (x, y, z) => [round(x), round(y), round(z)];

export function create(eco) {
  const { k, use } = eco;
  const seedOf = c => hash('toy', c.player.id, c.now);
  const ahead = p => [-Math.sin(p.yaw), -Math.cos(p.yaw)];

  /** Metres of air above a point; Infinity under the open sky. */
  const airAbove = (room, at) => room.voxels.raycast([at[0], at[1] + 0.2, at[2]], [0, 1, 0], SKY)?.t ?? Infinity;

  /** A place on the ground so many metres in front of somebody, closer when a wall is in the way. */
  function groundAhead({ room, player: p }, metres) {
    const v = room.voxels, [dx, dz] = ahead(p), chest = [p.x, p.y + 1.1, p.z], wall = v.raycast(chest, [dx, 0, dz], metres + 0.4);
    for (let d = wall ? Math.max(0, wall.t - 0.4) : metres; ; d = d > 0.8 ? d - 0.7 : 0) {
      const x = p.x + dx * d, z = p.z + dz * d, floor = v.raycast([x, chest[1], z], [0, -1, 0], 3.2);
      if (floor && floor.t > 0) return point(x, chest[1] - floor.t, z);
      if (d === 0) return point(p.x, p.y, p.z);  // on a prop, or in the air: where the feet are
    }
  }

  /** At most so many of a kind at the same time in one room: the air and the frame rate belong to everybody. */
  function notTooMany(c, most, sentence) {
    let n = 0;
    for (const u of use.going(c.room)) if (u.item === c.def.id) n++;
    if (n >= most) k.fail(sentence);
  }

  /** A shell that climbs from the ground and opens in the sky. low: the least air it needs, high: [from, to] metres. */
  function launch(c, { low, high, fuse, speed, lean, stay, most, roof, busy }) {
    notTooMany(c, most, busy);
    const seed = seedOf(c), r = rng(seed), at = groundAhead(c, 2.4), air = airAbove(c.room, at);
    if (air < low) k.fail(roof);
    const up = Math.min(r.range(...high), air - 4), a = r() * Math.PI * 2, d = r() * lean;
    const [dx, dz] = ahead(c.player), on = up * LEAN;                       // away from whoever lit it, or they would have to look straight up
    let to = point(at[0] + dx * on + Math.cos(a) * d, at[1] + up, at[2] + dz * on + Math.sin(a) * d);
    if (c.room.voxels.raycast([at[0], at[1] + 0.3, at[2]], [to[0] - at[0], to[1] - at[1], to[2] - at[2]], up)) to = point(at[0], to[1], at[2]);
    const rise = Math.round(up / speed * 1000);
    return { ms: fuse + rise + stay, data: { at, to, fuse, rise, seed } };
  }

  use.usable('economy:rocket', {
    run: c => launch(c, { low: 14, high: [30, 40], fuse: 700, speed: 27, lean: 4, stay: 3400, most: 24, roof: 'There is a roof over you. A rocket needs the sky.', busy: 'So many rockets at once. Let some of them land first.' }),
  });
  use.usable('economy:chrysanthemum', {
    run: c => launch(c, { low: 44, high: [56, 66], fuse: 1500, speed: 27, lean: 5, stay: 7500, most: 5, roof: 'There is a roof over you. This one needs a lot of open sky.', busy: 'The sky is full of these right now. Wait until one has faded.' }),
  });

  // Paper, a flame and a wish. The way it drifts is chosen so that it does not end in the next wall.
  use.usable('economy:sky-lantern', {
    run(c) {
      notTooMany(c, 90, 'The sky here is full of lanterns. Wait until some of them have gone.');
      const ms = 72000, seed = seedOf(c), r = rng(seed), [dx, dz] = ahead(c.player), at = point(c.player.x + dx * 0.7, c.player.y + 1.5, c.player.z + dz * 0.7), v = c.room.voxels;
      if (v.solid(at[0], at[1], at[2]) || airAbove(c.room, at) < Infinity) k.fail('There is a roof over you. A lantern needs the open sky.');
      const wind = c.room.world.env.wind ?? [0, 0], first = Math.hypot(wind[0], wind[1]) > 0.05 ? Math.atan2(wind[1], wind[0]) : r() * Math.PI * 2, far = r.range(9, 20);
      let drift = [0, 0];
      for (let i = 0; i < 9; i++) {
        const a = first + Math.ceil(i / 2) * (i % 2 ? 0.7 : -0.7) + r.range(-0.2, 0.2), to = [Math.cos(a) * far, 64, Math.sin(a) * far];
        if (v.raycast([at[0], at[1] + 0.8, at[2]], to, 80)) continue;
        drift = [round(to[0]), round(to[2])];
        break;
      }
      return { ms, data: { at, drift, seed } };
    },
  });

  // Twenty seconds in the hand. The next one waits until this one has burnt down.
  use.usable('economy:sparkler', { run: c => ({ ms: 20000, wait: 20000, data: { seed: seedOf(c) } }) });
  use.usable('economy:pocket-horn', { run: c => ({ ms: 1700, data: { seed: seedOf(c) } }) });

  const mouth = ({ player: p }, metres) => { const [dx, dz] = ahead(p); return point(p.x + dx * metres, p.y + 1.35, p.z + dz * metres); };
  use.usable('economy:popper', { run: c => { const [dx, dz] = ahead(c.player); return { ms: 1200, data: { at: mouth(c, 0.55), dir: [round(dx * 0.62), 0.78, round(dz * 0.62)], seed: seedOf(c) } }; } });

  use.usable('economy:bubble-tin', {
    run(c) {
      notTooMany(c, 10, 'There are more bubbles than air in here. Wait until some have burst.');
      const [dx, dz] = ahead(c.player), wind = c.room.world.env.wind ?? [0, 0];
      return { ms: 13000, data: { at: mouth(c, 0.6), dir: [round(dx), round(dz)], wind: [round(wind[0]), round(wind[1])], seed: seedOf(c) } };
    },
  });

  use.usable('economy:smoke-tin', {
    run(c) {
      notTooMany(c, 6, 'Nobody could see through any more of this. Wait until it has cleared.');
      return { ms: 17000, data: { at: groundAhead(c, 1.8), seed: seedOf(c) } };
    },
  });

  return { groundAhead };
}
