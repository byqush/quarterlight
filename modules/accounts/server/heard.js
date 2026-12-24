// What the server itself has heard, so that nobody can invent a quote. Kept in memory only, for ten minutes, and used for nothing but reports.
// It also reads the few writings no squad filters: names of worlds, and texts on signs. Owner: W09.4.
//
// createHeard(a) returns
//   of(userId, listenerId)   the lines of a person which this listener could hear: [{ text, channel, world, at }], oldest first
//   isId(room, text)         true when a text is the id of a world, a thing or a person, and not writing
//   watch(type, fn)          runs fn(ctx, data) before the handler of one kind of message; throw to refuse it. Other kinds cost one look into a Map
import { clean } from './clean.js';

const KEEP = 12, KEEP_MS = 600000;         // lines of one person to one audience: whispering a lot does not push out what was said aloud
const MOST = 72;                          // lines of one person altogether
const LONGEST_NAME = 20;
const BLOB = 64;                          // a longer text without any space inside free data is a picture or a tune, not words
const PIECE = 4000;                       // as much as clean() reads at once
const COLOUR = /^#[0-9a-f]{3,8}$/i;
const TOWER = /\p{M}{3}/u;

const stars = text => text.split('*').length;

export function createHeard(a) {
  const { k } = a;
  const lines = new Map();                // user id -> entries, oldest first
  const watchers = new Map();             // message type -> functions
  const social = () => k.tryUse('social');

  function watch(type, fn) {
    if (!watchers.has(type)) watchers.set(type, []);
    watchers.get(type).push(fn);
  }
  k.net.use((ctx, type, data) => {
    const list = watchers.get(type);
    if (list) for (const fn of list) fn(ctx, data);
  });

  // ── what people say ─────────────────────────────────────────────────────
  const forgetOne = (list, group) => { list.splice(list.findIndex(e => e.group === group), 1); };
  /** The audience that heard most. */
  function longest(list) {
    const n = new Map();
    for (const e of list) n.set(e.group, (n.get(e.group) ?? 0) + 1);
    return [...n].reduce((x, y) => (y[1] > x[1] ? y : x))[0];
  }

  function remember(ctx, text, more) {
    const id = ctx.user.id, r = clean(text);
    if (!r.ok || !r.text || a.safety.muted(id)) return;            // nobody will read it, so nobody has heard it
    const at = k.now(), list = (lines.get(id) ?? []).filter(e => at - e.at < KEEP_MS), group = more.to ?? (more.channel === 'here' ? ctx.room.key : more.channel);
    list.push({ text: r.text, at, world: ctx.room?.world.name ?? '', group, ...more });
    if (list.filter(e => e.group === group).length > KEEP) forgetOne(list, group);
    if (list.length > MOST) forgetOne(list, longest(list));
    lines.set(id, list);
  }

  /** Whether a line for one person arrives there at all. */
  const reaches = (from, to) => to && to !== from && !a.data.blocks.between(from, to) && a.privacy.allows(to, 'whisper', from);

  /** Names may contain spaces, so the longest name that exists wins, as in the chat itself. */
  function addressee(rest) {
    const words = rest.split(' ');
    for (let n = words.length; n > 0; n--) {
      const name = words.slice(0, n).join(' '), user = name && name.length <= LONGEST_NAME ? k.users.byName(name) : null;
      if (user) return { to: user.id, text: words.slice(n).join(' ') };
    }
    return { to: null, text: '' };
  }

  watch('social.say', (ctx, d) => {
    let { channel, to, text } = d;
    if (text[0] === '/') {
      const [, word, rest] = /^\/(\S*) ?(.*)$/s.exec(text), command = word.toLowerCase();
      if (command === 'w') { channel = 'whisper'; ({ to, text } = addressee(rest)); }
      else if (command === 'p' || command === 'r') { channel = command === 'p' ? 'party' : 'row'; text = rest; }
      else if (command === 'me') text = rest;
      else return;
    }
    const me = ctx.user.id;
    if (channel === 'whisper') { if (reaches(me, to) && k.users.isOnline(to)) remember(ctx, text, { channel, to }); return; }
    if (channel === 'party') { const party = social()?.party?.(me); if (party) remember(ctx, text, { channel, ears: new Set(party.members) }); return; }
    if (channel === 'row') { const row = social()?.row?.(me); if (row) remember(ctx, text, { channel, row: row.id }); return; }
    // What is said in a public world is public. In any other world only those who stood there have heard it.
    if (ctx.room) remember(ctx, text, { channel: 'here', ears: ctx.room.world.visibility === 'public' ? null : new Set(ctx.room.players.keys()) });
  });
  // The handler may still refuse a letter (to a stranger, into a full box, with coins that are not there). It counts once it lies in the box.
  const inTheBox = once => { try { return !!k.db.get('SELECT 1 FROM social_letters WHERE once = ?', once); } catch { return false; } };
  watch('social.letter.send', (ctx, { to, text, key }) => {
    const once = `${ctx.user.id}:${key}`;
    if (!reaches(ctx.user.id, to) || inTheBox(once)) return;
    k.after(0, () => { if (inTheBox(once)) remember(ctx, text, { channel: 'letter', to }); });
  });

  function audible(e, listener) {
    if (e.to) return e.to === listener;
    if (e.row) return social()?.row?.(listener)?.id === e.row;
    return !e.ears || e.ears.has(listener);
  }
  function of(userId, listenerId) {
    const now = k.now();
    return (lines.get(userId) ?? []).filter(e => now - e.at < KEEP_MS && audible(e, listenerId)).map(({ text, channel, world, at }) => ({ text, channel, world, at }));
  }
  k.every(60000, () => {
    const now = k.now();
    for (const [id, list] of lines) if (now - list.at(-1).at >= KEEP_MS) lines.delete(id);
  });
  k.bus.on('user:remove', ({ user }) => { lines.delete(user.id); });

  // ── what people write on things ─────────────────────────────────────────
  /** Ids of worlds, things and people are not words, and a star in one of them would break it. */
  const isId = (room, v) => !!(k.worlds.get(v) || k.worlds.bySlug(v) || k.reg.props.has(v) || k.reg.items.has(v) || room?.props.get(v) || (/^u_\w{6,30}$/.test(v) && k.users.get(v)));

  /** The text as it may stand there. free: from data without a fixed form, where a long string without spaces is not writing. */
  function writing(room, v, free) {
    if (v.length < 2 || COLOUR.test(v) || (free && v.length > BLOB && !/\s/.test(v)) || isId(room, v)) return v;
    const hurts = () => k.fail('Those words hurt people, so they cannot stand here. Write something else.');
    if (v.length > PIECE) {
      for (let i = 0; i < v.length; i += PIECE - 100) if (!clean(v.slice(i, i + PIECE)).ok) hurts();
      return v;
    }
    const r = clean(v);
    if (!r.ok) hurts();
    return stars(r.text) > stars(v) || TOWER.test(v) ? r.text : v;                // everything else stays exactly as it was written
  }
  function writings(room, node, schema, depth = 0) {
    if (node === null || typeof node !== 'object' || depth > 24) return;
    for (const key of Object.keys(node)) {
      const v = node[key], rule = schema?.[key], free = typeof rule !== 'string' || rule.startsWith('json');
      if (typeof v === 'string') node[key] = writing(room, v, free);
      else writings(room, v, null, depth + 1);
    }
  }
  watch('prop.place', (ctx, d) => { if (d.data) writings(ctx.room, d.data, k.reg.props.get(d.type)?.schema); });
  watch('prop.update', (ctx, { id, patch }) => { if (patch.data) writings(ctx.room, patch.data, k.reg.props.get(ctx.room?.props.get(id)?.type)?.schema); });

  watch('world.settings', (ctx, { patch }) => {
    if (patch === null || typeof patch !== 'object') return;
    const label = text => { const { reason } = clean(text, { strict: true }); if (reason) k.fail(reason); };
    if (typeof patch.name === 'string') label(patch.name);
    if (Array.isArray(patch.tags)) for (const tag of patch.tags) if (typeof tag === 'string') label(tag);
    if (typeof patch.blurb === 'string') patch.blurb = writing(null, patch.blurb, false);
  });

  return { of, watch, isId };
}
