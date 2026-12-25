// The one next thing in the journal. A pure function: everything it needs to know is handed in, so every branch has a test. Owner: W13.1.
//
// It names exactly one thing, says honestly what this server cannot offer, and never gives an answer away: about a trial it only repeats what the trial
// itself wants to have said.
import { CITY, MARK, SLUG, TRIALS } from '../../shared/ids.js';

const COUNT = ['No pane is lit', 'One pane is lit', 'Two panes are lit', 'Three panes are lit'];
const NUMBER = ['nobody', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const ORDER = ['memory', 'craft', 'nerve'];      // the shop is next door, the race is the longest way
const NOBODY = { here: [], away: 0 }, NAMES = 3;    // so many are called by their name
const START = { name: 'Wren Tully', mark: 'folk-mechanic', does: 'mends small machines' };      // with whom one begins who knows nobody

const step = (text, go = null, trial = null, people = false) => ({ text, go, trial, people });
const list = words => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

const many = n => { const word = NUMBER[n]; return word ? word[0].toUpperCase() + word.slice(1) : String(n); };

const about = n => `about ${NUMBER[n] ?? n}`, favours = n => (n === 1 ? 'favour' : 'favours'), to = p => ({ world: CITY, mark: p.mark, label: p.name });

/** Alone: how far it still is, counted in favours, and the one that can be done tonight. */
function townsfolk({ friend, tonight }) {
  const far = friend ? friend.left && `${friend.name} would, after ${about(friend.left)} more ${favours(friend.left)}` : tonight?.left && `The townsfolk hold one, too, for a close friend. That takes ${about(tonight.left)} ${favours(tonight.left)} for the same person`;
  if (!tonight || !far) return friend ? { text: `${friend.name} would, as a close friend. A favour brings you closer.`, go: to(friend) } : { text: `The townsfolk hold one, too. ${START.name} ${START.does}. Start with a favour.`, go: to(START) };
  if (tonight.kind === 'open') return { text: `${far}. You have promised ${tonight.name} one already: ${tonight.title}.`, go: tonight.go };
  if (tonight.kind === 'none') return { text: `${far}. Nobody has a favour left today. Until tomorrow a talk or a gift counts, too.`, go: to(friend ?? START) };
  if (!friend) return { text: `${far}. ${tonight.name} has a favour for you now.`, go: tonight.go };
  return { text: friend.id === tonight.id ? `${far}. One is waiting for you now.` : `${far}, and has none left today. ${tonight.name} holds a quarter, too, and has a favour for you now.`, go: tonight.go };
}

/** Who could give the fourth quarter, as it is right now: whoever stands here by name, then the way to somebody in the city. { text, go } */
function giver({ folk, friend, tonight = null, others = NOBODY }) {
  if (friend?.close) return { text: `${friend.name} would. Go and talk.`, go: to(friend) };
  const { here, away } = others, one = here.length === 1;
  if (here.length) return { text: `${here.length > NAMES ? `${many(here.length)} people` : list(here)} ${one ? 'is' : 'are'} here and still ${one ? 'holds' : 'hold'} theirs. Ask.`, go: null };
  const far = !away ? '' : away === 1 ? 'One person in another world still holds theirs. ' : `${many(away)} people in other worlds still hold theirs. `;
  if (folk) { const { text, go } = townsfolk({ friend, tonight }); return { text: `${far}${text}`, go }; }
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
 *   friend     { id, name, mark, close, left } the townsperson who likes them best, or null. left: favours until they are close friends, null when nobody says
 *   tonight    { kind: 'ask' | 'open' | 'none', id, name, title, left, go } the favour that comes next: somebody asks, one is promised, nobody has one left today. null when nobody says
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
