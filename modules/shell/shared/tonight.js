// "Tonight", the punch card: its nine fields as data, and the few rules both sides share about them.
//
// The card lies like the city does, north at the top: the Mile is in the north, the Float in the west, the great coin is the ring in the middle, the
// own door stands under it in the east, the Tuppenny and the Breakers lie in the south. The two corners that are left belong to other people,
// the one below the own door to the player's own world.
//
//   needs   modules that must run, otherwise the field is not printed         icon    the sign on the card
//   title   two or three words        line   what one does there, and why        done   one dry word under the hole
//   go      the sentence while the mark leads there, {who} is somebody's name    label  the name on that mark
//   marks   marks of Overglass, the nearest one counts; "in" is a second one behind the first, for places inside a house
//   badge   a pin of accounts that proves the same: whoever earned it before this card was printed gets the hole as well
//   home    it is done in a world of the player's own
//   inside  the hall behind the door: the slug of its world, the prop that begins it there (nearest one that fits `data`), its label, what is said there
//
// The field in the middle says nothing here either. What it waits for stands in server/tonight.js, and nobody is told.

export const RING = 'ring';

export const FIELDS = [
  {
    id: 'heart', icon: 'heart', title: 'A heart', needs: ['worlds'], label: 'Somebody\'s world',
    line: 'Visit a world somebody built. If you like it, leave a heart.', done: 'One more heart for them.',
    go: 'Somebody built what is behind this door. If you like it, leave a heart.',
  },
  {
    id: 'mile', icon: 'milestone', title: 'The Unwinding Mile', needs: ['race'], label: 'To the Mile', marks: ['race-display', 'race-door'], badge: 'accounts:mile',
    line: 'The road rolls out in front of you. Drive to its end.', done: 'All the way down.',
    go: 'This cart takes you to the Mile. Take a seat.',
    inside: { world: 'chutes', prop: 'race:board', data: { track: 'mile' }, label: 'The Mile', say: 'This sign starts the Mile. Drive to its end.' },
  },
  {
    id: 'favour', icon: 'hand-heart', title: 'A favour', needs: ['folk'], label: 'Ask here', badge: 'accounts:favour-1',
    line: 'Somebody out there needs a hand, and pays for it.', done: 'They will remember you.',
    go: 'Ask {who}. Somebody always needs a hand.',
  },
  {
    id: 'float', icon: 'disc-3', title: 'The Float', needs: ['club'], label: 'The Float', marks: ['club-door'], badge: 'accounts:drop',
    line: 'Every two minutes gravity lets go. Be on the floor.', done: 'And down again, slowly.',
    go: 'The dance floor lies behind this door. Wait for the drop.',
    inside: { world: 'float', say: 'Stay on the floor. Every two minutes gravity lets go.', short: 'Wait for the drop' },
  },
  { id: RING, needs: ['hunt'], badge: 'accounts:clue' },
  {
    id: 'own', icon: 'door-open', title: 'Your own door', needs: ['hub', 'worlds'], label: 'Your door', marks: ['own-door'],
    line: 'It stands under the coin, with the name of your world.', done: 'The name was spelled right.',
    go: 'The door under the coin carries the name of your world.',
  },
  {
    id: 'arcade', icon: 'joystick', title: 'The Tuppenny', needs: ['arcade'], label: 'The Tuppenny', marks: ['arcade-front', 'arcade-door'], badge: 'accounts:cabinet-1',
    line: 'Eight games, and Ida has a score in each. Finish one.', done: 'Game over. That counts.',
    go: 'Any cabinet out here will do. Finish one game.',
    inside: { world: 'tuppenny', prop: 'arcade:cabinet', label: 'A cabinet', say: 'Any cabinet in here will do. Finish one game.' },
  },
  {
    id: 'breakers', icon: 'swords', title: 'The Breakers', needs: ['arena'], label: 'The Breakers', marks: ['arena-door'], badge: 'accounts:wave',
    line: 'Machines with bad manners. Get through one wave.', done: 'Still standing.',
    go: 'Through this door, then pull the red lever.',
    inside: { world: 'breakers', prop: 'arena:lever', label: 'The red lever', say: 'Pull the red lever, and get through one wave.' },
  },
  {
    id: 'kit', icon: 'dices', title: 'Your own game', needs: ['logic', 'worlds'], label: '', home: true, badge: 'accounts:kit',
    line: 'Put a ready game into your world, for whoever visits.', done: 'House rules now.',
    go: 'Choose a ready game under Machines and games, and put it down here.',
  },
];

export const fieldOf = id => FIELDS.find(f => f.id === id) ?? null;

/** A card with fewer fields than this is not worth the paper. */
export const LEAST = 3;
/** The fields this platform can print: runs(name) says whether a module is there. */
export function printed(runs) {
  const list = FIELDS.filter(f => f.needs.every(runs)).map(f => f.id);
  return list.length < LEAST ? [] : list;
}
export const isFull = (fields, done) => fields.length > 0 && fields.every(id => done.includes(id));

/** For the full card. */
export const FULL = { coins: 100, badge: 'shell:regular', item: 'shell:punch-card' };

/** What the card says when it comes out for the first time. */
export const FIRST_WORDS = 'The city has nine things for you, in any order. There is no hurry.';
export const firstWords = n => (n === FIELDS.length ? FIRST_WORDS : 'The city has a few things for you, in any order. There is no hurry.');

const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four'];
/** The back of the card: "Two of four quarters". */
export const quartersLine = n => `${NUMBERS[Math.max(0, Math.min(4, Math.trunc(n) || 0))]} of four quarters`;

// ── the way there ─────────────────────────────────────────────────────────
/** Metres as somebody on the street would say it. */
export const steps = d => (d < 28 ? 'A few steps on' : d < 62 ? 'One street on' : d < 105 ? 'Two streets on' : d < 150 ? 'Three streets on' : 'Across the city');

/**
 * One line that names the nearest open field, or '' when there is none that may be named.
 * open: ids of open fields. far(id): metres to it from here, 0 in the very hall where it is done, null when it is not in this world. home: the player stands in a world of their own.
 */
export function nextLine(open, far, home = false) {
  const named = open.filter(id => id !== RING).map(fieldOf);
  if (home && open.includes('kit')) return `Right here: ${fieldOf('kit').title}.`;
  let best = null, least = Infinity;
  for (const f of named) { const d = far(f.id); if (d !== null && d < least) { least = d; best = f; } }
  if (best) return `${least === 0 ? 'Right here' : steps(least)}: ${best.title}.`;
  const next = named.find(f => !f.home) ?? named[0];
  return !next ? '' : next.home ? `In your own world: ${next.title}.` : `Back in Overglass: ${next.title}.`;
}

/** The people of the city by the ids of modules/folk, for the sign over whoever is asked for a favour. Guests bring their name along. */
export const NAMES = {
  odile: 'Odile Wick', juno: 'Juno Fennimore', osric: 'Osric Plumb', lull: 'Captain Lull', ansel: 'Ansel Verge', imani: 'Imani Vesper', pell: 'Old Pell',
  coco: 'Coco Bastide', tam: 'Big Tam', dot: 'Dot Marlowe', fitch: 'Fitch', teodor: 'Teodor Rosin', gus: 'Gus Ampersand', wren: 'Wren Tully',
};
