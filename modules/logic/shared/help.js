// Pages for the handbook. Plain text: an empty line starts a paragraph, '- ' a list line, [[action.id]] becomes a key cap.

export const HELP = [
  {
    id: 'logic:games', title: 'Make a game', group: 'Building',
    body: 'Five games are ready to put down: a sprint, a run over the roofs, a hunt for sparks, a lamp to hold and a puzzle for two. Open [[logic.wires]], choose one, look where it should stand and click.\n\n'
      + 'It is yours from then on. Move the gates, build walls around it, give it a name at its cabinet. The best results stay on its list for as long as your world stands.',
  },
  {
    id: 'logic:wires', title: 'Wires', group: 'Building',
    body: 'A wire says: when this happens, do that. Press [[logic.wires]] to see all wires. Click a button, then click a door. Done.\n\n'
      + '- Yellow ports tell that something happened: pressed, reached, taken.\n- Teal ports say that something is so: open, lit, somebody inside.\n- Blue ports carry a number.\n\n'
      + 'Any port fits any other. If two things must both be true, lead both wires into a Gate.',
  },
];
