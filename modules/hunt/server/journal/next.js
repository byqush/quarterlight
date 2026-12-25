// The one next thing in the journal. A pure function: everything it needs to know is handed in, so every branch has a test. Owner: W13.1.
//
// It names exactly one thing, says honestly what this server cannot offer, and never gives an answer away: about a trial it only repeats what the trial
// itself wants to have said.
import { CITY, MARK, SLUG, TRIALS } from '../../shared/ids.js';

const COUNT = ['No pane is lit', 'One pane is lit', 'Two panes are lit', 'Three panes are lit'];
const NUMBER = ['nobody', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const ORDER = ['memory', 'craft', 'nerve'];      // the shop is next door, the race is the longest way
const NOBODY = { here: [], away: 0 }, NAMES = 3;    // so many are called by their name
const CLOSE = 70, FOND = 25;                     // friendship, 0 to 100, see the service of modules/folk
const START = { name: 'Wren Tully', mark: 'folk-mechanic', does: 'mends small machines' };      // with whom one begins who knows nobody

const step = (text, go = null, trial = null, people = false) => ({ text, go, trial, people });
const list = words => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

const many = n => { const word = NUMBER[n]; return word ? word[0].toUpperCase() + word.slice(1) : String(n); };

/** Who could give the fourth quarter, as it is right now: whoever stands here by name, then the way to somebody in the city. { text, go } */
function giver({ folk, friend, others = NOBODY }) {
  if (friend && friend.points >= CLOSE) return { text: `${friend.name} would. Go and talk.`, go: { world: CITY, mark: friend.mark, label: friend.name } };
  const { here, away } = others, one = here.length === 1;
  if (here.length) return { text: `${here.length > NAMES ? `${many(here.length)} people` : list(here)} ${one ? 'is' : 'are'} here and still ${one ? 'holds' : 'hold'} theirs. Ask.`, go: null };
  const far = !away ? '' : away === 1 ? 'One person in another world still holds theirs. ' : `${many(away)} people in other worlds still hold theirs. `;
  if (friend && friend.points > 0) {
    const how = friend.points >= FOND ? 'likes you, but is not a close friend yet' : 'hardly knows you yet';
    return { text: `${far}${friend.name} ${how}. A favour brings you closer.`, go: { world: CITY, mark: friend.mark, label: friend.name } };
  }
  // Alone, and nobody in the city knows them: then it is one person and one thing to do, not a rule.
  if (folk) return { text: `${far}The townsfolk hold one, too. ${START.name} ${START.does}. Start with a favour.`, go: { world: CITY, mark: START.mark, label: START.name } };
  return { text: far.trim() || 'Nobody on this server can give you one yet: it takes a second player.', go: null };
}

/**
 * q = {
 *   state      what engine.state(userId) says
 *   trials     [{ id, title, riddle, missing, solved }] as on the page
 *   nextOf     (id) -> { text, go } or null: the words of a trial itself
 *   seenShop   has this person been in the Repair Shop before
 *   first      name of the mark where the first trace lies
 *   folk       are there townsfolk on this server
 *   friend     { id, name, points, mark } the townsperson who likes them best, or null
 *   others     who is online and could give them theirs: { here: [names], away: how many in other worlds }
 *   world      { slug, name } the world that came out of their answer, or null
 * } -> { text, go: null or { world, mark?, label: the name of the place }, trial: id, 'fourth' or null, people: true when it is worth looking who is here }
 */
export function nextStep(q) {
  const { state, trials } = q, got = new Set(state.quarters.map(x => x.id));
  if (!state.started) return step('Something is ringing on the terrace.', { world: CITY, mark: q.first, label: 'The terrace' });

  if (state.finale) {
    const mine = state.given ? '' : ' You still hold a quarter to give away. Who has none?';
    if (q.world) return step(`You answered her question, and ${q.world.name} came out of it.${mine}`, { world: q.world.slug, label: q.world.name });
    return step(`You answered her question.${mine || ' What comes now is yours.'}`);
  }

  const won = TRIALS.filter(id => got.has(id)).length;
  if (won === TRIALS.length && got.has('fourth')) return step('All four panes are lit. At the foot of the great coin is a plaque with four slots.', { world: CITY, mark: MARK.plaque, label: 'The great coin' });

  const find = id => trials.find(t => t.id === id), open = ORDER.map(find).filter(t => t && !t.solved && !t.missing);
  if (open.length) {
    const t = open[0];
    if (!won && t.id === 'memory' && !q.seenShop) return step('Below the terrace stands the lowest house of the city, one lamp on. It is Ida\'s Repair Shop.', { world: CITY, mark: MARK.front, door: SLUG.shop, label: 'The Repair Shop' }, 'memory');
    const own = q.nextOf(t.id);
    return step(own?.text || t.riddle || `${t.title} is still open.`, own?.go ?? null, t.id);
  }

  const shut = trials.filter(t => t.missing && !t.solved);
  if (!got.has('fourth')) {
    const who = giver(q), head = shut.length ? `${COUNT[won]}, and nothing more can be won on this server. The fourth is always a gift` : `${COUNT[won]}. The fourth cannot be won`;
    return step(`${head}: somebody has to give you theirs. ${who.text}`, who.go, 'fourth', !who.go && !!q.others?.here.length);
  }
  const names = list(shut.map(t => t.title)), why = [...new Set(shut.map(t => t.missing))].join(' ');
  return step(`There is nothing left to do here for now. ${names} ${shut.length === 1 ? 'is' : 'are'} still dark. ${why}`);
}
