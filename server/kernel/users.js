// People: guests, accounts, sessions, and leaving for good. Hashing, recovery codes and brakes are in users-secrets.js.
// There is one live object per user. Rooms and sockets keep a reference to it, so an update is seen everywhere at once.
import { randomBytes } from 'node:crypto';
import { LIMITS, ROLES } from '../../shared/constants.js';
import { hash } from '../../shared/rng.js';
import { must } from '../../shared/schema.js';
import { isThisComputer } from './http.js';
import { CLOSE } from './net.js';
import { Brake, NOBODY, addressOf, checkPassword, deviceOf, hashCode, hashPassword, newCode, readCode, sameHash, sha, typed } from './users-secrets.js';

export { hashPassword };                 // with meantBy and readPassword all that modules/accounts/server/forgotten.js needs, which works without a running server

const DAY = 86400000;
const SESSION_DAYS = 365;
const MOST_DEVICES = 50;                 // in the list; whoever has more can end them all at once
const CACHE_USERS = 5000;
const GOODBYE_MS = 2000;                 // a browser that does not answer the end of its line is cut off after this long
const PAST_MS = 30 * 86400000;           // so long after everything went back people are told of it where they cannot get in
const ANSWER_MS = 700;                   // whoever signs out or leaves for good reads the answer to that first, then the line ends
const SIGNED_OUT = 1000;               // the ordinary end of a line, see CLOSE for the others

const COLORS = ['#ff7a3d', '#ffd27a', '#ff4f7b', '#38d6c4', '#6aa8ff', '#b98cff', '#8fd65c', '#ff9ec4', '#f2a541', '#5fd0ff'];

// Names of the story and names that sound like staff. Compared without spaces, dashes and trailing digits, so "Collector 12" is taken too.
const RESERVED = new Set(['ida', 'arkwright', 'idaarkwright', 'sterling', 'grist', 'sterlinggrist', 'collector', 'collectors', 'amalgam', 'amalgamated',
  'amalgamatedamusements', 'quarterlight', 'admin', 'admins', 'administrator', 'mod', 'mods', 'moderator', 'moderators', 'system', 'server', 'root', 'operator', 'gm',
  'owner', 'staff', 'support', 'official', 'kernel', 'everyone', 'nobody', 'lda', 'ldaarkwright', 'lmanivesper',      // the last three are Ida and Imani with a small L in front
  // Everybody who lives in the city, with both names: Fitch alone or Wren alone is a name like any other.
  'odilewick', 'junofennimore', 'osricplumb', 'captainlull', 'anselverge', 'imanivesper', 'oldpell', 'cocobastide', 'bigtam', 'dotmarlowe', 'teodorrosin', 'gusampersand', 'wrentully',
  'merrinslate', 'tuckamory', 'bolarkin', 'sablequill', 'pimokoro', 'hesterlamb', 'sukibrandt', 'mocalloway', 'abelnye', 'luxmoreno', 'dezabara', 'faywinter', 'nedquist']);
const NAME = /^[\p{L}\p{M}\p{Nd} _-]+$/u;

// A name is what people see. Two names that look the same on the screen are the same name, whatever they are written with.
const UNSEEN = /\p{Default_Ignorable_Code_Point}/gu;                    // joiners, fillers, variation selectors: they take no room and leave no mark
const ELSEWHERE = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
// Alphabets with letters or digits that pass for Latin ones. Chinese, Japanese and Korean signs do not, so "DJ太郎" is a name like any other.
const LOOKALIKE = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]|(?![0-9])\p{Nd}/u;
const TWINS = new Map([                                               // Cyrillic, Greek, Lisu and small capitals, each above the Latin letter it is drawn like
  ['АВЕЁЅІЇЈКМНОРСТУҮХԚԜӀаеёѕіїјкмортсухԁһӏԛԝѵ', 'ABEËSIÏJKMHOPCTYYXQWIaeësiïjkmoptcyxdhlqwv'],
  ['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧαγηικνορτυχϲϳ', 'ABEZHIKMNOPTYXaynikvoptuxcj'],
  ['ꓮꓐꓚꓓꓰꓝꓖꓧꓲꓙꓗꓡꓟꓠꓳꓑꓣꓢꓔꓴꓦꓪꓫꓬꓜ', 'ABCDEFGHIJKLMNOPRSTUVWXYZ'],
  ['ıɑɡᴀʙᴄᴅᴇɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢꜰ', 'iagabcdeghijklmnoprstuvwyzf'],
  ['ᎠᎡᎢᎪᎫᎬᎳᎷᎻᏀᏃᏔᏚᏙᏞᏟᏢᏦᏴ', 'DRTAJEWMHGZWSVLCPKB'],                // Cherokee
  ['ⲀⲂⲈⲌⲎⲒⲔⲘⲚⲞⲢⲤⲦⲨⲬ', 'ABEZHIKMNOPCTYX'],                      // Coptic
  ['\u0500', 'D'],                                                    // a Cyrillic letter that is drawn like a d in either size
  ['\u01C0\u0196\uA7AE\uA7FE', 'lIII'],                                // a click sound and three letters of rare languages, each a bare stroke
].flatMap(([from, to]) => { const like = [...to]; return [...from].map((c, i) => [c, like[i]]); }));

/** How a name is written down for signing in: capitals, spaces and dashes do not count. */
const foldName = name => name.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
const bare = name => name.replace(UNSEEN, '').normalize('NFKC').replace(UNSEEN, '');
/** The words of a name and what stands between them, without what nobody can see, and with a Latin letter for every twin, where the whole word can be read as a Latin one. */
const drawn = name => bare(String(name)).split(/([\s_-]+)/).map(word => {
  const plain = [...word].map(c => TWINS.get(c) ?? c).join('');
  return ELSEWHERE.test(plain) ? word : plain;
});
/** How a name looks, whether it is written large or small. */
const lookOf = name => foldName(drawn(name).join(''));
/**
 * The same with one stroke for the capital I and the small l, which nobody can tell apart in the letters of this place: "PauI" is Paul, "lan" is Ian.
 * A single 0 among letters is an O.
 * A capital L is no stroke, so Lan is somebody else ("!" stands in no name). In a word of capitals an I is an I: KAI is not Kal.
 */
const strokesOf = name => foldName(drawn(name).map(word => {
  const capitals = !/\p{Ll}/u.test(word) && /\p{Lu}/u.test(word.replaceAll('I', ''));
  return (capitals ? word : word.replaceAll('I', 'l')).replaceAll('L', '!').replace(/(?<!\p{Nd})0(?!\p{Nd})/gu, zero => (/\p{L}/u.test(word) ? 'o' : zero));
}).join(''));
// Whoever takes a name is compared more strictly than whoever looks one up. "An n", "Ánn" and "Ann" are one name to everybody who reads them, so only the first
// of them can be had. But in "/w Ann a coin?" nobody means Anna: there every space counts, see rowByName.
const ACCENTS = /(?<=[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}][\u0300-\u036f]*)[\u0300-\u036f]/gu;             // in other alphabets such a mark is half of the letter
const BARRED = new Map([...'øłđħŧɨƀØŁĐĦŦƗɃ'].map((c, i) => [c, [...'oldhtibOLDHTIB'][i]]));       // a letter with a bar through it, which Unicode does not take apart
const smooth = name => [...bare(String(name)).normalize('NFD').replace(ACCENTS, '').normalize('NFC')].map(c => BARRED.get(c) ?? c).join('');
/** How a name looks without its spaces, dashes and accents. */
const plainOf = name => lookOf(smooth(name)).replaceAll(' ', '');
/** The same with one stroke for I and l, see strokesOf. An I that stands alone is an I only in a name of capitals. */
function plainStrokesOf(name) {
  const words = drawn(smooth(name)), loud = !words.some(word => /\p{Ll}/u.test(word));
  const line = words.map(word => {
    const capitals = !/\p{Ll}/u.test(word) && (loud || /\p{Lu}/u.test(word.replaceAll('I', '')));
    return (capitals ? word : word.replaceAll('I', 'l')).replaceAll('L', '!');
  }).join('').replace(/[\s_-]+/g, '');
  return (/\p{L}/u.test(line) ? line.replace(/(?<!\p{Nd})0(?!\p{Nd})/gu, 'o').replace(/(?<=\p{Nd})[oO]+(?!\p{L})/gu, o => '0'.repeat(o.length)) : line).toLowerCase();       // and "1O" is 10
}
/** A single 1 among letters is read as an l or as an i, and so are two of them inside a word: Car1 is Carl, M1ra is Mira, Mi1an1 is Milani, A11en is Allen. */
const ONE = /(?<=\p{L})1(?=1\p{L})|(?<=\p{L}1)1(?=\p{L})|(?<=\p{L}[\s_-]*)1(?!\p{Nd})|(?<!\p{Nd}[\s_-]*)1(?=[\s_-]*\p{L})/gu;
/** Every way in which such a name can be read, the name itself first. */
function readings(name) {
  const text = bare(String(name)), ones = Math.min(5, (text.match(ONE) ?? []).length);
  return ones ? [name, ...Array.from({ length: 2 ** ones }, (_, way) => { let i = 0; return text.replace(ONE, () => ((way >> i++) % 2 ? 'i' : 'l')); })] : [name];
}
/** One word out of Latin letters and signs of an alphabet that has the same ones. Nobody writes like that by accident. */
const mixes = name => bare(name).replaceAll('\u03bc', '').split(/[\s_-]+/).some(word => /\p{Script=Latin}/u.test(word) && LOOKALIKE.test(word));       // the micro sign may stay
const READ_AS = { 0: 'o', 3: 'e', 4: 'a', 5: 's' };
// For the names of the house a 1, an i and an l are one stroke, wherever they stand: Adm1n, Sable Qui1l, "Captain Lu11" and "Captain LuII" with two capital I.
const strokeOf = word => word.replace(/[1i]/g, 'l'), HOUSE = new Set([...RESERVED].map(strokeOf));
const isReserved = name => [plainOf(name), plainStrokesOf(name).replaceAll('!', 'l')].flatMap(look => [look, look.replace(/\p{Nd}+$/u, '')])
  .some(word => HOUSE.has(strokeOf(word)) || HOUSE.has(strokeOf(word.replace(/[0345]/g, d => READ_AS[d]))));       // M0derator
const letters = text => [...text.normalize('NFC')].filter(c => /[\p{L}\p{Nd}]/u.test(c));
/** Everything a name is compared by, as it stands in the table. */
const keysOf = name => ({ name_key: foldName(name), look: lookOf(name), strokes: strokesOf(name), plain: plainOf(name), plain_strokes: plainStrokesOf(name) });

/** Whom somebody means who types this name to sign in, out of rows of the table: the very name first, then one that looks the same. For tools that work without a server. */
export function meantBy(rows, name) {
  const want = keysOf(name), here = rows.filter(r => !r.gone).sort((a, b) => a.created - b.created);
  return here.find(r => r.name_key === want.name_key) ?? here.find(r => lookOf(r.name) === want.look) ?? here.find(r => strokesOf(r.name) === want.strokes) ?? null;
}
/** The password as it is saved, or a sentence through fail(). */
export function readPassword(raw, fail) {
  if (typeof raw !== 'string') fail('Please enter a password.');
  const password = raw.normalize('NFC');
  if (password.length < 8) fail('A password needs at least 8 characters.');
  if (password.length > 200) fail('A password can have at most 200 characters.');
  return password;
}

export function createUsers(kernel) {
  const { db, fail, now, bus } = kernel;
  db.migrate([
    `CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, role TEXT NOT NULL, pass TEXT, avatar TEXT, color TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '', initials TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL) STRICT`,
    `CREATE TABLE sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE, created INTEGER NOT NULL, seen INTEGER NOT NULL) STRICT`,
    'CREATE INDEX sessions_user ON sessions (user_id)',
    'CREATE TABLE server_info (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT',
    // One recovery code per account, only its hash. gone: the account was deleted at this time and the row is empty, but the ledger still points to it.
    'ALTER TABLE users ADD COLUMN recovery TEXT',
    'ALTER TABLE users ADD COLUMN recovery_at INTEGER',
    'ALTER TABLE users ADD COLUMN gone INTEGER',
    // What a person may see of a session: a number of its own, never a piece of the hash. recovered: opened with a recovery code, and no new password since.
    'ALTER TABLE sessions ADD COLUMN id TEXT',
    'ALTER TABLE sessions ADD COLUMN label TEXT',
    'ALTER TABLE sessions ADD COLUMN recovered INTEGER NOT NULL DEFAULT 0',
    'UPDATE sessions SET id = lower(hex(randomblob(10))) WHERE id IS NULL',
    'CREATE UNIQUE INDEX sessions_id ON sessions (id)',
    // How a name looks, see lookOf. name_key stays what somebody types to sign in. Not unique: names from before may share a look.
    'ALTER TABLE users ADD COLUMN look TEXT',
    'CREATE INDEX users_look ON users (look)',
    // The same with one stroke for I and l, see strokesOf.
    'ALTER TABLE users ADD COLUMN strokes TEXT',
    'CREATE INDEX users_strokes ON users (strokes)',
    // Both once more without spaces, dashes and accents: what a new name must not share with anybody, see plainOf.
    'ALTER TABLE users ADD COLUMN plain TEXT',
    'CREATE INDEX users_plain ON users (plain)',
    'ALTER TABLE users ADD COLUMN plain_strokes TEXT',
    'CREATE INDEX users_plain_strokes ON users (plain_strokes)',
  ]);
  db.run('DELETE FROM sessions WHERE seen < ?', now() - SESSION_DAYS * DAY);
  // Browsers share cookies between all ports of one host, so the cookie is named after this data folder:
  // a second server on the same computer does not sign anybody out.
  db.run('INSERT INTO server_info VALUES (?, ?) ON CONFLICT DO NOTHING', 'cookie', `ql_${kernel.uid().slice(0, 8)}`);
  const cookieName = db.get('SELECT value FROM server_info WHERE key = ?', 'cookie').value;

  // ── the live objects ────────────────────────────────────────────────────
  const cache = new Map();               // id -> User
  const sockets = new Map();             // id -> open sockets
  const upgrades = new WeakMap();        // network socket -> id of the session it was opened with
  const playing = new Map();             // user id -> id of the session that holds the line, or held it last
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
    const row = typeof id === 'string' ? db.get('SELECT * FROM users WHERE id = ? AND gone IS NULL', id) : null;
    return row ? keep(row) : null;
  }
  /** Whoever has this name, or one that looks the same. The very name comes first. */
  const rowByName = name => db.get(`SELECT * FROM users WHERE (name_key = ?1 OR look = ?2 OR strokes = ?3) AND gone IS NULL
    ORDER BY name_key = ?1 DESC, look = ?2 DESC, created LIMIT 1`, foldName(name), lookOf(name), strokesOf(name));
  const live = row => (row ? cache.get(row.id) ?? keep(row) : null);
  const byName = name => live(rowByName(String(name)));
  /** Whoever would be mistaken for somebody of this name: accounts first. besides: the id of the person who wants it. Names from before may share a look, so there can be several. */
  function rowLike(name, besides = '') {
    for (const reading of readings(name)) { const row = rowRead(reading, besides); if (row) return row; }
    // And the other way round: Carl beside a Car1 who was here first. Only a 1 that touches a letter, or there could be no Bobi beside "Bob 1".
    if (!/[il]/i.test(name)) return null;
    const { plain, plain_strokes: bars } = keysOf(name);
    return db.all("SELECT * FROM users WHERE name LIKE '%1%' AND gone IS NULL AND id <> ? ORDER BY role = 'guest', created", besides)
      .find(row => /\p{L}1|1\p{L}/u.test(row.name) && readings(row.name).some(r => plainOf(r) === plain || plainStrokesOf(r) === bars)) ?? null;
  }
  function rowRead(name, besides) {
    const { name_key: key, look, strokes, plain, plain_strokes: bars } = keysOf(name);
    return db.get(`SELECT * FROM users WHERE (name_key = ?1 OR look = ?2 OR strokes = ?3 OR plain = ?4 OR plain_strokes = ?5) AND gone IS NULL AND id <> ?6
      ORDER BY role = 'guest', name_key = ?1 DESC, plain = ?4 DESC, created LIMIT 1`, key, look, strokes, plain, bars, besides);
  }

  // ── rules of the house ──────────────────────────────────────────────────
  // The accounts module decides who is banned and which words are unkind; the kernel only asks. Without that module everything is allowed.
  let policy = null;                     // { owner, rules }
  let past = () => null;                 // see past() at the end
  function ask(rule, ...args) {
    if (!policy?.rules[rule] || !(kernel.modules?._active?.(policy.owner) ?? true)) return undefined;
    try { return policy.rules[rule](...args); } catch (err) {
      if (err?.expose) throw err;
      kernel.log.error(`users.policy "${rule}":`, err);        // a broken rule must not lock everybody out
      return undefined;
    }
  }
  const admit = (user, ip, step) => { const no = ask('refuse', user, ip, step); if (no) fail(no, 403); };
  const allowName = name => { const no = ask('name', name); if (no) fail(no); };

  // ── names ───────────────────────────────────────────────────────────────
  function cleanName(raw) {
    const name = String(raw ?? '').replace(UNSEEN, '').normalize('NFC').replace(/\s+/g, ' ').trim(), length = [...name].length;
    if (length < 2 || length > LIMITS.name) fail(`A name has 2 to ${LIMITS.name} characters.`);
    if (!NAME.test(name) || /\p{M}{3}/u.test(name)) fail('A name can use letters, digits, spaces, _ and -.');
    if (!letters(name).length) fail('A name needs at least one letter or digit.');
    if (isReserved(name)) fail('That name is reserved. Please choose another one.');
    if (mixes(name)) fail('One word of that name mixes two alphabets whose letters look alike, so people would take it for another name. Write each word in one alphabet.');
    allowName(name);
    return name;
  }
  /** The name itself, or the name with the first free number behind it. */
  function freeName(name, besides) {
    if (!rowLike(name, besides)) return name;
    for (let n = 2; ; n++) {
      const tail = ` ${n <= 30 ? n : 100 + Math.floor(Math.random() * 99900)}`;
      const next = [...name].slice(0, LIMITS.name - tail.length).join('').trim() + tail;
      if (!rowLike(next, besides)) return next;
    }
  }
  /** Why a name cannot be had. Whoever typed "An n" has to hear that it is about Ann. */
  const takenBy = (holder, name) => (foldName(holder.name) === foldName(name) ? 'That name is already taken. Please choose another one.'
    : `${name} looks too much like ${holder.name}, and ${holder.name} is here already. Please choose another one.`);
  /** Accounts come before guests: a guest who is not here gives the name up and gets a number instead. */
  function takeName(name, besides) {
    for (let holder = live(rowLike(name, besides)); holder; holder = live(rowLike(name, besides))) {
      if (!holder.guest) fail(takenBy(holder, name));
      const same = foldName(holder.name) === foldName(name);
      if (isOnline(holder.id)) fail(`${same ? 'A guest is playing under that name right now' : `A guest called ${holder.name} is playing right now, and ${name} looks too much like it`}. If that is you, keep your guest and add a password to it.`);
      const next = freeName(holder.name);
      write(holder, { name: next });
      note(holder.id, `Somebody with a password took the name ${name} while you were away${same ? '' : ', which looks like yours'}, so you are called ${next} now. Everything else is as it was. Add a password, and nobody can take a name from you again.`);
    }
  }
  /** For somebody who is not here. The accounts module reads it out when the person is in the city again. */
  function note(id, text) {
    const store = kernel.store._for('accounts');
    store.set(`user:${id}`, 'notes', [...store.get(`user:${id}`, 'notes', []), { kind: 'info', text }]);
  }

  /**
   * Names from before looks were compared. Everybody keeps the name, except where nobody could tell it from somebody else's because of an invisible sign
   * or a letter from another alphabet: that one gets a number, and its owner is told. The old way of writing it still opens the door, because name_key stays.
   */
  function lookAgain() {
    const rows = db.all('SELECT id, name, look IS NULL OR strokes IS NULL AS unseen FROM users WHERE (look IS NULL OR strokes IS NULL OR plain IS NULL OR plain_strokes IS NULL) AND gone IS NULL ORDER BY created');
    const odd = rows.filter(r => r.unseen && (r.name !== r.name.replace(UNSEEN, '') || mixes(r.name)));          // whoever was looked at once keeps the name, also "An n" beside Ann
    // name_key is not touched: it is the old way of writing.
    const save = (id, name) => { const { look, strokes, plain, plain_strokes: bars } = keysOf(name); db.run('UPDATE users SET name = ?, look = ?, strokes = ?, plain = ?, plain_strokes = ? WHERE id = ?', name, look, strokes, plain, bars, id); };
    if (rows.length) db.tx(() => {
      for (const r of rows) if (!odd.includes(r)) save(r.id, r.name);
      for (const { id, name } of odd) {
        const seen = name.replace(UNSEEN, '').replace(/\s+/g, ' ').trim(), next = freeName(!letters(seen).length || isReserved(seen) ? 'Player' : seen, id);
        save(id, next);
        if (next !== seen) note(id, `You are called ${next} now, because your old name looked exactly like another one here. Everything else is as it was. You can choose a new name on your card.`);
      }
    });
  }
  lookAgain();

  function initialsOf(name) {
    const words = name.split(/[\s_-]+/).filter(Boolean), all = letters(name).map(c => c.toUpperCase()).filter(c => [...c].length === 1);
    let list = words.length >= 3 ? words.slice(0, 3).map(w => letters(w)[0]?.toUpperCase()).filter(Boolean) : [];
    if (list.length < 3) list = all.slice(0, 3);
    while (list.length < 3) list.push(list.at(-1) ?? 'A');
    if (plainOf(list.join('')) === 'ida') list[2] = 'X';        // that line on the score boards belongs to somebody else
    return list.join('');
  }

  // ── changes ─────────────────────────────────────────────────────────────
  function cleanPatch(user, patch) {
    const out = {};
    if ('name' in patch) {
      out.name = cleanName(patch.name);
      // Whoever only changes capitals or spaces keeps a name they have already, also when it has looked like somebody else's since before.
      const holder = foldName(out.name) === foldName(user.name) ? null : live(rowLike(out.name, user.id));
      if (holder) {
        if (user.guest) fail(foldName(holder.name) === foldName(out.name) ? 'Somebody already has that name. Please choose another one.' : takenBy(holder, out.name));
        takeName(out.name, user.id);
      }
    }
    if ('color' in patch) out.color = must({ color: 'color' }, patch).color;
    if ('bio' in patch) {
      const { bio } = must({ bio: `text:0..${LIMITS.blurb}` }, patch);
      out.bio = ask('text', bio) ?? bio;
    }
    if ('avatar' in patch) out.avatar = must({ avatar: 'json:0..8192?' }, patch).avatar ?? null;
    if ('initials' in patch) {
      out.initials = String(patch.initials).replace(UNSEEN, '').normalize('NFC').toUpperCase();
      if ([...out.initials].length !== 3 || letters(out.initials).length !== 3) fail('Initials are exactly three letters or digits.');
      if (plainOf(out.initials) === 'ida') fail('Those initials are taken for good. Please choose others.');
      allowName(out.initials);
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
    if ('name' in patch) Object.assign(columns, keysOf(patch.name));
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
    const id = kernel.uid('u'), t = now(), row = { id, name, ...keysOf(name), role, pass, color: COLORS[hash(id) % COLORS.length], initials: initialsOf(name), created: t, seen: t };
    db.run(`INSERT INTO users (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, ...Object.values(row));
    return id;
  }

  // ── sign-in ─────────────────────────────────────────────────────────────
  // Strict for a name tried from one address, so that whoever guesses waits and not the owner of the name, who sits somewhere else.
  // The name alone is only slowed down after a hundred tries from everywhere, and never by more than a moment: otherwise a stranger could keep its owner out.
  const pairBrake = new Brake(now, 5, 60), byNameBrake = new Brake(now, 100, 5), byAddressBrake = new Brake(now, 20, 60);
  const slowDown = wait => { if (wait) fail(`Too many tries. Please wait ${wait} second${wait === 1 ? '' : 's'}.`, 429); };
  /** One allowance per person and address, whatever way of writing the name opens the door. Counts the try; the function it returns forgives it. */
  function tryOnce(name, row, ip) {
    const key = row?.id ?? lookOf(name ?? '').slice(0, 64), from = addressOf(ip), pair = `${from} ${key}`;
    const wait = Math.max(pairBrake.wait(pair), byNameBrake.wait(key), byAddressBrake.wait(from));
    slowDown(wait);
    pairBrake.hit(pair); byNameBrake.hit(key); byAddressBrake.hit(from);
    return () => { pairBrake.clear(pair); byNameBrake.clear(key); byAddressBrake.undo(from); };
  }
  // An open browser has a count of its own: whoever guesses at the same address must not keep its owner from changing the password.
  // What is guessed there counts at the sign-in as well, so nobody goes on at the next door.
  const bySessionBrake = new Brake(now, 5, 60);
  function tryInside(user, sessionId, ip) {
    const from = addressOf(ip), pair = `${from} ${user.id}`;
    slowDown(bySessionBrake.wait(sessionId));
    bySessionBrake.hit(sessionId); pairBrake.hit(pair); byNameBrake.hit(user.id); byAddressBrake.hit(from);
    return () => { bySessionBrake.clear(sessionId); pairBrake.undo(pair); byNameBrake.undo(user.id); byAddressBrake.undo(from); };
  }

  // Who looks after the place: the first account made on the computer it runs on. A friend who was quicker over the network stays a player like all others.
  const hasHost = () => !!db.get("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
  const accountRole = ip => (!hasHost() && isThisComputer(ip) ? 'admin' : 'user');
  let hostExplained = false;
  /** Said once in the server window, when there are accounts and still nobody who looks after them. A warning, because --quiet hides everything milder. */
  function explainHost(user) {
    if (hostExplained || hasHost()) return;
    hostExplained = true;
    const { host, port } = kernel.config, here = /^(?:0\.0\.0\.0|::|localhost|127\..*)$/.test(host) ? '127.0.0.1' : host;
    kernel.log.warn(`${user.name} has an account now, but made it on another computer, so nobody looks after this place yet. If this computer is yours, take that on: `
      + `open http://${here.includes(':') ? `[${here}]` : here}:${port}/ here and create an account. The first one made on this computer gets the Front desk.`);
  }

  const cleanPassword = raw => readPassword(raw, fail);

  /** A name with a password belongs to somebody: only who asks for another one gets a number behind it. Between guests the number comes by itself. */
  function guest(name, ip, another = false) {
    admit(null, ip, 'guest');
    const wanted = cleanName(name), holder = rowLike(wanted);
    if (holder && holder.role !== 'guest' && !another) {
      throw Object.assign(new Error(`${holder.name} has a password. Is that you?`), { expose: true, status: 409, more: { taken: holder.name, free: freeName(wanted) } });
    }
    return get(db.tx(() => insert(freeName(wanted), 'guest', null)));
  }
  async function signup(name, password, ip) {
    admit(null, ip, 'signup');
    const wanted = cleanName(name), secret = cleanPassword(password);
    const holder = rowLike(wanted);
    if (holder && holder.role !== 'guest') fail(takenBy(holder, wanted));
    const pass = await hashPassword(secret);
    // Checked again inside the transaction: somebody else may have been quicker during the hashing.
    const user = get(db.tx(() => { takeName(wanted); return insert(wanted, accountRole(ip), pass); }));
    explainHost(user);
    bus.emit('user:signup', { user });
    return user;
  }
  async function claim(user, password, ip) {
    const secret = cleanPassword(password);
    if (!user.guest) fail('This name already has a password.');
    const pass = await hashPassword(secret);
    db.tx(() => {
      if (!db.run("UPDATE users SET pass = ? WHERE id = ? AND role = 'guest' AND gone IS NULL", pass, user.id).changes) fail('This name already has a password.');
      write(user, { role: accountRole(ip) });
    });
    explainHost(user);
    bus.emit('user:claim', { user });
    return user;
  }
  /** { to: words, at } when everything was put back to an earlier copy not long ago, or null. Names and passwords from after that moment are not known here, and nobody did anything wrong. */
  function wentBack() {
    try { const back = past(); return back && kernel.now() - back.at < PAST_MS ? back : null; } catch { return null; }
  }
  /** The password, or the recovery code in its place. A code opens one session and is spent. */
  async function enter(name, password, ip) {
    const row = rowByName(String(name ?? '')), forgive = tryOnce(name, row, ip);
    const right = await checkPassword(typed(password), row?.pass ?? NOBODY);
    // Read again: the password may have been changed, or the code used, during the hashing.
    const live = row && db.get('SELECT pass, recovery FROM users WHERE id = ? AND gone IS NULL', row.id), code = readCode(password);
    const known = !!live?.pass && right && live.pass === row.pass;
    const recovered = !known && !!live?.pass && !!live.recovery && code !== null && sameHash(hashCode(row.id, code), live.recovery);
    if (!known && !recovered) {
      const back = wentBack();
      fail(`Name or password is wrong. A recovery code works in place of the password.${back ? ` This place went back to ${back.to}: whoever came later than that creates the account once more.` : ''}`, 401);
    }
    forgive();
    const user = get(row.id);
    admit(user, ip, 'login');            // after the password, so that strangers do not learn who is banned
    if (recovered) db.run('UPDATE users SET recovery = NULL, recovery_at = NULL WHERE id = ?', user.id);
    return { user, recovered };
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

  const sessionOf = req => { const token = tokenOf(req); return token ? db.get('SELECT * FROM sessions WHERE hash = ?', sha(token)) : undefined; };

  /** When somebody was last here is nice to know, and never worth an error: with a full disk or a locked file people still come and go. */
  function ifPossible(write) { try { kernel.db._brief(write); } catch (err) { kernel.log.error('When somebody was last here could not be saved:', err); } }

  function fromRequest(req) {
    const row = sessionOf(req), t = now();
    if (!row || row.seen < t - SESSION_DAYS * DAY) return null;
    if (row.seen < t - DAY / 24 || row.label === null) ifPossible(() => db.run('UPDATE sessions SET seen = ?, label = ? WHERE id = ?', t, deviceOf(req.headers['user-agent']), row.id));
    const user = get(row.user_id);
    if (!user) return null;
    if (req.headers.upgrade) upgrades.set(req.socket, row.id);
    return { user, sessionId: row.id };
  }
  /** Replaces whatever session the browser had. The token itself is never stored. The same person in the same browser stays the same device. */
  function startSession(req, res, user, { recovered = false } = {}) {
    const token = randomBytes(32).toString('base64url'), t = now(), before = sessionOf(req), same = before?.user_id === user.id;
    db.tx(() => {
      if (before) db.run('DELETE FROM sessions WHERE id = ?', before.id);
      db.run('INSERT INTO sessions (hash, user_id, created, seen, id, label, recovered) VALUES (?, ?, ?, ?, ?, ?, ?)',
        sha(token), user.id, same ? before.created : t, t, same ? before.id : kernel.uid('s'), deviceOf(req.headers['user-agent']), recovered);
      write(user, { seen: t });
    });
    res.setHeader('Set-Cookie', cookie(token, SESSION_DAYS));
    if (before && !same) lineOf(before, CLOSE.KICKED, `${user.name} signed in with this browser. Two people at one computer need two browsers, or a private window.`, { final: false });
  }
  function endSession(req, res) {
    const session = sessionOf(req);
    if (session) {
      db.run('DELETE FROM sessions WHERE id = ?', session.id);
      lineOf(session, SIGNED_OUT);
    }
    res.setHeader('Set-Cookie', cookie('', 0));
  }
  /** Browsers forget a cookie at its end date: move that date forward on every visit. */
  function renewSession(req, res) {
    const token = tokenOf(req);
    if (token) res.setHeader('Set-Cookie', cookie(token, SESSION_DAYS));
  }

  // ── ending a line ───────────────────────────────────────────────────────
  /** Closes the line and takes the body out of its room at once, without waiting for the browser to agree. With a reason the page shows it and stays away. ended: they may sign in again. */
  function hangUp(id, code, reason = null, { final = true, ended = false } = {}) {
    if (reason) kernel.net.toUser(id, 'kicked', { reason, final, ...(ended && { ended }) });
    for (const ws of [...kernel.net._userSockets(id)]) {
      const end = () => { ws.close(code, reason ? 'kicked' : 'signed out'); setTimeout(() => ws.terminate(), GOODBYE_MS).unref(); };
      if (reason) { end(); continue; }
      // They asked for it themselves, and the answer is still on its way. A line that ends before it looks like a broken one: "Connection lost, your place is kept".
      ws.pause();                        // nothing they say counts any more
      setTimeout(() => { end(); ws.resume(); }, ANSWER_MS).unref();
    }
    kernel.rooms?._disconnected(id, code);
  }
  /** The same, but only when the line belongs to this session. */
  function lineOf(session, code, reason, how) { if (playing.get(session.user_id) === session.id) hangUp(session.user_id, code, reason, how); }

  // ── an account in the hands of its owner ────────────────────────────────
  /** Somebody who is signed in proves it again, before anything that cannot be taken back. Returns the saved hash that was right. */
  async function prove(user, sessionId, password, ip) {
    if (user.guest) fail('You are playing as a guest. Give your name a password first.');
    if (typeof password !== 'string' || !password) fail('Please enter your password.');
    const forgive = tryInside(user, sessionId, ip), { pass } = db.get('SELECT pass FROM users WHERE id = ?', user.id);
    if (!await checkPassword(typed(password), pass)) fail('That is not your password.', 403);
    forgive();
    stillIn(sessionId);
    return pass;
  }
  /** Hashing takes a moment, and another browser may have ended this session meanwhile. */
  const stillIn = sessionId => db.get('SELECT recovered FROM sessions WHERE id = ?', sessionId) ?? fail('Please sign in first.', 401);

  function account(user, sessionId) {
    const own = db.get('SELECT recovery_at FROM users WHERE id = ?', user.id), t = now();
    const devices = db.all('SELECT id, label, created, seen, recovered FROM sessions WHERE user_id = ? ORDER BY id = ? DESC, seen DESC LIMIT ?', user.id, sessionId, MOST_DEVICES);
    return {
      guest: user.guest, created: user.created, hasRecovery: own.recovery_at !== null, recoveryAt: own.recovery_at,
      recovered: devices.some(d => d.id === sessionId && d.recovered === 1),
      worlds: kernel.worlds.list({ owner: user.id, sort: 'name' }).map(w => w.name),
      devices: devices.map(d => {
        const current = d.id === sessionId, online = isOnline(user.id) && playing.get(user.id) === d.id;
        return { id: d.id, label: d.label ?? 'Unknown device', created: d.created, seen: current || online ? t : d.seen, current, online };
      }),
    };
  }

  async function changePassword(user, sessionId, current, next, ip) {
    const secret = cleanPassword(next);
    let old;
    if (stillIn(sessionId).recovered) old = db.get('SELECT pass FROM users WHERE id = ?', user.id).pass;
    else {
      old = await prove(user, sessionId, current, ip);
      if (typed(current) === secret) fail('That is the password you already have. Choose a new one.');
    }
    const pass = await hashPassword(secret);
    stillIn(sessionId);
    db.tx(() => {
      // The printed code ends too: whoever changes a password because somebody else knew it must not leave that person a second way in.
      if (!db.run('UPDATE users SET pass = ?, recovery = NULL, recovery_at = NULL WHERE id = ? AND pass = ?', pass, user.id, old).changes) fail('Your password was changed somewhere else just now. Try again.');
      db.run('UPDATE sessions SET recovered = 0 WHERE id = ?', sessionId);
      db.run('DELETE FROM sessions WHERE user_id = ? AND id <> ?', user.id, sessionId);
    });
    endOther(user, sessionId, 'The password of this name was changed in another browser. Sign in with the new one to go on.');
  }
  const endOther = (user, sessionId, reason) => { if (playing.get(user.id) !== sessionId) hangUp(user.id, CLOSE.KICKED, reason, { ended: true }); };

  /** The only moment the code exists in readable form is the answer to this call. */
  async function printCode(user, sessionId, password, ip) {
    await prove(user, sessionId, password, ip);
    const code = newCode();
    db.run('UPDATE users SET recovery = ?, recovery_at = ? WHERE id = ? AND gone IS NULL', hashCode(user.id, code), now(), user.id);
    return code;
  }

  function endDevice(user, sessionId, { id, others }) {
    const reason = 'This browser was signed out from another one. Sign in again to go on.';
    if (others) {
      db.run('DELETE FROM sessions WHERE user_id = ? AND id <> ?', user.id, sessionId);
      endOther(user, sessionId, reason);
      return;
    }
    if (!id) fail('Say which browser should be signed out.');
    if (id === sessionId) fail('That is the browser you are using. Choose Sign out in the menu instead.');
    if (!db.run('DELETE FROM sessions WHERE id = ? AND user_id = ?', id, user.id).changes) fail('That browser is signed out already.', 404);
    lineOf({ id, user_id: user.id }, CLOSE.KICKED, reason, { ended: true });
  }

  // ── leaving for good ────────────────────────────────────────────────────
  async function leaveForGood(user, sessionId, { name, password }, ip) {
    if (lookOf(name ?? '') !== lookOf(user.name)) fail(`Type the name ${user.name} to show that you mean it.`);
    if (user.guest) stillIn(sessionId); else await prove(user, sessionId, password, ip);
    if (user.role === 'admin' && db.get("SELECT count(*) AS n FROM users WHERE role = 'admin'").n < 2 && db.get("SELECT 1 FROM users WHERE role <> 'guest' AND id <> ? LIMIT 1", user.id)) {
      fail('You are the only one who runs this place, and other people have accounts here. Make somebody else an admin first.');
    }
    erase(user, sessionId);
  }
  /**
   * From here on nothing waits, so nobody can come in between. The order matters: modules hear of it while everything still exists,
   * coins are spent while there is somebody to spend them, and the row is emptied last. If a step fails the account is still there and can try again.
   */
  function erase(user, sessionId) {
    const { id } = user, here = playing.get(id) === sessionId;
    hangUp(id, here ? SIGNED_OUT : CLOSE.KICKED, here ? null : 'This account was deleted.');
    if (sockets.delete(id)) bus.emit('user:offline', { user });
    bus.emit('user:remove', { user });

    for (const world of kernel.worlds.list({ owner: id })) if (!world.system) kernel.worlds.remove(world.id);
    for (const { world_id: worldId } of db.all('SELECT world_id FROM world_members WHERE user_id = ?', id)) if (kernel.worlds.get(worldId)) kernel.worlds.setRole(worldId, id, 'visitor');
    const coins = kernel.wallet.balance(id);
    if (coins) kernel.wallet.spend(id, coins, 'The account was closed');
    db.tx(() => {
      for (const table of ['stacks', 'scores', 'sessions', 'world_members']) db.run(`DELETE FROM ${table} WHERE user_id = ?`, id);
      db.run('DELETE FROM kv WHERE scope = ?', `user:${id}`);
      // No name can contain a colon, so nobody can ever ask for this one.
      db.run(`UPDATE users SET name = '', name_key = ?, look = NULL, strokes = NULL, plain = NULL, plain_strokes = NULL, role = 'guest', pass = NULL, recovery = NULL, recovery_at = NULL, avatar = NULL, color = '#8d8799', bio = '', initials = '---',
        created = 0, seen = 0, gone = ? WHERE id = ?`, `gone:${id}`, now(), id);
    });
    cache.delete(id);
    playing.delete(id);
  }

  // ── presence ────────────────────────────────────────────────────────────
  function online(id, delta) {
    const before = sockets.get(id) ?? 0, after = Math.max(0, before + delta), user = get(id);
    if (after) sockets.set(id, after); else sockets.delete(id);
    if (delta > 0) {
      const session = upgrades.get(kernel.net?._userSockets(id)[0]?._socket);
      if (session) playing.set(id, session);
    }
    if (!user || !before === !after) return;
    // This runs when a line ends, where nobody would catch an error: it would stop the server for everybody.
    const seen = now();
    ifPossible(() => {
      if (!after) db.run('UPDATE sessions SET seen = ? WHERE id = ?', seen, playing.get(id));
      write(user, { seen });
    });
    user.seen = seen;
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
        online: isOnline(id), worldId: world?.visibility === 'public' && ask('showsWorld', id) !== false ? world.id : null,
      };
    },
    kick: (id, reason) => hangUp(id, CLOSE.KICKED, String(reason || 'You were sent away.')),
    /** Ends every session of a person and closes the open line. */
    signOut(id, reason) {
      db.run('DELETE FROM sessions WHERE user_id = ?', id);
      hangUp(id, CLOSE.KICKED, String(reason || 'You were signed out. Sign in again to go on.'), { ended: !reason });      // with a reason it is a ban, and signing in would lead nowhere
    },
    /**
     * Only one module sets these, all optional: refuse(user or null, ip, 'guest' | 'signup' | 'login') -> sentence when somebody may not come in,
     * name(text) -> sentence when a name or initials are not allowed, text(text) -> cleaned text or fails, showsWorld(userId) -> false when the place is private.
     */
    policy(rules) { policy = { owner: kernel.owner, rules }; },
    /** For the module that puts older copies in place: fn() -> { to: that moment in words, at: when it was put in place } or null. */
    past(fn) { past = fn; },
    _wentBack: wentBack,
    /** How a text looks to people, for whoever compares names, tags or titles: small letters, nothing invisible, Latin letters for their twins. */
    _fold: lookOf,
    /** The same without spaces, dashes and accents: two names with the same answer are one name to a reader. */
    _plain: plainOf,
    /** Is this the name of this person, however they typed it? Not when somebody else is called exactly that. */
    _isNameOf(user, name) { const other = byName(name); return other ? other.id === user.id : plainOf(name) === plainOf(user.name); },
    /** Who counts as one guesser, and what is closed when an address is kept out: see addressOf. */
    _lineOf: addressOf,
    _me: user => ({ ...user }),
    _guest: guest, _signup: signup, _claim: claim, _enter: enter,
    _login: async (name, password, ip) => (await enter(name, password, ip)).user,
    _fromRequest: fromRequest, _startSession: startSession, _endSession: endSession, _renewSession: renewSession,
    _account: account, _changePassword: changePassword, _printCode: printCode, _endDevice: endDevice, _leaveForGood: leaveForGood,
    _online: online,
  };
}
