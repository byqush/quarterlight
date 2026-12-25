// What somebody has to hear about a fight that ended while they could not see it: the server stopped, or their page was gone for too long.
//
//   news.tell(id, text, kind)     at once, or when they are back
//   news.later(id, text, kind)    when they are back, wherever that is
//   news.begins(id, fight)        a fight is on: { kind: 'ring' | 'lot' | 'pit' | 'press', other, stake, coins, key }. It lies on the disk until ends(id), so a crash cannot swallow it
//   news.has(id, patch)           what changed in it: the take of the Pit after a wave
//   news.ends(id)
//   news.stopped(fight)           the sentence for a fight that the server has cut off
// What still lies there when the server starts was cut off by a crash. Stakes come back in pots.js, the take of the Pit is paid here.
const FIGHT = 'fight:';                  // + user id, in the scope global
const MOST = 3;                          // sentences that wait for one person

export function create(arena) {
  const { k } = arena, scope = id => `user:${id}`;

  const news = {
    later(id, text, kind = 'info') { k.store.set(scope(id), 'news', [...k.store.get(scope(id), 'news', []), { text, kind }].slice(-MOST)); },
    tell(id, text, kind = 'info') { if (!k.net.toUser(id, 'notice', { text, kind })) news.later(id, text, kind); },
    begins: (id, fight) => k.store.set('global', FIGHT + id, fight),
    has(id, patch) { const fight = k.store.get('global', FIGHT + id, null); if (fight) k.store.set('global', FIGHT + id, { ...fight, ...patch }); },
    ends: id => k.store.del('global', FIGHT + id),
    stopped({ kind, other, stake, coins }) {
      if (kind === 'pit') return `The server stopped while you were in the Pit. ${coins ? `The ${coins} coins you had by then are yours.` : 'It begins again at the first wave.'}`;
      if (kind === 'press') return 'The server stopped in the middle of the fight against the Press. Ring the bell, and it comes again.';
      return `The server stopped in the middle of your match ${other ? `against ${other}` : 'in the Lot'}. Nobody has won${stake ? `, and your ${stake} coins came back` : ''}.`;
    },
  };

  function deliver({ player }) {
    const list = k.store.get(scope(player.id), 'news', null);
    if (!list) return;
    k.store.del(scope(player.id), 'news');
    for (const { text, kind } of list) player.send('notice', { text, kind });
  }
  k.bus.on('room:join', deliver);
  k.bus.on('room:back', deliver);

  function start() {
    for (const [key, fight] of Object.entries(k.store.all('global'))) {
      if (!key.startsWith(FIGHT)) continue;
      const id = key.slice(FIGHT.length);
      try {
        if (k.users.get(id)) {
          const paid = fight.coins ? k.tryUse('economy')?.reward(id, { coins: fight.coins }, 'The Pit, when the server stopped', fight.key)?.coins ?? 0 : 0;
          news.later(id, news.stopped({ ...fight, coins: paid }));
        }
      } catch (err) { k.log.error('a fight that was cut off:', err); }
      k.store.del('global', key);
    }
  }
  return { api: news, start };
}
