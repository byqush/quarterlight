// W07.3: the lists and the night sky of the atlas.
import { MOST } from '../shared/messages.js';

export function createAtlas(k, w) {
  w.on('list', { rate: [40, 10] }, (ctx, { tab, search, tag, offset = 0, limit = MOST.page }) => {
    const all = k.worlds.list({ visibility: tab === 'mine' ? undefined : 'public', owner: tab === 'mine' ? ctx.user.id : undefined, search, tag, sort: tab === 'new' ? 'new' : 'glow', limit: MOST.lights });
    return { cards: all.slice(offset, offset + limit).map(x => w.card(x, ctx.user)), total: all.length };
  });
}
