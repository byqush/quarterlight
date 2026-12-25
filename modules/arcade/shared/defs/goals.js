// What to aim for next. Owner: W16.4.
//
// steps  Ida's own early scores, lowest first: [points, when, her label]. The first is what somebody reaches on the third try. They are only ever the next goal in a
//        result and under the tables, never a line on a table: there she stands once, with her best (ida in shared/games).
// zero   what to do differently, for whoever got nothing at all. No key is named in it.
const FIRST = 'on her first evening', THIRD = 'on her third evening', WEEK = 'after her first week';

export const GOALS = {
  tram: {
    zero: 'Let go about half way to the lamp. A tram takes that long to stop.',
    steps: [[150, FIRST, 'LAMP. I WAS PAST IT.'], [1200, THIRD, 'WET RAILS. LONGER THAN THEY LOOK.'], [3000, WEEK, 'BRAKE. WE GET ALONG NOW.']],
  },
  rings: {
    zero: 'The spark runs by itself. Hop just before it comes to the gap.',
    steps: [[500, FIRST, 'GAP. FOUND IT AT ONCE.'], [2000, THIRD, 'RINGS. ONE AT A TIME.'], [8000, WEEK, 'DIZZY. STAYED ANYWAY.']],
  },
  coin: {
    zero: 'Throw while they are still far away, and call the coin back before they reach you.',
    steps: [[500, FIRST, 'COIN. IT DOES COME BACK.'], [2000, THIRD, 'WALL. USEFUL, IF ASKED NICELY.'], [5500, WEEK, 'POCKET. STILL ONE COIN IN IT.']],
  },
  saucers: {
    zero: 'Take three or four to a counter at the side and put them down. In your hands they are worth nothing.',
    steps: [[150, FIRST, 'PIECES. ALL OF THEM MINE.'], [600, THIRD, 'FOUR. MY ARMS SAY FOUR.'], [2000, WEEK, 'COUNTER. CLOSER THAN IT WAS.']],
  },
  lamps: {
    zero: 'Keep walking. Every lamp you pass burns for you, also one that burned for the other.',
    steps: [[600, FIRST, 'LAMP. SOMEBODY ELSE HAD IT.'], [1500, THIRD, 'CORNER. SHORTER THAN THE STREET.'], [2600, WEEK, 'GOOD SHOES. THEY HELPED.']],
  },
  flaps: {
    zero: 'Look where the way ends before you drop. The coin belongs in the box of its own colour.',
    steps: [[800, FIRST, 'WRONG BOX. A GOOD ONE, THOUGH.'], [2500, THIRD, 'FLAP. REMEMBERS THE LAST COIN.'], [6000, WEEK, 'TWO COINS AHEAD. THREE ON TUESDAYS.']],
  },
  watch: {
    zero: 'Go for the three fuses first. Each one counts, even if you never see the door.',
    steps: [[200, FIRST, 'OIL. LESS THAN I THOUGHT.'], [900, THIRD, 'FUSE. BEHIND THE LAST CRATE. ALWAYS.'], [3000, WEEK, 'SHEET. IT WAS ONLY A CHAIR.']],
  },
  wires: {
    zero: 'Read the name while they say it. When that line rings, the plug goes to that name.',
    steps: [[200, FIRST, 'WRONG NUMBER. THEY WERE VERY KIND.'], [1500, THIRD, 'THREE NAMES. ONE HEAD.'], [6500, WEEK, 'FOUR WAITING. NOBODY HUNG UP.']],
  },
};

/** Ida's next early score above so many points, in the shape of a line of a table and with `when` and `label`, or null. */
export function stepAbove(game, score) {
  const step = GOALS[game]?.steps.find(([points]) => points > score);
  return step ? { userId: null, name: 'Ida', initials: 'IDA', score: step[0], ida: true, when: step[1], label: step[2] } : null;
}
/** Who is passed next, as words after "and you pass": 'Ida on her first evening: GAP. FOUND IT AT ONCE.' or a name. */
export const passes = (next, name = next.initials) => (next.when ? `Ida ${next.when}: ${next.label}` : `${next.ida ? 'Ida' : name}.`);
