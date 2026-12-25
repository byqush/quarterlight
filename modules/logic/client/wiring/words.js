// What a wire says in words, which ports fit, and how large a machine is. Pure functions: no page, no three.js, so Node can test them.
import { bestPorts } from '../../shared/ports.js';

export const CHOICES = 9;                                // one for each number key

export const labelOf = (list, id) => list?.find(p => p.id === id)?.label ?? id;

/** 'Button "GO"': the title, and the words somebody wrote on it, because three buttons are hard to tell apart. */
export function nameOf(prop, def) {
  const own = prop?.data?.label || prop?.data?.title;
  return typeof own === 'string' && own.trim() ? `${def.title} "${own.trim()}"` : def.title;
}

/** "Pressed, then Door: Open or close" */
export const sentence = (fromDef, out, toName, toDef, input) => `${labelOf(fromDef.outs, out)}, then ${toName}: ${labelOf(toDef.ins, input)}`;

/**
 * What tells the wires of one choice apart: [{ out, in, tells, does }] -> one short text each. Which two machines they join is known by then, and an
 * end that is the same for all of them is left out. Five rows that begin with the same eight words are read by nobody.
 */
export function brief(ways) {
  const same = end => ways.every(w => w[end] === ways[0][end]);
  return ways.map(w => (same('out') ? w.does : same('in') ? w.tells : `${w.tells}, then: ${w.does}`));
}

/**
 * Every sensible wire between two machines, the best one first. The first click may have been on either end, so both directions count;
 * backwards only when forwards is impossible. port: { side: 'out' | 'in', id } when the player has already chosen one.
 * Returns [{ flip, o, i, kind }], flip: it runs from the second machine to the first.
 */
export function pairs(first, second, port = null) {
  const list = (from, to, flip) => {
    const outs = flip || port?.side !== 'out' ? from.outs : from.outs.filter(p => p.id === port.id);
    const ins = !flip || port?.side !== 'in' ? to.ins : to.ins.filter(p => p.id === port.id);
    const best = bestPorts({ outs }, { ins });
    if (!best) return [];
    const rank = (o, i) => (o.id === best.o && i.id === best.i ? 0 : o.kind === i.kind ? 1 : 2);
    return outs.flatMap(o => ins.map(i => ({ flip, o: o.id, i: i.id, kind: o.kind, rank: rank(o, i) }))).sort((a, b) => a.rank - b.rank).slice(0, CHOICES);
  };
  if (port?.side === 'in') return list(second, first, true);
  const ahead = list(first, second, false);
  return ahead.length || port ? ahead : list(second, first, true);
}

/** Why two machines cannot be connected, and what would work. */
export function misfit(first, second) {
  if (!first.outs.length && !second.outs.length) return `${first.title} and ${second.title} both only listen. Start at something that tells, like a button.`;
  return `${first.title} and ${second.title} both only tell. Connect one of them to something that can react, like a door or a lamp.`;
}

/** Why a click with a wire in the hand connects nothing, and what would. def: the thing one looks at that is no machine, or null for the ground and the air. */
export function portless(def) {
  if (!def) return 'Nothing here takes a wire. Look at a machine or a lamp.';
  const name = def.title.replace(/^(the|an?) /i, ''), thing = name[0].toLowerCase() + name.slice(1);          // "No wire fits the pigeons", and Ida keeps her capital letter
  return `${def.light ? 'There is no switch on' : 'No wire fits'} the ${thing}. Look at a machine or ${/lamp/i.test(name) ? 'another' : 'a'} lamp.`;
}

/** The port that T tries: what a trigger tells, what everything else does. */
export function tryPort(def) {
  const [out] = def.outs, [input] = def.ins;
  return (def.group === 'Triggers' ? out ?? input : input ?? out) ?? null;
}

/** Its real size. Doors, zones and platforms keep theirs in the settings, under the keys w, h and d. */
export function sizeOf(def, data) {
  const has = key => def.fields?.some(f => f.key === key) && Number.isFinite(data?.[key]);
  return def.size.map((v, a) => (has('whd'[a]) ? data['whd'[a]] : v));
}

/** An area without a body: only builders see it, and it must not catch every click that goes through it. */
export const isArea = def => def.colliders === 'none' && def.size.every(v => v === 1);

/** How far a cable may hang down without lying in the floor. a, b: heights of its ends, floor: the mean height the two machines stand on. */
export const slack = (length, a, b, floor) => Math.max(0, Math.min(0.12 * length, 1.8, (a + b) / 2 - floor - 0.1));

/** Does a machine, or a game, fit what somebody typed? Every word has to be found somewhere. */
export function matches(query, ...texts) {
  const all = texts.flat().join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every(word => all.includes(word));
}
