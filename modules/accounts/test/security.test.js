// Security of the whole platform: a guest with a broken browser and bad intentions against every message, prop and route of every module. Owner: W09.5.
//
//   node --test modules/accounts/test/security.test.js              every module that is there, about half a minute
//   QL_SECURITY=race node --test modules/accounts/test/...          only that module (with what it requires), while you work on it
//
// A test that fails carries the name of the guilty module in its title. "Unexpected error" means: a handler threw something that is no sentence for the player.
// Handlers are found by themselves (nothing has to be registered here): while the server starts, this file watches the kernel fill its tables.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';
import { roleAtLeast } from '../../../shared/constants.js';
import { Bucket } from '../../../server/kernel/net.js';
import { ROOT } from '../../../tools/lib-args.mjs';
import { startServer } from '../../../tools/lib-server.mjs';
import { Client, call, server } from '../../../tools/testkit.mjs';
import { MESSAGES } from '../server/quiet.js';

const PORT = 9952, PASS = 'a long password', AT_ONCE = 60;
const MODULES = path.join(ROOT, 'modules'), only = process.env.QL_SECURITY?.split(',') ?? null;
const present = fs.readdirSync(MODULES).filter(id => fs.existsSync(path.join(MODULES, id, 'module.json')) && (!only || only.includes(id)));
const posix = file => path.relative(ROOT, file).replaceAll('\\', '/');
function files(folder, wanted = /./) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter(e => e.isFile() && wanted.test(e.name)).map(e => path.join(e.parentPath, e.name));
}

const handlers = new Map(), binaries = new Map();      // message -> { schema, role, rate, room, fn, owner }, operation -> the same without a schema
const faults = [];                                     // { module, text }
let s, k, guest, victim, admin, home, current = null;  // current: what is being tried right now, for errors the kernel cannot blame on anybody
const fault = (module, text) => { if (faults.length < 500 && !faults.some(f => f.module === module && f.text === text)) faults.push({ module, text }); };
const brief = v => { const text = JSON.stringify(v) ?? String(v); return text.length > 110 ? `${text.slice(0, 110)}... (${text.length} characters)` : text; };

// ── values nobody should send ─────────────────────────────────────────────
const nested = n => '['.repeat(n) + ']'.repeat(n), SCRIPT = '<img src=x onerror=alert(1)>';
/** Written into the frame as text, because JSON.stringify drops __proto__ and cannot write some of these. */
class Raw { constructor(text) { this.text = text; } }
const write = v => {
  if (v instanceof Raw) return v.text;
  if (Array.isArray(v)) return `[${v.map(x => write(x) ?? 'null').join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([key, x]) => `${JSON.stringify(key)}:${write(x)}`).join(',')}}`;
  return JSON.stringify(v);
};
const POISON = new Raw('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
const WRONG = [undefined, null, true, -1, 0.5, 1e308, -1e308, 9007199254740993, '', '1', 'x'.repeat(5000), [], [[]], {}, POISON, new Raw(nested(1500)), new Raw('1e999')];
const NAMES = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'nobody', '0', '.'];
const TEXTS = [SCRIPT, '\ud800', '%s%n', "'; DROP TABLE users; --", '__proto__', '\u202egnp.exe', '/w', '/me', '/w Victim ', '👋🏽'];
const JUNK = [null, 0, 'text', [], [null], {}, { length: 1e9 }, { id: 'constructor', x: 'NaN', y: {}, z: -1e9 }, POISON, new Raw(nested(1500))];

const bounds = rule => { const m = /:(-?[\d.]+)?\.\.(-?[\d.]+)?/.exec(rule); return [m?.[1] === undefined ? null : +m[1], m?.[2] === undefined ? null : +m[2]]; };
/** One value the schema accepts. */
function sample(rule) {
  if (typeof rule === 'string') {
    const [lo, hi] = bounds(rule);
    switch (/^\w+/.exec(rule)[0]) {
      case 'string': case 'text': return 'abcdefghij'.repeat(30).slice(0, Math.max(lo ?? 0, Math.min(5, hi ?? 5)));
      case 'int': case 'num': return lo ?? Math.min(1, hi ?? 1);
      case 'bool': return true;
      case 'id': return victim.me.id;
      case 'color': return '#ff8800';
      case 'vec3': return [10, 50, 10];
      default: return {};
    }
  }
  if (Array.isArray(rule)) return rule[0];
  if ('opt' in rule) return sample(rule.opt);
  if ('list' in rule) return Array.from({ length: Math.max(1, rule.min ?? 1) }, () => sample(rule.list));
  if ('map' in rule) return { a: sample(rule.map) };
  return Object.fromEntries(Object.entries(rule).map(([key, r]) => [key, sample(r)]));
}
/** Values worth trying for one rule: wrong ones, and those the schema lets through although they are strange. */
function* strange(rule, ids) {
  yield* WRONG;
  if (typeof rule === 'string') {
    const [lo, hi] = bounds(rule);
    switch (/^\w+/.exec(rule)[0]) {
      case 'string': case 'text': yield* TEXTS; yield* NAMES; yield* ids; if (hi) yield 'W'.repeat(hi); break;
      case 'int': case 'num': yield* [0, new Raw('-0'), 1, 7]; if (lo !== null) yield* [lo, lo - 1]; if (hi !== null) yield* [hi, hi + 1]; break;
      case 'bool': yield false; break;
      case 'id': yield* NAMES; yield* ids; break;
      case 'vec3': yield* [[0, 0, 0], [99999, 99999, 99999], [-99999, -5, -99999], [1, 2], [1, 2, '3']]; break;
      case 'json': yield* JUNK; break;
      default:
    }
  } else if (Array.isArray(rule)) yield* rule;
  else if ('opt' in rule) yield* strange(rule.opt, ids);
  else if ('list' in rule) {
    const one = sample(rule.list), most = Math.min(rule.max ?? 256, 300);
    yield* [Array(most).fill(one), Array(most + 1).fill(one)];
    for (const v of strange(rule.list, ids)) yield [v ?? null];
  } else if ('map' in rule) {
    for (const key of NAMES) yield new Raw(`{${JSON.stringify(key)}:${write(sample(rule.map))}}`);
    for (const v of strange(rule.map, ids)) yield { a: v };
  } else for (const v of payloads(rule, ids)) yield v;
}
/** Whole messages: as they should be, with every single part exchanged, and complete nonsense. */
function* payloads(schema, ids) {
  yield sample(schema);
  for (const key of Object.keys(schema)) for (const v of strange(schema[key], ids)) yield { ...sample(schema), [key]: v };
  yield* [undefined, null, [], 'text', 5, POISON];
}

// ── sending ───────────────────────────────────────────────────────────────
let number = 1e6;
/** Sends a payload as a request. Resolves with { e } or { d }, or { lost } when no answer comes. */
function send(client, type, payload, patience = 5000) {
  const r = ++number, data = write(payload);
  return new Promise(done => {
    const timer = setTimeout(() => { client._requests.delete(r); done({ lost: true }); }, patience);
    const end = v => { clearTimeout(timer); done(v); };
    client._requests.set(r, { done: d => end({ d }), fail: err => end({ e: err.message, gone: !client.open }) });
    try { client._write(`{"t":${JSON.stringify(type)},"r":${r}${data === undefined ? '' : `,"d":${data}`}}`); } catch (err) { client._requests.delete(r); end({ e: err.message, gone: true }); }
  });
}
/** A client whose line was cut, or who was moved into nowhere, starts again. */
async function ready(client, where) {
  if (!client.open) { client.kicked = null; await client.reconnect(); }
  if (!k.rooms.ofUser(client.me.id) || (where && k.rooms.ofUser(client.me.id).world.id !== where)) await client.enter(where ?? 'overglass');
}
async function attack(client, type, list, { where = null, module }) {
  await ready(client, where);
  for (let i = 0; i < list.length; i += AT_ONCE) {
    const part = list.slice(i, i + AT_ONCE);
    current = { module, type };
    const answers = await Promise.all(part.map(p => send(client, type, p)));
    const cut = answers.findIndex(a => a.gone);
    if (cut >= 0 && !client.kicked) fault(module, `"${type}" cut the line of the player, after ${brief(part[cut])}`);
    const lost = answers.findIndex(a => a.lost);
    if (lost >= 0) {                                   // the line itself may be dead: a new one, and on to the next message
      fault(module, `"${type}" never answered to ${brief(part[lost])}`);
      await client.drop();
      return;
    }
    if ({}.polluted) { delete Object.prototype.polluted; fault(module, `"${type}" let __proto__ through to every object of the server`); }
    await ready(client, where);
  }
}
const ownerOf = h => h.owner ?? 'kernel';
const mine = id => [...handlers].filter(([, h]) => ownerOf(h) === id);
/** Nothing of the victim may change by what a guest sends, apart from being talked to. */
const belongings = () => {
  const u = k.users.get(victim.me.id);
  return {
    name: u?.name, role: u?.role, bio: u?.bio, color: u?.color, things: k.inventory.list(victim.me.id).map(x => `${x.item} ${x.qty}`).sort(),
    worlds: k.worlds.list({ owner: victim.me.id }).map(w => [w.name, w.blurb, w.visibility, JSON.stringify(w.rules), JSON.stringify(k.worlds.members(w.id))]),
    guest: k.users.get(guest.me.id)?.role, admin: k.users.get(admin.me.id)?.role,
  };
};
const report = module => {
  const found = faults.filter(f => f.module === module).map(f => f.text);
  assert.equal(found.length, 0, `${module} is guilty of ${found.length}:\n  ${found.slice(0, 25).join('\n  ')}`);
};

// ── the server ────────────────────────────────────────────────────────────
const takes = Bucket.prototype.take, broke = err => fault(current?.module ?? 'kernel', `the server would have stopped at "${current?.type}": ${err?.stack?.split('\n').slice(0, 3).join(' ') ?? err}`);
before(async () => {
  const { set } = Map.prototype;
  Map.prototype.set = function (key, value) {
    if (value && typeof value.fn === 'function' && Array.isArray(value.rate) && 'owner' in value && 'room' in value) set.call(typeof key === 'number' ? binaries : handlers, key, value);
    return set.call(this, key, value);
  };
  try { s = await server({ only: only ? ['accounts', ...only] : undefined, port: PORT }); } finally { Map.prototype.set = set; }
  k = s.kernel;
  Bucket.prototype.take = () => true;                  // limits are tested elsewhere; here they would hide what lies behind them
  k.modules._fail = (owner, err, where) => {
    const module = owner ?? (current && /prop\.|^a room|^event/.test(where) || !owner ? current?.module : null) ?? 'kernel';
    const broken = /[\\/]modules[\\/]([a-z][a-z0-9-]*)[\\/]/.exec(err?.stack ?? '')?.[1] ?? module;      // the code that broke, which may be another module than the one that was asked
    fault(broken, `unexpected error in ${where}${current ? ` while "${current.type}" was tried` : ''}: ${err?.stack?.split('\n').slice(0, 5).map(l => l.trim()).join(' ').replaceAll(/\(?file:\/+[^)]*?\/(modules|server|shared)\//g, '($1/') ?? err}`);
  };
  const quiet = () => {};
  k.log.child = () => ({ debug: quiet, info: quiet, warn: quiet, error: quiet });      // 'client.error' would write every try into the log
  process.on('uncaughtException', broke);
  process.on('unhandledRejection', broke);

  admin = await s.client({ name: 'Boss', password: PASS });
  victim = await s.client({ name: 'Victim', password: PASS });
  guest = await s.client({ name: 'Mallory' });
  await k.worlds.create({ name: 'Victim House', template: 'core:void', ownerId: victim.me.id, visibility: 'public' });
  home = await k.worlds.create({ name: 'Den', template: 'core:void', ownerId: guest.me.id, visibility: 'public' });
  for (const c of [admin, victim]) await c.enter('overglass');
  await guest.enter(home.id);
});
after(async () => {
  Bucket.prototype.take = takes;
  await s?.stop();
  process.off('uncaughtException', broke);
  process.off('unhandledRejection', broke);
});

// ── module by module ──────────────────────────────────────────────────────
for (const id of [...present, 'kernel']) {
  test(`${id}: nonsense from a guest breaks nothing and takes nothing`, async t => {
    if (id !== 'kernel') {
      const m = k.modules.list().find(x => x.id === id);
      assert.ok(m?.on, `${id} is switched off: ${m?.reason ?? 'the server did not find it'}`);
    }
    const before = belongings(), purse = k.wallet.balance(victim.me.id), list = mine(id), ids = [guest.me.id, victim.me.id, home.id, k.worlds.list({ owner: victim.me.id })[0].id];
    let sent = 0;
    const untouched = () => {
      assert.deepEqual(belongings(), before, `${id} let a guest change what belongs to somebody else`);
      assert.ok(k.wallet.balance(victim.me.id) >= purse, `${id} let a guest take coins from somebody else`);      // the victim may earn some meanwhile
    };
    const assail = async ([type, h]) => {
      const takesData = h.fn.length > 1, empty = !Object.keys(h.schema).length;
      if (empty && takesData) fault(id, `"${type}" reads data but has no schema`);
      const tries = [...payloads(h.schema, ids)];
      if (roleAtLeast(h.role, 'mod')) {
        const a = await send(guest, type, sample(h.schema));
        if (a.e !== 'You are not allowed to do that.') fault(id, `"${type}" is for staff, but a guest was answered ${brief(a)}`);
        return;
      }
      await attack(h.role === 'guest' ? guest : victim, type, tries, { where: h.role === 'guest' ? home.id : null, module: id });
      sent += tries.length;
    };
    for (const entry of list.filter(([, h]) => h.role === 'guest')) await assail(entry);
    for (const [op, h] of binaries) {
      if (ownerOf(h) !== id) continue;
      current = { module: id, type: `binary ${op}` };
      await ready(guest, home.id);
      for (let i = 0; i < 40; i++) {
        const bytes = Buffer.alloc([1, 2, 5, 9, 17, 40, 300, 4096][i % 8], i < 8 ? 0 : i < 16 ? 255 : 0);
        if (i >= 16) for (let j = 1; j < bytes.length; j++) bytes[j] = (j * 73 + i * 151) & 255;
        bytes[0] = op;
        guest.sendBinary(bytes);
      }
      sent += 40;
      await send(guest, 'clock', { c: 1 });
    }
    sent += await props(id, ids);
    current = null;
    untouched();
    // What a guest may not even ask is tried by somebody with an account: the victim, who may well spend and change what is its own.
    for (const entry of list.filter(([, h]) => h.role !== 'guest')) await assail(entry);
    current = null;
    assert.equal((await s.http('GET', '/healthz')).status, 200, 'the server still answers');
    t.diagnostic(`${list.length} messages, ${sent} tries`);
    report(id);
  });
}

/** Everything in the world that can be used, with junk as its payload, and with junk as its data. Placed by the server, so that no rule of a world is in the way. */
async function props(module) {
  const room = k.rooms.byWorld(home.id)[0], player = () => k.rooms.playerOf(guest.me.id);
  let n = 0;
  for (const def of k.reg.props.all().filter(d => (module === 'kernel' ? !d.id.includes(':') : d.id.split(':')[0] === module))) {
    current = { module, type: `prop ${def.id}` };
    await ready(guest, home.id);
    const p = player();
    let prop;
    try { prop = room.props.add({ type: def.id, x: p.x, y: p.y, z: p.z }, { save: false }); } catch (err) { if (!err.expose) fault(module, `${def.id} cannot be placed: ${err.message}`); continue; }
    if (!prop) continue;
    const tries = [...JUNK.map(payload => ['prop.use', { id: prop.id, payload }]), ...JUNK.map(data => ['prop.update', { id: prop.id, patch: { data } }]), ['prop.use', { id: prop.id }]];
    const answers = await Promise.all(tries.map(([type, d]) => send(guest, type, d)));
    answers.forEach((a, i) => { if (a.lost) fault(module, `${def.id} never answered to ${tries[i][0]} with ${brief(tries[i][1])}`); });
    n += tries.length;
    if (room.props.get(prop.id)) room.props.remove(prop.id);
  }
  return n;
}

test('kernel: a message with 20,000 brackets does not stop the server', async () => {
  // In a process of its own, because a server that is brought down this way cannot even close its lines any more.
  const real = await startServer({ only: ['core'], port: PORT - 1, quiet: true });
  let ended = false;
  real.exited?.then(() => { ended = true; });
  try {
    const mole = await Client.connect({ url: real.url, name: 'Mole' });
    const answer = await send(mole, 'me.update', { avatar: new Raw(nested(20000)) }, 2500);
    // A cut line also ends the request, and a server that is closing still answers for a moment: only a second, real answer counts.
    const after = await send(mole, 'me.update', { bio: 'Still here.' }, 2500);
    mole.ws.terminate();
    assert.ok(!answer.gone && answer.e && after.d && !ended, 'one guest can switch the whole server off: for a rule "json", shared/schema.js calls JSON.stringify, which throws a RangeError outside every try');
  } finally { await real.stop().catch(() => {}); }
});

test('what is written in shared message tables is answered by somebody, and staff can use theirs', async t => {
  const silent = [];
  for (const id of present) {
    for (const file of files(path.join(MODULES, id, 'shared'), /\.js$/)) {
      for (const table of Object.values(await import(pathToFileURL(file).href))) {
        if (!table || typeof table !== 'object' || Array.isArray(table)) continue;
        for (const key of Object.keys(table)) {
          const full = key.startsWith(`${id}.`) ? key : null;
          if (full && !handlers.has(full)) silent.push(full);
        }
      }
    }
  }
  if (silent.length) t.diagnostic(`listed, but no handler yet: ${silent.join(', ')}`);
  for (const [type, h] of handlers) {
    if (!roleAtLeast(h.role, 'mod')) continue;
    // Their own house is not taken away from them: everything that names a person names nobody.
    const tries = [...payloads(h.schema, [])].filter(p => !JSON.stringify(p ?? null).includes(victim.me.id));
    await attack(admin, type, tries, { module: ownerOf(h) });
  }
  current = null;
  assert.deepEqual(faults.filter(f => /for staff|while "/.test(f.text) && handlers.get(/"([\w.-]+)"/.exec(f.text)?.[1])?.role?.match(/mod|admin/)), []);
});

test('every message that carries a name or a line is known to the mute, or known to be harmless', () => {
  // Read by staff only, by nobody else, typed to find or confirm something, or asked by its own handler with accounts.muted().
  const OTHERS = new Set(['client.error', 'me.update', 'avatars.outfit.save', 'folk.model', 'hunt.give', 'social.friend.find', 'social.say', 'social.row.found', 'social.row.change', 'social.letter.send',
    'worlds.sign', 'worlds.list', 'worlds.remove', 'worlds.save']);
  const words = /^(?:name|title|text|line|label|motto|blurb|note|caption|message|words|tag)$/, writes = rule => /^(?:string|text):/.test(typeof rule === 'string' ? rule : rule?.opt ?? '');
  const open = [...handlers].filter(([type, h]) => !roleAtLeast(h.role, 'mod') && Object.entries(h.schema ?? {}).some(([key, rule]) => words.test(key) && writes(rule)))
    .map(([type]) => type).filter(type => !OTHERS.has(type) && !(type in MESSAGES) && !type.startsWith('accounts.'));
  assert.deepEqual(open, [], 'a muted person could write to others here: add the message to MESSAGES in server/quiet.js, or to the harmless ones above');
});

// ── the web side ──────────────────────────────────────────────────────────
/** A request with the path exactly as written; URL would tidy it up. */
const raw = (method, where, headers = {}, body = null) => new Promise((done, fail) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, method, path: where, headers: { ...(body && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }), ...headers }, agent: false }, res => {
    const parts = [];
    res.on('data', p => parts.push(p));
    res.on('end', () => done({ status: res.statusCode, text: Buffer.concat(parts).toString('utf8') }));
  });
  req.on('error', fail);
  req.end(body ?? undefined);
});

test('nothing under server/ is ever served', async () => {
  const open = [];
  for (const id of present) {
    const all = files(path.join(MODULES, id, 'server'));
    for (const [i, file] of all.entries()) {
      const inside = path.relative(path.join(MODULES, id), file).replaceAll('\\', '/'), tail = inside.slice('server/'.length), base = `/modules/${id}`;
      const ways = [`${base}/${inside}`];
      if (i === 0) {
        ways.push(`${base}/client/../${inside}`, `${base}/client/..%2f${inside}`, `${base}/shared/%2e%2e/${inside}`, `${base}/client/..%5cserver%5c${tail}`, `${base}/SERVER/${tail}`, `${base}/server./${tail}`,
          `${base}/client/%2e%2e%2fserver%2f${tail}`, `/client/../modules/${id}/${inside}`, `${base}//${inside}`, `${base}/server%20/${tail}`, `${base}/server::$INDEX_ALLOCATION/${tail}`, `/vendor/three/../../modules/${id}/${inside}`);
      }
      for (const way of ways) if ((await raw('GET', way)).status === 200) open.push(`${id}: ${way}`);
    }
  }
  for (const way of ['/server/kernel/users.js', '/data/quarterlight.db', '/package.json', '/.git/config', '/client/../server/main.js', '/shared/..%2fserver%2fmain.js']) if ((await raw('GET', way)).status === 200) open.push(`kernel: ${way}`);
  assert.deepEqual(open, []);
});

test('pages of other sites are refused, on the socket and on every route', async () => {
  const cookie = guest.cookie, evil = 'http://evil.example';
  const opens = origin => new Promise(done => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { origin, headers: { cookie } });
    ws.on('open', () => { ws.terminate(); done('open'); });
    ws.on('unexpected-response', (req, res) => { res.resume(); done(res.statusCode); });
    ws.on('error', () => done('error'));
  });
  for (const origin of [evil, 'null', `http://127.0.0.1:${PORT}.evil.example`, `http://localhost:${PORT + 1}`, `https://127.0.0.1:${PORT}`]) assert.equal(await opens(origin), 403, origin);
  const guilty = [];
  for (const { module, method, route } of routes()) {
    if (method === 'GET') continue;
    if ((await raw(method, route, { origin: evil, cookie }, '{}')).status !== 403) guilty.push(`${module}: ${method} ${route}`);
  }
  assert.deepEqual(guilty, []);
  assert.equal((await raw('GET', '/', { host: 'evil.example' })).status, 403, 'another name for this computer');
});

/** The routes as they are written in the code, with a name in place of every parameter. */
function routes() {
  const found = [];
  const look = (module, folder) => {
    for (const file of files(folder, /\.js$/)) {
      for (const [, method, route] of fs.readFileSync(file, 'utf8').matchAll(/(?:\broute|\badd|\bown|\bsignIn)\(\s*(?:'(GET|POST|DELETE)',\s*)?'(\/api\/[^']+)'/g)) found.push({ module, method: method ?? 'POST', route });
    }
  };
  for (const id of present) look(id, path.join(MODULES, id, 'server'));
  look('kernel', path.join(ROOT, 'server', 'kernel'));
  return found;
}

test('routes survive nonsense in address, query and body', async () => {
  const guilty = [], cookie = guest.cookie;
  const skip = /^\/api\/(logout|account\/delete|account\/signout|claim|signup)$/;       // these would really happen to the guest
  for (const { module, method, route } of routes()) {
    current = { module, type: `${method} ${route}` };
    const places = route.includes(':') ? [...NAMES, home.id, '%00', '%ff', 'x'.repeat(300), encodeURIComponent(SCRIPT)].map(v => route.replace(/:\w+/g, v)) : [route];
    for (const where of places) {
      const tries = method === 'GET'
        ? ['', '?', '?__proto__=1&constructor=2', '?template=constructor&seed=-1', '?template=core:void&seed=1e999', `?world=${home.id}&id[]=1`].map(q => [where + q, null])
        : skip.test(route) ? [[where, '[]'], [where, '"x"']] : ['{}', '[]', 'null', '5', '{"__proto__":{"polluted":true}}', '{', JSON.stringify({ name: { a: 1 }, password: [], world: home.id, data: 'AAAA' }), nested(1500)].map(b => [where, b]);
      for (const [address, body] of tries) {
        const { status } = await raw(method, address, { cookie: method === 'POST' && /guest|login/.test(route) ? '' : cookie, origin: `http://127.0.0.1:${PORT}` }, body);
        if (status >= 500) guilty.push(`${module}: ${method} ${address.slice(0, 90)} with ${brief(body)} answered ${status}`);
      }
    }
  }
  current = null;
  assert.deepEqual(guilty, []);
});

// ── words of other people ─────────────────────────────────────────────────
test('text of players never becomes markup or code in the browser', () => {
  const guilty = [], MARKUP = /\.\s*(?:innerHTML|outerHTML|srcdoc)\s*\+?=(?!=)|\.\s*insertAdjacentHTML\s*\(|\bdocument\s*\.\s*write(?:ln)?\s*\(|createContextualFragment|\bparseFromString\s*\([^)]*text\/html|\bnew\s+Function\s*\(|\beval\s*\(|(?:href|src)\s*[:=]\s*[`'"]javascript:/;
  const look = (module, folder) => {
    for (const file of files(folder, /\.js$/)) {
      fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => { if (MARKUP.test(line.replace(/\/\/.*$/, ''))) guilty.push(`${module}: ${posix(file)}:${i + 1} ${line.trim().slice(0, 100)}`); });
    }
  };
  for (const id of present) for (const side of ['client', 'shared']) look(id, path.join(MODULES, id, side));
  look('kernel', path.join(ROOT, 'client'));
  assert.deepEqual(guilty, []);
});

test('script text in a name is refused, in bio and chat it stays plain text, and the page may not run it', async () => {
  const anna = await s.client({ name: 'Anna' });
  await anna.enter('overglass');
  for (const name of [SCRIPT, '<b>Ann</b>', 'Ann"onload="x', 'Ann&lt;']) {
    assert.ok((await s.http('POST', '/api/guest', { name })).status >= 400, `the name ${name}`);
    await assert.rejects(anna.request('me.update', { name }));
  }
  assert.equal((await anna.request('me.update', { bio: SCRIPT })).me.bio, SCRIPT, 'stored as it was written: the browser shows it with text nodes');
  if (handlers.has('social.say')) {
    await anna.request('social.say', { channel: 'here', text: SCRIPT });
    assert.equal((await anna.next('social.line', l => l.from?.id === anna.me.id)).text, SCRIPT);
  }
  const page = await new Promise(done => { http.get(s.url, { agent: false }, res => { res.resume(); done(res.headers['content-security-policy']); }); });
  const scripts = /script-src ([^;]*)/.exec(page)?.[1] ?? '';
  assert.ok(scripts.includes("'self'") && !/unsafe|\*|https?:/.test(scripts), `script-src ${scripts}`);
  await anna.close();
});
