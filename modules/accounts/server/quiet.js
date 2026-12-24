// A mute holds for everything others can read, not only for the chat: names, signs, worlds, titles. Owner: W09.4.
// The dialog promises "you can still play and build", so only NEW words are refused. Moving a sign, another colour, a longer race: all of that goes on.
//
// Chat, letters, guest books and Rows ask accounts.muted() themselves, because they have more to say about it. The rest is here:
// things in the world by their schema, so that a new kind of sign needs no line in this file, and MESSAGES for whole messages that carry a name.
const MOST_IN_HAND = 200;

const WORLD = 'A new world needs a name, so it has to wait until then.', SIGN = 'New words on things have to wait until then. You can still move them and build.';
/** Message -> { when(data)?, say }: words for others inside, apart from things in the world and the two below. */
export const MESSAGES = {
  'worlds.create': { say: WORLD },
  'hunt.finale': { say: WORLD },
  'build.save': { say: 'A blueprint needs a title that others read, so it has to wait until then.' },       // the title stands over the building when it is raised
  'build.rename': { when: d => d.title !== undefined || d.shared === true, say: 'Titles of blueprints have to wait until then.' },
  'folk.pet.name': { say: 'Your companion keeps its name until then.' },
};

const isNew = (next, old) => typeof next === 'string' && next.trim() !== '' && next !== old;

/** heard: see server/heard.js. muted(userId): false or { say }. */
export function createQuiet(a, heard, muted) {
  const { k } = a, { watch } = heard;
  const inHand = new Map();               // user id -> words on things a muted person has taken away: undo may put them back

  function quiet(ctx, more) {
    const m = muted(ctx.user.id);
    if (m) k.fail(`${m.say} ${more}`);
  }

  // ── names, worlds, titles ───────────────────────────────────────────────
  for (const [type, { when, say }] of Object.entries(MESSAGES)) watch(type, (ctx, d) => { if (!when || when(d)) quiet(ctx, say); });
  watch('me.update', (ctx, d) => {
    if (['name', 'initials', 'bio'].some(key => isNew(d[key], ctx.user[key]))) quiet(ctx, 'The words on your card have to stay as they are until then.');
  });
  watch('world.settings', (ctx, { id, patch }) => {
    const world = k.worlds.get(id);
    if (!world || patch === null || typeof patch !== 'object') return;
    const tags = Array.isArray(patch.tags) && patch.tags.some(t => typeof t === 'string' && !world.tags?.includes(t.toLowerCase()));
    if (tags || isNew(patch.name, world.name) || isNew(patch.blurb, world.blurb)) quiet(ctx, 'The name and the words of your world have to stay as they are until then.');
  });

  // ── things ──────────────────────────────────────────────────────────────
  const isWriting = rule => typeof rule === 'string' && /^(?:string|text):/.test(rule);
  /** The words in data that do not stand in old. A choice out of a list, a colour, a wire or the id of a world is no writing. */
  function words(user, room, type, data, old) {
    const { schema } = k.reg.props.get(type) ?? {};
    if (!schema || data === null || typeof data !== 'object') return [];
    return Object.keys(schema).filter(key => isWriting(schema[key]) && isNew(data[key], old?.[key])).map(key => data[key])
      .filter(v => !heard.isId(room, v) && k.tryUse('social')?.row?.(user.id)?.id !== v);
  }
  const placed = (user, room, type, data) => words(user, room, type, data, k.reg.props.get(type)?.data).join('\n');

  watch('prop.place', (ctx, d) => {
    if (!d.data || !muted(ctx.user.id)) return;
    const text = placed(ctx.user, ctx.room, d.type, d.data);
    if (text && !inHand.get(ctx.user.id)?.includes(text)) quiet(ctx, SIGN);
  });
  watch('prop.update', (ctx, { id, patch }) => {
    if (!patch.data || !muted(ctx.user.id)) return;
    const prop = ctx.room?.props.get(id);
    if (prop && words(ctx.user, ctx.room, prop.type, patch.data, prop.data).length) quiet(ctx, SIGN);
  });

  // What was taken away may come back once for each time it was taken, and not once more.
  k.bus.on('prop:remove', ({ room, prop, player }) => {
    if (!player || !muted(player.id)) return;
    const text = placed(player, room, prop.type, prop.data);
    if (text) inHand.set(player.id, [...inHand.get(player.id) ?? [], text].slice(-MOST_IN_HAND));
  });
  k.bus.on('prop:place', ({ room, prop, player }) => {
    const list = player && inHand.get(player.id), i = list ? list.indexOf(placed(player, room, prop.type, prop.data)) : -1;
    if (i >= 0) list.splice(i, 1);
  });
  k.bus.on('accounts:lifted', ({ userId, kind }) => { if (kind === 'mute') inHand.delete(userId); });
  k.bus.on('user:remove', ({ user }) => { inHand.delete(user.id); });
}
