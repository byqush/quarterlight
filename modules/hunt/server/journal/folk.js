// The townsfolk hold a quarter, too. Whoever plays alone can be given the fourth one by a friend who has really become one. Owner: W13.1.
//
// The people belong to modules/folk; their ids are saved there and never change. voice repeats their rule, so that nobody writes a line in the wrong mouth.
import { CITY } from '../../shared/ids.js';

export const CLOSE = 70;                         // friendship from which somebody gives theirs away

export const GIVERS = [
  { id: 'odile', name: 'Odile Wick', mark: 'lamplighter', voice: 'a weather report for light, statements only',
    line: 'One lamp more. Clear night.', says: 'A quarter is leaving my pocket. Light is expected in your fourth pane within the minute. No wind.' },
  { id: 'juno', name: 'Juno Fennimore', mark: 'flower-seller', voice: 'questions, and a flower for everything',
    line: 'Is this a snowdrop, or is it you?', says: 'Do you know what I kept this for? Neither did I, until just now. Would you call that a forget-me-not?' },
  { id: 'osric', name: 'Osric Plumb', mark: 'map-seller', voice: 'precise about places never seen, admitted in the last word',
    line: 'For the one who goes and looks.', says: 'This belongs to somebody who walks through doors. It is worth more on the other side of them. I am told.' },
  { id: 'lull', name: 'Captain Lull', mark: 'ferryman', voice: 'slow, nautical, long pauses',
    line: 'Fare paid. Both ways.', says: 'Every ferryman keeps one coin he will not spend. This was it. Take it slowly. It is deep, where that comes from.' },
  { id: 'ansel', name: 'Ansel Verge', mark: 'clockmaker', voice: 'a number in every line',
    line: 'One quarter. Exactly on time.', says: 'It took me four seconds to decide and eleven to find the pocket. Yours. That is two hands, one quarter, no change.' },
  { id: 'imani', name: 'Imani Vesper', mark: 'night-nurse', voice: 'calm orders wrapped in care',
    line: 'Sit down. You did well.', says: 'Open your hand. Good. Close it. You will sit down for one minute now, and then you will go to the coin.' },
  { id: 'pell', name: 'Old Pell', mark: 'pigeon-keeper', voice: 'pigeons are staff with ranks and holidays',
    line: 'Delivered by hand. All pigeons on leave.', says: 'Number four should have brought you this. She is moulting, with full pay. So I carry it myself.' },
  { id: 'coco', name: 'Coco Bastide', mark: 'tailor', voice: 'judges in one breath, forgives in the next',
    line: 'Never went with my coat. Suits you.', says: 'It never matched a single thing I own. On you it holds the whole outfit together. Do not thank me. Stand up straight.' },
  { id: 'tam', name: 'Big Tam', mark: 'noodle-cook', voice: 'loud, generous, orders to a kitchen',
    line: 'ONE QUARTER, BIG, FOR THE THIN ONE!', says: 'One quarter! On the house! No, keep your coins, sit, take it! And eat something with it!' },
  { id: 'dot', name: 'Dot Marlowe', mark: 'old-champion', voice: 'trash talk of a grandmother',
    line: 'Play it better than I did, cute hands.', says: 'I was keeping it for whoever beats me. You have not. Take it anyway, before I get sentimental.' },
  { id: 'fitch', name: 'Fitch', mark: 'newspaper-boy', voice: 'headlines, then an honest correction',
    line: 'EXTRA! Quarter given! By me! Gladly!', says: 'EXTRA! Paper seller gives away fortune! Correction: one quarter. It was the only one, though.' },
  { id: 'teodor', name: 'Teodor Rosin', mark: 'violin-maker', voice: 'hears instead of seeing, softly',
    line: 'It rings a little higher in your hand.', says: 'Listen, when I let it go. There. In my pocket it was a hum, and in your hand it is a note.' },
  { id: 'gus', name: 'Gus Ampersand', mark: 'signwriter', voice: 'counts letters, no exclamation marks',
    line: 'Yours.', says: 'I thought about the wording for a long time. Five letters. It does not need more.' },
  { id: 'wren', name: 'Wren Tully', mark: 'mechanic', voice: 'half sentences, the other half is a tool',
    line: 'Fits. Do not force it.', says: 'Hold this. No. Flat hand. That. It never did anything in my box. In yours, maybe. Good hands.' },
];

export function createFriends(hunt) {
  const { k, engine } = hunt;

  /** The townsperson who likes this player best, as nextStep wants it, or null when there are none on this server, or nobody knows them. */
  function best(userId) {
    const folk = k.tryUse('folk');
    if (!folk?.friendship) return null;
    let top = null, most = 0;
    for (const g of GIVERS) {
      const points = Number(folk.friendship(userId, g.id)) || 0;
      if (points > most) { most = points; top = g; }
    }
    return top && { id: top.id, name: top.name, mark: markOf(top), close: most >= CLOSE, left: folk.left?.(userId, top.id) ?? null };
  }
  const markOf = g => `folk-${g.mark}`;

  /** Where a promised favour is done: the mark, the thing or the person it needs, or the player's own world. */
  function goalOf({ where, title }, asker) {
    const person = GIVERS.find(g => g.id === where?.person) ?? asker, home = where?.home && k.worlds.get(where.home.id);
    if (home) return { world: home.slug, label: home.name };
    if (where?.mark || where?.prop) return { world: CITY, mark: where.mark, prop: where.prop, label: title };
    return { world: CITY, mark: markOf(person), label: person.name };
  }
  /** The one favour that comes next for this player, as the people of the city see it themselves. See nextStep. */
  function tonight(userId) {
    const folk = k.tryUse('folk'), next = folk?.next?.(userId), g = GIVERS.find(one => one.id === next?.who);
    if (!g) return null;
    const kind = next.kind === 'talk' ? 'none' : next.kind;
    return { kind, id: g.id, name: g.name, title: next.title ?? '', left: folk.left?.(userId, g.id) ?? null, go: kind === 'open' ? goalOf(next, g) : { world: CITY, mark: markOf(g), label: g.name } };
  }

  const may = (userId, g) => engine.started(userId) && !engine.has(userId, 'fourth') && (Number(k.tryUse('folk')?.friendship?.(userId, g.id)) || 0) >= CLOSE;

  function start() {
    const folk = k.tryUse('folk');
    if (!folk?.topic) return;
    for (const g of GIVERS) {
      folk.topic({
        id: `hunt.quarter.${g.id}`, who: g.id, label: 'You are holding something.',
        when: userId => may(userId, g),
        run({ userId }) {
          // Between the question and the answer somebody else may have been faster.
          if (!may(userId, g) || !engine.giftFromFolk(userId, { id: g.id, name: g.name }, g.line)) return { text: 'You have one already. Then I keep mine a little longer.', mood: 'plain' };
          return { text: g.says, mood: 'glad' };
        },
      });
    }
  }

  return { best, tonight, start, here: () => !!k.tryUse('folk')?.friendship };
}
