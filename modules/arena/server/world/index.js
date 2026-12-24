// The breaker yard. Frozen: every place is built by its owner in a file of its own, inside its box of shared/plan.js. After a change that is meant to last raise VERSION
// in YOUR file: the version of the world is their sum. (Test servers always build it anew.)
import * as yard from './yard.js';
import * as shed from './shed.js';
import * as pit from './pit.js';
import * as rings from './rings.js';
import * as press from './press.js';
import { SLUG, TEMPLATE, TRACK } from '../../shared/ids.js';
import { SIZE, SPAWN } from '../../shared/plan.js';

const PLACES = [yard, shed, pit, rings, press];        // yard first: ground and heaps, into which the others are set

export const breakers = {
  id: TEMPLATE, title: 'The Breakers', version: PLACES.reduce((n, p) => n + p.VERSION, 0), size: SIZE, hidden: true,
  blurb: 'The yard where old arcades are broken up. The machines that do it can be broken as well.',
  system: { slug: SLUG, name: 'The Breakers' },
  env: { time: 19.1, stars: 0.9, clouds: 0.4, zenith: '#141a44', horizon: '#d9663a', ground: '#2a2234', sun: '#ffb27a', sunPower: 0.7, ambient: 0.85, fog: '#33263f', fogDensity: 0.003, wind: [0.8, 0.3], bloom: 1.05, music: TRACK },
  rules: { build: 'none', glide: false, pvp: true, maxPlayers: 40, voidY: -10 },
  generate(w) {
    const b = (id, ...more) => w.block(id.includes(':') ? id : `core:${id}`, ...more);
    for (const place of PLACES) place.build(w, b);
    w.spawn(...SPAWN);
  },
};
