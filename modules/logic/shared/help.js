// Pages for the handbook. Plain text: an empty line starts a paragraph, '- ' a list line, [[action.id]] becomes a key cap.

export const HELP = [
  {
    id: 'logic:play', title: 'Play a game', group: 'Playing',
    body: 'Where a cabinet glows, there is a game. Stand in front of it and press [[interact.use]] to join. A run needs no joining: walk under the start line and your clock is ticking.\n\n'
      + '- Friends beside you and your party are asked to come along. One key, and they play too.\n- A game for two waits until somebody joins. No one there? [[logic.game.again]] starts it with you alone.\n- [[logic.game.again]] also says you are ready. In a run it puts you back at the start.\n- [[logic.game.leave]] leaves the game. Nobody minds.\n'
      + '- If you fall, you stand at your last checkpoint again and the clock goes on.\n- The best results hang at the cabinet, for as long as the world stands.\n\n'
      + 'With two teams the cabinet sorts you in. Step on a team pad before the start to change sides.',
  },
  {
    id: 'logic:games', title: 'Make a game', group: 'Building',
    body: 'Five games are ready to put down: a sprint, a run over the roofs, a hunt for sparks, a lamp to hold and a puzzle for two. Open Machines and games in the menu, choose one, look where it should stand and put it down there.\n\n'
      + 'It is yours from then on. Move the gates, build walls around it, give it a name at its cabinet. Not what you wanted? The shelf takes it back for a quarter of an hour, and what stood there before returns. What somebody has built into it since stays.\n\n'
      + 'Your own from scratch: every game needs one cabinet, and the rest is up to you.\n\n'
      + '- A run: a start line, a finish line, and checkpoints in between.\n- A hunt: sparks to collect, and a time limit at the cabinet.\n- A contest: a hold point, two teams, and the points it takes to win.\n'
      + '- A puzzle: a finish that everybody has to reach.',
  },
  {
    id: 'logic:wires', title: 'Wires', group: 'Building',
    body: 'A wire says: when this happens, do that. Press [[logic.wires]], or choose Wires in build mode, and you see them all. Lead a wire out of a button and plug it into a door. Done.\n\n'
      + '- Yellow ports tell that something happened: pressed, reached, taken.\n- Teal ports say that something is so: open, lit, somebody inside.\n- Blue ports carry a number.\n\n'
      + 'Any port fits any other, but a blue one is made for a number screen.\n\n'
      + '[[logic.try]] tries the machine you look at, [[logic.cut]] cuts a wire, [[interact.use]] opens the settings. In build mode you can take back a wire like a block.',
  },
  {
    id: 'logic:machines', title: 'What the machines do', group: 'Building',
    body: 'Triggers notice something: buttons, levers, plates, light beams, zones nobody can see. Answers show it: lamps, chimes, screens, confetti. Movers carry people or let them through.\n\n'
      + 'Between them stand the circuits, which think:\n\n'
      + '- Gate: two plates into one gate, and both must be pressed.\n- Delay: the same signal, a little later.\n- Counter: rings when it reaches its number.\n- Memory: stays on until something switches it off.\n- Clock: ticks again and again.\n- Dice: one way or another. Nobody knows which.\n\n'
      + 'A door that shuts again: lead the button into the door and into a delay, and the delay into the door as well.',
  },
];
