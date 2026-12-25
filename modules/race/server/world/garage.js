// The garage and its yard: everything inside YARD of shared/site.js. Runs in the generator thread: pure and deterministic. Owner: W14.3.
//
// Looking north from the spawn: the row of carts, the start signs, the open yard and behind its fence the tracks. Looking back: three wide mouths of a brick
// hall, the turntable in the light on the left, the door to the city on the right, and the six carts on show along the back wall.
import { SLUG } from '../../shared/ids.js';
import { BODIES, SHOWN } from '../../shared/defs/carts.js';
import { BAY, DOOR, G, YARD } from '../../shared/site.js';

/** Raise it after every change here, or old worlds keep the old garage. */
export const VERSION = 6;

const HALL = { x0: 226, x1: 286, z0: 443, z1: 471, h: 11 };          // walls at these cells, h: cells of air inside
const ISLANDS = [[214, 397], [298, 397]];                            // round which one learns to swing the back out
const LANE = { r: 13, from: 8 };                                     // of the painted ring around an island

export function garage(w) {
  const c = (id, shape, rot, flip) => w.block(id.includes(':') ? id : `core:${id}`, shape, rot, flip);
  yard(w, c);
  hall(w, c);
  inside(w, c);
  shops(w, c);
  w.prop('core:portal', DOOR.x, G, DOOR.z, { yaw: DOOR.yaw, data: { world: 'overglass', accent: '#ffd27a' } });
  w.prop('race:bay', BAY.x, G, BAY.z, { yaw: BAY.yaw });
  w.mark(`${SLUG}-bay`, BAY.x, G, BAY.z - 5, { yaw: Math.PI });
  w.mark('hunt-chute', 219, G, 440, { yaw: 1.78, w: 4, h: 4, d: 4 });                    // the shut chute of the Hunt: 4 m around it stay free
}

// ── the yard ────────────────────────────────────────────────────────────
function yard(w, c) {
  const { x0, x1, z0, z1 } = YARD, y = G - 1;
  w.box(x0, G, z0, x1, G + 40, z1, 0);
  w.box(x0, y, z0, x1, y, z1, c('asphalt'));
  // Patches of older asphalt, so that a hundred metres of it do not look poured yesterday.
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (w.noise.fbm2(x * 0.045, z * 0.045) > 0.22) w.set(x, y, z, c('asphalt-old'));
  w.box(236, y, 424, 276, y, 442, c('paving-dark'));                                    // where people arrive and stand
  w.box(236, y, 424, 276, y, 424, c('kerb')); w.box(236, y, 424, 236, y, 442, c('kerb')); w.box(276, y, 424, 276, y, 442, c('kerb'));
  for (let i = 0; i < 5; i++) {                                                         // the five places of the row
    const x = 256 + (i - 2) * 5;
    for (const at of [x - 2, x + 1]) w.box(at, y, 419, at, y, 423, c('road-white'));
    w.box(x - 1, y, 423, x, y, 423, c('road-yellow'));
  }
  // The two islands with a painted lane around each, and a dashed line between them: a figure one can drive all day.
  for (const [ix, iz] of ISLANDS) {
    for (let x = ix - 16; x <= ix + 16; x++) for (let z = iz - 16; z <= iz + 16; z++) {
      if (x < x0 + 1 || x > x1 - 1 || z < z0 + 1) continue;
      const d = Math.hypot(x + 0.5 - ix, z + 0.5 - iz), a = Math.atan2(z + 0.5 - iz, x + 0.5 - ix), dash = Math.floor((a + Math.PI) / Math.PI * 14) % 2;
      if (Math.abs(d - LANE.r) < 0.55 && dash) w.set(x, y, z, c('road-white'));
      if (d < 4.6) w.set(x, G, z, d < 3.6 ? c('grass-dusk', 'slab') : c('barrier', 'slab'));
    }
    w.prop('core:tree-plane', ix, G + 0.5, iz, { yaw: ix });
    for (const [dx, dz] of [[-2.4, 1.6], [2.2, 2], [0.4, -2.6]]) w.prop('core:bush-flower', ix + dx, G + 0.5, iz + dz, { yaw: dx });
  }
  for (let x = 232; x < 280; x += 6) w.box(x, y, 384, x + 2, y, 384, c('road-yellow'));
  // The fence: low enough to look over, with lamps on it. Nobody drives into a race by mistake.
  const rail = (ax, az, bx, bz) => { w.box(ax, G, az, bx, G, bz, c('barrier')); };
  rail(x0, z0, x1, z0); rail(x0, z0, x0, 440); rail(x1, z0, x1, 440);
  for (let x = x0; x <= x1; x += 12) { w.box(x, G, z0, x, G + 1, z0, c('steel-dark')); w.set(x, G + 2, z0, c('lamp-sodium', 'slab')); }
  for (let z = z0 + 14; z < 440; z += 14) for (const x of [x0, x1]) { w.box(x, G, z, x, G + 1, z, c('steel-dark')); w.set(x, G + 2, z, c('lamp-sodium', 'slab')); }
  // None of them in the middle: there it stood in the word on the tower for everybody who arrives.
  for (const [x, z, yaw] of [[232, 414, 0.6], [280, 414, -0.6], [222, 436, 0.9], [290, 436, -0.9], [246, 377, 0]]) w.prop('core:lamp-street', x, G, z, { yaw });
  for (const [x, z] of [[233, 428], [279, 428]]) stack(w, x, z);
}
/** A pile of tyres, as they stand at every corner that has been hit once. */
function stack(w, x, z) { for (const [dx, dz] of [[0, 0], [0.95, 0.2], [0.4, 0.95]]) w.prop('core:barrel', x + dx, G, z + dz, { data: { color: '#2a2832' } }); }

// ── the hall ────────────────────────────────────────────────────────────
function hall(w, c) {
  const { x0, x1, z0, z1, h } = HALL, top = G + h;
  w.box(x0, G - 1, z0, x1, G - 1, z1, c('floor-diner'));
  w.box(x0, G, z0, x1, top, z1, c('brick-teal'));
  w.box(x0 + 1, G, z0 + 1, x1 - 1, top - 1, z1 - 1, 0);
  w.box(x0, G, z0, x0, G, z1, c('granite')); w.box(x1, G, z0, x1, G, z1, c('granite')); w.box(x0, G, z1, x1, G, z1, c('granite'));
  w.box(x0, top, z0, x1, top, z1, c('steel-dark')); w.box(x0, top + 1, z0, x1, top + 1, z1, c('concrete-dark'));
  // Three mouths. The left and the right one are where the turntable and the door stand.
  for (const [a, b] of [[229, 247], [250, 262], [265, 283]]) {
    w.box(a, G, z0, b, G + 6, z0, 0);
    w.box(a, G + 7, z0, b, G + 7, z0, c('hazard'));
    w.box(a, G + 7, z0 + 1, b, G + 8, z0 + 1, c('shutter'));                            // rolled up, since they ran away
    w.box(a, G - 1, z0, b, G - 1, z0, c('hazard'));
    w.box(a, G + 8, z0 - 1, b, G + 8, z0 - 1, c('neon-ember', 'post'));
  }
  for (const x of [227, 248, 263, 284]) { w.box(x, G, z0 - 1, x + 1, G + 7, z0 - 1, c('steel-dark')); w.box(x, G + 3, z0 - 2, x + 1, G + 3, z0 - 2, c('lamp-warm', 'slab')); }
  // The board over the mouths.
  w.box(x0 + 6, top + 1, z0, x1 - 6, top + 11, z0, c('enamel-ink'));
  for (const y of [top + 1, top + 11]) w.box(x0 + 6, y, z0, x1 - 6, y, z0, c('bulbs-chase'));
  for (const x of [x0 + 6, x1 - 6]) w.box(x, top + 1, z0, x, top + 11, z0, c('bulbs-chase'));
  const { width } = w.text('GARAGE', 0, G + 60, z0, 0, { dir: 2 });
  w.text('GARAGE', Math.round((x0 + x1) / 2 + (width - 1) / 2), top + 3, z0 - 1, c('neon-bulb'), { dir: 2 });
  for (const x of [x0 + 10, x1 - 10]) w.line([x, top + 2, z0 + 6], [x, top + 9, z0 + 1], 0, c('steel-dark'));
  // Three chutes come out of the roof, as on the hall in the city, and go down behind it.
  [['glass-ember', 'neon-ember', 236], ['glass-amber', 'neon-bulb', 256], ['glass-teal', 'neon-teal', 276]].forEach(([glass, neon, x], i) => {
    const at = t => [Math.round(x + Math.sin(t * 4 + i) * 3), Math.round(top + 3 + Math.sin(Math.min(1, t / 0.75) * Math.PI) * (8 + i * 3) - Math.max(0, t - 0.75) * 56), Math.round(z0 + 10 + Math.min(1, t / 0.75) * 21)];
    for (let s = 0; s < 18; s++) w.line(at(s / 18), at((s + 1) / 18), 1.4, c(glass));
    for (let s = 0; s <= 40; s++) w.set(...at(s / 40), c(neon, 'post'));
  });
  w.box(YARD.x0, G, z1 + 1, YARD.x1, G + 3, z1 + 1, c('brick-soot'));
}

function inside(w, c) {
  const { x0, x1, z0, z1, h } = HALL, top = G + h, back = z1 - 1;
  for (let x = x0 + 6; x < x1; x += 12) { w.box(x, top - 1, z0 + 1, x, top - 1, back, c('iron')); for (const z of [z0 + 6, z0 + 13, z0 + 20]) { w.set(x, top - 2, z, c('iron', 'post')); w.box(x - 1, top - 3, z, x + 1, top - 3, z, c('lamp-warm', 'slab', 0, true)); } }
  // The back wall behind the carts on show: a curtain of the old theatre, and light from above.
  w.box(x0 + 3, G, back, x1 - 3, G + 6, back, c('velvet-plum')); w.box(x0 + 3, G + 7, back, x1 - 3, G + 7, back, c('bulbs'));
  w.box(x0 + 3, G - 1, back - 5, x1 - 3, G - 1, back - 5, c('road-yellow')); w.box(x0 + 3, G - 1, back - 4, x1 - 3, G - 1, back, c('parquet'));
  BODIES.forEach((b, i) => w.prop(SHOWN, 235.5 + i * 8.2, G, back - 2.4, { yaw: Math.PI, data: { body: b.id } }));
  // The ring on the floor that says: here.
  for (let x = BAY.x - 6; x <= BAY.x + 6; x++) for (let z = BAY.z - 6; z <= BAY.z + 6; z++) { const d = Math.hypot(x + 0.5 - BAY.x, z + 0.5 - BAY.z); if (d > 3.5 && d < 4.4) w.set(x, G - 1, z, c('road-yellow')); }
  // East: tools and paint. West: a bench, and what the owners of the shops would like to know.
  w.box(x1 - 1, G + 1, z0 + 4, x1 - 1, G + 4, z0 + 18, c('corkboard')); w.box(x1 - 2, G, z0 + 4, x1 - 2, G, z0 + 18, c('plank-walnut')); w.box(x1 - 1, G + 5, z0 + 4, x1 - 1, G + 5, z0 + 18, c('lamp-warm', 'slab'));
  ['neon-rose', 'neon-teal', 'neon-ember', 'neon-sky', 'neon-bulb'].forEach((id, i) => w.set(x1 - 1, G + 2 + i % 2, z0 + 6 + i * 3, c(id, 'post')));
  ['paint-ember', 'paint-teal', 'paint-rose', 'paint-sky', 'paint-bulb', 'paint-paper'].forEach((id, i) => w.set(x1 - 2, G + 1, z0 + 5 + i * 2, c(id, 'slab')));
  for (const [i, label] of ['TYRES', 'MORE TYRES', 'BELLS', 'ONE DUCK'].entries()) w.prop('core:crate', x0 + 2, G, z0 + 9 + i * 1.7, { yaw: 0.2 - i * 0.13, data: { label } });
  stack(w, x1 - 3.4, z0 + 21);
  // Somebody works here at night, and sits down in between.
  w.prop('core:table', x0 + 8.5, G, z0 + 13); w.prop('core:chair', x0 + 7, G, z0 + 13.2, { yaw: Math.PI / 2 }); w.prop('core:chair', x0 + 10.1, G, z0 + 12.6, { yaw: -Math.PI / 2 + 0.3 });
  w.prop('core:crate', x0 + 8.3, G, z0 + 15.2, { yaw: 0.35, data: { label: 'KETTLE' } });
  w.prop('core:bench', x0 + 1.8, G, z0 + 5, { yaw: Math.PI / 2 });
  [['MISSING', 'One swan. White, proud. Last seen passing the ballroom, on the road, at speed.'], ['HAVE YOU SEEN IT?', 'Milk float. Left at four in the morning. The milk was still on it.'], ['TO WHOM IT CONCERNS', 'All carts here drive exactly alike. We have measured. Choose the one that makes you laugh.']]
    .forEach(([title, text], i) => w.prop('core:notice-board', x0 + 2, G, z0 + 17 + i * 3, { yaw: Math.PI / 2, data: { title, text } }));
}

// ── the shops along both sides ──────────────────────────────────────────
/** Closed for the evening. Before each stands the empty plinth of a ride that has gone. */
function shops(w, c) {
  const rows = [
    [YARD.x0 + 1, 1, [[404, 'brick-red', 'awning-red', 'TEA AND TOAST'], [417, 'brick-cream', 'awning-teal', 'PLUMBER'], [430, 'brick-ochre', 'awning-ink', 'DAIRY']]],
    [YARD.x1 - 1, 3, [[404, 'brick-rose', 'awning-ink', 'BALLROOM'], [417, 'brick-brown', 'awning-red', 'GARDENS'], [430, 'brick-white', 'awning-teal', 'FUN FAIR']]],
  ];
  for (const [x, dir, list] of rows) {
    const inward = dir === 1 ? 1 : -1, front = x + inward * 5, yaw = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    list.forEach(([z, wall, awning, name], i) => {
      const high = 7 + (i * 5 + (dir === 1 ? 0 : 2)) % 4, z2 = z + 11;
      w.box(x, G, z, front, G + high, z2, c(wall)); w.box(x, G + high + 1, z, front, G + high + 1, z2, c('limestone', 'slab'));
      w.box(front, G + 1, z + 1, front, G + 2, z + 4, c('window-warm')); w.box(front, G + 1, z + 8, front, G + 2, z + 10, c('window-dark'));
      w.box(front, G, z + 5, front, G + 2, z + 6, c('plank-walnut')); w.box(front, G + 5, z + 2, front, G + 5, z + 3, c(i % 2 ? 'window-warm' : 'window-dark')); w.box(front, G + 5, z + 8, front, G + 5, z + 9, c(i % 2 ? 'window-dark' : 'window-rose'));
      w.box(front + inward, G + 3, z, front + inward, G + 3, z2, c(awning, 'slope', dir === 1 ? 3 : 1));
      w.prop('core:marquee', front + (inward > 0 ? 1 : 0), G + 3.75, z + 6, { yaw, data: { text: name, color: '#241a38', back: '#ffd27a', frame: '#c4501f' } });
      w.box(front + inward * 2, G, z + 8, front + inward * 3, G, z + 9, c('concrete-warm', 'slab'));
      w.set(front + inward * 3, G, z + 10, c('steel-brushed', 'post'));
    });
  }
}
