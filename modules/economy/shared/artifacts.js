// Twelve things Ida made for herself. Only a fixed number of each will ever exist on this server; every piece has a number and a history.
//   data.edition  how many there can be           data.from  'found' at the Lost & Found stall, 'made' at a workbench
//   data.verb     what Q does                     data.wait  ms until the same piece works again
//   data.ms       how long the effect stays       data.label the label Ida stuck on it
import { POCKET } from './rules.js';

const artifact = (id, title, rarity, price, color, blurb, data) =>
  ({ id: `economy:${id}`, title, blurb, kind: 'artifact', slot: POCKET, rarity, price, color, data: { from: 'found', spend: false, ms: 0, ...data } });

export const ARTIFACTS = [
  artifact('twice-struck-coin', 'The Twice-Struck Coin', 'rare', 900, '#ffd27a', 'Flips a coin as tall as a door. Everybody near sees how it falls, and it is always fair.',
    { edition: 50, from: 'made', verb: 'Flip', wait: 5000, ms: 5000, label: 'SETTLES ARGUMENTS. DOES NOT START THEM.' }),
  artifact('lamplighters-match', 'The Lamplighter\'s Match', 'rare', 1100, '#ff9a4d', 'For two minutes your footsteps leave small lamps behind that light the way for whoever follows.',
    { edition: 40, from: 'made', verb: 'Strike', wait: 180000, ms: 120000, label: 'ONE MATCH. STILL THE SAME ONE.' }),
  artifact('borrowed-gale', 'The Borrowed Gale', 'rare', 1200, '#6aa8ff', 'A column of wind rises where you stand and carries up everybody who steps in.',
    { edition: 30, verb: 'Open', wait: 45000, ms: 20000, label: 'RETURN AFTER USE.' }),
  artifact('private-weather', 'The Private Weather', 'rare', 1000, '#a9d8e6', 'It snows. Only here, only around you, and it is not even cold.',
    { edition: 30, verb: 'Unfold', wait: 90000, ms: 60000, label: 'INDOOR USE PERMITTED.' }),
  artifact('understudy', 'The Understudy', 'epic', 1800, '#d58bff', 'Leaves a copy of you standing where you are. It waves. It is better at parties than you.',
    { edition: 24, verb: 'Introduce', wait: 90000, ms: 90000, label: 'FOR WHEN I AM NOT IN THE MOOD.' }),
  artifact('ovation', 'The Ovation', 'epic', 1600, '#ff4f7b', 'A spotlight falls on the person you look at and an unseen house rises to its feet.',
    { edition: 24, verb: 'Applaud', wait: 60000, ms: 12000, label: 'POINT AT SOMEBODY ELSE.' }),
  artifact('pocket-moon', 'The Pocket Moon', 'epic', 2400, '#e8e2ff', 'Hangs a small moon over your head. Near it everybody weighs as much as a moth.',
    { edition: 20, verb: 'Hang up', wait: 90000, ms: 30000, label: 'KEEP AWAY FROM TIDES.' }),
  artifact('rewind-crank', 'The Rewind Crank', 'epic', 2200, '#38d6c4', 'Takes you back along your own steps to where you were eight seconds ago.',
    { edition: 20, verb: 'Turn back', wait: 20000, ms: 1200, label: 'WORKS ON PLACES. NOT ON THINGS I SAID.' }),
  artifact('bell-of-here', 'The Bell of Here', 'legendary', 3200, '#ffb13d', 'Everybody in this world hears it, sees a pillar of light where you stand, and can come at once.',
    { edition: 12, verb: 'Ring', wait: 120000, ms: 30000, label: 'RING IF YOU WANT COMPANY. (UNTESTED)' }),
  artifact('paper-door', 'The Paper Door', 'legendary', 3600, '#f5ecdd', 'Unfolds into a doorway to one of your own worlds. Anybody who may enter can walk through.',
    { edition: 12, verb: 'Unfold', wait: 120000, ms: 60000, label: 'LEADS HOME. ANY HOME.' }),
  artifact('long-dusk', 'The Long Dusk', 'legendary', 4000, '#ff7a3d', 'A dimmer switch for the sky. For one minute this world has the last light of the best evening of the year.',
    { edition: 8, verb: 'Turn', wait: 180000, ms: 60000, label: 'DO NOT LEAVE ON OVERNIGHT.' }),
  artifact('second-dawn', 'The Second Dawn', 'unique', 25000, '#fff3cf', 'There is one. It works once. The sun comes up for every world at the same moment, and then it is gone for good.',
    { edition: 1, from: 'made', verb: 'Let it rise', wait: 0, ms: 60000, spend: true, label: 'FOR EVERYBODY.' }),
];
