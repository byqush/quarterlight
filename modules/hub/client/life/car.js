// One car of the ring line, as a model: teal enamel, cream band, plywood and brass, open in the middle on both sides, round at both ends. It hangs from the cable by an arm, so it
// stays level when it climbs. Measures from shared/tram.js: -Z is ahead, y 0 the top of the rails.
import { CABLE, DECK, DOOR, HALF, PROW, ROOF, WIDE } from '../../shared/tram.js';

const TEAL = '#1f7a72', DEEP = '#14534f', CREAM = '#f0dfbe', INK = '#241a38', BRASS = '#d8a44c', WOOD = '#b98450', DARK = '#23202e', SEAT = '#a53a4a', WARM = '*#ffcf8a';
const HALF_TURN = Math.PI, QUARTER = Math.PI / 2;

export function car(m) {
  const side = HALF - DOOR, mid = (HALF + DOOR) / 2;
  // underframe and wheels
  m.b(1.9, 0.26, HALF * 2, DARK, 0, 0.27, 0);
  for (const x of [-0.55, 0.55]) for (const z of [-2.4, -1.5, 1.5, 2.4]) m.c(0.19, 0.19, 0.09, '#4a4756', x, 0.21, z, [0, 0, QUARTER], 14);
  // floor, with a bright edge where one steps in
  m.b(WIDE * 2, 0.1, HALF * 2, '#6b4a30', 0, DECK - 0.05, 0);
  for (let i = 0; i < 9; i++) m.b(0.018, 0.012, HALF * 2, '#4d3421', -0.96 + i * 0.24, DECK + 0.002, 0);
  for (const s of [-1, 1]) { m.b(0.06, 0.05, DOOR * 2, '*#38d6c4', s * (WIDE + 0.012), DECK - 0.05, 0); m.b(0.16, 0.014, DOOR * 2, BRASS, s * (WIDE - 0.08), DECK + 0.004, 0); }

  for (const s of [-1, 1]) for (const e of [-1, 1]) {                                    // four walls between an opening and an end
    const x = s * (WIDE - 0.04), z = e * mid;
    m.b(0.08, 0.72, side, TEAL, x, 0.72, z); m.b(0.09, 0.18, side, CREAM, x, 1.16, z); m.b(0.1, 0.03, side, BRASS, x, 1.265, z); m.b(0.09, 0.05, side, DEEP, x, 0.4, z);
    m.c(0.022, 0.022, side, BRASS, x, 1.58, z, [QUARTER, 0, 0], 8);
    for (let i = 1; i < 6; i++) m.c(0.012, 0.012, 0.3, BRASS, x, 1.42, e * (DOOR + side * i / 6), null, 5);
    // posts of the roof
    for (const k of [DOOR + 0.03, HALF - 0.02]) m.c(0.035, 0.035, ROOF - DECK, BRASS, x, (ROOF + DECK) / 2, e * k, null, 8);
    // a bench along the wall: slats, a cushion, a back
    m.b(0.46, 0.05, side - 0.42, WOOD, s * 0.9, DECK + 0.4, e * (mid - 0.14)); m.e(0.42, 0.08, side - 0.5, SEAT, s * 0.89, DECK + 0.455, e * (mid - 0.14)); m.e(0.07, 0.4, side - 0.5, SEAT, s * 1.1, DECK + 0.72, e * (mid - 0.14));
    for (const k of [-0.9, 0, 0.9]) m.b(0.4, 0.38, 0.05, '#7a5230', s * 0.9, DECK + 0.2, e * (mid - 0.14) + k);
    // a strap for those who stand
    for (const k of [1.4, 2.2]) { m.b(0.02, 0.24, 0.035, CREAM, s * 0.42, ROOF - 0.24, e * k); m.o(0.055, 0.012, BRASS, s * 0.42, ROOF - 0.41, e * k, [0, QUARTER, 0]); }
  }
  for (const s of [-1, 1]) m.c(0.014, 0.014, HALF * 2 - 0.4, BRASS, s * 0.42, ROOF - 0.12, 0, [QUARTER, 0, 0], 6);

  // the round ends, with the desk of a driver whom nobody has seen yet
  for (const e of [-1, 1]) {
    const from = e < 0 ? QUARTER : -QUARTER, z = e * HALF, r = WIDE, k = PROW / WIDE;
    const nose = (profile, color, seg = 16) => { m.l(profile, color, 0, 0, z, seg, null, from, HALF_TURN).scale.z = k; };
    nose([[r * 0.86, 0.16], [r - 0.02, 0.36], [r, 0.4], [r, 1.07]], TEAL); nose([[r + 0.006, 1.07], [r + 0.006, 1.25]], CREAM); nose([[r + 0.02, 1.25], [r + 0.02, 1.28], [r - 0.1, 1.28]], BRASS);
    nose([[r - 0.08, 1.28], [r - 0.08, 0.5]], WOOD);
    nose([[0, 0.5], [r - 0.08, 0.5]].reverse(), '#6b4a30');
    for (const a of [-0.95, -0.32, 0.32, 0.95]) m.c(0.025, 0.025, ROOF - 1.27, BRASS, Math.sin(a) * (r - 0.05), (ROOF + 1.27) / 2, z + e * Math.cos(a) * (r - 0.05) * k, null, 7);
    m.e(1.3, 0.62, 0.34, WOOD, 0, DECK + 0.31, e * (HALF - 0.12)); m.e(1.36, 0.05, 0.42, INK, 0, DECK + 0.65, e * (HALF - 0.12), [e * 0.12, 0, 0]);
    m.c(0.07, 0.07, 0.03, CREAM, -0.3, DECK + 0.7, e * (HALF - 0.14), null, 14); m.c(0.045, 0.045, 0.034, '*#7dffd9', -0.3, DECK + 0.7, e * (HALF - 0.14), null, 12);
    m.c(0.014, 0.014, 0.26, BRASS, 0.28, DECK + 0.8, e * (HALF - 0.14), [0.4 * e, 0, 0], 6); m.s(0.045, SEAT, 0.28, DECK + 0.92, e * (HALF - 0.09));
    m.c(0.17, 0.17, 0.06, BRASS, 0, 0.82, z + e * (r * k + 0.005), [QUARTER, 0, 0], 18);
    if (e < 0) { m.c(0.13, 0.13, 0.07, '*#fff0cf', 0, 0.82, z + e * (r * k + 0.012), [QUARTER, 0, 0], 16); for (const s of [-1, 1]) m.c(0.06, 0.06, 0.05, WARM, s * 0.62, 0.62, z + e * r * k * 0.86, [QUARTER, 0, 0], 12); }
    else { m.c(0.13, 0.13, 0.07, SEAT, 0, 0.82, z + e * (r * k + 0.012), [QUARTER, 0, 0], 16); for (const s of [-1, 1]) m.c(0.06, 0.06, 0.05, '*#ff4a4a', s * 0.62, 0.62, z + e * r * k * 0.86, [QUARTER, 0, 0], 12); }
    m.b(0.7, 0.12, 0.14, DARK, 0, 0.3, z + e * r * k * 0.93);                               // bumper
    // the roof over it
    const top = r + 0.1;
    m.l([[top, ROOF - 0.02], [top + 0.02, ROOF + 0.06], [top, ROOF + 0.12]], CREAM, 0, 0, z, 16, null, from, HALF_TURN); m.l([[top, ROOF + 0.12], [top * 0.8, ROOF + 0.24], [top * 0.4, ROOF + 0.31], [0, ROOF + 0.33]], INK, 0, 0, z, 16, null, from, HALF_TURN);
    m.l([[0, ROOF - 0.02], [top, ROOF - 0.02]], WOOD, 0, 0, z, 16, null, from, HALF_TURN);
    for (let i = 1; i < 8; i++) { const a = -QUARTER + i * HALF_TURN / 8; m.b(0.07, 0.07, 0.07, WARM, Math.sin(a) * (top + 0.05), ROOF + 0.05, z + e * Math.cos(a) * (top + 0.05)); }
  }

  // roof: a flat vault of five planks, ceiling of plywood with two strips of light, bulbs along the edge
  const top = WIDE + 0.1;
  for (const s of [-1, 1]) {
    m.b(0.04, 0.15, HALF * 2, CREAM, s * top, ROOF + 0.05, 0);
    m.b(0.3, 0.03, HALF * 2, INK, s * (top * 0.9), ROOF + 0.175, 0, [0, 0, -s * 0.43]); m.b(0.56, 0.03, HALF * 2, INK, s * (top * 0.6), ROOF + 0.265, 0, [0, 0, -s * 0.14]);
    m.b(0.1, 0.03, HALF * 2 - 0.7, WARM, s * 0.66, ROOF - 0.045, 0);
    for (let i = 0; i <= 12; i++) m.b(0.07, 0.07, 0.07, WARM, s * (top + 0.05), ROOF + 0.05, -HALF + i * HALF / 6);
  }
  m.b(top * 0.84, 0.03, HALF * 2, INK, 0, ROOF + 0.315, 0);
  m.b(top * 2, 0.03, HALF * 2, WOOD, 0, ROOF - 0.02, 0);
  for (let i = 1; i < 8; i++) m.b(top * 2, 0.01, 0.02, '#8f6236', 0, ROOF - 0.04, -HALF + i * HALF / 4);
  // boards for the name of the next stop: over both openings and at the ends; client/life/signs.js writes on them
  for (const s of [-1, 1]) m.e(0.07, 0.3, 1.66, INK, s * (WIDE + 0.03), ROOF - 0.17, 0);
  for (const e of [-1, 1]) m.e(1.5, 0.3, 0.07, INK, 0, ROOF + 0.44, e * (HALF + 0.45));

  // the arm: two struts meet at the wheels that run on the cable
  for (const e of [-1, 1]) { const h = CABLE - ROOF - 0.42, z = e * 0.85; m.b(0.1, Math.hypot(h, 0.6), 0.12, TEAL, 0, ROOF + 0.33 + h / 2, z - e * 0.3, [-e * Math.atan2(0.6, h), 0, 0]); m.c(0.16, 0.16, 0.08, BRASS, 0, CABLE - 0.18, e * 0.36, [0, 0, QUARTER], 16); m.c(0.05, 0.05, 0.14, DARK, 0, CABLE - 0.18, e * 0.36, [0, 0, QUARTER], 10); }
  m.b(0.16, 0.12, 1.0, DEEP, 0, CABLE - 0.3, 0); m.e(0.5, 0.1, 2.1, DARK, 0, ROOF + 0.36, 0);
}

/** The chains across the opening on the side of the Glass; turned round they hang on the other side. */
export function chains(m) {
  const x = WIDE - 0.02;
  for (const [y, sag] of [[1.42, 0.16], [1.02, 0.12]]) m.t([[0, y, -DOOR], [0, y - sag * 0.75, -DOOR / 2], [0, y - sag, 0], [0, y - sag * 0.75, DOOR / 2], [0, y, DOOR]], 0.022, '#f2c063', x - 0.02, 0, 0, 12);
  m.e(0.03, 0.2, 0.34, CREAM, x, 1.2, 0); m.b(0.034, 0.05, 0.24, SEAT, x, 1.2, 0);
}

/** Where the boards of a car are: [x, y, z, yaw, width, height]. */
export const BOARDS = [
  [WIDE + 0.068, ROOF - 0.17, 0, QUARTER, 1.6, 0.2], [-WIDE - 0.068, ROOF - 0.17, 0, -QUARTER, 1.6, 0.2],
  [0, ROOF + 0.44, HALF + 0.488, 0, 1.44, 0.18], [0, ROOF + 0.44, -HALF - 0.488, HALF_TURN, 1.44, 0.18],
];
