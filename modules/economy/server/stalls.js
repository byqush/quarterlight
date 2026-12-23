// W11.2: the four stalls of the market in Overglass: what they sell, and their bodies, which appear when the city opens.
import { MATERIALS, TOYS } from '../shared/goods.js';
import { tradable } from '../shared/rules.js';
import { STALL, STALL_LOOKS } from '../shared/props-shops.js';
import { stallAt } from './places.js';

const SCARCE = { 'economy:blank-coin': 3, 'economy:prism': 3 };       // pieces a day for the whole server
const WARDROBE = 8;

export function createStalls(eco, shops) {
  const { k, goods } = eco, names = Object.keys(STALL_LOOKS);

  const sells = {
    parts: { sells: MATERIALS.map(({ id }) => ({ item: id, ...(SCARCE[id] && { left: SCARCE[id] }) })) },
    fireworks: { sells: TOYS.map(({ id }) => ({ item: id })) },
    hatstand: { sells: () => k.reg.items.where(d => d.kind === 'wearable' && tradable(d) && !d.data?.starter).map(d => ({ item: d.id })), daily: WARDROBE, mix: d => d.slot },
    lost: { sells: () => k.reg.items.where(d => d.kind === 'artifact' && d.data?.from === 'found' && goods.left(d.id) > 0).map(d => ({ item: d.id, left: 1 })), daily: 1 },
  };
  for (const name of names) { const { shop: id, title, blurb } = STALL_LOOKS[name]; shops.shop({ id, title, blurb, ...sells[name] }); }

  /** What the model needs: which things, for how much, and what is gone for today. */
  const dataOf = name => ({ stall: name, goods: shops.view(STALL_LOOKS[name].shop).offers.map(o => ({ item: o.item, price: o.price, gone: o.left === 0 })) });

  function furnish(room) {
    for (const name of names) {
      const at = stallAt(room, name);
      if (at) room.props.add({ type: STALL, ...at, data: dataOf(name) }, { save: false });
    }
  }

  function refresh(shopId) {
    const name = names.find(n => STALL_LOOKS[n].shop === shopId);
    if (!name) return;
    const data = dataOf(name), text = JSON.stringify(data.goods);
    for (const room of k.rooms.all()) {
      if (!stallAt(room, name)) continue;
      for (const prop of room.props.all(STALL)) if (prop.data.stall === name && JSON.stringify(prop.data.goods) !== text) room.props.update(prop.id, { data });
    }
  }

  k.props.handle(STALL, { use(room, prop, player) { shops.open(player, STALL_LOOKS[prop.data.stall].shop); return {}; } });
  shops.onChange(refresh);
  k.bus.on('room:open', ({ room }) => furnish(room));
  return { start() { for (const room of k.rooms.all()) if (!room.props.all(STALL).length) furnish(room); } };
}
