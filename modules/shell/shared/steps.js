// The first ten minutes as data, and the few rules both sides share about them.
//
//   by      who notices that a step is done. Only 'client' steps may be reported by a browser, because they are worth nothing;
//           everything else the server sees for itself
//   title   the line in the panel            say   the sentence on the screen while it is the current step; {thing} is what the mark points at
//   away    the same sentence when the thing it speaks of is not in this world       done   one dry word of praise
//   keys    ids of input actions, 'walk' stands for the four walking keys            key    a key code: the action that lives there, whoever made it
//           keys are shown where the thing stands, the action on key everywhere else
//   mark    a mark of Overglass that shows the way                                   prop   a prop type that is better than the mark when it is there
//   label   the name on the mark in the world; without one it is the title of the prop
//   needs   services that must exist, otherwise the step is left out: client { service: member it must have }, server: name of a service
//   act     what the button in the panel does: service, member and the words on the button

export const STEPS = [
  {
    id: 'walk', by: 'client', title: 'Stretch your legs', keys: ['walk'], mark: null,
    say: 'Walk along the railing. The city is worth a look.', away: 'Walk a little. The best things stand off the path.', done: 'Both legs work.',
  },
  {
    id: 'use', by: 'server', title: 'Try something', keys: ['interact.use'], mark: null,
    say: 'Go up to the {thing} and use it.', away: 'Find something you can use. A sign names the key.', done: 'Most things here do something.',
  },
  {
    id: 'look', by: 'server', title: 'Become someone', keys: [], key: 'KeyK', label: 'Mirror', mark: 'mirror', prop: 'avatars:mirror', needs: { client: { avatars: 'wardrobe' } },
    say: 'Choose who you are. The mirror is patient.', away: 'Choose who you are. Your wardrobe goes where you go.', done: 'Good to meet you.',
    act: { service: 'avatars', call: 'wardrobe', label: 'Open the wardrobe' },
  },
  {
    id: 'door', by: 'server', title: 'Step through a door', keys: ['interact.use'], label: 'A lit door', mark: 'portal', prop: 'core:portal',
    say: 'Every lit door leads into somebody\'s world. Pick one.', away: 'Every lit door leads into somebody\'s world. Pick one.', done: 'That was a door. There are more.',
  },
  {
    id: 'world', by: 'server', title: 'Make a world', keys: ['interact.use'], key: 'KeyM', label: 'World maker', mark: 'create-door', prop: 'worlds:wish', needs: { client: { worlds: 'create' }, server: 'worlds' },
    say: 'Now one of your own. This is where worlds are made.', away: 'Now one of your own. All it needs is a name.', done: 'Yours. Nobody else has one like it.',
    act: { service: 'worlds', call: 'create', label: 'Make a world' },
  },
  {
    id: 'block', by: 'server', title: 'Place a block', keys: [], key: 'KeyB', mark: null, needs: { client: { build: 'start', worlds: 'create' }, server: 'worlds' },
    say: 'This world is yours. Start building and place a block.', away: 'Go back to your own world and place a block.', done: 'That is how cities start.',
    act: { service: 'build', call: 'start', label: 'Start building' },
  },
  {
    id: 'coin', by: 'server', title: 'Light your marquee', keys: ['interact.use'], key: 'KeyL', label: 'Your marquee', mark: null, prop: 'worlds:slot', needs: { client: { worlds: 'create' }, server: 'worlds' },
    say: 'Drop a coin in. Your marquee lights up over the city.', away: 'Your own marquee is still dark. Go and drop a coin in.', done: 'Lit. The whole city can see it.',
    act: { service: 'worlds', call: 'page', label: 'Show my world' },
  },
];

/** Coins for whoever has taken them all. */
export const PRIZE = 25;

/** Steps that happen in the player's own world, and nowhere else. */
export const AT_HOME = ['block', 'coin'];
/** What is said about those to somebody who has no world, or has none any more. */
export const HOMELESS = 'First you need a world of your own.';

export const stepOf = id => STEPS.find(s => s.id === id) ?? null;

/** The steps that can be taken: offers(name, side) says whether a service is there, side is 'client' or 'server'. */
export const offered = offers => STEPS.filter(s => Object.keys(s.needs?.client ?? {}).every(name => offers(name, 'client')) && (!s.needs?.server || offers(s.needs.server, 'server')));

/** The first open step of a list, or null when all are done. */
export const firstOpen = (steps, done) => steps.find(s => !done.includes(s.id)) ?? null;
