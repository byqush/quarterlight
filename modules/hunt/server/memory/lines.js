// What is heard and read in the Repair Shop. On the server, because a browser gets a line only when somebody stands where it is spoken. Owner: W13.3.
// Nothing here says a word about the things that count, nor that they do.

export const TAPES = {
  launderette: 'I was nine. It needed one contact and I had half a bar of chocolate, so it got the paper.',
  pier: 'A man I had never seen paid for my next game and walked on. I was so surprised that I lost.',
  van: 'On the side of the van it says no calls before noon. The nice ones ring at seven and say sorry first.',
  hall: 'They bolted twelve meters on in one afternoon. I told them this one was not worth the screws.',
};

/** Said once in the whole Hunt, when the room is hers again. */
export const HOME = 'Back in a minute. If the kettle is off by then, you were here. Thank you.';
/** The switch was pulled and it is not right: how many of the five are, never which. */
export const wrong = right => (right ? `${['', 'One', 'Two', 'Three', 'Four'][right]} of the five ${right === 1 ? 'is' : 'are'} how I left ${right === 1 ? 'it' : 'them'}.` : 'Somebody has been tidying. None of the five is how I left it.');
/** For whoever turns the kettle off. Nothing depends on it. */
export const KETTLE = 'So you were here.';

const COUNT = ['', 'one', 'two', 'three'];
const list = words => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** Why the shutter stays down. missing: names of the memories nobody has seen yet. All four names at once are too long for a phone, and stand over the doorways anyway. */
export const notYet = missing => (missing.length === 4 ? 'You do not know her yet. The four doorways near the bench lead into her memories.'
  : `You do not know her yet. You have been in ${COUNT[4 - missing.length]} of her four memories. Still waiting: ${list(missing)}.`);
export const stillMissing = missing => (missing.length === 4 ? 'You have not been in any of them yet.' : `Still waiting: ${list(missing)}.`);
