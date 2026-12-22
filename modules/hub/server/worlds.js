import { ground, rim, AVENUE, C, FRONT, STREET } from './city/ground.js';
import { coin } from './city/coin.js';
import { machine } from './city/machine.js';
import { Plan } from './city/frame.js';
import { avenues, ringStreet, furniture } from './city/facades.js';
import { amalgam, breakers, chutes, float, market, repairShop, tuppenny } from './city/halls.js';
import { AREA, lookout } from './city/lookout.js';
import { plaza } from './city/plaza.js';
import { skyline } from './city/towers.js';

const LO = Math.floor(C), HI = LO + 1;                     // the two middle columns
const front = t => Math.ceil(Math.sqrt(Math.max(0, FRONT * FRONT - t * t)));

/** Where the big houses stand. t is the distance of the near corner from the axis; the front line follows the ring. */
const HALLS = [
  { build: tuppenny, w: 28, d: 26, dir: 1, t: 21, side: 1 },
  { build: float, w: 26, d: 26, dir: 1, t: 19, side: -1 },
  { build: amalgam, w: 18, d: 14, dir: 0, t: 22, side: 1 },
];

/** Footprint and front left cell of a house of width w whose front looks at the centre. */
function site({ w, d, dir, t, side }) {
  const lo = side > 0 ? HI + t : LO - t - w + 1, hi = lo + w - 1, near = dir < 2 ? LO - front(t) : HI + front(t), far = dir < 2 ? near - d + 1 : near + d - 1;
  const along = dir % 2 === 0, corner = [[lo, near], [near, hi], [hi, near], [near, lo]][dir];
  return { area: along ? [lo, near, hi, far] : [near, lo, far, hi], x: corner[0], z: corner[1], dir };
}

const overglass = {
  id: 'hub:overglass', title: 'Overglass', version: 1, size: [12, 5, 12], hidden: true,
  blurb: 'The city around the Glass. Every lit door is somebody\'s world.',
  system: { slug: 'overglass', name: 'Overglass' },
  env: { time: 18.6, fogDensity: 0.0032, stars: 0.8, clouds: 0.4 },
  rules: { build: 'none', maxPlayers: 60 },
  generate(w) {
    const size = w.size[0], plan = new Plan(size), random = w.rng;
    ground(w);
    machine(w);
    coin(w);
    lookout(w);
    // the middle, the avenues, the terrace and its view stay free of houses
    const m = STREET[1] + 1, lane = AVENUE + 6;
    plan.take(LO - 42, LO - 42, HI + 42, HI + 42);
    plan.take(LO - m, LO - 24, HI + m, HI + 24); plan.take(LO - 24, LO - m, HI + 24, HI + m);
    plan.take(2, LO - lane, size - 3, HI + lane); plan.take(LO - lane, 2, HI + lane, size - 3);
    plan.take(AREA.x0, AREA.z0, AREA.x1, AREA.z1);
    plan.take(HI + 40, LO - 52, AREA.x0, HI + 52);
    for (const h of HALLS) { const s = site(h); plan.take(...s.area); h.build(w, plan, s); }
    // two stand out on the north and south avenue, where there is room for a yard and for the tubes
    plan.take(LO - 13, HI + 76, LO - 54, HI + 121); breakers(w, plan, { x: LO - 13, z: HI + 121, dir: 1 });
    plan.take(LO - 13, LO - 114, LO - 56, LO - 77); chutes(w, plan, { x: LO - 13, z: LO - 77, dir: 1 });
    repairShop(w, plan, { x: 254, z: 156, dir: 3 });
    market(w, plan, { x: 246, z: 216 });
    const state = ringStreet(w, plan, random);
    avenues(w, plan, random, state);
    skyline(w, plan, random);
    furniture(w, random);
    plaza(w);
    rim(w);
  },
};

export default function (reg) {
  reg.templates.add(overglass);
}
