// What a race is run on. House tracks come from ribbons (defs/tracks.js), tracks of builders from the gates they put up (defs/kit.js). Race control, HUD and
// the check of the server see only this shape and never ask where it came from. Owner: L14, frozen.
//
// Pose:  { x, y, z, q: [x, y, z, w] }                    the point under the middle of a cart, and how it is turned
// Gate:  { x, y, z, tx, ty, tz, rx, ry, rz, ux, uy, uz, w, h, s }      an opening: middle of its sill, forward, right, up, width, height, metres from the start
// Track: { id, title, laps, closed, house, length (of one lap), gates: [Gate], branches: [Branch], grid: [Pose], medals: { gold, silver, bronze } in ms or null, ribbon or null }
//        gates[0] is the start. closed: a lap ends at gates[0] again. Otherwise the last gate is the finish and laps is 1.
// Branch: { id, from, to, need, gates: [Gate], ribbon }   another way from gate `from` to gate `to`. Its gates count instead of those between, and only
//        for a run whose field `need` is true (need '' = for everybody).
import { quatOf } from './ribbon.js';

const GATE_EVERY = 45;                       // metres: nobody leaves out a bend
const GATE_HIGH = 9, GATE_WIDER = 3;
const SLOTS = 8, ROW = 5.5, FIRST = 5;       // the grid: two abreast, metres between rows, metres before the line

export function gateOn(ribbon, s, at = s) {
  const f = ribbon.at(s, {});
  return { x: f.x - f.ux, y: f.y - f.uy, z: f.z - f.uz, tx: f.tx, ty: f.ty, tz: f.tz, rx: f.rx, ry: f.ry, rz: f.rz, ux: f.ux, uy: f.uy, uz: f.uz, w: f.half * 2 + GATE_WIDER, h: GATE_HIGH, s: at };
}
const evenly = (from, to) => { const n = Math.max(1, Math.round((to - from) / GATE_EVERY)); return Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n); };

/**
 * A track along a ribbon. start, finish: metres on the ribbon (the finish of a closed one is its start). branches: [{ id, ribbon, from, to, need }], from and to: metres on the
 * main ribbon where the branch leaves it and comes back.
 */
export function ribbonTrack({ id, title, ribbon, laps = 1, start = 40, finish = ribbon.length - 20, medals = null, branches = [], house = true }) {
  const { closed } = ribbon, end = closed ? start + ribbon.length : finish;
  // Gates stand exactly before a fork and behind the place where the roads meet again, so both ways lie between the same two gates.
  const cuts = [start, ...branches.flatMap(b => [b.from - 6, b.to + 6]), end].sort((a, b) => a - b), list = [start];
  for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 1) list.push(...evenly(cuts[i - 1], cuts[i]).slice(1));
  if (closed) list.pop();
  const gates = list.map(s => gateOn(ribbon, s, s - start)), nearest = s => list.reduce((best, v, i) => (Math.abs(v - s) < Math.abs(list[best] - s) ? i : best), 0);
  const ways = branches.map(b => {
    const from = nearest(b.from - 6), to = nearest(b.to + 6), a = gates[from].s, z = gates[to].s, inner = evenly(0, b.ribbon.length).slice(1, -1), mine = inner.length ? inner : [b.ribbon.length / 2];
    return { id: b.id, need: b.need ?? '', from, to, ribbon: b.ribbon, gates: mine.map(s => gateOn(b.ribbon, s, a + (z - a) * s / b.ribbon.length)) };
  });
  const grid = Array.from({ length: SLOTS }, (_, i) => ribbon.pose(start - FIRST - Math.floor(i / 2) * ROW - (i % 2) * ROW / 2, i % 2 ? 2.2 : -2.2, 0.05));
  return { id, title, laps: closed ? laps : 1, closed, house, length: end - start, gates, branches: ways, grid, medals, ribbon };
}

/** Where on the way from a to b (0..1) somebody goes through a gate in its direction, or -1. a and b: { x, y, z } under the cart. */
export function crosses(g, a, b) {
  const p = (a.x - g.x) * g.tx + (a.y - g.y) * g.ty + (a.z - g.z) * g.tz, q = (b.x - g.x) * g.tx + (b.y - g.y) * g.ty + (b.z - g.z) * g.tz;
  if (!(p < 0 && q >= 0)) return -1;
  const t = p / (p - q), x = a.x + (b.x - a.x) * t - g.x, y = a.y + (b.y - a.y) * t - g.y, z = a.z + (b.z - a.z) * t - g.z;
  const across = x * g.rx + y * g.ry + z * g.rz, up = x * g.ux + y * g.uy + z * g.uz;
  return Math.abs(across) <= g.w / 2 && up >= -1.5 && up <= g.h ? t : -1;
}

/** The gate after `gate` for a run on `branch` (an id or ''): { gate: Gate, index, branch, lap } or null after the finish. Fields: run = { gate, branch, lap }. */
export function nextGate(track, run) {
  const way = run.branch ? track.branches.find(b => b.id === run.branch) : null;
  if (way) return run.gate + 1 < way.gates.length ? { gate: way.gates[run.gate + 1], index: run.gate + 1, branch: way.id, lap: run.lap } : { gate: track.gates[way.to], index: way.to, branch: '', lap: run.lap };
  if (run.gate + 1 < track.gates.length) return { gate: track.gates[run.gate + 1], index: run.gate + 1, branch: '', lap: run.lap };
  return track.closed && run.lap < track.laps ? { gate: track.gates[0], index: 0, branch: '', lap: run.lap + 1 } : track.closed ? { gate: track.gates[0], index: 0, branch: '', lap: run.lap + 1, last: true } : null;
}
/** The first gates of the branches that begin at the gate passed last, as nextGate answers them. allowed: whether this run may go there. */
export function forks(track, run) {
  if (run.branch) return [];
  return track.branches.filter(b => b.from === run.gate).map(b => ({ gate: b.gates[0], index: 0, branch: b.id, lap: run.lap, allowed: !b.need || !!run[b.need] }));
}
export const isFinish = (track, step) => !!step.last || (!track.closed && !step.branch && step.index === track.gates.length - 1);

export const gateOf = (track, run) => (run.branch ? track.branches.find(b => b.id === run.branch).gates[run.gate] : track.gates[run.gate]);

/** Metres travelled since the start, for the order in the race: whole laps, the last gate, and the way from there towards the next one. */
export function metres(track, run, p) {
  const g = gateOf(track, run), next = nextGate(track, run), before = (run.lap - 1) * track.length + g.s;
  if (!next) return before;
  if (run.gate === 0 && run.lap === 1 && !run.branch && (p.x - g.x) * g.tx + (p.y - g.y) * g.ty + (p.z - g.z) * g.tz < 0) return -Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z);      // still on the grid
  const n = next.gate, span = Math.max(1, (next.lap - 1) * track.length + n.s - before), a = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z), b = Math.hypot(p.x - n.x, p.y - n.y, p.z - n.z);
  return before + span * Math.min(0.999, a / Math.max(0.001, a + b));
}

/** Where a cart is put back after the gate it passed last. */
export function backAt(track, run) {
  const g = gateOf(track, run), at = 2.5;
  return { x: g.x + g.ux * 1.05 + g.tx * at, y: g.y + g.uy * 1.05 + g.ty * at, z: g.z + g.uz * 1.05 + g.tz * at, q: quatOf(g.tx, g.ty, g.tz, g.ux, g.uy, g.uz) };
}

/** 'gold', 'silver', 'bronze' or ''. */
export const medalOf = (track, ms) => (!track.medals ? '' : ms <= track.medals.gold ? 'gold' : ms <= track.medals.silver ? 'silver' : ms <= track.medals.bronze ? 'bronze' : '');

/** 1:04.38 */
export function clock(ms) {
  const c = Math.max(0, Math.floor(ms / 10)), two = n => String(n).padStart(2, '0');
  return `${Math.floor(c / 6000)}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`;
}
