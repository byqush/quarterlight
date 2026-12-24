// Four quality levels and the governor that picks one. No DOM and no three.js in here, so it can be tested in Node.

/** What engine.quality.get(key) answers, per level. */
export const LEVELS = [
  { view: 128, far: 300, shadow: 0, shadowRange: 0, shadowEvery: 0, bloom: 3, scale: 0.8, pixels: 0.8e6, clouds: 0, particles: 0.35, previews: 1 },
  { view: 192, far: 450, shadow: 1024, shadowRange: 44, shadowEvery: 3, bloom: 4, scale: 0.9, pixels: 1.15e6, clouds: 1, particles: 0.7, previews: 1 },
  { view: 288, far: 450, shadow: 1536, shadowRange: 60, shadowEvery: 2, bloom: 5, scale: 1, pixels: 1.6e6, clouds: 2, particles: 1, previews: 2 },
  { view: 512, far: 512, shadow: 2048, shadowRange: 84, shadowEvery: 1, bloom: 6, scale: 1, pixels: 4e6, clouds: 2, particles: 1, previews: 2 },
];
// view: metres that are drawn in full. far: metres that are drawn at all, coarse beyond view (voxels-far.js). shadow: map size in texels. shadowRange: metres around the camera with shadows. shadowEvery: frames between two
// refreshes. bloom: blur steps. scale: share of the window's pixels. pixels: most pixels that are rendered. clouds: 0 one soft layer, 1 two,
// 2 two with lit edges. particles: share of the particles of an effect. previews: panel views drawn per frame.

/** The ladder of the governor: every rung costs more than the one before. cost is relative to level 2 at full resolution. */
export const RUNGS = [
  { level: 0, scale: 0.7, cost: 0.28 }, { level: 0, scale: 1, cost: 0.42 },
  { level: 1, scale: 0.8, cost: 0.52 }, { level: 1, scale: 1, cost: 0.68 },
  { level: 2, scale: 0.85, cost: 0.82 }, { level: 2, scale: 1, cost: 1 },
  { level: 3, scale: 1, cost: 1.7 },
];
export const START_RUNG = 5;

const WINDOW = 800, SETTLE = 400;     // ms: one judgement, and the time ignored after a change
const GPU_GOAL = 12.5, GPU_ROOM = 11.5;
const GPU_IDLE = 16;                  // ms: a graphics chip that is done sooner than this is not what holds up the pictures
const TRIED = 12000;                  // ms: how long a step up is on trial
const LATE = 21, IN_TIME = 18.5;      // ms between two pictures on a screen that shows 60 a second
const SLOW_SCREEN = 36;               // ms between two pictures on the slowest screens there are, those that show 30 a second
/** ms: a single picture that took longer was a hidden tab or a computer that slept. Several in a row are a computer that cannot do better. */
export const GAP = 2000;

/**
 * Decides which rung fits this computer. It goes down fast, goes up only when the next rung is known to fit, and when a rung
 * has failed it is not tried again for five minutes, then ten, then twenty: that is what keeps it from swinging back and forth.
 * Going down is an attempt as well while nothing proves that the graphics chip is too slow. When even the lowest rung brings no more pictures,
 * something else sets the beat (a screen that shows 30 a second, a slow processor): it goes back, and from then on measures against that beat.
 * Whoever starts on the lowest rung, because that is what was remembered, gets one attempt in the other direction: if more drawing costs no time, it is the beat as well.
 */
export function createGovernor(start = START_RUNG) {
  const samples = new Float32Array(400);
  let rung = Math.min(Math.max(start | 0, 0), RUNGS.length - 1);
  let n = 0, time = 0, gpuSum = 0, gpuN = 0, cpuSum = 0, settle = SETTLE, slow = 0, good = 0, clock = 0;
  let ceiling = RUNGS.length, ceilingUntil = 0, wait = 300000, raisedAt = -Infinity;
  let attempt = null, long = false;                                      // attempt: { from, mid, last }, last: there is nothing further to try
  let untried = rung === 0, upFrom = 0;                                  // upFrom: ms between two pictures before the one attempt upwards, 0 when none is running
  let beat = 0, beatUntil = 0, beatFor = 600000, screenBeat = false;     // beat: ms between two pictures that drawing less does not change, 0 when unknown

  function clear() { n = 0; time = 0; gpuSum = 0; gpuN = 0; cpuSum = 0; }

  function move(to) {
    if (to > rung) raisedAt = clock;
    rung = to;
    settle = SETTLE;
    slow = good = 0;
    return true;
  }

  /** Drawing more or less changes nothing about the time between two pictures. */
  function setBeat(mid, cpu) {
    beat = mid; beatUntil = clock + beatFor; screenBeat = cpu < 8;
    beatFor = Math.min(beatFor * 2, 3600000);
  }

  function goDown(mid, gpu) {
    if (clock - raisedAt < TRIED) {                                      // the last step up was one too many
      ceiling = rung;
      ceilingUntil = clock + wait;
      wait = Math.min(wait * 2, 3600000);
      return move(rung - 1);
    }
    if (gpu === null || gpu < GPU_IDLE) attempt ??= { from: rung, mid, last: false };
    if (gpu !== null && gpu < 9) {                                       // the graphics chip is bored: only drawing less can help
      attempt.last = true;
      if (RUNGS[rung].level === 0) return false;
      let to = rung;
      while (to > 0 && RUNGS[to].level === RUNGS[rung].level) to--;
      return move(to);
    }
    const goal = RUNGS[rung].cost * GPU_GOAL / Math.max(gpu ?? mid * 0.5, GPU_GOAL + 0.01);
    let to = rung - 1;
    while (to > 0 && RUNGS[to].cost > goal) to--;
    return move(to);
  }

  /** Drawing less did not help: back to where it began. */
  function giveUp(mid, cpu) {
    const { from } = attempt;
    attempt = null;
    setBeat(mid, cpu);
    move(from);
    raisedAt = -Infinity;
    return true;
  }

  function judge() {
    const list = samples.subarray(0, n).sort(), mid = list[n >> 1], high = list[Math.min(n - 1, Math.floor(n * 0.8))];
    const gpu = gpuN ? gpuSum / gpuN : null, cpu = cpuSum / n;
    clear();
    // Asked again after a while, unless there is nothing left to take away. And forgotten as soon as the screen does more: the computer is plugged in again.
    if (beat && (rung > 0 && clock >= beatUntil && clock - raisedAt >= TRIED || screenBeat && mid < beat * 0.8)) beat = 0;
    if (upFrom) { if (mid <= upFrom * 1.1) setBeat(mid, cpu); upFrom = 0; }
    const late = (gpu ?? 0) < GPU_IDLE ? Math.max(LATE, beat * 1.25) : LATE;
    if (attempt) {
      if (high <= late || mid <= attempt.mid * 0.9) attempt = null; else if (attempt.last || rung === 0) return giveUp(mid, cpu);
    }
    if (high > late) {
      good = 0;
      slow++;
      if (rung === 0 && untried && slow >= 2) {
        untried = false;
        if (mid <= SLOW_SCREEN && high <= mid * 1.1 && (gpu ?? 0) < GPU_IDLE) { upFrom = mid; return move(1); }
      }
      return rung > 0 && (slow >= 2 || mid > Math.max(30, late) || (gpu ?? 0) > 24) ? goDown(mid, gpu) : false;
    }
    slow = 0;
    untried = false;
    const next = rung + 1;
    if (next >= RUNGS.length || (next >= ceiling && clock < ceilingUntil)) { good = 0; return false; }
    // An idle graphics chip saves power by running slowly, so its times can look far too long. A doubtful step up is still tried, only later.
    const need = gpu === null ? 8 : gpu * RUNGS[next].cost / RUNGS[rung].cost < GPU_ROOM ? 4 : 12;
    good = high < Math.max(IN_TIME, beat * 1.1) && cpu < 8 ? good + 1 : 0;
    return good >= need ? move(next) : false;
  }

  return {
    get rung() { return rung; },
    get level() { return RUNGS[rung].level; },
    get scale() { return RUNGS[rung].scale; },
    /** The rung to begin with next time. While it tries whether drawing less helps, that is still the one it came from: whoever leaves in the middle must not be left with the worst picture. */
    get keep() { return attempt ? attempt.from : rung; },
    /** One frame: time since the last one, time of the graphics chip (null when unknown) and time in JavaScript, in ms. True when the rung changed. */
    feed(interval, gpu, cpu) {
      clock += interval;
      const alone = interval > GAP && !long;
      long = interval > GAP;
      if (alone) { clear(); settle = SETTLE; return false; }
      if (settle > 0) { settle -= interval; return false; }
      samples[n++] = interval;
      time += interval;
      cpuSum += cpu;
      if (gpu !== null) { gpuSum += gpu; gpuN++; }
      return time >= WINDOW && n >= 12 || n === samples.length ? judge() : false;
    },
    /** Forget the current measurement, for example while a world is loading. */
    pause() { clear(); settle = SETTLE; slow = good = 0; },
  };
}
