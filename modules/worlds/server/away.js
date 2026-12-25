// "While you were away": what happened in somebody's worlds since they were last here, in one or two sentences on one card.
// Nothing is estimated and nothing is sent that the owner could not read in the guest book or among the visitors anyway. Who hides from this
// owner or is blocked is not named. A piece of news is told once: from the moment its card is on the screen, whatever is pressed then.
const QUOTE = 60;                                            // characters of a line from the guest book, the rest is in the book: a phone has six lines for the whole card
const NAMES = 2;                                             // named one by one, the others are counted
const MOST_WELCOMES = 10;
const AGAIN_MS = 20 * 3600000;                               // that somebody was there is news once a day, however often they come and go

const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const and = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const quote = text => `"${text.length > QUOTE ? `${text.slice(0, QUOTE - 1).trimEnd()}…` : text}"`;

/**
 * The sentences. worlds: [{ id, name, people: [{ id, name or null, visited, liked, line: { text, at } or undefined, lines }] }], only worlds and people with news.
 * welcomes: [{ id, name, by }], worlds one became a builder of. Returns { text, world: { id, name }, open: 'book' | 'page' | 'go' } or null.
 */
export function tellAway(worlds, welcomes = []) {
  if (!worlds.length && !welcomes.length) return null;
  const said = [], all = worlds.flatMap(w => w.people.map(p => ({ ...p, w }))), lines = all.filter(p => p.line).sort((a, b) => b.line.at - a.line.at);
  const total = lines.reduce((n, p) => n + p.lines, 0), last = lines[0], more = total > 1 ? `, and ${total === 2 ? 'one more line waits' : `${total - 1} more lines wait`}.` : '', top = worlds.toSorted((a, b) => b.people.length - a.people.length)[0];
  const who = [...new Map(all.map(p => [p.id, p])).values()], named = p => p.name ?? 'Somebody';
  if (worlds.length === 1 && who.length === 1) {
    const [p] = who, deeds = [...(p.visited ? [`visited ${top.name}`] : []), ...(p.liked ? [p.visited ? 'gave it a heart' : `gave ${top.name} a heart`] : [])];
    if (p.line) deeds.push(p.visited || p.liked ? `wrote ${quote(p.line.text)}` : `wrote in the guest book of ${top.name}: ${quote(p.line.text)}`);
    said.push(`${named(p)} ${and(deeds)}${p.line ? more : '.'}`);
  } else if (worlds.length) {
    const known = who.filter(p => p.name), first = known.slice(0, known.length - NAMES === 1 && known.length === who.length ? NAMES + 1 : NAMES).map(p => p.name), rest = who.length - first.length;
    const crowd = first.length ? and([...first, ...(rest ? [some(rest, 'other')] : [])]) : some(who.length, 'person', 'people');
    said.push(worlds.length === 1 ? `${crowd} visited ${top.name}.` : worlds.length === 2 ? `${crowd} visited ${and(worlds.map(w => w.name))}.` : `${crowd} visited ${worlds.length} of your worlds, ${top.name} among them.`);
    const likes = all.filter(p => p.liked), same = likes.length === 1 && last && worlds.length === 1 && likes[0].id === last.id;
    if (same) said.push(`${named(last)} gave it a heart and wrote ${quote(last.line.text)}${more}`);
    else if (likes.length === 1) said.push(`${named(likes[0])} gave ${worlds.length === 1 ? 'it' : likes[0].w.name} a heart.`);
    else if (likes.length) said.push(`You have ${likes.length} new hearts.`);
    if (last && !same) said.push(`${named(last)} wrote ${worlds.length === 1 ? '' : `in ${last.w.name}: `}${quote(last.line.text)}${more}`);
  }
  if (welcomes.length) said.push(welcomes.length === 1 ? `${welcomes[0].by} made you a builder of ${welcomes[0].name}.` : `You are a builder of ${and(welcomes.slice(0, 3).map(x => x.name))}${welcomes.length > 3 ? ' and more' : ''} now.`);
  const { id, name } = last?.w ?? top ?? welcomes[0];
  return { text: said.map((s, i) => (s.endsWith('"') && !/[.!?…]"$/.test(s) && i < said.length - 1 ? `${s}.` : s)).join(' '), world: { id, name }, open: last ? 'book' : top ? 'page' : 'go' };
}

export function createAway(k, w) {
  const { db, now, store } = k, scope = id => `user:${id}`;
  // since: from when on nothing has been told. open: somebody left and has not asked yet, then a second leaving does not hide the news of the first absence.
  // After a crash nobody was seen leaving; then it counts from the last time this was asked.
  const mark = (id, since, open) => store.set(scope(id), 'away', { since, open });

  k.bus.on('user:offline', ({ user }) => { if (!store.get(scope(user.id), 'away')?.open) mark(user.id, now(), true); });

  function gather(me, since, told) {
    const accounts = k.tryUse('accounts'), found = [];
    for (const world of k.worlds.list({ owner: me })) {
      const people = new Map(), of = id => {
        if (id === me || accounts?.blocked?.(me, id)) return null;
        if (!people.has(id)) people.set(id, { id, name: null, visited: false, liked: false, line: undefined, lines: 0 });
        return people.get(id);
      };
      const each = (sql, fn) => { for (const r of db.all(sql, world.id, since)) { const p = of(r.user_id); if (p) fn(p, r); } };
      each('SELECT user_id FROM worlds_stays WHERE world_id = ? AND last > ? ORDER BY last DESC', p => { p.visited = true; });
      each('SELECT user_id FROM worlds_likes WHERE world_id = ? AND at > ? ORDER BY at DESC', p => { p.liked = true; });
      each('SELECT user_id, text, at FROM worlds_book WHERE world_id = ? AND at > ? ORDER BY at DESC', (p, r) => { p.line ??= { text: r.text, at: r.at }; p.lines++; });
      for (const [id, p] of people) if (!p.liked && !p.line && told[`${world.id} ${id}`] > now() - AGAIN_MS) people.delete(id);
      // Whoever only looked in and keeps to themselves where they are stays without a name. A line in the book is signed anyway.
      for (const p of people.values()) if (p.line || accounts?.allows?.(p.id, 'where', me) !== false) p.name = k.users.get(p.id)?.name || null;
      if (people.size) found.push({ id: world.id, name: world.name, people: [...people.values()] });
    }
    return found;
  }

  /** Somebody who is not here has become a builder. */
  w.welcomeLater = (userId, worldId, by) => store.set(scope(userId), 'welcomes', [...store.get(scope(userId), 'welcomes', []).filter(x => x.id !== worldId), { id: worldId, by }].slice(-MOST_WELCOMES));

  w.on('away', { rate: [20, 60] }, (ctx, { seen }) => {
    const me = ctx.user.id, was = store.get(scope(me), 'away'), at = now(), told = store.get(scope(me), 'told', {});
    if (seen !== undefined) {
      if (!was?.told || seen !== was.at) return { news: null };                      // another window has read it meanwhile
      const recent = Object.entries({ ...told, ...Object.fromEntries(was.told.map(key => [key, at])) }).filter(([, when]) => when > at - AGAIN_MS);
      store.set(scope(me), 'told', Object.fromEntries(recent));
      store.set(scope(me), 'welcomes', store.get(scope(me), 'welcomes', []).filter(x => !was.welcomes.includes(x.id)));
      mark(me, was.at, false);
      return { news: null };
    }
    const welcomes = store.get(scope(me), 'welcomes', []).filter(x => k.worlds.get(x.id) && k.worlds.role(me, x.id) === 'editor').map(x => ({ ...x, name: k.worlds.get(x.id).name }));
    const found = was ? gather(me, was.since, told) : [], news = tellAway(found, welcomes);
    if (!news) { mark(me, at, false); return { news }; }
    // Nobody has read it yet. A page that is gone before the card came asks again and hears the same.
    store.set(scope(me), 'away', { since: was?.since ?? at, open: true, at, told: found.flatMap(x => x.people.map(p => `${x.id} ${p.id}`)), welcomes: welcomes.map(x => x.id) });
    return { news: { ...news, at } };
  });
}
