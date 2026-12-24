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

/**
 * Decides which rung fits this computer. It goes down fast, goes up only when the next rung is known to fit, and when a rung
 * has failed it is not tried again for five minutes, then ten, then twenty: that is what keeps it from swinging back and forth.
 */
export function createGovernor(start = START_RUNG) {
  const samples = new Float32Array(400);
  let rung = Math.min(Math.max(start | 0, 0), RUNGS.length - 1);
  let n = 0, time = 0, gpuSum = 0, gpuN = 0, cpuSum = 0, settle = SETTLE, slow = 0, good = 0, clock = 0;
  let ceiling = RUNGS.length, ceilingUntil = 0, wait = 300000, raisedAt = -Infinity;
  let cpuStep = null, cpuLockUntil = 0;

  function clear() { n = 0; time = 0; gpuSum = 0; gpuN = 0; cpuSum = 0; }

  function move(to) {
    if (to > rung) raisedAt = clock;
    rung = to;
    settle = SETTLE;
    slow = good = 0;
    return true;
  }

  function goDown(mid, gpu) {
    if (clock - raisedAt < 12000) {                                      // the last step up was one too many
      ceiling = rung;
      ceilingUntil = clock + wait;
      wait = Math.min(wait * 2, 3600000);
      return move(rung - 1);
    }
    if (gpu !== null && gpu < 9) {                                       // the graphics chip is bored: only drawing less can help
      if (clock < cpuLockUntil || RUNGS[rung].level === 0) return false;
      const from = rung;
      let to = rung;
      while (to > 0 && RUNGS[to].level === RUNGS[from].level) to--;
      cpuStep = { from, mid };
      return move(to);
    }
    const goal = RUNGS[rung].cost * GPU_GOAL / Math.max(gpu ?? mid * 0.5, GPU_GOAL + 0.01);
    let to = rung - 1;
    while (to > 0 && RUNGS[to].cost > goal) to--;
    return move(to);
  }

  function judge() {
    const list = samples.subarray(0, n).sort(), mid = list[n >> 1], high = list[Math.min(n - 1, Math.floor(n * 0.8))];
    const gpu = gpuN ? gpuSum / gpuN : null, cpu = cpuSum / n;
    clear();
    if (cpuStep) {                                                       // did drawing less help? If not, take it back and leave it
      const { from, mid: before } = cpuStep;
      cpuStep = null;
      if (mid > before * 0.9) { cpuLockUntil = clock + 600000; move(from); raisedAt = -Infinity; return true; }
    }
    if (high > 21) {
      good = 0;
      slow++;
      return rung > 0 && (slow >= 2 || mid > 30 || (gpu ?? 0) > 24) ? goDown(mid, gpu) : false;
    }
    slow = 0;
    const next = rung + 1;
    if (next >= RUNGS.length || (next >= ceiling && clock < ceilingUntil)) { good = 0; return false; }
    // An idle graphics chip saves power by running slowly, so its times can look far too long. A doubtful step up is still tried, only later.
    const need = gpu === null ? 8 : gpu * RUNGS[next].cost / RUNGS[rung].cost < GPU_ROOM ? 4 : 12;
    good = high < 18.5 && cpu < 8 ? good + 1 : 0;
    return good >= need ? move(next) : false;
  }

  return {
    get rung() { return rung; },
    get level() { return RUNGS[rung].level; },
    get scale() { return RUNGS[rung].scale; },
    /** One frame: time since the last one, time of the graphics chip (null when unknown) and time in JavaScript, in ms. True when the rung changed. */
    feed(interval, gpu, cpu) {
      clock += interval;
      if (interval > 250) { clear(); settle = SETTLE; return false; }     // the tab was hidden or the computer slept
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
