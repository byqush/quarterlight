// Pages for the handbook. An empty line starts a new paragraph, "- " a line of a list, [[action.id]] becomes the key of that action.
// The numbers come from the rules, so the handbook cannot be wrong about them.
import { MOST } from './messages.js';

const GROUP = 'Worlds';

export const HELP = [
  {
    id: 'worlds:make', title: 'Making a world', group: GROUP,
    body: 'Go to the cabinet MAKE A WORLD on the terrace of Overglass, or choose Make a world in the menu. In the glass you see the land you will get, exactly as it will be.\n\n'
      + '- Choose a land and the light it lies in.\n- Another one throws the dice for a different valley. The arrow beside it takes you back.\n- Give it a name and press MAKE IT.\n\n'
      + `You stand in it a few seconds later. It is private until you decide otherwise. As a guest you can own ${MOST.guestWorlds} worlds, with a password on your name ${MOST.worlds}.`,
  },
  {
    id: 'worlds:light', title: 'The coin and the light', group: GROUP,
    body: 'A dark marquee stands near the place where people arrive in your world. Drop one coin in, and it is lit once and for ever. The name of your world goes up over Overglass for everybody to see, and the doors are open. Your party goes along to see it, and everybody else in your world is asked. If you built far from the marquee, you can let people arrive there instead.\n\n'
      + 'No coin? The house lends you one. You never have to pay to go on.\n\n'
      + 'The more people come, the brighter the marquee burns. A world that goes private and comes back later is still lit.',
  },
  {
    id: 'worlds:keep', title: 'Looking after your world', group: GROUP,
    body: 'Inside a world of your own, [[panel.worlds-keep]] opens its settings.\n\n'
      + '- Private: you, your builders, and whoever you invite. Nobody else can look inside. That its address is taken can be found out, so keep secrets out of the name.\n- Unlisted: whoever has the address. It is shown nowhere.\n- Public: everybody. It stands in the atlas.\n\n'
      + 'Under People you choose who builds with you. Closing the door puts nobody out: whoever is still inside stays until you send them home, one by one or all at once. Only a builder you remove leaves a private world right away.\n\nUnder Sky you change the light and see it at once. Under Rules you decide who may fly and what a body weighs. What you typed and did not save waits there until you come back.\n\n'
      + 'Save a state before you try something big. Going back saves what is there now as well, so nothing can go wrong for good.',
  },
  {
    id: 'worlds:invite', title: 'Bringing people in', group: GROUP,
    body: 'There are two ways, and both open a private world too.\n\n'
      + '- Ask somebody who is online to come. They get a card with the name of your world and choose Come or Not now. When they come and you are somewhere else, you go there too, unless you choose Stay.\n- Make a code and send it any way you like. A code to visit lets several people in, and they can come back with it until it ends or you withdraw it. A code to build works for one person.\n\n'
      + 'Both are in the settings of your world, under Invitations. Somebody gave you a code? Choose Enter an invitation in the menu.\n\n'
      + 'Somebody stands in your world and should build with you? Look at them, open their menu and choose Let Bob build here, or whatever their name is. In a world of somebody else the same menu asks the owner whether you may.',
  },
  {
    id: 'worlds:atlas', title: 'The atlas', group: GROUP,
    body: '[[panel.worlds-atlas]] opens the night sky of worlds. Every light is a world somebody made, and its place never changes. Lines join the worlds of one builder. A light that breathes has people in it.\n\n'
      + '- Choose a light to open its page: who made it, who is there, the way in.\n- Under the name of a world of the house stands what one does there: race, fight, dance.\n- [[worlds.view]] turns the sky into a list. It opens with the places where there is always something to do, and the search takes any word, such as arcade or quiet. With a keyboard you can also just type: the list opens with what you write.\n- A heart on the page, or at a guest book, keeps a world under Your hearts. Have a look inside first.\n\n'
      + `Every world has a guest book on its page. If you have been there, you can leave up to ${MOST.entries} lines and cross them out again.`,
  },
  {
    id: 'worlds:house', title: 'Six worlds of the house', group: GROUP,
    body: 'The house has built six small worlds. They stand in the atlas under Built by the house, among its halls and games, so look for the names below. Each has one idea, and we will not spoil it here.\n\n'
      + '- The Picture House: walk up to the screen, and then keep walking.\n- Once Round the Clock: it is as late as the place you stand on.\n- The Model Room: look closely at the table.\n- Desire Lines: go where nobody has gone yet.\n'
      + '- The Night Bus: sit down and look out.\n- The Light Library: hold [[jump]], and go up.',
  },
];
