// What gadgets and wires are made of. Everything here is frozen: worlds are saved with these names.
//
// A signal is one of three kinds:
//   pulse    something happened, once ("pressed")
//   level    something is or is not ("open"), and stays so
//   number   how many
// Any output may be wired to any input. The engine translates, always in the same way:
//   level  -> pulse    fires when it turns on              pulse  -> level    flips it
//   number -> pulse    fires when it changes               number -> level    on above zero
//   level  -> number   1 or 0                              pulse  -> number   adds one
// Several level wires into one input: the input is on while any of them is.

export const KINDS = ['pulse', 'level', 'number'];
export const KIND_COLOR = { pulse: '#ffd27a', level: '#38d6c4', number: '#6aa8ff' };

export const LIMIT = {
  wiresOut: 24,            // wires that leave one gadget
  wires: 1500,             // wires in one world
  reach: 160,              // metres a wire may span
};

export const LEAD_MS = 150;                       // movers start this long after the server decided, so that every browser starts them together
export const STATE = 'logic.s.';                  // room state key of a gadget: STATE + prop id
export const stateKey = propId => STATE + propId;

/** Wires live in the data of the gadget they leave: o its output, to the prop they reach, i the input there, at where that prop stands (see offsetTo). */
export const WIRES = { opt: { list: { o: 'id', to: 'id', i: 'id', at: 'vec3' }, max: LIMIT.wiresOut } };

export const port = (id, label, kind = 'pulse') => ({ id, label, kind });

/** Who sets a gadget off: the choice in its settings. server/who.js answers it. */
export const WHO = [
  { value: 'anyone', label: 'Anyone' }, { value: 'players', label: 'Players in the game' },
  { value: 'team-a', label: 'Ember team' }, { value: 'team-b', label: 'Teal team' }, { value: 'builders', label: 'Builders' },
];
export const whoField = { key: 'who', label: 'Works for', type: 'choice', options: WHO };
export const whoRule = WHO.map(w => w.value);

export const TEAMS = { a: { id: 'a', name: 'Ember', color: '#ff7a3d' }, b: { id: 'b', name: 'Teal', color: '#38d6c4' } };

/** Turns the compact list of a defs file into a prop definition and a gadget definition. */
export function split({ gadget, ...prop }) {
  const { group = prop.category, icon, blurb, ins = [], outs = [] } = gadget;
  return {
    prop: { ...prop, tags: ['logic', 'machine', ...(prop.tags ?? [])], data: { ...prop.data, wires: [] }, schema: { ...prop.schema, wires: WIRES } },
    gadget: { id: prop.id, title: prop.title, group, icon, blurb, ins, outs },
  };
}

/** Where a prop stands as seen from another one, turned with it: this survives copying, moving and turning a whole machine. */
export function offsetTo(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z, c = Math.cos(from.yaw), s = Math.sin(from.yaw), r = v => Math.round(v * 1000) / 1000;
  return [r(dx * c - dz * s), r(to.y - from.y), r(dx * s + dz * c)];
}
/** The place in the world an offset points to. */
export function pointAt(from, at) {
  const c = Math.cos(from.yaw), s = Math.sin(from.yaw);
  return [from.x + at[0] * c + at[2] * s, from.y + at[1], from.z + at[2] * c - at[0] * s];
}

const isWire = w => typeof w?.o === 'string' && typeof w.to === 'string' && typeof w.i === 'string' && Array.isArray(w.at) && w.at.length === 3 && w.at.every(Number.isFinite);
/**
 * The wires in the data of a gadget. Every module has a rule of its own for that data, and one that is not strict about it, or a world saved in such
 * times, must not stop the machines of a whole world: what is no wire is not there.
 */
export const wiresOf = data => { const { wires } = data ?? {}; return Array.isArray(wires) ? (wires.every(isWire) ? wires : wires.filter(isWire)) : []; };

export const wireKey = (from, w) => `${from}.${w.o}>${w.to}.${w.i}`;

/** The most sensible pair of ports for a wire from one gadget to another, or null: what a newcomer means by "connect these two". */
export function bestPorts(from, to) {
  if (!from?.outs?.length || !to?.ins?.length) return null;
  for (const o of from.outs) { const i = to.ins.find(p => p.kind === o.kind); if (i && o === from.outs[0]) return { o: o.id, i: i.id }; }
  return { o: from.outs[0].id, i: to.ins[0].id };
}
