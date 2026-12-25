// The city, put together from its parts, and the world below it. Every part is a file with one owner (docs/squads/L12.md); this one only says in which order they build.
import * as groundPart from './city/ground.js';
import * as canalPart from './city/canal.js';
import * as machinePart from './city/machine.js';
import * as cabinetPart from './city/cabinets.js';
import * as housePart from './city/facades.js';
import * as shopPart from './city/shops.js';
import * as furniturePart from './city/furniture.js';
import * as hallPart from './city/halls.js';
import * as lookoutPart from './city/lookout.js';
import * as signPart from './city/sign.js';
import * as plazaPart from './city/plaza.js';
import * as roomPart from './city/rooms.js';
import * as endPart from './city/ends.js';
import * as towerPart from './city/towers.js';
import * as roofPart from './city/roofs.js';
import * as coinwayPart from './city/coinway.js';
import { coin } from './city/coin.js';
import { Plan } from './city/frame.js';
import { marks } from './city/marks.js';
import { PLOTS } from './city/plots.js';
import { underglass } from './below/world.js';

const PARTS = [groundPart, canalPart, machinePart, cabinetPart, housePart, shopPart, furniturePart, hallPart, lookoutPart, signPart, plazaPart, towerPart, roofPart, coinwayPart, roomPart, endPart];
/** A running server keeps its city until this number grows. Every part counts its own changes. */
const VERSION = 2 + PARTS.reduce((sum, part) => sum + (part.VERSION ?? 0), 0);

const { AVENUE, C, FRONT, STREET } = groundPart, { AREA } = lookoutPart;
const LO = Math.floor(C), HI = LO + 1;                     // the two middle columns
const front = t => Math.ceil(Math.sqrt(Math.max(0, FRONT * FRONT - t * t)));

/** Where the big houses stand. t is the distance of the near corner from the axis; the front line follows the ring. */
const HALLS = [
  { build: hallPart.tuppenny, w: 28, d: 26, dir: 1, t: 21, side: 1 },
  { build: hallPart.float, w: 26, d: 26, dir: 1, t: 19, side: -1 },
  { build: hallPart.amalgam, w: 18, d: 14, dir: 0, t: 22, side: 1 },
];

/** Footprint and front left cell of a house of width w whose front looks at the centre. */
function site({ w, d, dir, t, side }) {
  const lo = side > 0 ? HI + t : LO - t - w + 1, hi = lo + w - 1, near = dir < 2 ? LO - front(t) : HI + front(t), far = dir < 2 ? near - d + 1 : near + d - 1;
  const along = dir % 2 === 0, corner = [[lo, near], [near, hi], [hi, near], [near, lo]][dir];
  const open = near + (dir < 2 ? 5 : -5);                                                 // the pavement before the front, where the marks of other squads are
  return { area: along ? [lo, open, hi, far] : [open, lo, far, hi], x: corner[0], z: corner[1], dir };
}

/** The middle, the avenues, the terrace with its view and the plots of the parts stay free of houses. */
function keepFree(plan, size) {
  const m = STREET[1] + 1, lane = AVENUE + 6;
  plan.take(LO - 42, LO - 42, HI + 42, HI + 42);
  plan.take(LO - m, LO - 24, HI + m, HI + 24); plan.take(LO - 24, LO - m, HI + 24, HI + m);
  plan.take(2, LO - lane, size - 3, HI + lane); plan.take(LO - lane, 2, HI + lane, size - 3);
  plan.take(AREA.x0, AREA.z0, AREA.x1, AREA.z1);
  plan.take(HI + 40, LO - 52, AREA.x0, HI + 52);
  for (const area of Object.values(PLOTS)) plan.take(...area);
}

const overglass = {
  id: 'hub:overglass', title: 'Overglass', version: VERSION, size: [12, 5, 12], hidden: true,
  blurb: 'The city around the Glass. Every lit door is somebody\'s world.',
  system: { slug: 'overglass', name: 'Overglass' },
  env: { time: 18.6, fogDensity: 0.0032, stars: 0.8, clouds: 0.4 },
  rules: { build: 'none', maxPlayers: 60 },
  generate(w) {
    const size = w.size[0], plan = new Plan(size), own = name => w.rng.fork(name);        // every part rolls its own dice, so that no change moves the work of another
    groundPart.ground(w);
    canalPart.canal(w, plan, own('canal'));
    coin(w);
    lookoutPart.lookout(w);
    machinePart.machine(w);                                                              // after the terrace: its tunnel comes out behind it
    keepFree(plan, size);
    for (const h of HALLS) { const s = site(h); plan.take(...s.area); h.build(w, plan, s); }
    // two stand out on the north and south avenue, where there is room for a yard and for the tubes
    plan.take(LO - 13, HI + 76, LO - 54, HI + 121); hallPart.breakers(w, plan, { x: LO - 13, z: HI + 121, dir: 1 });
    plan.take(LO - 13, LO - 114, LO - 56, LO - 77); hallPart.chutes(w, plan, { x: LO - 13, z: LO - 77, dir: 1 });
    hallPart.repairShop(w, plan, { x: 254, z: 156, dir: 3 });
    hallPart.market(w, plan, { x: 246, z: 216 });
    signPart.greatSign(w, plan, own('sign'));
    roofPart.wayUp(w, plan, own('way-up'));
    const streets = own('streets'), state = housePart.ringStreet(w, plan, streets);
    housePart.avenues(w, plan, streets, state);
    towerPart.skyline(w, plan, own('skyline'));
    furniturePart.furniture(w, own('furniture'));
    roofPart.roofs(w, plan, own('roofs'));
    coinwayPart.coinway(w, plan, own('coinway'));
    signPart.tapes(w, plan, own('tapes'));
    plazaPart.plaza(w);
    marks(w);
    groundPart.rim(w);
    endPart.ends(w);                                                                     // into the wall where the north and the south avenue end
  },
};

export default function (reg) {
  reg.templates.add(overglass);
  reg.templates.add(underglass);
}
