// The pages of the handbook. Owner: W16.4. Keys are written [[action]], never by name.
import { PAY, PRIZES } from './prizes.js';

const prices = PRIZES.map(p => p.data.tickets);

export const HELP = [
  {
    id: 'arcade:start', title: 'The Tuppenny', group: 'Playing',
    body: 'Eight games of our own in Ida\'s hall. Three machines stand on the pavement in front of it, the others inside. Go up to one and press [[interact.use]]. The rules stand on the glass for as long as you like, and the game begins when you press.\n\n'
      + 'Is somebody playing already? Press the same key and your coin lies on the glass: you have the next game. At the wide machines you step in and play together.\n\n'
      + 'A run always costs nothing. In the games for one the three lamps are your tries: when the last is out, the run is over. The house counts every score itself while you play.',
  },
  {
    id: 'arcade:tables', title: 'Tables and three letters', group: 'Playing',
    body: 'Every game has two tables. One is of all time and keeps the best run of every player. The other is of today and is empty again at midnight.\n\n'
      + 'Ida has a line on each table of all time. She has had years to practise, but her first evenings were no better than anybody\'s: after a run you read which of those you pass next. Whoever stands above her and everybody else holds the top line, and the whole room hears about it.\n\n'
      + 'Read them on the lit boards in the hall: go up to one and press [[interact.use]]. There you also turn the wheels for your three letters, which stand beside all your scores. When you look away from the page the run waits for you: 20 seconds at a time, two minutes in all. After that it ends, and what you had counts. Matches against a friend pay tickets, but stand on no table.',
  },
  {
    id: 'arcade:tickets', title: 'Tickets and prizes', group: 'Playing',
    body: `Every run that brings points pays tickets: one to five at first, more the closer you come to Ida's line, a little extra for your own best and ${PAY.record} for a new top line. A match against a friend pays both of you, the winner more. You can earn up to ${PAY.day} tickets a day.\n\n`
      + `The prize counter in the hall takes nothing but tickets. Its ${PRIZES.length} prizes cost from ${Math.min(...prices)} to ${Math.max(...prices).toLocaleString('en-GB')}. What can be worn goes on in the wardrobe, the rest looks good in a show case. Clothes from the counter cannot be traded: whoever wears them has won them.`,
  },
  {
    id: 'arcade:two', title: 'Two at one machine', group: 'Playing',
    body: 'The wide machines have two places. When you go up to one, your party and whoever stands near are asked to join you. While somebody plays alone there, go up and press [[interact.use]]: the run starts afresh with both of you.\n\n'
      + 'LAMPLIGHTERS is one against the other. Lamps burn for whoever passed them last, and whoever holds more when the bell rings has the round. NIGHT WATCH is played together: one of you walks in the dark, the other carries the light, and both of you own the score.\n\n'
      + 'At every other machine a friend can watch over your shoulder, and lay down a coin for the next game.',
  },
  {
    id: 'arcade:broken', title: 'Out of order', group: 'Playing',
    body: 'One machine in the hall carries a sheet of paper instead of a picture. Look inside: three things are missing, and each has left a label that says roughly where it went. They are all under the same roof.\n\n'
      + 'What friends carry counts together, as long as you stand at the machine together. Afterwards it runs, and it drives a line that is on no map.',
  },
  {
    id: 'arcade:wires', title: 'WRONG NUMBER', group: 'Playing',
    body: 'You sit at the switchboard. Somebody in a box says a name, once, and then the name is gone. Move the plug to that name and plug it in.\n\n'
      + 'The longer you can keep several people waiting in your head, the more each right line is worth: the number at the top right counts them. Whoever waits too long begins to flicker and then hangs up, and that costs a lamp, as a wrong line does. Three lamps, then the shift is over.\n\n'
      + 'Some of the names sound alike. That is not a mistake.',
  },
];
