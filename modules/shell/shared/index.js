// Pages for the handbook. A body is plain text: an empty line starts a new paragraph, "- " a line of a list,
// and [[action.id]] becomes the key of that action on the device in use ([[walk]] all four, or the stick). On a touch screen the name of
// the action stands there, so a sentence must read well with "Jump" in place of a key.

import { FULL } from './tonight.js';

export default function (reg) {
  reg.kind('badges').add({ id: FULL.badge, title: 'Regular', blurb: 'Fill the punch card of the city.', icon: 'ticket-check', tone: 'bulb', shape: 1, group: 'city', order: 5, needs: 'shell' });
  // The full card on a string: nobody can buy it, sell it or give it away. Its shape is client/tonight/worn.js.
  reg.items.add({
    id: FULL.item, kind: 'wearable', slot: 'neck', title: 'Full card', blurb: 'Nine holes, and the evening shines through every one of them.', rarity: 'rare', price: 0, tradable: false, stack: 1,
    icon: 'ticket-check', color: '#f5ecdd', data: { colors: ['#f5ecdd', '#ffd27a', '#a43f5f'] },
  });

  reg.kind('help').addAll([
    {
      id: 'shell:start', title: 'Getting around', group: 'Start here',
      body: 'You walk with [[walk]]. Your view follows the mouse, the right stick, or your right thumb.\n\n'
        + 'Press [[jump]] to jump. Keep it held while you fall and you glide. A fall does no harm.\n\n'
        + 'Look at something close by. If it can be used, a sign shows what to press, usually [[interact.use]].\n\n'
        + 'Lost? Open the menu and choose Go home. It brings you back to Overglass from any world, and it is always free. In the city the button is called Back to the terrace. Once you have a world of your own, a button that leads there stands beside it.',
    },
    {
      id: 'shell:first', title: 'Your first steps', group: 'Start here',
      body: 'Follow the line at the top: it tells you what you could do next, and an orange mark hangs where it can be done. That is the guide. After a while the line shrinks to a row of lamps, and the next step brings it back. On a touch screen a tap on the lamps does too. It speaks in Overglass and in your own world; everywhere else you are left alone.\n\n'
        + '- What you do counts in any order, and only when you really do it.\n- Every step lights a bulb. When all of them are lit, there are 25 coins for you.\n'
        + '- You can send the guide away: open the menu and choose First steps. The same page shows every step and calls the guide back.\n\n'
        + 'Steps you take without the guide still count.',
    },
    {
      id: 'shell:tonight', title: 'Tonight, the punch card', group: 'Start here',
      body: 'When the first steps are over, the city hands you a card. It lies in the menu under Tonight, and north is at its top, as on a map.\n\n'
        + '- Every field is a place or a favour. Do it once and the machine punches a hole. It also counts what you did before you had the card.\n'
        + '- Press Show me, and an orange mark hangs where you can do it, one at a time. The field stays open until you have done it.\n'
        + '- Put it away, and the card never comes out by itself again. It stays in the menu, and the machine keeps punching.\n\n'
        + 'A full card is worth 100 coins, a badge, and the card itself, on a string.',
    },
    {
      id: 'shell:screen', title: 'What is on the screen', group: 'Start here',
      body: '- Top left: the world you are in and who made it. Below it the people of your party.\n- Top: the compass, and under it what to do next.\n- Top right: your coins.\n- Bottom: the thing you can use right now.\n\n'
        + '[[shell.people]] shows everybody who is here. On a keyboard or a gamepad, hold it.',
    },
    {
      id: 'shell:compass', title: 'Signs and what they mean', group: 'Start here',
      body: 'The compass shows what lies in front of you. The same shapes hang in the world, and at the edge of the screen when the way leads out of the picture.\n\n'
        + '- A diamond is where you are headed. In the streets of Overglass it hangs at the next corner until you can see the place itself.\n- A round seal is a favour you have promised.\n- A small square with a dot is something lost that somebody misses.\n- A door is a lit door into somebody\'s world.\n- A full disc is a friend, a ring is somebody of your party.\n- A cross is danger.\n- A plain square is any other place worth finding.\n\n'
        + 'A number on a shape means that several stand in the same direction. Turn until a shape is in the middle, and its name and distance appear below.\n\n'
        + 'You would rather find your own way? The compass can be switched off in the settings, under Interface. In a race or a fight it steps aside by itself.',
    },
    {
      id: 'shell:comfort', title: 'Make it comfortable', group: 'Start here',
      body: 'Open the menu and choose Settings. Changes apply at once, and every one can be taken back.\n\n'
        + '- Interface: the size of the text, stronger contrast, the compass, the hints.\n- Comfort: captions for speech and sounds, colours for eyes that mix some of them up, less movement, no flashing light.\n'
        + '- Keys: every key and every button of a gamepad can be changed.\n\n'
        + 'With a gamepad you can write too: choose a line of text, and a board of letters opens.',
    },
  ]);
}
