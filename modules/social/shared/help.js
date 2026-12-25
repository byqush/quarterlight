// Pages for the handbook. Plain sentences, a blank line starts a new paragraph, [[action.id]] becomes the key of that action.

export const HELP = [
  {
    id: 'social:chat', title: 'Talking', group: 'People',
    body: 'Press [[social.chat]], write, and send it. Everybody in this world can read it, and it appears above your head.\n\n'
      + 'The sign in front of the line says who hears you. Press it to change that: here, your party, your Row, or one person, for a whisper. A line you have not sent waits for the same people. '
      + 'The lit badge beside a name marks those who look after this place; nobody can choose it. '
      + '/p, /r and /w name do the same from the keyboard. /coin flips a coin that nobody can cheat. /help lists the rest.\n\n'
      + 'Somebody is too loud for you? In their menu, under More, choose Mute for me. You no longer read or hear them until you take it back. They are not told, and you stay friends and in one party.',
  },
  {
    id: 'social:friends', title: 'Friends', group: 'People',
    body: 'Walk up to somebody, press [[interact.use]] and choose Add friend, or look for a name in the People panel, [[panel.social.people]].\n\n'
      + 'You see which world your friends are in and can join them with one press, or ask them to come to you. The page Here also shows who is online in other worlds. If you would rather not be found, switch off "Friends may see where I am", under the list of your friends.',
  },
  {
    id: 'social:party', title: 'Parties', group: 'People',
    body: 'Invite somebody from their menu, or on the page Party of the People panel, [[panel.social.people]]. A party holds up to eight people. If they travel with others already, you can ask to come along, and the leader of that party answers. Somebody in a party can also ask you to come: one yes brings you to them and into the party, and the card says so.\n\n'
      + 'Whoever says yes is brought to the leader. When the leader goes through a door, everybody else follows six seconds later, also into a private world if the leader may build there. A card says where to: [[social.yes]] goes at once, [[social.no]] stays behind this time. To stop following altogether, switch off Travel together on the page Party. If somebody cannot come along, the leader hears who and why. On the page Party the leader can bring somebody over later, and everybody else can go to the leader.\n\n'
      + 'The leader can ask whether everybody is ready, and hand the lead to somebody else. A party ends when only one is left.',
  },
  {
    id: 'social:rows', title: 'Rows', group: 'People',
    body: 'A Row is a team that lasts, like a row of cabinets standing side by side. It has a name, a tag, a banner and up to six worlds of its own. '
      + 'Start one on the page Row of the People panel, [[panel.social.people]]. For that your name needs a password.\n\n'
      + 'The captain leads the Row. Keepers invite people and link their worlds. Whoever is in a Row can hang its banner in a world while building: look for Row banner under Signs.',
  },
  {
    id: 'social:rally', title: 'The Rally', group: 'People',
    body: 'Call a Rally on the page Row, and a column of light in your colours stands where you are. Everybody in your Row who is online and welcome in that world is asked: one press of [[social.yes]], and they land beside you.\n\n'
      + 'The light stands for one minute. After three minutes the Row can be called again.',
  },
  {
    id: 'social:letters', title: 'Letters and voice', group: 'People',
    body: 'Letters reach friends and people of your Row even when they are away. Put coins or things from your bag in the envelope.\n\n'
      + 'Voice is off until you switch it on in the settings, under Sound. Hold [[social.talk]] to talk to the people around you. Their voices come from where they stand.',
  },
];
