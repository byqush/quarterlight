// The prize counter: tickets against things. The economy keeps the shop: it knows who stands there, takes the tickets and hands over the prize in one step. Owner: W16.4.
import { PROP, TICKET } from '../shared/ids.js';
import { PRIZES, SHOP } from '../shared/defs/prizes.js';

export function create({ k }) {
  k.props.handle(PROP.counter, {
    use(room, prop, player) {
      const economy = k.tryUse('economy');
      if (!economy?.open) k.fail('The counter is closed right now. You keep your tickets.');
      economy.open(player, SHOP);
      return {};
    },
  });
  return {
    start() {
      k.tryUse('economy')?.shop?.({
        id: SHOP, title: 'The prize counter', blurb: 'Tickets only. Every machine in the house pays some, a better run pays more.', pay: TICKET,
        sells: PRIZES.map(({ id, data }) => ({ item: id, price: data.tickets })),
      });
    },
  };
}
