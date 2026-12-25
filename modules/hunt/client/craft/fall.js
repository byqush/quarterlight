// Notices who has just come down at the bottom of a cut or of the harbour, whether they fell or glided. Owner: W13.4.
const DEEP = 6.5;                      // metres: less than into the cuts and the harbour, more than from her books
const FALLING = ['walk', 'air', 'glide'];      // for a frame or two somebody still walks who has nothing under their feet any more

export function createFall() {
  let stood = NaN;                     // the ground somebody stood on last. Whoever flies, climbs or swings knows how to get about: then it counts anew
  return {
    /** Every frame. True once, in the frame in which they stand down there. */
    landed({ mode, grounded, y }) {
      if (mode !== 'walk' || !grounded) { if (!FALLING.includes(mode)) stood = NaN; return false; }
      const deep = stood - y > DEEP;
      stood = y;
      return deep;
    },
    reset() { stood = NaN; },
  };
}
