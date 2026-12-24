// What the Magnet does. Owner: W15.5. b is the Boss of ../bosses.js. It hovers after people, throws what it has picked up, draws them in and lets itself fall.
//
//   first    scrap, the pull, the fall
//   second   and it charges along a line
//   third    and it turns its poles: first everything close to it, then everything around
import { PULL } from '../../shared/bosses.js';
import { KINDS, ahead, lob, towards } from '../../shared/shapes.js';

const SCRAP = { gather: 1000, beat: 280, speed: 9, amount: 18, push: 6 };       // speed: so slow that a person can walk away from it
const FALL = { ms: 1450, r: 5, amount: 34 };
const CHARGE = { ms: 1000, w: 2.2, far: 24, amount: 26 };

const WORDS = {
  scrap: 'Where the floor lights up the scrap comes down. Keep walking and it lands behind you.',
  pull: 'It draws you in before it falls. Turn round and run, straight away from it.',
  fall: 'It hangs over somebody and lets go. Leave the circle, then hit it: it lies open.',
  charge: 'It charges along the lit line. One step to the side is enough.',
  near: 'First it strikes everything close, then everything around. Go out, then in.',
};

export const magnet = {
  hover: 1.3, wide: 1.3, speed: 3.6, turn: 2.6, near: 6,
  walks: ['gather', 'throw'],                                                  // it follows people while it does this
  open: [5200, 4600, 4200], rest: [900, 650, 450],
  lists: [
    ['scrap', 'rest', 'pull', 'open', 'rest', 'scrap', 'fall', 'open', 'rest'],
    ['charge', 'scrap', 'fall', 'open', 'rest', 'charge', 'charge', 'pull', 'open', 'rest'],
    ['flip', 'scrap', 'fall', 'open', 'rest', 'charge', 'flip', 'pull', 'open', 'rest'],
  ],
  blows: {
    scrap(b) {
      const n = Math.min(7, 2 + b.phase + b.standing().length);
      b.play('gather', SCRAP.gather);
      b.over += n * SCRAP.beat + 300;
      b.later(SCRAP.gather, () => b.play('throw', n * SCRAP.beat + 300, { of: n }));
      for (let i = 0; i < n; i++) b.later(SCRAP.gather + 60 + i * SCRAP.beat, () => throwOne(b, i));
    },
    pull(b) {
      b.play('pull', PULL.sign + PULL.ms + 260, { still: true, r: PULL.r });
      b.drop(PULL.sign + PULL.ms - 100);
      b.blow({ shape: 'circle', r: PULL.r, ms: PULL.sign, amount: 0 });
      b.later(PULL.sign, () => {
        for (const f of b.standing()) if (Math.hypot(f.x - b.x, f.z - b.z) < PULL.r + 2) f.player.allowSpeed(15, PULL.ms);
        b.blow({ shape: 'circle', r: FALL.r - 0.4, ms: PULL.ms, amount: FALL.amount, push: 10, up: 4, word: WORDS.pull });
      });
    },
    fall(b) {
      const f = b.some(1)[0], floor = f ? b.room4(f.x, f.z) : null, x = floor === null ? b.x : f.x, z = floor === null ? b.z : f.z, y = floor ?? b.floor;
      b.play('drop', FALL.ms + 180, { x, z, still: true });
      b.drop(FALL.ms - 100);
      b.glide(x, z, FALL.ms * 0.62);
      b.blow({ shape: 'circle', x, y, z, r: FALL.r, ms: FALL.ms, amount: FALL.amount, push: 10, up: 4, word: WORDS.fall });
    },
    charge(b) {
      const f = b.some(1)[0] ?? b.nearest(), yaw = f ? towards(b, f) : b.yaw, len = Math.max(4, b.free(yaw, CHARGE.far)), [dx, dz] = ahead(yaw);
      b.yaw = yaw;
      b.play('charge', CHARGE.ms + 620, { still: true, x: b.x + dx * len, z: b.z + dz * len });
      b.blow({ shape: 'line', yaw, len: len + 1.5, w: CHARGE.w, ms: CHARGE.ms, amount: CHARGE.amount, push: 11, word: WORDS.charge });
      b.later(CHARGE.ms, () => b.glide(b.x + dx * len, b.z + dz * len, 380));
    },
    flip(b) {
      b.play('flip', 2300, { still: true });
      b.blow({ shape: 'circle', r: 6.5, ms: 1000, amount: 26, push: 9, word: WORDS.near });
      b.later(950, () => b.blow({ shape: 'ring', r: 16, w: 9.2, ms: 1000, amount: 26, push: 5, word: WORDS.near }));
    },
  },
};

function throwOne(b, i) {
  const all = b.standing();
  if (!all.length) return;
  const f = all[i % all.length], from = [b.x, b.floor + 4.6, b.z], far = Math.hypot(f.x - b.x, f.z - b.z);
  // Every second piece goes to where somebody is walking to, so standing still and running straight are both a mistake
  const lead = i % 2 ? Math.max(0.45, far / SCRAP.speed) * 0.6 : 0, x = f.x + (f.player?.vx ?? 0) * lead, z = f.z + (f.player?.vz ?? 0) * lead, y = b.ground(x, z) ?? f.y;
  const vel = lob(from, [x, y, z], KINDS.scrap.gravity, SCRAP.speed), ms = Math.max(450, Math.hypot(x - from[0], z - from[2]) / SCRAP.speed * 1000);
  b.blow({ shape: 'circle', x, y, z, r: KINDS.scrap.splash, ms, amount: 0 });
  b.shoot({ kind: 'scrap', from, vel, amount: SCRAP.amount, push: SCRAP.push, blow: 'scrap' });
}