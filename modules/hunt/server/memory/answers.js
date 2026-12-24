// THE ANSWER OF MEMORY. Nothing of this file may be written into a file a browser can load, into a message or into the state of a room. Owner: W13.3.
//
// Five things stand in her corner. Each goes through its choices one by one; `start` is how Amalgam left it. What a browser gets is only how the thing
// stands right now. SOLUTION names for every thing the number of the choice that is right; the journeys import it while they run.
import { X0, FLOOR as F } from '../../shared/defs/memory.js';

const CHAIR = [X0 + 62.6, F, 51.1], CABINET = [X0 + 65.6, F, 50.6];
const towards = (x, z) => ({ yaw: Math.atan2(x - CHAIR[0], z - CHAIR[2]) });

/** type and at: the thing. choices: what changes on it. bother: what somebody feels who has tried three times. tag: the number Amalgam gave it, and where it hangs. */
export const THINGS = {
  clock: {
    type: 'hunt:evening-clock', at: [X0 + 64, F + 1.85, 50.03, 0], start: 0, bother: 'The clock bothers you.', tag: ['ITEM 0417', X0 + 64.3, F + 1.6, 50.1, 0],
    choices: [{ data: { time: '9:00' } }, { data: { time: '3:15' } }, { data: { time: '6:36' } }, { data: { time: '12:00' } }],
  },
  cups: {
    type: 'hunt:evening-cups', at: [X0 + 61.55, F + 1, 56.1, Math.PI / 2], start: 3, bother: 'The cups bother you.', tag: ['ITEM 0418', X0 + 62.04, F + 0.72, 56.1, Math.PI / 2],
    choices: [{ data: { n: 1 } }, { data: { n: 2 } }, { data: { n: 3 } }, { data: { n: 0 } }],
  },
  chair: {
    type: 'hunt:evening-seat', at: [...CHAIR, Math.PI], start: 0, bother: 'The chair bothers you.', tag: ['ITEM 0419', CHAIR[0] + 0.1, F + 0.52, CHAIR[2] + 0.34, 0],
    choices: [{ yaw: Math.PI }, towards(CABINET[0], CABINET[2] + 0.4), towards(X0 + 64, 60), { yaw: -Math.PI / 2 - 0.15 }],
  },
  lamp: {                                // three things, one choice: which of them burns
    type: 'hunt:evening-lamp', start: 1, bother: 'The light bothers you.', tag: ['ITEM 0420', X0 + 62.04, F + 0.72, 54, Math.PI / 2],
    each: [{ at: [X0 + 66.5, F, 53, -0.9], kind: 'standing' }, { at: [X0 + 64, F + 2.35, 55.4, 0], kind: 'ceiling' }, { at: [X0 + 61.5, F + 1, 54, Math.PI / 2], kind: 'bench' }],
    choices: [{}, {}, {}],
  },
  coin: {
    type: 'hunt:evening-coin', at: [X0 + 66.64, F + 1.12, 56.86, 0], start: 0, bother: 'The coin bothers you.', tag: ['ITEM 0421', X0 + 66.52, F + 0.86, 56.86, -Math.PI / 2],
    choices: [
      { x: X0 + 66.64, y: F + 1.12, z: 56.86, yaw: 0, data: { hang: 0 } },                         // in the cash box
      { x: X0 + 66.8, y: F + 1.52, z: 56.1, yaw: -Math.PI / 2, data: { hang: 1 } },                // on the hook
      { x: CABINET[0] + 0.02, y: F + 0.55, z: CABINET[2] + 0.36, yaw: 0, data: { hang: 2 } },      // in the slot
      { x: CABINET[0] + 0.17, y: F + 1.115, z: CABINET[2] + 0.13, yaw: 0, data: { hang: 0 } },     // on the glass
    ],
  },
};

export const SOLUTION = { clock: 2, cups: 1, chair: 2, lamp: 2, coin: 3 };

/** What does not stand as it did. */
export const wrongOnes = at => Object.keys(SOLUTION).filter(key => at[key] !== SOLUTION[key]);

/** Where the cabinet without a game stands, and where the quarter lies in the end: in the second cup. */
export const LAST = { cabinet: CABINET, quarter: [X0 + 61.55, F + 1.13, 55.96] };
