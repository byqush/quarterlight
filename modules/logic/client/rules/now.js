// What is going on in the games of this room, seen from one's own place: which game is mine, which gate is next, whose spark is that.
const PREFIX = 'logic.game.';
const NOTHING = Object.freeze({ game: null, id: null, me: null, watching: false });

/** 0:43.21, or 0:43.2 with one digit, or 0:43 without. */
export function clock(ms, digits = 2) {
  const t = Math.max(0, Math.floor(ms / 10)), s = Math.floor(t / 100), rest = digits ? `.${String(t % 100).padStart(2, '0').slice(0, digits)}` : '';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${rest}`;
}
export const seconds = ms => `${(Math.abs(ms) / 1000).toFixed(2)} s`;
export const points = n => `${n} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
export const said = (unit, s) => (unit === 'time' ? clock(s) : points(s));
export const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

export function createNow(app) {
  const games = new Map(), passed = new Set(), listeners = new Set(), owners = new Map();
  let mine = NOTHING;

  function find() {
    const id = app.store.get('me')?.id;
    let watched = NOTHING;
    for (const [cabinet, game] of games) {
      const me = game.players.find(p => p.id === id);
      if (me) return { game, id: cabinet, me, watching: false };
      if (game.watch.includes(id)) watched = { game, id: cabinet, me: null, watching: true };
    }
    return watched;
  }
  function look() {
    const old = mine;
    mine = find();
    if (mine.id !== old.id || mine.me?.state !== 'run') passed.clear();
    if (mine.id !== old.id) app.store.set('logic.game', mine.id);           // for others: a game has the screen, small talk can wait
    for (const fn of listeners) fn(mine, old);
  }
  function take(key, value) {
    if (!key.startsWith(PREFIX)) return false;
    const id = key.slice(PREFIX.length);
    if (value) games.set(id, value); else games.delete(id);
    return true;
  }
  app.bus.on('state', ({ key, value }) => { if (take(key, value)) look(); });
  app.bus.on('world:enter', () => {
    games.clear();
    for (const [key, value] of Object.entries(app.store.get('state') ?? {})) take(key, value);
    look();
  });
  app.bus.on('world:leave', () => { games.clear(); owners.clear(); passed.clear(); look(); });
  for (const evt of ['prop:add', 'prop:remove', 'prop:update']) app.bus.on(evt, ({ prop }) => { if (prop.type.startsWith('logic:')) owners.clear(); });

  /** The cabinet a gadget belongs to: the nearest, as on the server. */
  function owner(prop) {
    let id = owners.get(prop.id);
    if (id !== undefined) return id;
    let near = Infinity;
    id = null;
    for (const c of app.props.all('logic:game')) {
      const d = (c.x - prop.x) ** 2 + (c.y - prop.y) ** 2 + (c.z - prop.z) ** 2;
      if (d < near) { near = d; id = c.id; }
    }
    owners.set(prop.id, id);
    return id;
  }

  return {
    games, passed,
    get mine() { return mine; },
    get myId() { return app.store.get('me')?.id; },
    owner,
    /** What a gate means to me: 'next', 'done', 'later', or 'idle' when I am not playing here. */
    gate(prop) {
      const { me, id } = mine;
      if (!me || owner(prop) !== id || me.state === 'done' || me.state === 'out') return 'idle';
      if (me.next.includes(prop.id)) return 'next';
      if (me.state !== 'run') return 'idle';
      if (passed.has(prop.id)) return 'done';
      if (prop.type !== 'logic:checkpoint') return 'later';
      const first = me.next.map(g => app.props.get(g)).find(p => p?.type === 'logic:checkpoint' && p.data.n > 0);
      if (prop.data.n > 0 && (first ? prop.data.n < first.data.n : app.props.get(me.next[0])?.type === 'logic:finish')) return 'done';       // after coming back into the world
      return 'later';
    },
    /** Does the game around a thing run for me? Without a cabinet everything is always awake. */
    awake(prop) {
      const id = owner(prop);
      return id === null || (mine.id === id && mine.me?.state === 'run');
    },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
