// Pages for the handbook. An empty line starts a new paragraph, "- " a line of a list, [[action.id]] becomes the key of that action.
// The numbers come from the rules, so the handbook cannot be wrong about them.
import { BOARD_FEE, DAY_CAP, EARN_FIRST, EARN_HOW, EARN_NOT_TEXT, OFFERS, PAY } from './rules.js';
import { THINGS } from './presents.js';

const GROUP = 'Things and coins', fmt = n => n.toLocaleString('en-US');

export const HELP = [
  {
    id: 'economy:coins', title: 'Coins', group: GROUP,
    body: `Coins are earned by playing and by being a good neighbour.\n\n- ${PAY.daily} for the first visit of the day\n- ${PAY.built} for the first block you ever place\n- ${PAY.ignite} when the marquee of your world is lit\n- ${PAY.visitor} for everybody who visits a world of yours, once a day each\n- ${PAY.like} for everybody who likes a world of yours\n- ${PAY.friend} for a new friend\n- more for races, hunts and other games, which say so themselves\n\n`
      + `One kind of game pays up to ${fmt(DAY_CAP.each)} coins a day, the townsfolk up to ${fmt(DAY_CAP.folk)}, everything together up to ${fmt(DAY_CAP.all)}. After that you still play, only the pay waits until midnight. Coins cannot be bought.\n\n`
      + 'The bag, [[panel.economy.bag]], has a page called Coins. It shows where every single one came from and where it went.',
  },
  {
    id: 'economy:bag', title: 'Your bag', group: GROUP,
    body: 'Press [[panel.economy.bag]]. Everything you own is in there. Choose a thing to look at it from all sides, wear it, use it, or keep it ready.\n\n'
      + 'One toy or artifact fits into your pocket. It waits in the corner of the screen, and [[economy.use]] uses it without opening the bag.\n\n'
      + 'In a world where you may build, a Show case puts one of your things behind glass. It stays yours.',
  },
  {
    id: 'economy:market', title: 'The market of Overglass', group: GROUP,
    body: 'Six stalls stand side by side in the city.\n\n- Bits & Bulbs sells parts\n- Small Fireworks sells toys\n- The Hatstand has eight things to wear, and eight others tomorrow\n- Lost & Found has one artifact a day, for the whole city\n- The Mending Bench turns parts into toys, better parts and artifacts, and toys back into parts\n- The Swap Board is where players sell to each other\n\n'
      + 'Parts can also be found. Ten glints lie in the city every day, and one in most worlds of other players. Walk into them.',
  },
  {
    id: 'economy:deals', title: 'Selling and trading', group: GROUP,
    body: `You can buy from others once you have earned ${EARN_FIRST} coins here. ${EARN_NOT_TEXT} ${EARN_HOW} To hand something over, your name also needs a password, so that nobody else can come in under it and take your things. Whoever cannot give yet can still be given something, and everybody has one present a day to give away.\n\n`
      + `- Face to face: walk up to somebody, press [[interact.use]] and choose Trade. Both see the same table, and nothing moves until both have agreed to it\n- Swap board: put up to ${OFFERS.board} offers on it for everybody. When something sells, the board keeps ${BOARD_FEE} percent, at least 1 coin\n- Your own shop: put a Shop counter in your world and stock it from your bag. It sells while you are away and keeps nothing for itself\n\n`
      + 'What you offer stays in your bag until somebody pays. If you give it away or dye it before that, the offer disappears.',
  },
  {
    id: 'economy:presents', title: 'One present a day', group: GROUP,
    body: 'Every morning a small parcel lies in your bag, for guests too. It is for somebody else: you cannot open it, sell it, trade it or put it down. Yesterday\'s does not pile up.\n\n'
      + 'Walk up to somebody, press [[interact.use]] and choose Give your present. They may take it or say not now, and then you keep it. Nobody knows what is in it until the paper is off.\n\n'
      + `Inside is one of ${THINGS.length} small things that are worth no coins and help in no game. Some are worn, some are let off, some are put up in a world of your own. The bag tells you for good who gave it to you and when. What you were given stays with you.\n\n`
      + 'Between the same two people it is one a day, whoever gives. The quarter of the Hunt is another matter: that one has its own button.',
  },
  {
    id: 'economy:artifacts', title: 'Artifacts', group: GROUP,
    body: 'Ida left twelve things behind that do more than they should. Of each there is only a fixed number, every piece has a number of its own, and the bag tells you who had it before you.\n\n'
      + 'One turns up at Lost & Found every day. Three can be made at the bench, if you are patient. One of those three can be made only once, by one person.\n\n'
      + 'Using an artifact does not use it up, except that one. They need a moment of rest after each use.',
  },
];
