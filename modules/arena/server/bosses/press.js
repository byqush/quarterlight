// What the Press does. Owner: W15.5. b is the Boss of ../bosses.js. It rolls after people, slams, and after every big blow its ram is stuck above and the core lies open.
//
//   first    lines towards people, three rings from the inside out
//   second   two walls of light close in and leave one lane, and it calls Meters
//   third    a cross and a slanted cross, and the rings come back again
import { ahead } from '../../shared/shapes.js';

const LINE = { ms: [1050, 950, 850], len: 26, w: 1.6, amount: 26 };
const RINGS = { ms: 950, beat: 680, amount: 28, bands: [[5.2, 0], [10.6, 5.2], [16, 5.2]] };       // [outer edge, width], 0: a full circle
const WALL = { ms: 1000, beat: 440, steps: 5, wide: 3.2, back: 15, len: 32, gap: 2.4, amount: 30 };
const CROSS = { ms: 1000, len: 24, w: 1.9, amount: 26 };

const WORDS = {
  line: 'The blow runs along the lit line. One step to the side, never backwards.',
  rings: 'The rings run outwards, one after the other. When the first has passed, step into it.',
  walls: 'Two walls close in on you, and the teal lane between them stays free. Walk there, do not run away.',
  cross: 'First a cross, then a slanted one. Stand between two arms, then move by one arm.',
};

const { PI } = Math;

export const press = {
  hover: 0, wide: 2.2, speed: 2.9, turn: 1.5, near: 6.5,
  walks: ['call'],
  open: [5400, 5000, 4600], rest: [1000, 700, 500],
  lists: [
    ['line', 'rest', 'line', 'rings', 'open', 'rest'],
    ['call', 'line', 'walls', 'open', 'rest', 'line', 'line', 'rings', 'open', 'rest'],
    ['cross', 'back', 'open', 'rest', 'call', 'walls', 'open', 'rest', 'line', 'cross', 'rings', 'open', 'rest'],
  ],
  blows: {
    line(b) {
      const ms = LINE.ms[b.phase - 1];
      b.play('line', ms + 500, { still: true, land: b.now + ms });
      for (const f of b.some(b.phase + 1)) {
        const yaw = Math.atan2(b.x - f.x, b.z - f.z);
        b.blow({ shape: 'line', yaw, len: LINE.len, w: LINE.w, ms, amount: LINE.amount, push: 8, word: WORDS.line });
      }
    },
    cross(b) {
      b.play('cross', CROSS.ms * 2 + 500, { still: true, land: b.now + CROSS.ms, again: b.now + CROSS.ms * 2 });
      const arms = turned => { for (let i = 0; i < 4; i++) b.blow({ shape: 'line', yaw: b.yaw + turned + i * PI / 2, len: CROSS.len, w: CROSS.w, ms: CROSS.ms, amount: CROSS.amount, push: 8, word: WORDS.cross }); };
      arms(0);
      b.later(CROSS.ms, () => arms(PI / 4));
    },
    rings(b) { rings(b, RINGS.bands); },
    /** The same rings from the outside in. */
    back(b) { rings(b, [...RINGS.bands].reverse(), 'The rings run inwards this time. When the outer one has passed, step out into it.'); },
    walls(b) {
      const { ms, beat, steps, wide, back, len, gap, amount } = WALL, last = (steps - 1) * beat + ms;
      b.play('walls', last + 300, { still: true, land: b.now + ms, beat, steps });
      const { yaw } = b, [fx, fz] = ahead(yaw), sx = -fz, sz = fx, f = b.nearest();
      // The lane lies a few steps in front of or behind the one who is nearest, never where that person stands already
      const stands = f ? (f.x - b.x) * fx + (f.z - b.z) * fz : 8, way = stands > 9 || stands < 0 ? (stands > 9 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1, at = Math.max(5.5, Math.min(13, stands + way * (4 + Math.random() * 2)));
      const strip = (off, from, to) => b.blow({ shape: 'line', x: b.x + sx * off + fx * from, z: b.z + sz * off + fz * from, yaw, len: to - from, w: wide / 2, ms, amount, push: 6, word: WORDS.walls });
      const side = Math.atan2(-sx, -sz), reach = (steps - 0.5) * wide;
      b.signs.push(b.bout.blow({ shape: 'line', x: b.x + fx * at - sx * reach, y: b.floor, z: b.z + fz * at - sz * reach, yaw: side, len: reach * 2, w: gap - 0.35, ms: last, amount: 0, side: b.t.side, tone: 'gift', kind: 'lane' }));
      for (let k = 0; k < steps; k++) b.later(k * beat, () => {
        const off = (steps - 1 - k) * wide;
        for (const s of off ? [-1, 1] : [1]) { strip(off * s, -back, at - gap); strip(off * s, at + gap, len - back); }
      });
    },
    call(b) {
      const n = Math.min(5, 1 + b.phase - 1 + b.standing().length) - b.called;
      b.play('call', n > 0 ? 1500 : 200);
      if (n > 0) b.later(700, () => b.call('meter', n));
    },
  },
};

function rings(b, bands, word = WORDS.rings) {
  const { ms, beat, amount } = RINGS;
  b.play('rings', ms + beat * (bands.length - 1) + 260, { still: true, land: b.now + ms, beat, steps: bands.length });
  bands.forEach(([r, w], i) => b.later(i * beat, () => b.blow({ shape: w ? 'ring' : 'circle', r, ...(w && { w }), ms, amount, push: 7, word })));
}
