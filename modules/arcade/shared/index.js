import { GAMES } from './games/index.js';
import * as cabinets from './defs/cabinets.js';
import * as prizes from './defs/prizes.js';
import * as hall from './defs/hall.js';
import { HELP } from './defs/help.js';

export default function (reg) {
  reg.kind('cabinets').addAll(GAMES.map(({ id, title, line, players, ida }) => ({ id: `arcade:${id}`, game: id, title, line, players, ida })));
  for (const part of [prizes, hall]) reg.items.addAll(part.ITEMS);
  for (const part of [cabinets, prizes, hall]) reg.props.addAll(part.PROPS);
  reg.kind('help').addAll(HELP);
}
