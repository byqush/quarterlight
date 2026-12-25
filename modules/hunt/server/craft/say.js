// What the strip of tape says where a coin was lost: what is wrong there, measured at the rails it should have met. It is said after a run and never before:
// before that nobody but the server knows it. Owner: W13.4. Not served to browsers.
import { DIRS, GAPS, WAY, gapOver, wayAt } from './plan.js';
import { FALL } from './roll.js';

const NUMBER = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
/** Where the rails begin again behind each gap, in the order of the way. */
export const BEYOND = WAY.filter(c => c.s && !WAY.some(v => v.s === c.s - 1)).map((c, i) => ({ ...c, n: GAPS[i].n }));

/** half: half blocks. Most people build with whole ones, so a half is named only where there is one. */
function howMuch(half, word) {
  const whole = NUMBER[half >> 1];
  if (half === 1) return `Half a block ${word}.`;
  if (whole === undefined) return `Far ${word}.`;
  return `${whole}${half % 2 ? ' and a half' : ''} ${word}.`;
}

/**
 * res: what roll() found. built(key): is this block one that was built here? -> the sentence, '' when the coin is home.
 * A coin that met the end of the rails like a wall was too low there, wherever it was lost after it had turned away.
 */
export function sentence(res, built = () => false) {
  if (res.end === 'home') return '';
  const { steps, at } = res, here = gapOver(steps.at(-1).x, steps.at(-1).z) ?? gapOver(at[0], at[2]), goal = BEYOND.find(b => b.n === here?.n);
  /** Columns beside the lane on which the rails go on. */
  const aside = (x, z) => Math.abs(DIRS[goal.dir][0] ? z - goal.z : x - goal.x);
  if (goal) {
    const [dx, dz] = DIRS[goal.dir];
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i], next = steps[i + 1], x = s.x + dx, z = s.z + dz;
      if (s.dir !== goal.dir || (dx ? x !== goal.x : z !== goal.z) || (next && next.x === x && next.z === z)) continue;
      const low = goal.y * 2 - s.h, off = aside(x, z);
      if (!off && low > 0) return howMuch(low, 'too low');
      if (off === 1) return 'Too far to the side.';                 // it ran against one of the two posts
    }
  }
  // It never got over what stands straight before it: at the edge of the frame, or on its way to the rails behind the gap, where nobody needs a wall.
  const end = steps.at(-1), [ex, ez] = DIRS[end.dir], blocked = at[0] !== end.x + ex || at[2] !== end.z + ez;
  if (blocked && ((wayAt(end.x, end.z) && gapOver(end.x + ex, end.z + ez)) || (goal && gapOver(end.x, end.z) && end.dir === goal.dir && !aside(end.x, end.z)))) return 'One too high.';
  const rails = wayAt(at[0], at[2]);
  if (res.why === 'nothing') {
    // Rails right below it: so much lower, and it would have survived the fall.
    if (rails) return howMuch(Math.max(1, steps.at(-1).h - rails.y * 2 - FALL), 'too high');
    if (gapOver(at[0], at[2])) return res.under && built(res.under) ? 'Too deep here. It survives a fall of three blocks.' : 'Nothing under it here.';
  }
  // Out of the frame and not onto the rails: nobody can build a floor there, whatever lies below.
  if (res.why === 'off' || res.why === 'nothing') return goal && aside(at[0], at[2]) ? 'Too far to the side.' : 'It misses the rails here.';
  return { shut: 'It cannot turn here.', round: 'It goes round and round here.' }[res.why];
}
