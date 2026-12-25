// Pages for the handbook. Plain text: an empty line starts a paragraph, '- ' a list line, [[action.id]] becomes a key cap.

export const HELP = [
  {
    id: 'logic:play', title: 'Play a game', group: 'Playing',
    body: 'Where a cabinet glows, there is a game. Stand in front of it and press [[interact.use]] to join. A run needs no joining: walk under the start line and your clock is ticking.\n\n'
      + '- Friends beside you and your party are asked to come along, and with up to five people in a world everybody there. One key, and they play too. Whoever comes while a round is on is in the next one.\n- A game for two waits until somebody joins. No one there? [[logic.game.again]] starts it with you alone.\n- [[logic.game.again]] also says you are ready. In a run it puts you back at the start.\n- [[logic.game.leave]] leaves the game. Nobody minds.\n'
      + '- If you fall, you stand at your last checkpoint again and the clock goes on.\n- The best results hang on the best list, for as long as the world stands.\n\n'
      + 'With two teams the cabinet puts you in one of them. Step on a team pad before the start to change sides.\n\n'
      + 'In Hold the Lamp the side with more people in the light scores. When both have equally many it is contested: nobody scores, and after five seconds the lamp throws everybody out.',
  },
  {
    id: 'logic:games', title: 'Make a game', group: 'Building',
    body: 'Five games are ready to put down: a sprint, a run over the roofs, a hunt for sparks, a lamp to hold and a puzzle for two. Open Machines and games in the menu, choose one, look where it should stand and put it down there. Over the marquee none can stand.\n\n'
      + 'It is yours from then on. Move the checkpoints, build walls around it, give it a name at its cabinet. Not what you wanted? For 15 minutes, "Take back" in Machines and games takes it away again, and what stood there before returns. What somebody has built into it since stays.\n\n'
      + 'Your own from scratch: every game needs one cabinet, and the rest is up to you.\n\n'
      + '- A run: a start line, a finish line, and checkpoints in between.\n- A hunt: sparks to collect, and a time limit at the cabinet.\n- A contest: a hold point, two teams, and the points it takes to win.\n'
      + '- A puzzle: a finish that everybody has to reach.',
  },
  {
    id: 'logic:wires', title: 'Wires', group: 'Building',
    body: 'A wire says: when this happens, do that. This is how a button opens a door:\n\n'
      + '- Press [[logic.wires]] to see the wires, then [[logic.shelf]] for Machines and games. Put down a button, then a door. [[logic.away]] puts away what you still hold.\n- Look at the button and press [[logic.connect]]. That starts a wire.\n- Look at the door and press [[logic.connect]] again. Now they are connected.\n- [[logic.wires]] hides the wires. Press the button, and the door opens.\n\n'
      + 'After connecting you can choose something else for the wire to do. [[logic.try]] tries the machine you look at, [[logic.cut]] cuts a wire, [[interact.use]] opens the settings. In build mode the tool Wires does the same, and you can take back a wire like a block.\n\n'
      + 'The colour of a wire shows what it carries:\n\n'
      + '- Yellow: something happened, like pressed, reached or taken.\n- Teal: something is so, like open, lit or somebody inside.\n- Blue: a number, best for a number screen.',
  },
  {
    id: 'logic:machines', title: 'What the machines do', group: 'Building',
    body: 'Triggers notice something: buttons, levers, plates, light beams, zones nobody can see. Answers show it: lamps, chimes, screens, confetti. Movers carry people or let them through.\n\n'
      + 'Every lamp takes a wire as well, the street lamp too. Alone it shines; connected to a button it goes dark, and each press switches it.\n\n'
      + 'Between them stand the circuits, which think:\n\n'
      + '- Gate: two plates into one gate, and both must be pressed.\n- Delay: the same signal, a little later.\n- Counter: rings when it reaches its number.\n- Memory: stays on until something switches it off.\n- Clock: ticks again and again.\n- Dice: one way or another. Nobody knows which.\n\n'
      + 'A door that shuts again: connect the button to the door and to a delay, then the delay to the door.',
  },
];
