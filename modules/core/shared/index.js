import { STREET } from './street.js';
import { NATURE } from './nature.js';
import { SIGNS } from './signs.js';

/** The props every world can use. Models are in client/models, behaviour in server/. */
export default function (reg) {
  reg.props.addAll([...SIGNS, ...STREET, ...NATURE]);
}
