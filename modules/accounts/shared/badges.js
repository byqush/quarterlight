// The badges everybody can read about. Owner: W09.3. Badges that would give something away live in server/secret-badges.js.
// Any module may add its own: reg.kind('badges').add({ id, title, blurb, icon, tone, group, order, goal, key, needs }), see docs/squads/L09.md.
//
// goal and key: earned when the counter `key` reaches `goal`. Badges with the same key are steps of one ladder. The counters are fed by
// server/badge-rules.js. needs: the module without which nobody can earn it; while that module is not running, nobody sees it either.
// shape: 0, 1 or 2, which of the three outlines of its group the pin has. An id never changes: people own these.

export const GROUPS = [
  { id: 'people', title: 'People' },
  { id: 'building', title: 'Building' },
  { id: 'worlds', title: 'Worlds' },
  { id: 'play', title: 'Play' },
  { id: 'city', title: 'The city' },
];

/** Earned while somebody arrives, by typing a name or choosing a look. Nobody has achieved anything yet, or seen the city. */
export const AT_THE_DOOR = new Set(['accounts:own-name', 'accounts:look', 'accounts:introduced']);

/** One edit of blocks, however large, counts as this many at most. The texts below say so too. */
export const MOST_PER_EDIT = 200;

const people = [
  { id: 'accounts:own-name', title: 'A Name of Your Own', blurb: 'Give your name a password, so it stays yours.', icon: 'signature', tone: 'bulb', shape: 1 },
  { id: 'accounts:introduced', title: 'In Your Own Words', blurb: 'Write a line about yourself on your card.', icon: 'pen-line', tone: 'sky', shape: 2 },
  { id: 'accounts:look', title: 'That Is Me', blurb: 'Decide what you look like.', icon: 'user-round-check', tone: 'ember', shape: 0, needs: 'avatars' },
  { id: 'accounts:met-1', title: 'Hello There', blurb: 'Stand next to another player for a moment.', icon: 'hand', tone: 'teal', shape: 0, key: 'met', goal: 1 },
  { id: 'accounts:met-10', title: 'Familiar Faces', blurb: 'Spend a moment beside 10 different people.', icon: 'users-round', tone: 'teal', shape: 0, key: 'met', goal: 10 },
  { id: 'accounts:met-50', title: 'Knows Half the City', blurb: 'Spend a moment beside 50 different people.', icon: 'contact', tone: 'teal', shape: 0, key: 'met', goal: 50 },
  { id: 'accounts:friend-1', title: 'First Friend', blurb: 'Become friends with somebody.', icon: 'handshake', tone: 'rose', shape: 1, key: 'friends', goal: 1, needs: 'social' },
  { id: 'accounts:friend-5', title: 'Good Company', blurb: 'Make friends with 5 people.', icon: 'heart-handshake', tone: 'rose', shape: 1, key: 'friends', goal: 5, needs: 'social' },
  { id: 'accounts:friend-20', title: 'A Full Address Book', blurb: 'Make friends with 20 people.', icon: 'book-user', tone: 'rose', shape: 1, key: 'friends', goal: 20, needs: 'social' },
  { id: 'accounts:duo-1', title: 'It Takes Two', blurb: 'Do something for two with somebody who said yes: a high five, a dance.', icon: 'sparkles', tone: 'ember', shape: 2, key: 'duos', goal: 1, needs: 'avatars' },
  { id: 'accounts:duo-10', title: 'Popular Partner', blurb: 'Do something for two with 10 different people.', icon: 'party-popper', tone: 'ember', shape: 2, key: 'duos', goal: 10, needs: 'avatars' },
  { id: 'accounts:party', title: 'Four Abreast', blurb: 'Be in a party of four.', icon: 'footprints', tone: 'sky', shape: 0, needs: 'social' },
  { id: 'accounts:row', title: 'Standing in a Row', blurb: 'Join a Row, or start one.', icon: 'flag', tone: 'bulb', shape: 2, needs: 'social' },
  { id: 'accounts:rally', title: 'Everybody, Over Here', blurb: 'Call your Row to a Rally.', icon: 'megaphone', tone: 'bulb', shape: 0, needs: 'social' },
  { id: 'accounts:gift', title: 'No Return Address', blurb: 'Put coins or a thing in a letter to somebody.', icon: 'gift', tone: 'rose', shape: 2, needs: 'social' },
];

const strokes = `If you place more than ${MOST_PER_EDIT} at once, only ${MOST_PER_EDIT} count.`;
const building = [
  { id: 'accounts:blocks-1', title: 'The First Block', blurb: 'Place a block. Everything here began like that.', icon: 'box', tone: 'ember', shape: 0, key: 'blocks', goal: 1 },
  { id: 'accounts:blocks-100', title: 'Getting the Hang of It', blurb: 'Place 100 blocks.', icon: 'blocks', tone: 'ember', shape: 0, key: 'blocks', goal: 100 },
  { id: 'accounts:blocks-1000', title: 'Walls and a Roof', blurb: `Place 1,000 blocks. ${strokes}`, icon: 'brick-wall', tone: 'ember', shape: 0, key: 'blocks', goal: 1000 },
  { id: 'accounts:blocks-10000', title: 'A Skyline', blurb: `Place 10,000 blocks. ${strokes}`, icon: 'building-2', tone: 'ember', shape: 0, key: 'blocks', goal: 10000 },
  { id: 'accounts:blocks-50000', title: 'Somebody Should Name a Street', blurb: `Place 50,000 blocks. ${strokes}`, icon: 'map', tone: 'ember', shape: 0, key: 'blocks', goal: 50000 },
  { id: 'accounts:kinds-10', title: 'Mixed Materials', blurb: 'Build with 10 different kinds of block.', icon: 'layers', tone: 'teal', shape: 2, key: 'kinds', goal: 10 },
  { id: 'accounts:kinds-50', title: 'The Whole Shelf', blurb: 'Build with 50 different kinds of block.', icon: 'palette', tone: 'teal', shape: 2, key: 'kinds', goal: 50 },
  { id: 'accounts:shapes', title: 'Not Everything Is a Cube', blurb: 'Use all 8 shapes: cube, slab, stairs, slope, post, panel, plate and corner.', icon: 'shapes', tone: 'sky', shape: 2, key: 'shapes', goal: 8 },
  { id: 'accounts:lamps', title: 'Keep a Light On', blurb: 'Place 50 blocks that shine.', icon: 'lamp-floor', tone: 'bulb', shape: 1, key: 'lamps', goal: 50 },
  { id: 'accounts:ceiling', title: 'As High As It Goes', blurb: 'Place a block in the topmost layer of a world.', icon: 'arrow-up-to-line', tone: 'sky', shape: 1 },
  { id: 'accounts:with-1', title: 'Side by Side', blurb: 'Build in the same world as somebody else, at the same time.', icon: 'hammer', tone: 'rose', shape: 1, key: 'built-with', goal: 1 },
  { id: 'accounts:with-5', title: 'Many Hands', blurb: 'Build side by side with 5 different people.', icon: 'users', tone: 'rose', shape: 1, key: 'built-with', goal: 5 },
  { id: 'accounts:things-10', title: 'Moving In', blurb: 'Put 10 things into a world: lamps, benches, trees.', icon: 'sofa', tone: 'bulb', shape: 0, key: 'things', goal: 10 },
  { id: 'accounts:things-200', title: 'Fully Furnished', blurb: 'Put 200 things into worlds.', icon: 'armchair', tone: 'bulb', shape: 0, key: 'things', goal: 200 },
  { id: 'accounts:thing-kinds', title: 'A Bit of Everything', blurb: 'Put up 20 different kinds of things.', icon: 'tree-deciduous', tone: 'teal', shape: 1, key: 'thing-kinds', goal: 20 },
  { id: 'accounts:doorway', title: 'A Way Through', blurb: 'Put up a doorway, so that people can walk on into another world.', icon: 'door-open', tone: 'sky', shape: 1, needs: 'core' },
  { id: 'accounts:neon', title: 'Say It in Neon', blurb: 'Hang up a neon sign.', icon: 'type', tone: 'rose', shape: 0, needs: 'core' },
  { id: 'accounts:blueprint', title: 'Worth Keeping', blurb: 'Keep something you built as a blueprint.', icon: 'scroll-text', tone: 'sky', shape: 0, needs: 'build' },
  { id: 'accounts:raising', title: 'Up She Goes', blurb: 'Help with a Raising until the building stands.', icon: 'construction', tone: 'ember', shape: 2, needs: 'build' },
  { id: 'accounts:kit', title: 'Game in a Box', blurb: 'Put a ready game into a world.', icon: 'gamepad-2', tone: 'teal', shape: 0, needs: 'logic' },
];

const worlds = [
  { id: 'accounts:made', title: 'What Would You Build?', blurb: 'Make a world of your own.', icon: 'house', tone: 'ember', shape: 1 },
  { id: 'accounts:lit', title: 'Now Open', blurb: 'Drop the first coin in and light the marquee of your world.', icon: 'lightbulb', tone: 'bulb', shape: 0, needs: 'worlds' },
  { id: 'accounts:sky', title: 'Weather to Order', blurb: 'Change the sky over a world of yours.', icon: 'cloud-sun', tone: 'sky', shape: 1 },
  { id: 'accounts:visitors-1', title: 'Somebody Came', blurb: 'Have a visitor in a world of yours.', icon: 'bell', tone: 'teal', shape: 0, key: 'visitors', goal: 1 },
  { id: 'accounts:visitors-10', title: 'Word Gets Around', blurb: 'Have 10 different visitors in your worlds.', icon: 'route', tone: 'teal', shape: 0, key: 'visitors', goal: 10 },
  { id: 'accounts:visitors-50', title: 'Mind the Queue', blurb: 'Have 50 different visitors in your worlds.', icon: 'tickets', tone: 'teal', shape: 0, key: 'visitors', goal: 50 },
  { id: 'accounts:visitors-200', title: 'On Every Map', blurb: 'Have 200 different visitors in your worlds.', icon: 'landmark', tone: 'teal', shape: 0, key: 'visitors', goal: 200 },
  { id: 'accounts:crowd-5', title: 'Full House', blurb: 'Have 5 people in your world at once. You may be one of them.', icon: 'drama', tone: 'rose', shape: 0, key: 'crowd', goal: 5 },
  { id: 'accounts:crowd-12', title: 'Standing Room Only', blurb: 'Have 12 people in your world at once.', icon: 'theater', tone: 'rose', shape: 0, key: 'crowd', goal: 12 },
  { id: 'accounts:glow', title: 'Seen From the Terrace', blurb: 'Let so many people visit that a marquee of yours burns at half its strength.', icon: 'sun', tone: 'bulb', shape: 0 },
  { id: 'accounts:likes-1', title: 'Somebody Likes It', blurb: 'Get a heart for a world of yours.', icon: 'heart', tone: 'rose', shape: 2, key: 'likes', goal: 1, needs: 'worlds' },
  { id: 'accounts:likes-10', title: 'Well Liked', blurb: 'Get 10 hearts for your worlds.', icon: 'thumbs-up', tone: 'rose', shape: 2, key: 'likes', goal: 10, needs: 'worlds' },
  { id: 'accounts:likes-50', title: 'Much Loved', blurb: 'Get 50 hearts for your worlds.', icon: 'crown', tone: 'rose', shape: 2, key: 'likes', goal: 50, needs: 'worlds' },
  { id: 'accounts:visited-1', title: 'Through a Small Window', blurb: 'Visit a world that somebody else made.', icon: 'app-window', tone: 'sky', shape: 1, key: 'visited', goal: 1 },
  { id: 'accounts:visited-10', title: 'Just Looking', blurb: 'Visit 10 worlds that other people made.', icon: 'compass', tone: 'sky', shape: 1, key: 'visited', goal: 10 },
  { id: 'accounts:visited-40', title: 'Well Travelled', blurb: 'Visit 40 worlds that other people made.', icon: 'globe', tone: 'sky', shape: 1, key: 'visited', goal: 40 },
  { id: 'accounts:liked', title: 'A Generous Eye', blurb: 'Give a heart to 10 worlds of other people.', icon: 'star', tone: 'ember', shape: 2, key: 'liked', goal: 10, needs: 'worlds' },
  { id: 'accounts:signed-1', title: 'Was Here', blurb: 'Write a line in a guest book.', icon: 'feather', tone: 'ember', shape: 1, key: 'signed', goal: 1, needs: 'worlds' },
  { id: 'accounts:signed-10', title: 'A Good Guest', blurb: 'Write in the guest books of 10 worlds.', icon: 'book-open', tone: 'ember', shape: 1, key: 'signed', goal: 10, needs: 'worlds' },
  { id: 'accounts:guest-book', title: 'Dear Wright', blurb: 'Find a line from somebody else in your own guest book.', icon: 'mail-open', tone: 'bulb', shape: 2, needs: 'worlds' },
  { id: 'accounts:invited', title: 'Come and Build', blurb: 'Let somebody else build in a world of yours.', icon: 'user-plus', tone: 'teal', shape: 2 },
  { id: 'accounts:trusted', title: 'Trusted Hands', blurb: 'Be asked to build in the world of somebody else.', icon: 'shield-check', tone: 'teal', shape: 2 },
];

const play = [
  { id: 'accounts:win-1', title: 'We Have a Winner', blurb: 'Win a game that somebody built here.', icon: 'trophy', tone: 'bulb', shape: 0, key: 'wins', goal: 1, needs: 'logic' },
  { id: 'accounts:win-10', title: 'Making a Habit of It', blurb: 'Win games in 10 different worlds.', icon: 'medal', tone: 'bulb', shape: 0, key: 'wins', goal: 10, needs: 'logic' },
  { id: 'accounts:host-1', title: 'House Rules', blurb: 'Somebody else wins a game in a world of yours.', icon: 'dices', tone: 'teal', shape: 1, key: 'hosted', goal: 1, needs: 'logic' },
  { id: 'accounts:host-10', title: 'Game Maker', blurb: '10 different people win games in your worlds.', icon: 'puzzle', tone: 'teal', shape: 1, key: 'hosted', goal: 10, needs: 'logic' },
  { id: 'accounts:race-1', title: 'Across the Line', blurb: 'Finish a race.', icon: 'flag-triangle-right', tone: 'ember', shape: 2, needs: 'race' },
  { id: 'accounts:race-won', title: 'By a Bumper', blurb: 'Win a race against somebody.', icon: 'car', tone: 'ember', shape: 2, needs: 'race' },
  { id: 'accounts:mile', title: 'The Whole Mile', blurb: 'Reach the end of the Unwinding Mile.', icon: 'milestone', tone: 'rose', shape: 2, needs: 'race' },
  { id: 'accounts:cabinet-1', title: 'One Coin In', blurb: 'Play a cabinet to the end.', icon: 'joystick', tone: 'sky', shape: 1, key: 'cabinets', goal: 1, needs: 'arcade' },
  { id: 'accounts:cabinet-5', title: 'Down the Whole Row', blurb: 'Play 5 different cabinets to the end.', icon: 'gamepad', tone: 'sky', shape: 1, key: 'cabinets', goal: 5, needs: 'arcade' },
  { id: 'accounts:record', title: 'Three Letters on Top', blurb: 'Set a record on a cabinet.', icon: 'chart-no-axes-column-increasing', tone: 'bulb', shape: 1, needs: 'arcade' },
  { id: 'accounts:duel', title: 'Nothing Personal', blurb: 'Clear a wave in The Breakers, or knock out another player there.', icon: 'swords', tone: 'rose', shape: 0, needs: 'arena' },
  { id: 'accounts:wave', title: 'Hold the Yard', blurb: 'Clear the tenth wave in The Breakers.', icon: 'shield', tone: 'rose', shape: 0, needs: 'arena' },
  { id: 'accounts:course', title: 'Mind the Step', blurb: 'Finish a movement course with a medal.', icon: 'mountain', tone: 'teal', shape: 2, needs: 'motion' },
];

const city = [
  { id: 'accounts:toured', title: 'You Have Got the Idea', blurb: 'Take all of the first steps.', icon: 'list-checks', tone: 'bulb', shape: 0, needs: 'shell' },
  { id: 'accounts:telescope', title: 'A Closer Look', blurb: 'Look through a telescope.', icon: 'telescope', tone: 'sky', shape: 0, needs: 'core' },
  { id: 'accounts:bench', title: 'Room for Two', blurb: 'Share a bench with somebody.', icon: 'rocking-chair', tone: 'teal', shape: 1, needs: 'core' },
  { id: 'accounts:coin', title: 'Heads or Tails', blurb: 'Stand at the foot of the great coin.', icon: 'coins', tone: 'bulb', shape: 2, needs: 'hub' },
  { id: 'accounts:stops', title: 'All Stops', blurb: 'Stand at all 4 tram stops of Overglass.', icon: 'tram-front', tone: 'ember', shape: 1, key: 'stops', goal: 4, needs: 'hub' },
  { id: 'accounts:stalls', title: 'Window Shopping', blurb: 'Stop at all 6 stalls of the market. Looking is free.', icon: 'store', tone: 'ember', shape: 0, key: 'stalls', goal: 6, needs: 'hub' },
  { id: 'accounts:halls', title: 'Anybody Home?', blurb: 'Go into all 5 great halls of Overglass, right to the back.', icon: 'warehouse', tone: 'rose', shape: 2, key: 'halls', goal: 5, needs: 'hub' },
  { id: 'accounts:doors', title: 'Door to Door', blurb: 'Step through doorways into 5 different worlds.', icon: 'signpost', tone: 'sky', shape: 2, key: 'doors', goal: 5, needs: 'core' },
  { id: 'accounts:house-worlds', title: 'Guest of the House', blurb: 'Visit the 6 small worlds of the house. The handbook names them.', icon: 'concierge-bell', tone: 'bulb', shape: 1, key: 'house-worlds', goal: 6, needs: 'worlds' },
  { id: 'accounts:sold-1', title: 'Sold!', blurb: 'Sell something of yours to somebody.', icon: 'hand-coins', tone: 'teal', shape: 0, key: 'sold', goal: 1, needs: 'economy' },
  { id: 'accounts:sold-10', title: 'Known on the Market', blurb: 'Sell something to 10 different people.', icon: 'shopping-bag', tone: 'teal', shape: 0, key: 'sold', goal: 10, needs: 'economy' },
  { id: 'accounts:favour-1', title: 'Do Me a Favour', blurb: 'Help somebody who lives in the city.', icon: 'message-circle-heart', tone: 'rose', shape: 1, key: 'favours', goal: 1, needs: 'folk' },
  { id: 'accounts:favour-10', title: 'Good Neighbour', blurb: 'Help the people of the city with 10 different things.', icon: 'heart-plus', tone: 'rose', shape: 1, key: 'favours', goal: 10, needs: 'folk' },
  { id: 'accounts:drop', title: 'Feet Off the Floor', blurb: 'Be in The Float when gravity lets go.', icon: 'disc-3', tone: 'sky', shape: 1, needs: 'club' },
  { id: 'accounts:clue', title: 'On Her Trail', blurb: 'Find something Ida left behind.', icon: 'search', tone: 'rose', shape: 0, needs: 'hunt' },
  { id: 'accounts:quarter', title: 'A Quarter of the Way', blurb: 'Earn a quarter.', icon: 'chart-pie', tone: 'bulb', shape: 2, needs: 'hunt' },
];

const shelf = (group, list) => list.map((d, i) => ({ ...d, group, order: i + 1 }));
export const BADGES = [...shelf('people', people), ...shelf('building', building), ...shelf('worlds', worlds), ...shelf('play', play), ...shelf('city', city)];

export function defineBadges(reg) {
  reg.kind('badges').addAll(BADGES);
}
