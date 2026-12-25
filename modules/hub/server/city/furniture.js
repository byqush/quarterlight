// Lamps, trees, benches and small things on the promenade, along the ring street and on the avenues.
// Marks have the first right to their place (marks.js): nothing here may stand within the w x d of a mark. The ring line has the second: its masts and its cars stay free.
import { MASTS, RING, WIDE } from '../../shared/tram.js';
import { C, G } from './ground.js';
import { marks as streetMarks } from './marks.js';

export const VERSION = 4;

const PERSON = 1.2;                                        // metres that a mark without a size keeps free, for somebody who stands there
const NUDGES = [0, 1, -1, 2, -2, 3, -3, 4.5, -4.5];        // degrees something moves along the ring until its place is free
const STEPS = [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6];     // metres it moves along an avenue

/** What others have a right to, as rectangles { x, z, w, d, yaw, h }. The halls have set their marks already, those of the streets come later but are known. */
function claims(w) {
  const all = [], add = ({ x, y, z, data }) => { if (y >= G - 1 && y < G + 6) all.push({ x, z, w: data?.w ?? PERSON, d: data?.d ?? PERSON, yaw: data?.yaw ?? 0 }); };
  for (const [name, list] of Object.entries(w.marks)) if (name !== 'glass') list.forEach(add);
  streetMarks({ mark(name, x, y, z, data) { if (name !== 'glass' && name !== 'notice') add({ x, y, z, data }); } });      // the notice boards below are what the marks "notice" are for
  for (const m of MASTS) all.push({ x: m.x, z: m.z, w: 0.6, d: 0.6, yaw: 0 });
  for (const p of w.props) {                               // nobody plants a tree in front of a name or a door; the names of the halls hang higher
    const [wide, deep] = p.type === 'hub:sign' && p.y < G + 12 ? [4.4 * p.scale, 14] : p.type === 'hub:door' ? [2, 5] : [0, 0];
    if (wide) all.push({ x: p.x + Math.sin(p.yaw) * deep / 2, z: p.z + Math.cos(p.yaw) * deep / 2, w: wide, d: deep, yaw: p.yaw });
  }
  return all;
}

/** Is a round thing of radius r clear of every claim and of the cars? */
export function clear(all, x, z, r) {
  if (Math.abs(Math.hypot(x - C - 0.5, z - C - 0.5) - RING) < WIDE + 0.4 + r) return false;
  return all.every(m => {
    const dx = x - m.x, dz = z - m.z, c = Math.cos(m.yaw), s = Math.sin(m.yaw);
    return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - m.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - m.d / 2)) >= r;
  });
}

export function furniture(w, random) {
  const taken = claims(w), radius = (type, scale = 1) => { const { size } = w.reg.props.get(type); return Math.max(size[0], size[2]) / 2 * scale; };
  const spot = (deg, r) => { const a = deg * Math.PI / 180; return [C + 0.5 + Math.cos(a) * r, C + 0.5 + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))]; };
  /** Puts something at an angle of the ring, or a little beside it when somebody else has the right to that place. */
  const prop = (type, deg, r, { turn = 0, ...opts } = {}) => {
    for (const nudge of NUDGES) {
      const [x, z, yaw] = spot(deg + nudge, r);
      if (clear(taken, x, z, radius(type, opts.scale))) { w.prop(type, x, G, z, { yaw: yaw + turn, ...opts }); return; }
    }
  };
  const off = deg => Math.min(...[0, 90, 180, 270, 360].map(a => Math.abs(a - deg)));
  for (let i = 0; i < 24; i++) {
    const deg = i * 15 + 7.5;
    prop('core:lamp-globe', deg, 34.4);
    if (off(deg) > 8) prop('core:lamp-street', deg, 58.6, { turn: 0 });
    if (off(deg) > 10) prop('core:tree-plane', deg + 3.75, 60, { turn: random() * 6, scale: random.range(0.8, 1.05) });
  }
  for (let i = 0; i < 12; i++) {
    const deg = i * 30;
    prop('core:bench', deg + 4, 33.6, { turn: 0, data: { color: i % 2 ? '#a5532f' : '#2f6f6d' } });
    prop('core:planter', deg - 4.5, 33.4, { data: { color: ['#ffd27a', '#ff4f7b', '#f5ecdd'][i % 3] } });
    if (off(deg) > 5) prop('core:tree-cherry', deg, 39.5, { turn: i, scale: 0.85 });
  }
  for (let s = 66; s < 176; s += 18) for (const [ax, az] of [[-1, 0], [0, 1], [0, -1]]) for (const side of [-1, 1]) {
    /** Beside the kerb, or up to six metres further along the avenue when a name or a door is behind that place. */
    const row = (type, along, out, opts) => {
      for (const nudge of STEPS) {
        const at = s + along + nudge, x = C + 0.5 + ax * at + az * side * out, z = C + 0.5 + az * at + ax * side * out;
        if (clear(taken, x, z, 0.5)) { w.prop(type, x, G, z, opts); return; }
      }
    };
    row('core:lamp-street', 0, 8.2, { yaw: ax ? (side > 0 ? 0 : Math.PI) * -ax + (ax < 0 ? 0 : Math.PI) : (az * side > 0 ? -1 : 1) * Math.PI / 2 });
    row('core:tree-plane', 9, 9.4, { yaw: random() * 6, scale: random.range(0.75, 0.95) });
  }
  for (const [deg, r, turn, text, color] of [[22, 61.6, 0, 'COLD FIZZ', '#38d6c4'], [113, 61.6, 0, 'HOT BROTH', '#ff7a3d'], [202, 61.4, 0, 'STARFRUIT', '#ffd27a'], [292, 61.6, 0, 'COLD FIZZ', '#ff4f7b']]) prop('core:vending', deg, r, { turn, data: { text, color } });
  for (const deg of [82, 172, 262, 352]) prop('core:clock', deg, 43.2);
  prop('core:notice-board', 9, 42.6, { data: { title: 'NEW HERE?', text: 'Every lit door is somebody\'s world. Walk in.\nThe one under the coin is yours.\nContinuing is always free.' } });
  prop('core:notice-board', 189, 42.6, { data: { title: 'PLEASE', text: 'Do not lean on the coin.\nIt has stood for years and nobody knows why.' } });
}
