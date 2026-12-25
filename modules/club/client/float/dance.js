// A jump on the beat, seen from the browser that jumps: it knows the moment best. The tile answers at once, the server counts. Owner: W17.3.
import { FLAGS } from '../../../../shared/constants.js';
import { grade, nearestBeat } from '../../shared/beat.js';
import { BPM } from '../../shared/drop.js';
import { GLOBE } from '../../shared/defs/float.js';
import { MSG } from '../../shared/ids.js';

const LEAP = 3.5;                                        // metres per second upwards that make it a jump and not a stumble
const COLOR = { perfect: '#ffd27a', good: '#38d6c4', close: '#8d8799' };
const RATE = { perfect: 1.5, good: 1.125, close: 0.75 };
const OTHERS_EVERY = 4;                                  // frames between two looks at the feet of the others

const BESIDE = 6, TRIES = 2, REST = 60000;               // metres around the lit floor where people dance too, jumps there that light nothing, after which it is said where they do, and ms until it is said again

const onDisc = (x, y, z, more = 0) => Math.hypot(x - GLOBE.x, z - GLOBE.z) <= GLOBE.disc + more && y > GLOBE.floor - 0.5 && y < GLOBE.floor + 2.5;

/** jumped(player, beat): somebody has hit a beat, for the regulars. beside(): this player jumps to the music, but next to the lit floor. */
export function createDance(club, jumped = () => {}, beside = () => {}) {
  const { app } = club, hit = {}, at = [0, 0, 0], sound = { volume: 1, rate: 1 }, look = { color: '', ms: 700, rise: 0.7, size: 0.3 }, message = { beat: 0, off: 0 };
  const stood = new Map();                               // netId -> stood on the floor at the last look
  let grounded = false, last = -1, frame = 0, missed = 0, told = -Infinity;

  function leap(floor, danced) {
    const { player } = app, { beat, off } = nearestBeat(club.now(), BPM, undefined, hit), g = grade(off);
    if (!danced || beat === last || g.worth === 0) return;
    last = beat;
    floor.flare(player.x, player.z, 0.35 + 0.65 * g.worth, club.flashes());
    at[0] = player.x; at[1] = player.y + 2.15; at[2] = player.z;
    look.color = COLOR[g.id];
    app.fx.label(g.title, at, look);
    sound.rate = RATE[g.id]; sound.volume = 0.4 + 0.6 * g.worth;
    app.audio.play('club:float-tile', sound);
    message.beat = beat; message.off = Math.round(off);
    jumped(player, beat);
    app.net.request(MSG.beat, message).catch(() => {});  // refused or lost: the ring simply does not grow, nobody has to read why
  }

  return {
    /** After the body has moved, 60 times a second. */
    step(floor, danced) {
      const { player } = app, now = player.grounded;
      if (grounded && !now && player.vy > LEAP) {
        if (onDisc(player.x, player.y, player.z)) { missed = 0; leap(floor, danced); } else if (danced && onDisc(player.x, player.y, player.z, BESIDE) && ++missed >= TRIES && club.now() - told >= REST) { missed = 0; told = club.now(); beside(); }
      }
      grounded = now;
    },
    /** Tiles flare under the others too, when their feet leave the floor near a beat. */
    others(floor, people, danced, beatOf) {
      if (++frame % OTHERS_EVERY) return;
      for (const p of people) {
        if (p.me) continue;
        const stands = (p.flags & FLAGS.GROUND) !== 0 && onDisc(p.x, p.y, p.z);
        if (danced && stood.get(p.netId) && !stands && p.vy > 0.5) { floor.flare(p.x, p.z, 0.65, club.flashes()); const { beat, off } = beatOf(p); if (grade(off).worth > 0) jumped(p, beat); }
        stood.set(p.netId, stands);
      }
    },
    forget() { stood.clear(); grounded = false; last = -1; missed = 0; },
  };
}
