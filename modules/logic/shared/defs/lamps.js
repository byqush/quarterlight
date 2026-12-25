// Every lamp of the shelf takes a wire: whoever builds a room, a button and a lamp means exactly that. The lamps belong to other modules, and those
// need not do anything for it: a prop that stands under Lamps or Lights has a switch. It is lit until a wire tells it otherwise.
import { port } from '../ports.js';

const SHELVES = new Set(['Lamps', 'Lights']);
export const isLamp = def => SHELVES.has(def.category) && !def.hidden;

/** Gives a switch to the lamps that are registered already and to those still to come. `lamp` tells them apart from machines: there are many, and most of them never see a wire. */
export function lamps(reg) {
  const gadgets = reg.kind('gadgets');
  reg.props.each(def => {
    if (!isLamp(def) || gadgets.has(def.id)) return;
    gadgets.add({ id: def.id, module: 'logic', title: def.title, group: 'Lamps', icon: 'lamp', lamp: true, blurb: 'Shines by itself. A wire switches it off and on.', ins: [port('light', 'Light', 'level')], outs: [] });
  });
}
