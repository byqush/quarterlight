// People: guests, accounts, passwords and sessions.
// There is one live object per user. Rooms and sockets keep a reference to it, so an update is seen everywhere at once.
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { LIMITS, ROLES } from '../../shared/constants.js';
import { hash } from '../../shared/rng.js';
import { must } from '../../shared/schema.js';

const scrypt = promisify(scryptCallback);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 32;

const DAY = 86400000;
const SESSION_DAYS = 365;
const CACHE_USERS = 5000;

const COLORS = ['#ff7a3d', '#ffd27a', '#ff4f7b', '#38d6c4', '#6aa8ff', '#b98cff', '#8fd65c', '#ff9ec4', '#f2a541', '#5fd0ff'];

// Names of the story and names that sound like staff. Compared without spaces, dashes and trailing digits, so "Collector 12" is taken too.
const RESERVED = new Set(['ida', 'arkwright', 'idaarkwright', 'sterling', 'grist', 'sterlinggrist', 'collector', 'collectors', 'amalgam', 'amalgamated',
  'amalgamatedamusements', 'quarterlight', 'admin', 'admins', 'administrator', 'mod', 'mods', 'moderator', 'moderators', 'system', 'server', 'root', 'operator',
  'owner', 'staff', 'support', 'official', 'kernel', 'everyone', 'nobody']);
const NAME = /^[\p{L}\p{M}\p{Nd} _-]+$/u;

const foldName = name => name.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
const letters = text => [...text.normalize('NFC')].filter(c => /[\p{L}\p{Nd}]/u.test(c));
const sha = token => createHash('sha256').update(token).digest('hex');

/** Slows down guessing: after `free` failures every further try has to wait, twice as long each time. */
class Brake {
  constructor(now, free, maxSeconds) { this.now = now; this.free = free; this.max = maxSeconds; this.map = new Map(); }
  /** Seconds until the next try is allowed. */
  wait(key) {
    const e = this.map.get(key);
    if (!e || e.n < this.free) return 0;
    const pause = Math.min(this.max, 2 ** (e.n - this.free)) * 1000;
    return Math.max(0, Math.ceil((e.at + pause - this.now()) / 1000));
  }
  /** Counts a try before its result is known, so many tries at the same moment do not slip through. */
  hit(key) {
    const now = this.now(), e = this.map.get(key);
    if (this.map.size > 2000) for (const [k, v] of this.map) if (now - v.at > 900000) this.map.delete(k);
    this.map.delete(key);
    this.map.set(key, { n: (e && now - e.at < 900000 ? e.n : 0) + 1, at: now });
    if (this.map.size > 20000) this.map.delete(this.map.keys().next().value);
  }
  undo(key) { const e = this.map.get(key); if (e && --e.n <= 0) this.map.delete(key); }
  clear(key) { this.map.delete(key); }
}

async function hashPassword(password) {
  const salt = randomBytes(16), key = await scrypt(password, salt, KEY_BYTES, COST);
  return `scrypt$${COST.N}$${COST.r}$${COST.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function checkPassword(password, stored) {
  const [, N, r, p, salt, key] = stored.split('$'), want = Buffer.from(key, 'base64');
  const got = await scrypt(password, Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p, maxmem: COST.maxmem });
  return timingSafeEqual(got, want);
}
// Checked when nobody has the name, so the answer takes equally long and does not tell which names exist.
const NOBODY = `scrypt$${COST.N}$${COST.r}$${COST.p}$${randomBytes(16).toString('base64')}$${randomBytes(KEY_BYTES).toString('base64')}`;

export function createUsers(kernel) {
  const { db, fail, now, bus } = kernel;
  db.migrate([
    `CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, role TEXT NOT NULL, pass TEXT, avatar TEXT, color TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '', initials TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL) STRICT`,
    `CREATE TABLE sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE, created INTEGER NOT NULL, seen INTEGER NOT NULL) STRICT`,
    'CREATE INDEX sessions_user ON sessions (user_id)',
    'CREATE TABLE server_info (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT',
  ]);
  db.run('DELETE FROM sessions WHERE seen < ?', now() - SESSION_DAYS * DAY);
  // Browsers share cookies between all ports of one host, so the cookie is named after this data folder:
  // a second server on the same computer does not sign anybody out.
  db.run('INSERT INTO server_info VALUES (?, ?) ON CONFLICT DO NOTHING', 'cookie', `ql_${kernel.uid().slice(0, 8)}`);
  const cookieName = db.get('SELECT value FROM server_info WHERE key = ?', 'cookie').value;

  // ── the live objects ────────────────────────────────────────────────────
  const cache = new Map();               // id -> User
  const sockets = new Map();             // id -> open sockets
  const isOnline = id => sockets.has(id);

  function keep(row) {
    if (cache.size >= CACHE_USERS) for (const id of cache.keys()) if (!isOnline(id)) cache.delete(id);
    const user = {
      id: row.id, name: row.name, role: row.role, guest: row.role === 'guest', created: row.created, seen: row.seen,
      avatar: row.avatar ? JSON.parse(row.avatar) : null, color: row.color, bio: row.bio, initials: row.initials,
    };
    cache.set(user.id, user);
    return user;
  }
  function get(id) {
    const user = cache.get(id);
    if (user) return user;
    const row = typeof id === 'string' ? db.get('SELECT * FROM users WHERE id = ?', id) : null;
    return row ? keep(row) : null;
  }
  const rowByName = name => db.get('SELECT * FROM users WHERE name_key = ?', foldName(name));
  function byName(name) {
    const row = rowByName(String(name));
    return row ? cache.get(row.id) ?? keep(row) : null;
  }

  // ── names ───────────────────────────────────────────────────────────────
  function cleanName(raw) {
    const name = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim(), length = [...name].length;
    if (length < 2 || length > LIMITS.name) fail(`A name has 2 to ${LIMITS.name} characters.`);
    if (!NAME.test(name) || /\p{M}{3}/u.test(name)) fail('A name can use letters, digits, spaces, _ and -.');
    if (!letters(name).length) fail('A name needs at least one letter or digit.');
    if (RESERVED.has(foldName(name).replace(/ /g, '').replace(/\p{Nd}+$/u, ''))) fail('That name is reserved. Please choose another one.');
    return name;
  }
  /** The name itself, or the name with the first free number behind it. */
  function freeName(name) {
    if (!rowByName(name)) return name;
    for (let n = 2; ; n++) {
      const tail = ` ${n <= 30 ? n : 100 + Math.floor(Math.random() * 99900)}`;
      const next = [...name].slice(0, LIMITS.name - tail.length).join('').trim() + tail;
      if (!rowByName(next)) return next;
    }
  }
  /** Accounts come before guests: a guest who is not here gives the name up and gets a number instead. */
  function takeName(name) {
    const holder = byName(name);
    if (!holder) return;
    if (!holder.guest) fail('That name is already taken. Please choose another one.');
    if (isOnline(holder.id)) fail('A guest is playing under that name right now. If that is you, keep your guest and add a password to it.');
    write(holder, { name: freeName(holder.name) });
  }

  function initialsOf(name) {
    const words = name.split(/[\s_-]+/).filter(Boolean), all = letters(name).map(c => c.toUpperCase()).filter(c => [...c].length === 1);
    let list = words.length >= 3 ? words.slice(0, 3).map(w => letters(w)[0]?.toUpperCase()).filter(Boolean) : [];
    if (list.length < 3) list = all.slice(0, 3);
    while (list.length < 3) list.push(list.at(-1) ?? 'A');
    if (list.join('') === 'IDA') list[2] = 'X';         // that line on the score boards belongs to somebody else
    return list.join('');
  }

  // ── changes ─────────────────────────────────────────────────────────────
  function cleanPatch(user, patch) {
    const out = {};
    if ('name' in patch) {
      out.name = cleanName(patch.name);
      const holder = byName(out.name);
      if (holder && holder !== user) {
        if (user.guest) fail('Somebody already has that name. Please choose another one.');
        takeName(out.name);
      }
    }
    if ('color' in patch) out.color = must({ color: 'color' }, patch).color;
    if ('bio' in patch) out.bio = must({ bio: `text:0..${LIMITS.blurb}` }, patch).bio;
    if ('avatar' in patch) out.avatar = must({ avatar: 'json:0..8192?' }, patch).avatar ?? null;
    if ('initials' in patch) {
      out.initials = String(patch.initials).normalize('NFC').toUpperCase();
      if ([...out.initials].length !== 3 || letters(out.initials).length !== 3) fail('Initials are exactly three letters or digits.');
      if (out.initials === 'IDA') fail('Those initials are taken for good. Please choose others.');
    }
    if ('role' in patch && patch.role !== user.role) {
      if (!ROLES.includes(patch.role)) throw new Error(`unknown role "${patch.role}"`);
      if (user.guest || patch.role === 'guest') fail('Guests get a role by adding a password to their name.');
      if (user.role === 'admin' && db.get("SELECT count(*) AS n FROM users WHERE role = 'admin'").n < 2) fail('This is the only admin. Name another one first.');
      out.role = patch.role;
    }
    if ('seen' in patch) out.seen = Math.floor(patch.seen);
    return out;
  }

  /** Saves checked values, updates the live object and tells everybody who cares. */
  function write(user, patch) {
    const columns = { ...patch };        // only what changes: the live object may be behind while a transaction is open
    if ('name' in patch) columns.name_key = foldName(patch.name);
    if ('avatar' in patch) columns.avatar = patch.avatar === null ? null : JSON.stringify(patch.avatar);
    db.run(`UPDATE users SET ${Object.keys(columns).map(c => `${c} = ?`).join(', ')} WHERE id = ?`, ...Object.values(columns), user.id);
    db._after(() => {
      if ('role' in patch) patch.guest = patch.role === 'guest';
      Object.assign(user, patch);
      if (Object.keys(patch).every(k => k === 'seen')) return;
      kernel.net?.toUser(user.id, 'me', { patch });
      bus.emit('user:update', { user, patch });
    });
    return user;
  }

  function insert(name, role, pass) {
    const id = kernel.uid('u'), t = now();
    db.run('INSERT INTO users (id, name, name_key, role, pass, color, initials, created, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, name, foldName(name), role, pass, COLORS[hash(id) % COLORS.length], initialsOf(name), t, t);
    return id;
  }

  // ── sign-in ─────────────────────────────────────────────────────────────
  const byNameBrake = new Brake(now, 5, 60), byAddressBrake = new Brake(now, 20, 60);
  const accountRole = () => (db.get("SELECT 1 FROM users WHERE role <> 'guest' LIMIT 1") ? 'user' : 'admin');   // the first account runs the place

  function cleanPassword(raw) {
    if (typeof raw !== 'string') fail('Please enter a password.');
    const password = raw.normalize('NFC');
    if (password.length < 8) fail('A password needs at least 8 characters.');
    if (password.length > 200) fail('A password can have at most 200 characters.');
    return password;
  }

  function guest(name) {
    const wanted = cleanName(name);
    return get(db.tx(() => insert(freeName(wanted), 'guest', null)));
  }
  async function signup(name, password) {
    const wanted = cleanName(name), secret = cleanPassword(password);
    const holder = byName(wanted);
    if (holder && !holder.guest) fail('That name is already taken. Please choose another one.');
    const pass = await hashPassword(secret);
    // Checked again inside the transaction: somebody else may have been quicker during the hashing.
    const user = get(db.tx(() => { takeName(wanted); return insert(wanted, accountRole(), pass); }));
    bus.emit('user:signup', { user });
    return user;
  }
  async function claim(user, password) {
    const secret = cleanPassword(password);
    if (!user.guest) fail('This name already has a password.');
    const pass = await hashPassword(secret);
    db.tx(() => {
      if (!db.run("UPDATE users SET pass = ? WHERE id = ? AND role = 'guest'", pass, user.id).changes) fail('This name already has a password.');
      write(user, { role: accountRole() });
    });
    bus.emit('user:claim', { user });
    return user;
  }
  async function login(name, password, ip) {
    const key = foldName(String(name ?? '')).slice(0, 64);
    const wait = Math.max(byNameBrake.wait(key), byAddressBrake.wait(ip));
    if (wait) fail(`Too many tries. Please wait ${wait} second${wait === 1 ? '' : 's'}.`, 429);
    byNameBrake.hit(key); byAddressBrake.hit(ip);
    const row = rowByName(key), secret = typeof password === 'string' ? password.normalize('NFC').slice(0, 200) : '';
    const right = await checkPassword(secret, row?.pass ?? NOBODY);
    if (!right || !row?.pass) fail('Name or password is wrong.', 401);
    byNameBrake.clear(key); byAddressBrake.undo(ip);
    return get(row.id);
  }

  // ── sessions ────────────────────────────────────────────────────────────
  function tokenOf(req) {
    for (const part of String(req.headers.cookie ?? '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0 && part.slice(0, i).trim() === cookieName) {
        const token = part.slice(i + 1).trim();
        return /^[\w-]{43}$/.test(token) ? token : null;
      }
    }
    return null;
  }
  const cookie = (token, days) => `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${days * 86400}`;

  function fromRequest(req) {
    const token = tokenOf(req);
    if (!token) return null;
    const key = sha(token), row = db.get('SELECT user_id, seen FROM sessions WHERE hash = ?', key), t = now();
    if (!row || row.seen < t - SESSION_DAYS * DAY) return null;
    if (row.seen < t - DAY / 24) db.run('UPDATE sessions SET seen = ? WHERE hash = ?', t, key);
    const user = get(row.user_id);
    return user && { user, sessionId: key.slice(0, 24) };
  }
  /** Replaces whatever session the browser had. The token itself is never stored. */
  function startSession(req, res, user) {
    const token = randomBytes(32).toString('base64url'), t = now();
    db.tx(() => {
      dropSession(req);
      db.run('INSERT INTO sessions VALUES (?, ?, ?, ?)', sha(token), user.id, t, t);
      write(user, { seen: t });
    });
    res.setHeader('Set-Cookie', cookie(token, SESSION_DAYS));
  }
  function dropSession(req) {
    const token = tokenOf(req);
    if (token) db.run('DELETE FROM sessions WHERE hash = ?', sha(token));
  }
  function endSession(req, res) {
    dropSession(req);
    res.setHeader('Set-Cookie', cookie('', 0));
  }
  /** Browsers forget a cookie at its end date: move that date forward on every visit. */
  function renewSession(req, res) {
    const token = tokenOf(req);
    if (token) res.setHeader('Set-Cookie', cookie(token, SESSION_DAYS));
  }

  // ── presence ────────────────────────────────────────────────────────────
  function online(id, delta) {
    const before = sockets.get(id) ?? 0, after = Math.max(0, before + delta), user = get(id);
    if (after) sockets.set(id, after); else sockets.delete(id);
    if (!user || !before === !after) return;
    write(user, { seen: now() });
    bus.emit(after ? 'user:online' : 'user:offline', { user });
  }

  function update(id, patch) {
    const user = get(id) ?? fail('That person does not exist.');
    return db.tx(() => {
      const clean = cleanPatch(user, patch);
      return Object.keys(clean).length ? write(user, clean) : user;
    });
  }
  // What people may change about themselves. The role is not among it. Lengths are explained by cleanPatch.
  const OWN = { name: 'string:0..200?', color: 'color?', bio: `text:0..${LIMITS.blurb}?`, initials: 'string:0..12?', avatar: 'json:0..8192?' };

  return {
    get, byName, isOnline, update,
    /** The socket exists only after this part; index.js calls this once it does. */
    _listen: () => kernel.net.on('me.update', { schema: OWN, rate: [20, 10] }, (ctx, patch) => ({ me: { ...update(ctx.user.id, patch) } })),
    online: () => [...sockets.keys()].map(get).filter(Boolean),
    card(id) {
      const user = get(id);
      if (!user) return null;
      const world = kernel.rooms?.ofUser(id)?.world;     // where somebody is stays private unless the world is public
      return {
        id, name: user.name, color: user.color, avatar: user.avatar, initials: user.initials, role: user.role,
        online: isOnline(id), worldId: world?.visibility === 'public' ? world.id : null,
      };
    },
    kick(id, reason) {
      kernel.net.toUser(id, 'kicked', { reason });
      for (const socket of [...kernel.net._userSockets(id)]) socket.close(4001, 'kicked');
    },
    _me: user => ({ ...user }),
    _guest: guest, _signup: signup, _login: login, _claim: claim,
    _fromRequest: fromRequest, _startSession: startSession, _endSession: endSession, _renewSession: renewSession,
    _online: online,
  };
}
