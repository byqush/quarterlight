// Pages for the handbook. Plain sentences, a blank line starts a new paragraph, [[action.id]] becomes the key of that action.

export const HELP = [
  {
    id: 'social:chat', title: 'Talking', group: 'People',
    body: 'Press [[social.chat]], type, press Enter. Everybody in this world can read it, and it appears above your head.\n\n'
      + 'Tab changes who hears you while you type: here, your party, your Row, or the person who whispered to you last. '
      + '/p, /r and /w name do the same from the keyboard. /coin flips a coin that nobody can cheat. /help lists the rest.',
  },
  {
    id: 'social:friends', title: 'Friends', group: 'People',
    body: 'Walk up to somebody, press [[interact.use]] and choose Add friend, or look for a name in the People panel, [[panel.social.people]].\n\n'
      + 'You see which world your friends are in and can join them with one press. If you would rather not be found, switch that off at the foot of the list.',
  },
  {
    id: 'social:party', title: 'Parties', group: 'People',
    body: 'A party holds up to eight people. When the leader goes through a door, everybody else follows a few seconds later, unless they choose to stay.\n\n'
      + 'The leader can ask whether everybody is ready. A party ends when only one is left.',
  },
  {
    id: 'social:rows', title: 'Rows', group: 'People',
    body: 'A Row is a team that lasts, like a row of cabinets standing side by side. It has a name, a tag, a banner and up to six worlds of its own.\n\n'
      + 'Call a Rally and everybody in your Row who is online can be at your side with one press, wherever they are.',
  },
  {
    id: 'social:letters', title: 'Letters and voice', group: 'People',
    body: 'Letters reach friends and people of your Row even when they are away. Put coins or things from your bag in the envelope.\n\n'
      + 'Voice is off until you switch it on. Hold [[social.talk]] to talk to the people around you. Their voices come from where they stand.',
  },
];
