// W11.5: the powers of the twelve artifacts (powers.js), the history of every piece, and the list of own worlds for the paper door.
import { ASK } from '../shared/rules.js';
import { createPowers } from './powers.js';

export function create(eco) {
  const { k, goods } = eco, { follow } = createPowers(eco);

  /** One piece: { made, spent, owners: [{ userId, name, how, at }] }, the first owner first. Null when it was never made. */
  function piece(item, no) {
    const row = goods.defOf(item)?.kind === 'artifact' ? k.db.get('SELECT made, spent FROM economy_pieces WHERE item = ? AND no = ?', item, no) : null;
    return row ? { made: row.made, spent: row.spent, owners: goods.history(item, no).reverse() } : null;
  }

  k.net.on('economy.history', { schema: ASK['economy.history'], rate: [40, 10] }, (_, { item, no }) => piece(item, no) ?? k.fail('No such piece has ever been made here.'));
  k.net.on('economy.follow', { schema: ASK['economy.follow'], rate: [6, 10], room: true }, follow);

  k.http.route('GET', '/api/economy/homes', { role: 'guest', rate: [20, 20] }, ({ user }) => ({ worlds: k.worlds.list({ owner: user.id, sort: 'name' }).filter(w => !w.system).map(w => ({ id: w.id, name: w.name })) }));

  return { piece };
}
