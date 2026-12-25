// Who has just done something together. It listens to what the other modules tell anyway and names two or more people and a word of DEEDS; nothing here
// is written down, and a module that is switched off simply never says anything.
const TOGETHER_MS = 240000, BLOCKS = 12;         // two people who have each put down so many blocks in the same few minutes have built together
const RACE_MS = 45000;                           // between two arrivals in the same race
const FEW = 12;                                  // of a great evening with forty helpers only the first ones are looked at

export function createTogether(k, nudge) {
  const say = (ids, deed) => { const list = [...new Set(ids ?? [])].slice(0, FEW); if (list.length > 1) nudge(list, deed); };

  k.bus.on('social:friend', ({ a, b }) => say([a, b], 'friends'));
  k.bus.on('avatars:duo', ({ a, b }) => say([a, b], 'greeted'));
  k.bus.on('build:raised', ({ userIds }) => say(userIds, 'raised'));
  k.bus.on('arcade:mended', ({ userIds }) => say(userIds, 'mended'));
  k.bus.on('folk:raid', ({ state, helpers }) => { if (state === 'won') say(helpers, 'freed'); });

  const races = new Map();                       // track and room -> [{ id, at }], the latest arrivals
  k.bus.on('race:finish', ({ userId, track, count }) => {
    const room = k.rooms.ofUser(userId), now = k.now();
    if (!room || count < 2) return;
    const key = `${track} ${room.key}`, list = (races.get(key) ?? []).filter(r => now - r.at < RACE_MS && r.id !== userId);
    list.push({ id: userId, at: now });
    races.set(key, list);
    if (races.size > 200) races.delete(races.keys().next().value);
    say(list.map(r => r.id), 'raced');
  });

  k.bus.on('edit', ({ room, userId, count }) => {
    if (!userId || !count) return;
    const now = k.now(), hands = (room.data.economyHands ??= new Map()), mine = hands.get(userId);
    if (!mine || now - mine.since > TOGETHER_MS) hands.set(userId, { since: now, n: count }); else mine.n += count;
    if (hands.size < 2 || hands.get(userId).n < BLOCKS) return;
    const all = [];
    for (const [id, h] of hands) if (now - h.since > TOGETHER_MS) hands.delete(id); else if (h.n >= BLOCKS) all.push(id);
    if (all.length < 2) return;
    hands.clear();                               // the next word about it only after as much again
    say(all, 'built');
  });
}
