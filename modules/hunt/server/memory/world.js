// The Repair Shop: the workshop, four memories and her corner. Owner: W13.3. Not served to browsers.
//
// Seen from above, north is up. X counts from X0, the pier runs west into the open sea.
//
//        launderette   corner   hall
//   sea  ----pier---- [ workshop ] van
//
// The same person lives in all four memories. What she always does is built with her(), so that it cannot differ by accident.
import { SHAPE } from '../../../../shared/cells.js';
import { ROOMS, X0 as X, FLOOR as F } from '../../shared/defs/memory.js';
import { PROP } from '../../shared/ids.js';
import { TAPE } from '../../shared/defs/common.js';

const { SLAB, POST, PANEL, PLATE } = SHAPE;
const NORTH = 0, WEST = Math.PI / 2, SOUTH = Math.PI, EAST = -Math.PI / 2;      // yaw of a thing on the wall that lies there: its front looks into the room
const HOUR = '6:36';
const roomOf = id => ROOMS.find(r => r.id === id);

/** The grey of the last room and what it becomes, cell by cell, when it is right. server/memory.js exchanges them. */
export const GREY_TO_WARM = [['plaster-grey', 'wallpaper-rose'], ['plate-ash', 'plank-walnut'], ['concrete', 'herringbone'], ['concrete-dark', 'plank-ebony'], ['paint-fog', 'plank-cherry'], ['window-dark', 'window-warm']];
export const CORNER_CELLS = { x0: X + 60, y0: F - 1, z0: 49, x1: X + 67, y1: F + 4, z1: 61 };

export const repairShop = {
  id: 'hunt:repair-shop', title: 'The Repair Shop', version: 6, size: [6, 1, 4], hidden: true,
  blurb: 'The workshop of Ida Arkwright. Everything is labelled except the reason.',
  system: { slug: 'repair-shop', name: 'The Repair Shop', visibility: 'public' },
  env: { time: 18.9, zenith: '#070b20', horizon: '#c4553a', ground: '#0b0d18', fog: '#1a1626', fogDensity: 0.011, ambient: 0.4, clouds: 0.25, stars: 0.8, wind: [0.3, 0.1], bloom: 1, ambience: '' },
  rules: { build: 'none', fly: false, glide: false, pvp: false, voidY: -8, maxPlayers: 40 },

  generate(w) {
    const b = (name, ...how) => w.block(`core:${name}`, ...how);
    const label = (text, x, y, z, yaw, size = 0.16, color = TAPE.ink) => w.prop(PROP.label, x, y, z, { yaw, data: { text, size, color } });
    sea(w, b);
    pavilion(w, b);
    workshop(w, b, label);
    pier(w, b, label);
    launderette(w, b, label);
    hall(w, b, label);
    van(w, b, label);
    corner(w, b);
    for (const r of ROOMS) w.prop('hunt:screen-door', r.door[0], F, r.door[1], { yaw: r.door[2], data: { room: r.id, title: r.title, color: r.color } });
    w.spawn(X + 64, F, 74.6, 0);
    w.mark('bench', X + 64, F, 72.6, { yaw: 0 });
    w.mark('shutter', X + 64, F, 64.4, { yaw: 0 });
    w.mark('_evening', X + 64, F, 59.4, { yaw: 0 });
  },
};

/** Walls, floor and ceiling of a room; the numbers are its inside. */
function shell(w, [x0, z0, x1, z1], h, { floor, wall, low, ceiling }) {
  w.box(x0 - 1, F - 1, z0 - 1, x1 + 1, F - 1, z1 + 1, floor);
  w.hollow(x0 - 1, F, z0 - 1, x1 + 1, F + h, z1 + 1, wall, 0);
  if (low) for (let y = F; y < F + low.length; y++) ring(w, x0 - 1, z0 - 1, x1 + 1, z1 + 1, y, low[y - F]);
  w.box(x0, F, z0, x1, F, z1, 0);                                         // hollow() also closes the bottom
  w.box(x0 - 1, F + h, z0 - 1, x1 + 1, F + h, z1 + 1, ceiling);
}
function ring(w, x0, z0, x1, z1, y, c) {
  w.box(x0, y, z0, x1, y, z0, c); w.box(x0, y, z1, x1, y, z1, c); w.box(x0, y, z0, x0, y, z1, c); w.box(x1, y, z0, x1, y, z1, c);
}

/** What is the same wherever she has been. Every place says where its things stand, never how. door: where one comes in. */
function her(w, { clock, cups, seat, door, lamps, cabinet }) {
  const [sx, sz, kind, color] = seat;
  w.prop('hunt:clock', ...clock.slice(0, 3), { yaw: clock[3], data: { time: HOUR } });
  w.prop('hunt:cups', ...cups.slice(0, 3), { yaw: cups[3], data: { n: 2, color: cups[4] } });
  w.prop('hunt:seat', sx, F, sz, { yaw: Math.atan2(door[0] - sx, door[1] - sz), data: { kind, color } });
  for (const [kindOf, x, y, z, yaw] of lamps ?? []) w.prop('hunt:lamp', x, y, z, { yaw, data: { kind: kindOf, on: kindOf === 'bench' } });
  const [cx, cz, yaw, data] = cabinet;
  w.prop('hunt:cabinet', cx, F, cz, { yaw, data: { ...data, coin: true } });
}

// ── the sea and the house by the sea ──────────────────────────────────────
function sea(w, b) {
  const [, , sz] = w.size, shore = X + 50;
  w.box(0, 0, 0, shore, 0, sz - 1, b('basalt'));
  w.box(0, 1, 0, shore, 4, sz - 1, b('ink'));
}
/** The back of the workshop, as one sees it from the pier: a boarded pavilion with its shutters closed for the winter. */
function pavilion(w, b) {
  const [, , sz] = w.size, x = X + 51, top = F + 11;
  w.box(x, 0, 0, x + 1, F - 1, sz - 1, b('stone-brick-dark'));
  w.box(x, F, 0, x + 1, top, sz - 1, b('plank-white'));
  w.box(x - 1, F - 1, 0, x - 1, F - 1, sz - 1, b('deck'));
  for (let z = 4; z < sz - 4; z += 6) {
    if (Math.abs(z + 1 - 64) < 6) continue;
    w.box(x, F + 1, z, x, F + 3, z + 2, b('plank-teal'));
    w.box(x, F + 6, z, x, F + 8, z + 2, b('window-dark'));
  }
  w.box(x - 1, F + 5, 0, x - 1, F + 5, sz - 1, b('awning-teal', SHAPE.SLOPE, 1));
  w.box(x, top + 1, 0, x + 1, top + 1, sz - 1, b('roof-slate', SLAB));
}

// ── the workshop ──────────────────────────────────────────────────────────
function workshop(w, b, label) {
  const x0 = X + 53, z0 = 62, x1 = X + 74, z1 = 79, h = 6;
  shell(w, [x0, z0, x1, z1], h, { floor: b('plank-walnut'), wall: b('plaster-dusk'), low: [b('plank-walnut'), b('plywood'), b('plywood'), b('plank-walnut')], ceiling: b('plank-ebony') });
  w.box(x0 + 3, F - 1, z0 + 4, x1 - 3, F - 1, z1 - 3, b('herringbone'));
  for (let x = x0 + 2; x < x1; x += 5) w.box(x, F + h - 1, z0, x, F + h - 1, z1, b('plank-walnut', SLAB, 0, true));
  // the two walls towards the north are two cells thick, so that a doorway is a small passage and not a hole
  w.box(x0 - 1, F, 60, x1 + 1, F + h, 60, b('plank-ebony'));
  for (const x of [55, 70]) w.box(X + x, F, 60, X + x + 2, F + 2, 61, 0);
  for (const x of [55, 70]) w.box(X + x, F - 1, 60, X + x + 2, F - 1, 61, b('brass'));
  w.box(X + 62, F, 60, X + 65, F + 2, 61, 0);
  w.box(X + 51, F, 63, X + 52, F + 2, 65, 0); w.box(X + 51, F - 1, 63, X + 52, F - 1, 65, b('brass'));
  w.box(X + 75, F, 63, X + 76, F + 2, 65, 0); w.box(X + 75, F - 1, 63, X + 76, F - 1, 65, b('brass'));

  w.prop('hunt:workbench', X + 64, F, 69.6);
  w.prop('hunt:shade', X + 64, F + 2.75, 69.6);
  w.prop('hunt:kettle', X + 66.4, F + 0.92, 69.45, { yaw: 0.5 });
  label('HAMMER', X + 62.3, F + 0.62, 70.07, 0, 0.13); label('OTHER HAMMER (PERSUASIVE)', X + 63.9, F + 0.62, 70.07, 0, 0.13); label('KETTLE, MOSTLY', X + 66.2, F + 0.62, 70.07, 0, 0.13);

  // west: what she needs. east: what others brought
  for (const [z, words] of [[70, 'FUSES'], [73.2, 'MORE FUSES'], [76.4, 'NOT FUSES']]) { w.prop('hunt:drawers', X + 53, F, z, { yaw: WEST }); label(words, X + 53.05, F + 2.5, z, WEST, 0.24); }
  w.prop('hunt:odds', X + 75, F, 70, { yaw: EAST }); label('WORKS IF YOU ARE NICE TO IT', X + 74.95, F + 2.5, 70, EAST, 0.2);
  w.prop('hunt:tools', X + 75, F + 1, 73.4, { yaw: EAST, data: { board: '#3b7672' } }); label('PUT IT BACK', X + 74.95, F + 2.7, 73.4, EAST, 0.2, TAPE.rose);
  w.prop('core:crate', X + 73.9, F, 73.1, { yaw: 0.1, scale: 0.8, data: { label: 'SCREWS' } });
  w.prop('core:crate', X + 73.8, F, 74.1, { yaw: -0.15, scale: 0.7, data: { label: 'STRAY' } });

  // what is being mended, and where one sits to mend it
  w.prop('hunt:cabinet', X + 57.4, F, 75.2, { yaw: 2.2, data: { color: '#2c5348', name: 'PICKET', open: true } }); label('PATIENT. DO NOT WAKE.', X + 53.05, F + 2.95, 76.4, WEST, 0.24, TAPE.rose);
  w.prop('hunt:washer', X + 73.9, F, 76.6, { yaw: EAST, data: { phase: 2.1 } }); label('NOT MINE. STILL FIXED IT.', X + 74.95, F + 2.1, 76.6, EAST, 0.2);
  w.prop('hunt:folding-table', X + 71.9, F, 69.4, { yaw: 1.3, data: { color: '#a87b4b' } });
  w.prop('hunt:kettle', X + 71.8, F + 0.78, 69.2, { yaw: 2.4 });
  w.prop('hunt:stool', X + 65.4, F, 71.2); w.prop('hunt:stool', X + 62.6, F, 71.4, { yaw: 1 });
  w.prop('core:lamp-wall', X + 60.5, F + 3, 62, { yaw: NORTH }); w.prop('core:lamp-wall', X + 67.5, F + 3, 62, { yaw: NORTH });
  label('MEMORIES. WIPE YOUR FEET.', X + 64, F + 4.9, 62.05, NORTH, 0.42, TAPE.teal);

  // south: the way out, and the way on
  w.prop('core:portal', X + 69.4, F, 79.1, { yaw: SOUTH, scale: 0.92, data: { world: 'overglass', accent: '#38d6c4' } });
  w.prop('hunt:small-door', X + 58, F, 80, { yaw: SOUTH }); label('NOT FINISHED', X + 58, F + 2.42, 79.95, SOUTH, 0.22);
  w.prop('core:lamp-wall', X + 56.6, F + 2, 80, { yaw: SOUTH });
  w.prop('core:barrel', X + 54, F, 79, { data: { color: '#2f6f6d' } }); label('RAIN, FROM THE ROOF', X + 54, F + 1.3, 79.95, SOUTH, 0.13);
  label('BACK IN A MINUTE', X + 64, F + 2.4, 79.95, SOUTH, 0.42, TAPE.teal);

  w.prop('hunt:shutter', X + 64, F, 62.02);
}

// ── the last day of summer ────────────────────────────────────────────────
function pier(w, b, label) {
  const x0 = X + 12, x1 = X + 50, deck = b('driftwood'), leg = b('log-pine', POST);
  w.box(x0, F - 1, 62, x1, F - 1, 66, deck);
  w.box(x0, F - 1, 58, x0 + 10, F - 1, 70, deck);                          // the head of the pier, wider
  for (let x = x0; x <= x1; x += 5) for (const z of [62, 66]) w.box(x, 1, z, x, F - 2, z, leg);
  for (const [x, z] of [[0, 58], [10, 58], [0, 70], [10, 70], [5, 58], [5, 70]]) w.box(x0 + x, 1, z, x0 + x, F - 2, z, leg);
  for (const [x, z, rot] of [[30, 61, 0], [30, 67, 2], [16, 57, 0], [16, 71, 2]]) w.box(X + x, 2, z, X + x, F - 1, z, b('rungs', PANEL, (rot + 2) & 3));   // whoever falls in climbs out
  // the railing: open where the ladders are
  for (let x = 24; x < 50; x += 2) for (const z of [62.1, 66.9]) if (x !== 30) w.prop('core:fence', X + x + 1, F, z);
  for (let x = 12; x < 22; x += 2) for (const z of [58.1, 70.9]) if (x !== 16) w.prop('core:fence', X + x + 1, F, z);
  for (let z = 59; z < 71; z += 2) w.prop('core:fence', X + 12.1, F, z, { yaw: Math.PI / 2 });
  for (const z of [59, 61, 68, 70]) w.prop('core:fence', X + 22.9, F, z, { yaw: Math.PI / 2 });
  // one string of lamps on the left, all the way to the end: the eye walks along it
  for (let x = 26; x <= 50; x += 8) w.box(X + x, F, 62, X + x, F + 3, 62, b('iron', POST));
  for (let x = 30; x <= 46; x += 8) w.prop('hunt:bulb-string', X + x + 0.5, F + 3.9, 62.5);
  w.box(X + 18, F, 62, X + 18, F + 3, 62, b('iron', POST));
  w.prop('hunt:bulb-string', X + 22.5, F + 3.9, 62.5);

  // the wind shelter at the head: three walls and a roof, open towards the land
  w.box(X + 12, F, 67, X + 12, F + 2, 70, b('plank-white')); w.box(X + 13, F, 70, X + 15, F + 2, 70, b('plank-white'));
  w.box(X + 12, F + 3, 66, X + 15, F + 3, 71, b('roof-teal', SLAB));
  w.box(X + 15, F, 70, X + 15, F + 2, 70, b('plank-teal')); w.box(X + 12, F, 67, X + 12, F + 2, 67, b('plank-teal'));
  her(w, {
    door: [X + 50, 64.5], clock: [X + 13.03, F + 1.55, 68.5, WEST], cups: [X + 13.7, F + 0.78, 67.7, WEST, '#e8e2d2'], seat: [X + 13.8, 69.2, 'canvas', '#2f7b76'],
    cabinet: [X + 14.4, 64.5, WEST, { color: '#a5322f', name: 'NIGHT FERRY', words: 'CONTINUE?', on: true }],
  });
  w.prop('hunt:folding-table', X + 13.75, F, 67.7, { yaw: WEST, data: { color: '#d9d1c2' } });
  w.prop('hunt:footprints', X + 20.3, F, 65.3, { yaw: WEST });
  w.prop('hunt:tape', X + 20.6, F, 59.2, { yaw: 0.6 });
  w.prop('core:crate', X + 21.4, F, 58.9, { yaw: 0.2, scale: 0.7, data: { label: 'NETS' } });
  label('ELEVEN YEARS OLD, SIXTEEN COINS POORER', X + 50.95, F + 3.5, 64.5, EAST, 0.22);
}

// ── Tansy Street ──────────────────────────────────────────────────────────
/** Long and narrow: nine machines in a row lead the eye to the one that is no washing machine. */
function launderette(w, b, label) {
  shell(w, [X + 53, 46, X + 58, 59], 4, { floor: b('floor-diner'), wall: b('tile-white'), low: [b('tile-teal'), b('tile-teal')], ceiling: b('tin-ceiling') });
  w.box(X + 55, F, 60, X + 57, F + 2, 61, 0);
  for (let i = 0; i < 9; i++) w.prop('hunt:washer', X + 53.45, F, 48.6 + i * 1.04, { yaw: WEST, data: { phase: i * 0.7 } });
  w.box(X + 53, F + 3, 46, X + 53, F + 3, 59, b('plank-teal'));
  label('MONDAYS', X + 54.03, F + 3.35, 56, WEST, 0.3); label('EVERY OTHER DAY', X + 54.03, F + 3.35, 51.4, WEST, 0.3);
  her(w, {
    door: [X + 56.5, 60.5], clock: [X + 56, F + 1.95, 46.03, NORTH], cups: [X + 58.55, F + 0.78, 53.4, EAST, '#d6e6e0'], seat: [X + 58.3, 46.9, 'wood', '#c8963b'],
    lamps: [['ceiling', X + 56.4, F + 2.35, 54.6, 0], ['standing', X + 58.5, F, 58.4, -0.8], ['bench', X + 58.3, F + 0.7, 49.9, -1.9]],
    cabinet: [X + 56.6, 49.4, 2.5, { color: '#5d3a6b', name: 'MOTH', words: 'READY', on: true, open: true }],
  });
  w.prop('hunt:folding-table', X + 58.6, F, 53.2, { yaw: EAST, data: { color: '#dcc597' } });
  w.prop('core:crate', X + 58.3, F, 50, { yaw: 0.1, scale: 0.7, data: { label: 'SOAP' } });
  w.prop('hunt:stool', X + 55.7, F, 50.7);
  w.prop('hunt:tape', X + 58.6, F + 0.78, 52.75, { yaw: EAST - 0.2 });
  label('OUT OF ORDER. NOT FOR LONG.', X + 58.97, F + 2.2, 50, EAST, 0.2, TAPE.rose);
  label('WORKSHOP', X + 56.5, F + 3.3, 59.95, SOUTH, 0.26);
}

// ── after closing ─────────────────────────────────────────────────────────
function hall(w, b, label) {
  shell(w, [X + 69, 44, X + 84, 59], 5, { floor: b('carpet-arcade'), wall: b('plaster-dusk'), low: [b('velvet-plum'), b('velvet-plum')], ceiling: b('paint-ink') });
  w.box(X + 70, F, 60, X + 72, F + 2, 61, 0);
  w.box(X + 68, F + 2, 43, X + 85, F + 2, 43, b('brass'));
  const colors = ['#2f5b7f', '#8b3b34', '#3b7672', '#6a3b5e', '#7a5532', '#2c5348', '#8f3f36', '#2f5b7f'], names = ['SALT', 'TRAM 9', 'HERON', 'LAST ORDERS', 'PICKET', 'UNDERTOW', 'LAMPLIGHT', 'SALT'];
  for (let i = 0; i < 9; i++) if (i !== 3) w.prop('hunt:cabinet', X + 70.8 + i * 1.55, F, 44.6, { data: { color: colors[i % 8], name: names[i % 8], meter: true } });
  for (let i = 0; i < 4; i++) w.prop('hunt:cabinet', X + 84.4, F, 47.6 + i * 1.7, { yaw: EAST, data: { color: colors[(i + 3) % 8], name: names[(i + 4) % 8], meter: true } });
  for (const [x, z, yaw] of [[78, 49.5, 0.2], [80.6, 53, -0.3], [76.6, 54.4, 0.1], [81.4, 57, 0.4]]) w.prop('hunt:folding-table', X + x, F, z, { yaw, data: { color: '#6d4736', stacked: true } });
  her(w, {
    door: [X + 71.5, 60.5], clock: [X + 73.1, F + 2.15, 44.04, NORTH], cups: [X + 70, F + 0.78, 51.6, WEST, '#c9b48c'], seat: [X + 69.7, 49.5, 'office', '#8b3b34'],
    lamps: [['ceiling', X + 77, F + 3.35, 51.6, 0], ['standing', X + 83.6, F, 58.4, -0.7], ['bench', X + 69.95, F + 0.78, 52.15, WEST]],
    cabinet: [X + 70.8 + 3 * 1.55, 44.6, 0, { color: '#c08d4c', name: 'PAPER MOON', words: 'YOU\'VE GOT NEXT', on: true }],
  });
  w.prop('hunt:folding-table', X + 70, F, 51.9, { yaw: WEST, data: { color: '#7a5532' } });
  w.prop('hunt:tape', X + 73.6, F, 47.2, { yaw: 0.4 });
  label('NOT BROKEN. DO NOT TELL THEM.', X + 75.45, F + 2.3, 44.04, NORTH, 0.2);
  label('METERS: 12. PEOPLE: 0.', X + 80.4, F + 2.7, 44.04, NORTH, 0.24, TAPE.ash);
  for (const [x, z] of [[69, 44], [84, 44], [69, 59], [84, 59]]) w.set(X + x, F + 4, z, b('neon-rose', PLATE, 0, true));
  label('WORKSHOP', X + 71.5, F + 3.4, 59.95, SOUTH, 0.26);
}

// ── no calls before noon ──────────────────────────────────────────────────
function van(w, b, label) {
  const x0 = X + 77, x1 = X + 88;
  shell(w, [x0, 62, x1, 66], 3, { floor: b('tread'), wall: b('plate-cream'), low: [b('plank-birch')], ceiling: b('plate-cream') });
  w.box(X + 76, F, 63, X + 76, F + 2, 65, 0);
  w.box(X + 89, F, 61, X + 90, F + 3, 67, b('paint-ink'));
  for (let x = x0 + 1; x <= x1; x += 3) w.box(x, F + 2, 62, x, F + 2, 66, b('steel-brushed', PLATE, 0, true));
  w.prop('hunt:van-cab', X + 87.9, F, 64.5, { yaw: EAST });
  w.prop('hunt:rain-window', X + 80.5, F + 1.35, 62.02, { yaw: NORTH });
  w.prop('hunt:rain-window', X + 82, F + 1.45, 66.98, { yaw: SOUTH });
  her(w, {
    door: [X + 75, 64.5], clock: [X + 83.2, F + 1.5, 62.05, NORTH], cups: [X + 84.1, F + 0.78, 62.5, NORTH, '#5c908b'], seat: [X + 85.5, 62.7, 'canvas', '#c96c3f'],
    lamps: [['ceiling', X + 81, F + 2.15, 65.6, 0], ['standing', X + 86.2, F, 66.4, 2.6], ['bench', X + 83.4, F + 0.78, 66.5, SOUTH]],
    cabinet: [X + 78.3, 62.62, 0, { color: '#2f6f8f', name: 'HERON', words: 'TEST 3 OF 3', on: true }],
  });
  w.prop('hunt:folding-table', X + 83.9, F, 62.5, { data: { color: '#a87b4b' } });
  w.prop('hunt:folding-table', X + 83.6, F, 66.5, { yaw: SOUTH, data: { color: '#a87b4b' } });
  w.prop('hunt:tools', X + 79.4, F + 0.95, 66.96, { yaw: SOUTH, data: { board: '#a87b4b' } });
  w.prop('hunt:tape', X + 84, F + 0.78, 66.45, { yaw: SOUTH + 0.3 });
  w.prop('core:crate', X + 78, F, 66.4, { yaw: 0.08, scale: 0.7, data: { label: 'VALVES' } });
  w.prop('core:crate', X + 81, F, 66.4, { yaw: -0.1, scale: 0.7, data: { label: 'OR SO' } });
  label('ARKWRIGHT REPAIRS', X + 86.6, F + 2.55, 62.04, NORTH, 0.22); label('NO, REALLY, NOON', X + 86.6, F + 2.25, 62.04, NORTH, 0.16, TAPE.rose);
  label('WORKSHOP', X + 77.05, F + 2.98, 64.5, WEST, 0.2);
}

// ── her corner, as Amalgam left it ────────────────────────────────────────
/** Only the empty grey room. What stands in it comes with the round, see server/memory/evening.js. */
function corner(w, b) {
  shell(w, [X + 61, 50, X + 66, 59], 4, { floor: b('concrete'), wall: b('plaster-grey'), low: [b('plate-ash')], ceiling: b('concrete-dark') });
  w.box(X + 62, F, 60, X + 65, F + 2, 61, 0);
  w.box(X + 62, F - 1, 60, X + 65, F - 1, 61, b('concrete'));
  w.box(X + 61, F, 53, X + 61, F, 57, b('paint-fog'));                     // the bench along the wall
  w.box(X + 60, F + 2, 53, X + 60, F + 2, 54, b('window-dark'));
}
