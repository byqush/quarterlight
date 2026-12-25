import { CART_HELP, CART_PROPS } from './defs/carts.js';
import { CONTROL_HELP, CONTROL_PROPS } from './defs/control.js';
import { DRIVE_HELP } from './defs/drive.js';
import { DRIVER_HELP } from './defs/drivers.js';
import { KIT_HELP, KIT_PROPS } from './defs/kit.js';
import { TRACK_HELP } from './defs/tracks.js';

export default function (reg) {
  reg.props.addAll([...CART_PROPS, ...CONTROL_PROPS, ...KIT_PROPS]);
  reg.kind('help').addAll([...TRACK_HELP, ...DRIVE_HELP, ...CONTROL_HELP, ...DRIVER_HELP, ...CART_HELP, ...KIT_HELP]);
}
