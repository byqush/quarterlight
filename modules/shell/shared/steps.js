// The first ten minutes as data, and the few rules both sides share about them.
//
//   by      who notices that a step is done. Only 'client' steps may be reported by a browser, because they are worth nothing;
//           everything else the server sees for itself. Of 'use' it sees only what is asked of it, and half of the things here open something in the browser
//   title   the line in the panel            say   the sentence on the screen while it is the current step; {thing} is what the mark points at
//   away    the same sentence when the thing it speaks of is not in this world       done   one dry word of praise
//   ring    the sentence while the telephone on the terrace rings beside somebody who has not walked yet, or who lets it ring            turns   true: whoever has no mouse reads with it how one turns
//   keys    ids of input actions, 'walk' stands for the four walking keys            key    a key code: the action that lives there, whoever made it; null: no key but where the thing stands
//           keys are shown where the thing stands, the action on key everywhere else
//   mark    a mark of Overglass that shows the way                                   prop   a prop type that is better than the mark when it is there
//   label   the name on the mark in the world; without one it is the title of the prop
//   needs   services that must exist, otherwise the step is left out: client { service: member it must have }, server: name of a service
//   act     what the button in the panel does: service, member and the words on the button
//   pin     a badge that says the same: where accounts runs its sign is the praise, and the guide keeps quiet
//   short   what is left of the sentence once it has been read and nothing in the world marks the place; without one it is the title
//   menu    the entry of the menu that does the same, for hands whose device has no button for `key`: "Menu, then Wardrobe."
//   door    the sentence in Overglass for a step that waits in the player's own world: the mark stands on the door that leads there. {home} is that world
//   named   the sentence of a door that leads to a place with a name, {place}: the mark stands on one of many doors, so it says on which
//   making  the sentence while the build tools are in the hand, and makingKeys what to press then

export const STEPS = [
  {
    id: 'walk', by: 'client', title: 'Stretch your legs', keys: ['walk'], mark: null,
    ring: 'A telephone is ringing. Walk over and pick it up.', turns: true,
    say: 'Walk along the railing. The city is worth a look.', away: 'Walk a little. The best things stand off the path.', done: 'Both legs work.',
  },
  {
    id: 'use', by: 'client', title: 'Try something', keys: ['interact.use'], mark: null,
    ring: 'The telephone rings on. Go up to it and pick it up.',
    say: 'Go up to the {thing} and use it.', away: 'Find something to use. A sign shows what to press.', done: 'Most things here do something.',
  },
  {
    id: 'look', by: 'server', pin: 'accounts:look', title: 'Become someone', keys: [], key: 'KeyK', menu: 'Wardrobe', label: 'Mirror', mark: 'mirror', prop: 'avatars:mirror', needs: { client: { avatars: 'wardrobe' } },
    say: 'Choose who you are. The mirror is patient.', away: 'Choose who you are. Your wardrobe goes where you go.', done: 'Good to meet you.',
    act: { service: 'avatars', call: 'wardrobe', label: 'Open the wardrobe' },
  },
  {
    id: 'door', by: 'server', title: 'Step through a door', keys: ['interact.use'], key: 'KeyM', menu: 'Atlas', short: 'Visit a world', label: 'A lit door', mark: 'portal', prop: 'core:portal',
    say: 'Every lit door leads into somebody\'s world. Pick one.', named: 'Every lit door leads into a world. Try {place} first.', away: 'Open the atlas and visit somebody\'s world.', done: 'That was a door. There are more.',
    act: { service: 'worlds', call: 'atlas', label: 'Open the atlas' },
  },
  {
    id: 'world', by: 'server', pin: 'accounts:made', title: 'Make a world', keys: ['interact.use'], key: 'KeyM', menu: 'Make a world', label: 'Make a world', mark: 'create-door', prop: 'worlds:wish', needs: { client: { worlds: 'create' }, server: 'worlds' },
    say: 'Now one of your own. This is where worlds are made.', away: 'Now one of your own. All it needs is a name.', done: 'Yours. Nobody else has one like it.',
    act: { service: 'worlds', call: 'create', label: 'Make a world' },
  },
  {
    id: 'block', by: 'server', pin: 'accounts:blocks-1', title: 'Place a block', keys: [], key: 'KeyB', mark: null, needs: { client: { build: 'start', worlds: 'create' }, server: 'worlds' },
    say: 'This world is yours. Start building and place a block.', away: 'Go back to {home} and place a block.', door: 'Your door leads to {home}. Place a block in there.', done: 'That is how cities start.',
    making: 'Look at the ground and place your first block.', makingKeys: ['build.main'],
    act: { service: 'build', call: 'start', label: 'Start building' },
  },
  {
    id: 'coin', by: 'server', pin: 'accounts:lit', title: 'Light your marquee', keys: ['interact.use'], key: 'KeyL', menu: 'World settings', label: 'Your marquee', mark: null, prop: 'worlds:slot', needs: { client: { worlds: 'create' }, server: 'worlds' },
    say: 'Drop a coin in, and your sign lights up over the city.', away: '{home} is still dark. Go there and drop a coin in.', door: '{home} is still dark. Your door leads there: drop a coin in.', done: 'Lit. The whole city can see it.',
    act: { service: 'worlds', call: 'page', label: 'Show my world' },
  },
];

/** The way to a heart in somebody else's world, for whoever asked for it on the punch card. The marquee of a world opens its page, and there it is. */
export const VISIT = { label: 'Its marquee', prop: 'worlds:slot', say: 'Look around. Like it? Leave a heart at the marquee.' };
/** Nobody is sent into the Repair Shop, but its name stands on the fingerpost. Whoever walks in early hears this one sentence; after that the house speaks for itself. */
export const WORKSHOP = 'repair-shop';
export const VISIT_SHOP = { id: 'visit', title: 'Look around', keys: [], key: null, short: 'Four doorways', mark: null, away: 'This is Ida\'s workshop. Walk through a doorway, into an evening she remembered.' };

/**
 * Said in Overglass once the player's own marquee is lit, until they have stood in front of their door. Then `done`, and never again.
 * It is the door under the coin, which shows every visitor their own world. A lit world gets a second one in the ring; that one is not spoken of.
 */
export const OWN_DOOR = {
  id: 'own', by: 'client', title: 'Your own door', keys: [], label: 'Your door', mark: 'own-door', prop: 'hub:own-door',
  say: 'The door under the coin carries the name of your world now.', away: 'Your world is lit. The city can see it.', done: 'This one is yours. It always leads home.',
};

/** Coins for whoever has taken them all. */
export const PRIZE = 25;

/** Steps that happen in the player's own world, and nowhere else. */
export const AT_HOME = ['block', 'coin'];
/** What is said about those to somebody who has no world, or has none any more. */
export const HOMELESS = 'First you need a world of your own.';
/** Where the player's own worlds are listed, and where one is made: entries of the menu. */
export const MENU = { worlds: 'Atlas', make: 'Make a world' };

/**
 * The first lit door shows what this place can do: behind these there is something to play with one key, a few steps from where people arrive. way: metres that are added
 * to the way there. The two on the far side of the Glass come first, because the way to them leads through the city. Every other world has more, see client/first/guide.js.
 * front: a mark of the city before the house, for a door that stands inside one.
 */
export const PLAY = {
  tuppenny: { way: 0, name: 'The Tuppenny', front: 'arcade-front' }, chutes: { way: 0, name: 'The Chutes', front: 'race-display' },
  breakers: { way: 200, name: 'The Breakers' }, 'proving-stairs': { way: 200, name: 'The Proving Stairs' },
};

/** Worlds that belong to the Hunt and its journal, and the machine below the city: nobody is sent there for a first visit. Whoever finds them has been through a door all the same. */
export const NO_FIRST_VISIT = ['repair-shop', 'shut-chute', 'unfinished', 'underglass'];

export const stepOf = id => STEPS.find(s => s.id === id) ?? null;

/** The steps that can be taken: offers(name, side) says whether a service is there, side is 'client' or 'server'. */
export const offered = offers => STEPS.filter(s => Object.keys(s.needs?.client ?? {}).every(name => offers(name, 'client')) && (!s.needs?.server || offers(s.needs.server, 'server')));

/** What the evening is about. Whoever has been through a door or made a world has walked past the rest, and hears of it only at the end. */
const ROAD = ['door', 'world', 'block', 'coin'];

/**
 * The step to speak of, or null when all are done. It follows where somebody stands. where: 'home' in a world of their own, otherwise anything else.
 * At home it is the block, then the coin, whatever else is open.
 */
export function nextStep(steps, done, where = '') {
  const open = steps.filter(s => !done.includes(s.id)), among = ids => open.find(s => ids.includes(s.id));
  return (where === 'home' && among(AT_HOME)) || ((done.includes('door') || done.includes('world')) && among(ROAD)) || open[0] || null;
}
