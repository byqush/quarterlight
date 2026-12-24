// Ida's label tape: raised white capitals on a strip of colour, one draw call each. Owner: L13, frozen.
import { PROP } from '../shared/ids.js';

/** For models that carry a label of their own: kit.group(..., labelModel(kit, 'FUSES', { size: 0.12, at: [0, 1, 0.3] })). size: height of the tape in metres. */
export function labelModel(kit, text, { color = '#1b1e2e', size = 0.16, at = [0, 0, 0] } = {}) {
  const sign = kit.sign(text.toUpperCase(), { back: color, color: '#f5ecdd', font: 'barlow', size: size / 1.2 }), face = sign.children[0];
  sign.remove(face);                    // the strip itself is thinner than a finger: its board would only cost a second draw call
  face.position.set(at[0], at[1] + size / 2, at[2] + 0.012);
  return face;
}

export function registerLabel(app) {
  app.props.model(PROP.label, { build: (kit, data) => labelModel(kit, data.text, data) });
}
