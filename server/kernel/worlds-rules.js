// What a world's settings may contain, and how names become addresses. Pure functions, no database.
import { LIMITS, DEFAULT_ENV, DEFAULT_RULES, MAX_SIZE } from '../../shared/constants.js';
import { must } from '../../shared/schema.js';

const ENV = {
  time: 'num:0..24', cycle: 'num:0..1440', zenith: 'color', horizon: 'color', ground: 'color', sun: 'color', sunPower: 'num:0..4', ambient: 'num:0..3',
  fog: 'color', fogDensity: 'num:0..0.25', stars: 'num:0..2', clouds: 'num:0..1', weather: ['clear', 'rain', 'snow', 'fog', 'embers', 'sand', 'storm'],
  wind: { list: 'num:-5..5', min: 2, max: 2 }, bloom: 'num:0..3', music: 'string:0..64', ambience: 'string:0..64',
};
const RULES = {
  gravity: 'num:0..80', speed: 'num:0.2..4', jump: 'num:0..5', fly: 'bool', glide: 'bool', build: ['owner', 'editors', 'everyone', 'none'], pvp: 'bool',
  maxPlayers: 'int:1..100', voidY: 'num:-512..192',
};
const WORLD = {
  name: `string:1..${LIMITS.worldName}`, blurb: `string:0..${LIMITS.blurb}`, visibility: ['private', 'unlisted', 'public'],
  tags: { list: 'string:1..24', max: 8 }, spawn: { list: 'num:-1000..1000', min: 3, max: 4 },
};
const NICE = { sunPower: 'sun power', fogDensity: 'fog density', maxPlayers: 'the number of players', voidY: 'the depth of the void' };

/** Checks only the keys that are there. Unknown keys are dropped, a wrong value throws a sentence for the player. */
function clean(schema, patch) {
  const out = {};
  for (const key of Object.keys(schema)) {
    if (patch?.[key] === undefined) continue;
    const label = NICE[key] ?? key;
    out[key] = must({ [label]: schema[key] }, { [label]: patch[key] })[label];
  }
  return out;
}

export const cleanEnv = patch => clean(ENV, patch);
export const cleanRules = patch => clean(RULES, patch);

/** The part of a world its wright may change. env and rules stay partial: only the values that were given. */
export function cleanWorld(patch) {
  const out = clean(WORLD, patch);
  if (out.tags) out.tags = [...new Set(out.tags.map(t => t.toLowerCase()))];
  if (out.spawn) out.spawn = [...out.spawn, 0].slice(0, 4);
  if (patch.env) out.env = cleanEnv(patch.env);
  if (patch.rules) out.rules = cleanRules(patch.rules);
  return out;
}

export const fullEnv = (...parts) => Object.assign({}, DEFAULT_ENV, ...parts);
export const fullRules = (...parts) => Object.assign({}, DEFAULT_RULES, ...parts);

/** Size in chunks, whole numbers between 1 and the largest allowed. */
export const cleanSize = size => MAX_SIZE.map((max, i) => {
  const n = Math.round(Number(size[i]));
  if (!Number.isFinite(n)) throw new Error(`a world size has three numbers, got ${JSON.stringify(size)}`);
  return Math.max(1, Math.min(max, n));
});

/** "Ann's Café!" becomes "anns-cafe". Names without any usable letter become "world". */
export function slugify(name) {
  const slug = name.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return slug || 'world';
}

const DAY = 86400000;
export const GLOW_DAYS = 14;
export const dayOf = ms => Math.floor(ms / DAY);

/** 0..1 from visitors per day: { day: people }. A visit loses half its light in four days; twenty fresh visitors are almost full light. */
export function glowOf(days, now) {
  let sum = 0;
  for (const [day, people] of days) {
    const age = Math.max(0, now / DAY - day - 1);              // a day starts to fade when it is over
    if (age < GLOW_DAYS) sum += people * 0.5 ** (age / 4) * Math.min(1, GLOW_DAYS - age);
  }
  return Math.round((1 - Math.exp(-sum / 8)) * 1000) / 1000;
}
