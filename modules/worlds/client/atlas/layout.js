// Where a world stands in the night sky. Pure arithmetic, no browser: the place of a light follows from its id and the id of its wright
// alone, so it is the same every evening and on every screen, and no new world ever pushes an old one aside.
//
// Units of the sky: Overglass lies at 0,0. Worlds of the house stand close to it, each in a place of its own that shared/house.js gives it, so that
// all their names can be read. Wrights live further out, each with a small neighbourhood in which all their worlds stand.
import { houseAt } from '../../shared/house.js';

export const COIN = 46;                        // radius of Overglass
export const WIDE = 1.45, HIGH = 0.92;         // the sky is wider than high, like a window
const HOUSE = [240, 385], NEAR = 440, FAR = 1560, HOOD = [44, 150];
const TURN = Math.PI * 2;

/** A text as a number from 0 to 1, evenly spread. salt gives several independent numbers for one text. */
export function chance(text, salt = 0) {
  let h = 0x811c9dc5 ^ Math.imul(salt + 1, 0x9e3779b1);
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** -> [x, y]. owner: id of the wright, nothing for a world of the house. slug: of a world of the house, when the server names it. */
export function placeOf(id, owner, slug) {
  if (!owner) {
    const place = houseAt(slug)?.at;
    if (place) return place;
    const a = chance(id, 1) * TURN, r = HOUSE[0] + (HOUSE[1] - HOUSE[0]) * chance(id, 2);
    return [Math.cos(a) * r * WIDE, Math.sin(a) * r * HIGH];
  }
  const a = chance(owner, 3) * TURN, r = NEAR + (FAR - NEAR) * chance(owner, 4) ** 0.8;
  const b = chance(id, 5) * TURN, s = HOOD[0] + (HOOD[1] - HOOD[0]) * Math.sqrt(chance(id, 6));
  return [Math.cos(a) * r * WIDE + Math.cos(b) * s, Math.sin(a) * r * HIGH + Math.sin(b) * s];
}

/** The shortest set of lines that joins some points: pairs of their numbers, written into out. */
export function join(points, x, y, out) {
  const left = points.slice(1), best = left.map(() => points[0]), far = left.map(i => dist(i, points[0]));
  function dist(i, j) { return (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2; }
  while (left.length) {
    let n = 0;
    for (let i = 1; i < left.length; i++) if (far[i] < far[n]) n = i;
    const next = left[n];
    out.push(best[n], next);
    left[n] = left.at(-1); best[n] = best.at(-1); far[n] = far.at(-1);
    left.pop(); best.pop(); far.pop();
    for (let i = 0; i < left.length; i++) { const d = dist(left[i], next); if (d < far[i]) { far[i] = d; best[i] = next; } }
  }
  return out;
}

/** Everything the painter needs, as flat arrays: one pass over them per frame and nothing to clean up afterwards. */
export function arrange(lights) {
  const n = lights.length, x = new Float32Array(n), y = new Float32Array(n), size = new Float32Array(n), shine = new Float32Array(n), phase = new Float32Array(n), people = new Float32Array(n);
  const wrights = new Map(), at = new Map();
  let hub = -1;
  for (let i = 0; i < n; i++) {
    const l = lights[i], [px, py] = l.hub ? [0, 0] : placeOf(l.id, l.owner, l.slug);
    x[i] = px; y[i] = py;
    // A lit world without visitors still burns, only low. One that waits for its coin does not.
    shine[i] = l.lit ? 0.5 + 0.5 * l.glow : 0;
    size[i] = l.lit ? 2.3 + 3.3 * l.glow : 2.6;
    phase[i] = chance(l.id, 7) * TURN;
    people[i] = l.people ?? 0;
    at.set(l.id, i);
    if (l.hub) hub = i;
    if (l.owner) { if (wrights.has(l.owner)) wrights.get(l.owner).push(i); else wrights.set(l.owner, [i]); }
  }
  const lines = [];
  for (const points of wrights.values()) if (points.length > 1) join(points, x, y, lines);
  // Whose name is written first when there is no room for all of them.
  const weight = l => (l.friends ? 8 : 0) + (l.mine ? 4 : 0) + (l.people ? 2 : 0) + (l.house ? 0.4 : 0) + (houseAt(l.slug)?.hall ? 1 : 0) + (l.lit ? 1 + l.glow : 0);
  const order = Int32Array.from(lights.keys()).sort((a, b) => weight(lights[b]) - weight(lights[a]) || a - b);
  return { n, lights, x, y, size, shine, phase, people, at, hub, lines: Int32Array.from(lines), order };
}

/** How far out one must be to have most of the sky, and everything of one's own, in a window of w by h pixels. */
export function fit(sky, w, h, share = sky.n < 60 ? 1 : 0.9) {
  const need = [], own = [];
  for (let i = 0; i < sky.n; i++) {
    if (i === sky.hub) continue;
    const z = Math.min((w / 2 - 50) / Math.max(1, Math.abs(sky.x[i])), (h / 2 - (sky.lights[i].slug && sky.y[i] > 0 ? 62 : 40)) / Math.max(1, Math.abs(sky.y[i])));      // the two lines under a place of the house stay above the roofs
    need.push(z);
    if (sky.lights[i].mine || sky.lights[i].friends) own.push(z);
  }
  need.sort((a, b) => b - a);
  const most = need.length ? need[Math.min(need.length - 1, Math.floor(need.length * share))] : 1;
  return Math.min(most, ...own.slice(0, 200));
}

/**
 * The first look: { x, y, z } with Overglass and everything of one's own in a window of w by h pixels. Overglass stays in the middle as long as
 * one's own worlds are in the picture, then the eye moves just far enough. It goes further out than `least` only when nothing else helps.
 */
export function view(sky, w, h, least, most) {
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (let i = 0; i < sky.n; i++) {
    if (!sky.lights[i].mine) continue;
    x0 = Math.min(x0, sky.x[i]); x1 = Math.max(x1, sky.x[i]); y0 = Math.min(y0, sky.y[i]); y1 = Math.max(y1, sky.y[i]);
  }
  const wide = Math.max(60, w / 2 - 50), high = Math.max(60, h / 2 - 46);
  const z = Math.min(Math.max(least, Math.min(most, fit(sky, w, h))), 2 * wide / Math.max(1, x1 - x0), 2 * high / Math.max(1, y1 - y0));
  const move = (a, b, reach) => (b > reach ? b - reach : a < -reach ? a + reach : 0);
  return { x: move(x0, x1, wide / z), y: move(y0, y1, high / z), z };
}

/** The next light in a direction, seen from x, y: near and straight ahead beats far and to the side. -1 when there is none. */
export function nextLight(sky, from, x, y, dx, dy) {
  let best = -1, least = Infinity;
  for (let i = 0; i < sky.n; i++) {
    if (i === from) continue;
    const ax = sky.x[i] - x, ay = sky.y[i] - y, ahead = ax * dx + ay * dy, aside = Math.abs(ax * dy - ay * dx);
    if (ahead < 1 || aside > ahead * 1.8) continue;
    const score = ahead + aside * 1.7;
    if (score < least) { least = score; best = i; }
  }
  return best;
}
