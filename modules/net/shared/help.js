// Pages for the handbook. Plain sentences, a blank line starts a new paragraph, [[action.id]] becomes the key of that action.

export const HELP = [
  {
    id: 'net:line', title: 'When the line drops', group: 'Playing',
    body: 'Your place is kept for half a minute. You need not do anything: the page finds its way back by itself, and you go on where you stood.\n\n'
      + 'Others see you standing still meanwhile, with CONTINUE? and a countdown above your head, as on any good machine. Continuing is always free here. What you built in the last seconds is sent again.\n\n'
      + '[[ui.perf]] shows how your line is doing.',
  },
  {
    id: 'net:copies', title: 'Copies of a world', group: 'Playing',
    body: 'When a world is full, a second copy of it opens, then a third. They share the same blocks, but people only meet inside one copy.\n\n'
      + 'The panel Copies of this world, [[panel.net.copies]], shows how many people are in each, and where your friends are. One press takes you over.',
  },
  {
    id: 'net:watch', title: 'Watching somebody', group: 'People',
    body: 'Walk up to somebody, press [[interact.use]] and choose Watch. You see what happens around them until you press Escape. The mouse looks around them, the arrow keys go to the next person.\n\n'
      + 'Whoever is watched can see how many are watching. If you would rather not be watched, switch it off in the settings under Privacy.',
  },
];
