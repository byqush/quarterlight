// Pages for the handbook. Plain sentences, a blank line starts a new paragraph, [[action.id]] becomes the key of that action.

export const HELP = [
  {
    id: 'net:line', title: 'When the connection is lost', group: 'Playing',
    body: 'Your place is kept for half a minute. You need not do anything: the page finds its way back by itself, and you go on where you stood.\n\n'
      + 'Others see you standing still meanwhile, with CONTINUE? and a countdown above your head, as on any good machine. Continuing is always free here. What you built in the last seconds is kept and sent again, however long it takes. What somebody else has built there meanwhile stays, and if a block of yours does not make it, you are told.\n\n'
      + '[[ui.perf]] shows how good your connection is.',
  },
  {
    id: 'net:copies', title: 'Rooms of a world', group: 'Playing',
    body: 'When a world is full, a second room of it opens, then a third. It is the same world with the same blocks in each, but people only meet inside one room.\n\n'
      + 'The panel Rooms of this world, [[panel.net.copies]], shows how many people are in each, and where your friends are. One press takes you over.',
  },
  {
    id: 'net:watch', title: 'Watching somebody', group: 'People',
    body: 'Walk up to somebody, press [[interact.use]] and choose Watch. You see what happens around them until you stop with [[net.watch.end]]. The mouse looks around them, [[net.watch.next]] goes to the next person, [[net.watch.back]] to the one before.\n\n'
      + 'Whoever is watched can see how many are watching. If you would rather not be watched, switch it off in the settings under Privacy.',
  },
];
