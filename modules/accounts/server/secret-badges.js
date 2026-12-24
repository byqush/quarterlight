// Badges nobody is told about. This folder is never served, and badges.js sends a definition only to the person who has earned it;
// everybody else who sees such a pin on a card reads VEILED. The ids are plain numbers, because an id travels with the pin.
import { leadsHere } from './badge-rules.js';

export const SECRETS = [
  { id: 'accounts:secret-1', title: 'Below the Glass', blurb: 'You found the way down to the machine. Most people walk over it for years.', icon: 'cog', tone: 'ember', shape: 0 },
  { id: 'accounts:secret-2', title: 'Gravity, Explained', blurb: 'You fell out of the world 10 times. It is still there.', icon: 'arrow-down-to-line', tone: 'sky', shape: 1, key: 'falls', goal: 10 },
  { id: 'accounts:secret-3', title: 'Good Question', blurb: 'You named a world after the only thing her machine ever asked.', icon: 'message-circle-question-mark', tone: 'bulb', shape: 1 },
  { id: 'accounts:secret-4', title: 'Round Trip', blurb: 'You stepped through a door and came out where you were.', icon: 'rotate-ccw', tone: 'teal', shape: 0 },
  { id: 'accounts:secret-5', title: 'Wrong Queue', blurb: 'You went into the office of Amalgamated Amusements. They would like to offer you a meter.', icon: 'stamp', tone: 'ash', shape: 0 },
  { id: 'accounts:secret-6', title: 'Thirsty Work', blurb: 'You had a drink from 3 different machines. All of them taste of copper.', icon: 'cup-soda', tone: 'rose', shape: 1, key: 'drinks', goal: 3 },
  { id: 'accounts:secret-7', title: 'The One You Could Not Keep', blurb: 'You gave your quarter away. Your name stays on it.', icon: 'heart', tone: 'rose', shape: 0 },
  { id: 'accounts:secret-8', title: 'You Had Next', blurb: 'You started the last cabinet, and it asked you.', icon: 'crown', tone: 'bulb', shape: 0 },
].map((d, i) => ({ ...d, group: 'secret', order: i + 1 }));

/** What a stranger reads on somebody's card. */
export const VEILED = { title: 'A secret badge', blurb: 'Only the person who wears it knows what it is for. Ask them.' };

const QUESTION = 'what would you build';
const asks = name => (name ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim() === QUESTION;

export const SECRET_RULES = [
  { event: 'accounts:place', who: p => p.userId, when: p => p.mark === 'underglass', badge: 'accounts:secret-1' },
  { event: 'room:join', who: p => p.player.id, when: p => p.room.world.system && p.room.world.slug === 'underglass', badge: 'accounts:secret-1' },
  { event: 'player:respawn', who: p => p.player.id, when: p => p.reason === 'void', key: 'falls' },
  { event: 'world:create', who: p => p.world.ownerId, when: p => asks(p.world.name), badge: 'accounts:secret-3' },
  { event: 'world:update', who: p => p.world.ownerId, when: p => asks(p.patch.name), badge: 'accounts:secret-3' },
  { event: 'prop:use', who: p => p.player.id, when: p => p.prop.type === 'core:portal' && leadsHere(p), badge: 'accounts:secret-4' },
  { event: 'accounts:place', who: p => p.userId, when: p => p.mark === 'amalgam-office', badge: 'accounts:secret-5' },
  { event: 'prop:use', who: p => p.player.id, when: p => p.prop.type === 'core:vending', key: 'drinks', mark: p => p.prop.id },
  { event: 'hunt:given', who: p => p.from, badge: 'accounts:secret-7' },
  { event: 'hunt:finale', who: p => p.userId, badge: 'accounts:secret-8' },
];
