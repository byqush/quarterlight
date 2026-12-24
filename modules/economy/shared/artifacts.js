// Twelve things Ida made for herself. Only a fixed number of each will ever exist on this server; every piece has a number and a history.
//   data.edition  how many there can be           data.from  'found' at the Lost & Found stall, 'made' at a workbench
//   data.verb     what Q does                     data.wait  ms until the same piece works again
//   data.ms       how long the effect stays       data.label the label Ida stuck on it
import { POCKET } from './rules.js';

// ── the powers in numbers, the same on both sides ─────────────────────────
export const LAMPS = { apart: 2.4, aside: 0.7, most: 40 };         // metres between two lamps, metres beside the steps
export const GALE = { height: 18, least: 5, half: 1.7, lift: 14, drag: 1.25, warm: 1200 };      // warm: ms in which one can step out of the ring before it blows
export const MOON = { gravity: 3.2, half: 9, high: 11, hangs: 5.6 };
export const REWIND = { back: 8000, step: 500, least: 0.6 };
export const DAWN = { ms: 60000, how: 'let it rise' };             // how: the last line in the history of the Second Dawn

/** 0 before a, 1 after b, smooth in between. */
export const ease = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** The box of a wind and what it does, from the data of its use. Server and browser build it here, so the movement check agrees with the body. */
export const galeBox = d => ({ box: { c: [d.x, d.y + d.height / 2 - 0.5, d.z], h: [GALE.half, d.height / 2 + 0.5, GALE.half] }, props: { push: [0, d.push, 0], drag: GALE.drag } });
export const moonBox = d => ({ box: { c: [d.x, d.y + MOON.high / 2 - 1, d.z], h: [MOON.half, MOON.high / 2 + 1, MOON.half] }, props: { gravity: d.gravity } });

const artifact = (id, title, rarity, price, color, blurb, data) =>
  ({ id: `economy:${id}`, title, blurb, kind: 'artifact', slot: POCKET, rarity, price, color, data: { from: 'found', spend: false, ms: 0, ...data } });

export const ARTIFACTS = [
  artifact('twice-struck-coin', 'The Twice-Struck Coin', 'rare', 900, '#ffd27a', 'Flips a coin as tall as a door. Everybody near sees how it falls, and it is always fair.',
    { edition: 50, from: 'made', verb: 'Flip', wait: 7000, ms: 6500, label: 'SETTLES ARGUMENTS. DOES NOT START THEM.' }),
  artifact('lamplighters-match', 'The Lamplighter\'s Match', 'rare', 1100, '#ff9a4d', 'For two minutes your footsteps leave small lamps behind that light the way for whoever follows.',
    { edition: 40, from: 'made', verb: 'Strike', wait: 180000, ms: 120000, label: 'ONE MATCH. STILL THE SAME ONE.' }),
  artifact('borrowed-gale', 'The Borrowed Gale', 'rare', 1200, '#6aa8ff', 'A column of wind rises where you stand and carries up everybody who steps in.',
    { edition: 30, verb: 'Open', wait: 45000, ms: 20000, label: 'RETURN AFTER USE.' }),
  artifact('private-weather', 'The Private Weather', 'rare', 1000, '#a9d8e6', 'It snows. Only here, only around you, and it is not even cold.',
    { edition: 30, verb: 'Unfold', wait: 90000, ms: 60000, label: 'INDOOR USE PERMITTED.' }),
  artifact('understudy', 'The Understudy', 'epic', 1800, '#d58bff', 'Leaves a copy of you standing where you are. It waves. It is better at parties than you.',
    { edition: 24, verb: 'Introduce', wait: 90000, ms: 90000, label: 'FOR WHEN I AM NOT IN THE MOOD.' }),
  artifact('ovation', 'The Ovation', 'epic', 1600, '#ff4f7b', 'A spotlight falls on the person you look at, and an audience nobody can see stands up and claps.',
    { edition: 24, verb: 'Applaud', wait: 60000, ms: 12000, label: 'POINT AT SOMEBODY ELSE.' }),
  artifact('pocket-moon', 'The Pocket Moon', 'epic', 2400, '#e8e2ff', 'Hangs a small moon over your head. Near it everybody weighs as much as a moth.',
    { edition: 20, verb: 'Hang up', wait: 90000, ms: 30000, label: 'KEEP AWAY FROM TIDES.' }),
  artifact('rewind-crank', 'The Rewind Crank', 'epic', 2200, '#38d6c4', 'Takes you back along your own steps to where you were eight seconds ago.',
    { edition: 20, verb: 'Turn back', wait: 20000, ms: 1600, label: 'WORKS ON PLACES. NOT ON THINGS I SAID.' }),
  artifact('bell-of-here', 'The Bell of Here', 'legendary', 3200, '#ffb13d', 'Everybody in this world hears it, sees a pillar of light where you stand, and can come at once.',
    { edition: 12, verb: 'Ring', wait: 120000, ms: 30000, label: 'RING IF YOU WANT COMPANY. (UNTESTED)' }),
  artifact('paper-door', 'The Paper Door', 'legendary', 3600, '#f5ecdd', 'Unfolds into a doorway to one of your own worlds. Anybody who may enter can walk through.',
    { edition: 12, verb: 'Unfold', wait: 120000, ms: 60000, label: 'LEADS HOME. ANY HOME.' }),
  artifact('long-dusk', 'The Long Dusk', 'legendary', 4000, '#ff7a3d', 'A dimmer switch for the sky. For one minute this world has the last light of the best evening of the year.',
    { edition: 8, verb: 'Turn', wait: 180000, ms: 60000, label: 'DO NOT LEAVE ON OVERNIGHT.' }),
  artifact('second-dawn', 'The Second Dawn', 'unique', 25000, '#fff3cf', 'There is one. It works once. The sun comes up for every world at the same moment, and then it is gone for good.',
    { edition: 1, from: 'made', verb: 'Let it rise', wait: 0, ms: 60000, spend: true, label: 'FOR EVERYBODY.' }),
];
