// The world "The Chutes". Two people build it, see shared/site.js for who builds where. Owner: L14, frozen, except `version`: raise it by one after every change to the world.
import { SLUG } from '../shared/ids.js';
import { SIZE, SPAWN } from '../shared/site.js';
import { VERSION as chutesVersion, ENV, chutes } from './world/chutes.js';
import { VERSION as garageVersion, garage } from './world/garage.js';

export default function (reg) {
  reg.templates.add({
    id: 'race:chutes', title: 'The Chutes', hidden: true, size: SIZE,
    version: chutesVersion * 1000 + garageVersion,
    blurb: 'Where the coins run down between the worlds. One mile of chute, and a garage full of carts that ran away.',
    system: { slug: SLUG, name: 'The Chutes' },
    env: ENV,
    rules: { build: 'none', maxPlayers: 40, voidY: -20 },
    generate(w) {
      chutes(w);
      garage(w);
      w.spawn(...SPAWN);
    },
  });
}
