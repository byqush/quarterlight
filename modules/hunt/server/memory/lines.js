// What is heard and read in the Repair Shop. On the server, because a browser gets a line only when somebody stands where it is spoken. Owner: W13.3.
// Nothing here says a word about the things that count, nor that they do.

export const TAPES = {
  launderette: 'I was nine. It needed one contact and I had half a bar of chocolate, so it got the paper.',
  pier: 'A man I had never seen paid for my next game and walked on. I was so surprised that I lost.',
  van: 'It says no calls before noon on the side. The nice ones ring at seven and say sorry first.',
  hall: 'They bolted twelve meters on in one afternoon. I told them this one was not worth the screws.',
};

/** Said once in the whole Hunt, when the room is hers again. */
export const HOME = 'Back in a minute. If the kettle is off by then, you were here. Thank you.';
export const WRONG = 'Somebody has been tidying. This is not how she left it.';

const COUNT = ['none', 'one', 'two', 'three', 'all four'];
const list = words => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** Why the shutter stays down. missing: names of the memories nobody has seen yet. */
export const notYet = missing => `You do not know her yet. You have been in ${COUNT[4 - missing.length]} of her four rooms. Still waiting: ${list(missing)}.`;
export const stillMissing = missing => (missing.length === 4 ? 'None of her four rooms knows you yet.' : `Not seen yet: ${list(missing)}.`);
