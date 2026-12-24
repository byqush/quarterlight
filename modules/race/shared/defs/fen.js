// What Fen says, to whom, and how long it stands there. Owner: W14.2.
//
// Why she is on the Mile: Amalgam puts a meter on every road that nobody has used for one night. So she drives the service chute every night, and it belongs to nobody. There was a
// second chute, until one Tuesday. She does not make much of it. She never says what anybody should do, and never that it was right to stop for her.
// It is read at thirty metres per second: a dozen words at a time, and none that somebody who still learns English would have to look up.

/** C > S {} > { times }: how often I have driven behind her down the chute. She says something else to whoever comes back. */
export const FEN_KNOWS = 'race.fen';

/** stop, push: beside the road. go: when the cart runs. chute: one after the other on the way down. bye: at its end, and there: to somebody who took the long way round. */
const FIRST = {
  wait: 'Thirteen has stopped again. It does that.',
  stop: 'Hey! Could you stop a moment?',
  push: 'It only wants a push.',
  go: 'Ha! It runs. Stay behind me. We go left.',
  chute: ['I drive this chute every night.', 'One night without a cart, and Amalgam puts a meter on it.', 'I used to drive two chutes. One Tuesday I only drove one.'],
  bye: '“Unused”, said their form. The yard is straight down.',
  there: 'There you are. The yard is straight down.',
};
const AGAIN = {
  ...FIRST,
  stop: 'You again! Could you stop a moment?',
  push: 'Same cart, same push.',
  go: 'It runs. You know the way.',
  chute: ['Amalgam sends a man to look for wheel marks. I leave him some.', 'So his form says “used”, and the chute belongs to nobody.', 'It is a lot of driving. That Tuesday I was tired.'],
  bye: 'The yard is straight down. Good night.',
};
/** From the third time on she says one thing on the way, and the next time another. */
const LATER = [
  'The man from Amalgam has a number. I told him mine. Thirteen.',
  'Thirteen once ran three nights without a push. I did not trust it.',
  'I could take a night off. The form would like that.',
  'I count the nights on the wall. It is a mile long.',
].map(line => ({ ...AGAIN, chute: [line] }));

/** What she says to somebody who has driven behind her so many times before. */
export const linesFor = times => (times < 1 ? FIRST : times < 2 ? AGAIN : LATER[(times - 2) % LATER.length]);

/** ms a line has to stand there: three words a second, and a moment to notice it. */
export const readMs = line => 700 + 300 * line.split(' ').length;
