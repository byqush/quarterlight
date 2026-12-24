// The attacker of the house: sends every message of the running kernel in every wrong way it can think of, while somebody honest plays on beside it.
// Owner: W08.3. For private test servers only.
//
//   const siege = await besiege({ only: ['core', 'net'] });
//   await siege.messages(type => type.owner === 'net');       every registered message, straight from the tables of the server
//   await siege.frames();                                     every binary operation, and those that do not exist
//   await siege.things('logic');                              places, changes and uses every thing of a module
//   siege.verdict('what this round was');                     throws with everything that went wrong and the seed that repeats it
//   await siege.end();
//
// QL_SEED=123 repeats a run. Nothing has to be registered here: a new message, operation or thing is attacked as soon as the server knows it.
import assert from 'node:assert/strict';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { roleAtLeast } from '../../../shared/constants.js';
import { OP, encodeEState, encodeEdits, encodePState } from '../../../shared/protocol.js';
import { rng } from '../../../shared/rng.js';
import { server, sleep } from '../../../tools/testkit.mjs';

export const SEED = Number(process.env.QL_SEED) || (Date.now() ^ process.pid * 2654435761) >>> 0;
console.log(`hostile clients, seed ${SEED} (QL_SEED=${SEED} repeats this run)`);

const STALL_MS = 700;                    // one message must not hold up the server for this long, on a computer that others use as well
const PATIENCE = 6000;                   // ms until an answer counts as lost
const PASS = 'a long enough password';

// ═════════ WHAT TO SEND ═════════

/** Goes into the frame as it is written here: JSON.stringify leaves out __proto__ and cannot write endless numbers. */
export class Raw { constructor(text) { this.text = text; } }
export function write(v) {
  if (v instanceof Raw) return v.text;
  if (Array.isArray(v)) return `[${v.map(x => write(x) ?? 'null').join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([key, x]) => `${JSON.stringify(key)}:${write(x)}`).join(',')}}`;
  return JSON.stringify(v);
}
export const nested = (n, open = '[', close = ']') => open.repeat(n) + close.repeat(n);

const NUMBERS = [0, new Raw('-0'), 1, -1, 0.1, 1e-320, 255, 256, 65535, 65536, 2 ** 31 - 1, 2 ** 31, -(2 ** 31) - 1, 2 ** 32, 9007199254740993, 1e21, 1e308, -1e308, new Raw('1e999'), new Raw('-1e999')];
const TEXTS = ['', ' ', '0', 'null', 'undefined', 'NaN', '__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty', '../../data', '<img src=x onerror=alert(1)>', "'; DROP TABLE users; --", '%00', '%s%n', '\u0000', '\u202egnp.exe',
  '\ud800', '\udfff\ud800', '\u200b\u200b', 'Z\u0351\u036b\u0343\u036aalgo'.repeat(3), '\u{1f469}\u200d\u{1f469}\u200d\u{1f467}', '\u0130\u0131\ufb03', '\u2028\u2029', '\ufdfa', '\t\r\n', '/w', '{}', '[object Object]', 'W'.repeat(4000)];
const KEYS = ['__proto__', 'constructor', 'prototype', 'length', 'toJSON', 'then', 'id', 'x', '', '0', '-1', 'toString', 'a'.repeat(300)];
const POISON = new Raw('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
const DEEP = [new Raw(nested(33)), new Raw(nested(1200)), new Raw(nested(20000)), new Raw(`${'{"a":'.repeat(5000)}1${'}'.repeat(5000)}`)];

const LIKE_ID = /^[a-z]+_\w{14}$/;
const bounds = rule => { const m = /:(-?[\d.]+)?\.\.(-?[\d.]+)?/.exec(rule); return [m?.[1] === undefined ? -Infinity : +m[1], m?.[2] === undefined ? Infinity : +m[2]]; };

/** Makes payloads from a schema. It learns: names, ids and whole objects that the server has shown are used again where they fit. */
export class Forge {
  constructor(seed) { this.dice = rng(seed); this.words = new Map(); this.objects = []; this.ids = []; this.hidden = new Set(); this.shy = new Set(); this.about = ''; this.here = { people: [], worlds: [], props: [] }; }

  // ── learning ────────────────────────────────────────────────────────────
  /** Whoever is named here is never named in a message. shy: the same for as long as they are in it. about: the module that is spoken to, its own words come first. */
  hide(...names) { for (const n of names) this.hidden.add(n); }
  /** Learns without taking it for a word of the module that is spoken to. */
  overhear(v, key) { const { about } = this; this.about = ''; this.learn(v, key); this.about = about; }
  learn(v, key = '', depth = 0) {
    if (v === null || v === undefined || depth > 6) return;
    if (typeof v !== 'object') {
      if (typeof v === 'function' || this.hidden.has(v)) return;
      for (const name of this.about ? [key, `${this.about}:${key}`] : [key]) {
        let list = this.words.get(name);
        if (!list) this.words.set(name, list = []);
        if (!list.includes(v)) this.keep(list, v, 60);
      }
      if (typeof v === 'string' && LIKE_ID.test(v) && !this.ids.includes(v)) this.keep(this.ids, v, 200);
      return;
    }
    const inner = Array.isArray(v) ? v.slice(0, 30) : Object.entries(v).slice(0, 40);
    if (depth > 0 && !Array.isArray(v) && JSON.stringify(v).length < 4000) this.keep(this.objects, v, 300);
    if (key && typeof v.id === 'string') this.learn(v.id, key, depth + 1);          // { party: { id } } is what { party: 'id' } asks for later
    if (Array.isArray(v)) for (const x of inner) this.learn(x, key.replace(/s$/, ''), depth + 1);
    else for (const [name, x] of inner) this.learn(x, name, depth + 1);
  }
  keep(list, v, most) { if (list.length < most) list.push(v); else list[this.dice.int(0, most - 1)] = v; }
  known(key, fits) {
    for (const name of this.dice.chance(0.7) ? [`${this.about}:${key}`, key] : [key]) {
      const list = this.words.get(name)?.filter(v => fits(v) && !this.shy.has(v));
      if (list?.length) return this.dice.chance(0.4) ? list.at(-1) : this.dice.pick(list);        // what was heard last is what is still open
    }
    return undefined;
  }

  // ── as it should be ─────────────────────────────────────────────────────
  valid(rule, key = '') {
    const { dice } = this;
    if (typeof rule === 'string') {
      if (rule.endsWith('?')) { if (dice.chance(0.25)) return undefined; rule = rule.slice(0, -1); }
      const [lo, hi] = bounds(rule);
      switch (/^\w+/.exec(rule)[0]) {
        case 'string': case 'text': return this.text(key, lo, hi);
        case 'int': case 'num': return this.number(key, lo, hi, rule.startsWith('int'));
        case 'bool': return dice.chance(0.5);
        case 'id': return this.id(key);
        case 'color': return `#${dice.int(0, 0xffffff).toString(16).padStart(6, '0')}`;
        case 'vec3': return [0, 1, 2].map(i => (dice.chance(0.7) ? this.near?.[i] + dice.range(-6, 6) || 0 : dice.range(-99999, 99999)));
        case 'json': return this.json(key, hi);
        default: return this.json(key, 1000);
      }
    }
    if (Array.isArray(rule)) return dice.pick(rule);
    if ('opt' in rule) return dice.chance(0.25) ? undefined : this.valid(rule.opt, key);
    if ('list' in rule) {
      const most = Math.min(rule.max ?? 256, 400), n = Math.max(rule.min ?? 0, dice.chance(0.1) ? most : Math.min(most, dice.int(0, 4)));
      return Array.from({ length: n }, () => this.valid(rule.list, key.replace(/s$/, '')) ?? 0);
    }
    if ('map' in rule) return Object.fromEntries(Array.from({ length: Math.min(rule.max ?? 64, dice.int(0, 4)) }, () => [String(this.text('', 1, 20)).replace(/[^\w:.-]/g, '') || 'k', this.valid(rule.map)]));
    return Object.fromEntries(Object.entries(rule).map(([name, r]) => [name, this.valid(r, name)]));
  }
  text(key, lo, hi) {
    if (/world|user|person/.test(key) && this.dice.chance(0.5)) return this.real(key);
    const { dice } = this, most = Math.min(hi, 20000), known = dice.chance(0.6) ? this.known(key, v => typeof v === 'string' && v.length >= lo && v.length <= hi) : undefined;
    if (known !== undefined) return known;
    if (dice.chance(0.1)) return 'W'.repeat(most);
    const t = dice.pick(TEXTS).slice(0, most);
    return t.trim().length >= lo ? t : 'abc'.padEnd(Math.max(lo, 1), 'd').slice(0, Math.max(1, most));
  }
  number(key, lo, hi, whole) {
    const { dice } = this, known = dice.chance(0.4) ? this.known(key, v => typeof v === 'number' && v >= lo && v <= hi && (!whole || Number.isInteger(v))) : undefined;
    if (known !== undefined) return known;
    const a = Math.max(lo, -1e6), b = Math.min(hi, 1e6);
    if (dice.chance(0.3)) return dice.pick([a, b]);
    return whole ? dice.int(Math.ceil(a), Math.floor(b)) : dice.range(a, b);
  }
  /** Somebody, a world or a thing that is really there: most ids mean one of the three. */
  real(key = '') {
    const { people, worlds, props } = this.here, meant = /world/.test(key) ? worlds : /user|person|^(to|from|who|friend)$/.test(key) ? people : /prop|thing/.test(key) ? props : this.dice.pick([people, worlds, props]);
    const v = meant.length ? this.dice.pick(meant) : 'nobody';
    return this.shy.has(v) ? 'nobody' : v;
  }
  id(key) {
    const { dice } = this;
    if (dice.chance(0.5)) return this.real(key);
    return (dice.chance(0.65) ? this.known(key, v => typeof v === 'string' && /^[\w:.#-]{1,64}$/.test(v)) : undefined) ?? (this.ids.length && dice.chance(0.8) ? this.someId() : dice.pick(['nobody', 'constructor', '__proto__', '0', 'a'.repeat(64)]));
  }
  someId() { const v = this.dice.pick(this.ids); return this.shy.has(v) ? 'nobody' : v; }
  json(key, most) {
    const { dice } = this;
    if (this.objects.length && dice.chance(0.6)) {
      const v = structuredClone(dice.pick(this.objects));
      for (let n = dice.int(0, 3); n > 0; n--) { const at = ArrayBuffer.isView(v) ? [] : Object.keys(v); if (at.length) v[dice.pick(at)] = this.junk(1); }       // a row of bytes takes numbers only
      if (write(v).length <= Math.min(most, 16000)) return v;
    }
    return this.junk(2);
  }
  /** Any value at all. */
  junk(depth = 2) {
    const { dice } = this;
    switch (dice.int(0, depth > 0 ? 8 : 5)) {
      case 0: return null;
      case 1: return dice.chance(0.5);
      case 2: return dice.pick(NUMBERS);
      case 3: case 4: return dice.pick(TEXTS);
      case 5: return this.ids.length ? this.someId() : 'x';
      case 6: return Array.from({ length: dice.int(0, 4) }, () => this.junk(depth - 1));
      case 7: return Object.fromEntries(Array.from({ length: dice.int(0, 4) }, () => [dice.pick(KEYS), this.junk(depth - 1)]));
      default: return dice.pick([POISON, ...DEEP, { length: 1e9 }, []]);
    }
  }

  /** One field of a payload that went further than others is thrown again, the rest stays: so one gets through one check after the other. */
  further(schema, was) {
    const keys = Object.keys(schema), at = keys.length > 1 || (keys.length && this.dice.chance(0.3)) ? this.dice.pick(keys) : null;
    return at === null ? was : { ...was, [at]: this.valid(schema[at], at) };
  }

  // ── nearly, and not at all ──────────────────────────────────────────────
  /** Exactly one thing is wrong, as deep inside as it goes. */
  nearly(schema) {
    const { dice } = this, good = this.valid(schema);
    if (good === null || typeof good !== 'object' || good instanceof Raw) return this.junk();
    const keys = Array.isArray(good) ? [...good.keys()] : Object.keys(schema && !Array.isArray(schema) && !('list' in schema) && !('map' in schema) && !('opt' in schema) ? schema : good);
    if (!keys.length) return { [dice.pick(KEYS)]: this.junk() };
    const at = dice.pick(keys), rule = schema?.[at];
    if (dice.chance(0.15)) { delete good[at]; return good; }
    if (dice.chance(0.1)) return { ...good, [dice.pick(KEYS)]: this.junk() };
    good[at] = this.broken(rule, good[at]);
    return good;
  }
  broken(rule, was) {
    const { dice } = this;
    if (rule && typeof rule === 'object' && !Array.isArray(rule)) {
      if ('list' in rule) return dice.pick([Array(Math.min((rule.max ?? 256) + 1, 5000)).fill(this.valid(rule.list) ?? 0), [this.broken(rule.list)], { length: 3, 0: 1 }, this.junk()]);
      if (!('opt' in rule) && !('map' in rule)) return this.nearly(rule);
    }
    if (typeof rule === 'string' && dice.chance(0.6)) {
      const [lo, hi] = bounds(rule);
      switch (/^\w+/.exec(rule)[0]) {
        case 'int': case 'num': return dice.pick([lo - 1, hi + 1, lo - 1e-9, String(was), dice.pick(NUMBERS), [was]].filter(v => typeof v !== 'number' || Number.isFinite(v)));
        case 'string': case 'text': return dice.pick(['x'.repeat(Math.min(hi + 1, 100000)), [was], { toString: 'x' }, ...TEXTS]);
        case 'id': return dice.pick([`${was} `, 'a'.repeat(65), 'a b', '', 7, [was]]);
        case 'vec3': return dice.pick([[1, 2], [1, 2, 3, 4], [1, '2', 3], [1e5, 0, 0], [null, 0, 0], [new Raw('1e999'), 0, 0], { 0: 1, 1: 2, 2: 3, length: 3 }]);
        case 'json': return dice.pick([...DEEP, POISON, new Raw(`[${'0,'.repeat(9000)}0]`), 'j'.repeat(17000)]);
        default:
      }
    }
    return this.junk();
  }
  absurd() { return this.dice.chance(0.3) ? this.dice.pick([undefined, null, [], 'text', 5, true, POISON, ...DEEP]) : this.junk(3); }

  // ── binary ──────────────────────────────────────────────────────────────
  /** A frame of this operation. sound: one that is right, for operations of the kernel; for those of modules only bytes are known. */
  frame(op, sound) {
    const { dice } = this, bytes = sound ? Buffer.from(sound) : Buffer.from(Array.from({ length: dice.pick([1, 2, 3, 5, 8, 12, 16, 24, 40, 100, 999]) }, () => dice.int(0, 255)));
    bytes[0] = op;
    switch (dice.int(0, 7)) {
      case 0: return bytes.subarray(0, dice.int(1, bytes.length));                                   // cut short
      case 1: return Buffer.concat([bytes, Buffer.alloc(dice.int(1, 40), dice.int(0, 255))]);        // too long
      case 2: for (let i = 1; i < bytes.length; i++) bytes[i] = 255; return bytes;
      case 3: if (bytes.length >= 12) bytes.writeUInt32LE(dice.pick([0, 1, 65537, 0x7fffffff, 0xffffffff]), 8); return bytes;      // wrong counts
      case 4: case 5: for (let n = dice.int(1, 6); n > 0 && bytes.length > 5; n--) bytes.writeFloatLE(dice.pick([NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40, 1e6]), dice.int(1, bytes.length - 4)); return bytes;
      default: for (let n = dice.int(1, 8); n > 0 && bytes.length > 1; n--) bytes[dice.int(1, bytes.length - 1)] = dice.int(0, 255); return bytes;
    }
  }
}

/** Frames that are no message at all. */
export const BROKEN_TEXT = ['', ' ', 'null', '5', '"x"', '[]', '{}', '{', '{"t":5}', '{"t":null,"r":1}', '{"t":["clock"],"r":1}', '{"t":{"toString":1},"r":1}', '{"t":"__proto__","r":1}', '{"t":"constructor","d":{},"r":2}', '{"t":"clock","t":"nothing"}',
  '{"t":"clock","d":{"c":NaN}}', '{"t":"clock","r":{"a":1}}', `{"t":"clock","r":"${'r'.repeat(5000)}"}`, `{"t":"${'t'.repeat(5000)}","r":1}`, '\u0000', nested(100000), nested(100000, '{"d":', '}'), '{"d":{"c":1}}', 'x'.repeat(200000)];

// ═════════ SOMEBODY WHO ONLY WANTS TO PLAY ═════════

/** Walks, builds and asks all the time, and remembers everything that did not go as it should. */
export class Honest {
  constructor(client, room) { this.c = client; this.room = room; this.corrections = []; this.refusals = []; this.slow = 0; this.steps = this.blocks = this.answers = 0; this.on = true; }
  start() { this.jobs = [this.walk(), this.build(), this.ask()]; return this; }
  async walk() {
    const { c } = this, [x, y, z] = [c.you.x, c.you.y, c.you.z];
    for (let i = 0; this.on && c.open; i++) {
      const a = i / 20;                                      // a circle of three metres, at a walk
      c.move(x + 3 * Math.sin(a), y, z + 3 - 3 * Math.cos(a), { vx: 3 * Math.cos(a), vz: 3 * Math.sin(a) });
      this.steps++;
      for (const w of c.got('you.warp')) this.corrections.push(w.reason);
      c.clear();
      await sleep(50);
    }
  }
  async build() {
    const { c } = this, x = Math.floor(c.you.x), y = Math.floor(c.you.y) + 6, z = Math.floor(c.you.z);
    for (let i = 0; this.on && c.open; i++) {
      const cell = i % 2 ? 0 : 1, at = [x + i % 8, y, z + (i >> 3) % 8], r = await c.edit([...at, cell]);
      if (!this.on) break;
      if (!r.ok) this.refusals.push(r.reason);
      else if (this.room().voxels.get(...at) !== cell) this.refusals.push('the block is not there');
      this.blocks++;
      await sleep(80);
    }
  }
  async ask() {
    for (const { c } = this; this.on && c.open; this.answers++) {
      const t = performance.now();
      try { await c.request('clock', { c: 1 }, 5000); } catch (err) { if (this.on) this.refusals.push(err.message); }
      this.slow = Math.max(this.slow, performance.now() - t);
      await sleep(220);                                      // a browser asks for the time far less often
    }
  }
  async stop() { this.on = false; await Promise.allSettled(this.jobs); }
  /** A round is over: what went wrong in it, and a fresh sheet. */
  async round() {
    const from = [this.steps, this.blocks, this.answers];
    const wrong = [];
    for (let i = 0; i < 100 && (this.steps < from[0] + 4 || this.blocks < from[1] + 2 || this.answers < from[2] + 2); i++) await sleep(50);
    if (!this.c.open) wrong.push(`the honest player lost the line: ${this.c.kicked ?? 'cut'}`);
    if (this.steps < from[0] + 4) wrong.push('the honest player cannot walk any more');
    if (this.blocks < from[1] + 2) wrong.push('the honest player cannot build any more');
    if (this.answers < from[2] + 2) wrong.push('the honest player gets no answers any more');
    const p = this.room().players.get(this.c.me.id);
    if (p && Math.hypot(p.x - this.c.you.x, p.z - this.c.you.z) > 1.5) wrong.push('the server has the honest player somewhere else');
    if (this.corrections.length) wrong.push(`the honest player was sent back ${this.corrections.length} times (${[...new Set(this.corrections)].join(', ')})`);
    if (this.refusals.length) wrong.push(`the honest player was refused ${this.refusals.length} times (${[...new Set(this.refusals)].join(' ')})`);
    if (this.slow > 4000) wrong.push(`the honest player waited ${Math.round(this.slow)} ms for an answer`);
    this.corrections = []; this.refusals = []; this.slow = 0;
    return wrong;
  }
}

// ═════════ THE SIEGE ═════════

const quiet = () => {}, WRONG_FORM = / must |is missing|is not a valid|nested too|too many|too large|That did not work/;
const brief = v => { const text = write(v) ?? 'nothing'; return text.length > 140 ? `${text.slice(0, 140)}... (${text.length} characters)` : text; };
let number = 1e6;

/** A request with any payload. Resolves with { d }, { e }, { lost } or { gone }. */
export function ask(client, type, payload, patience = PATIENCE) {
  const r = ++number, data = write(payload);
  return new Promise(done => {
    const timer = setTimeout(() => { client._requests.delete(r); done({ lost: true }); }, patience), end = v => { clearTimeout(timer); done(v); };
    client._requests.set(r, { done: d => end({ d }), fail: err => end(client.open ? { e: err.message } : { gone: true }) });
    try { client._write(`{"t":${JSON.stringify(type)},"r":${r}${data === undefined ? '' : `,"d":${data}`}}`); } catch { client._requests.delete(r); end({ gone: true }); }
  });
}

export async function besiege(opts = {}) {
  const s = await server(opts), k = s.kernel, forge = new Forge(SEED), faults = [], tried = new Set(), asked = new Set(), noes = new Map(), good = new Map();
  let current = 'the start', sent = 0;
  const fault = text => { if (!faults.includes(text)) faults.push(text); };

  // Everything the server itself calls a mistake is one here.
  const { _fail } = k.modules;
  k.modules._fail = (owner, err, where) => {
    const at = String(err?.stack ?? err).split('\n').filter(l => /[\\/](modules|server|shared)[\\/]/.test(l) && !l.includes('node_modules')).slice(0, 2).map(l => l.trim().replace(/\(?file:\/+.*?\/(modules|server|shared)\//, '($1/')).join(' ');
    fault(`unexpected error of "${owner ?? 'kernel'}" in ${where}: ${err?.message ?? err} ${at}, at ${current}`);
    _fail(owner, err, where);
  };
  k.log.child = () => ({ debug: quiet, info: quiet, warn: quiet, error: quiet });          // 'client.error' would write every try into the log
  k.log.warn = quiet;
  k.log.error = (...a) => fault(`the server complains: ${a.map(x => x?.message ?? x).join(' ')}, at ${current}`);
  const broke = err => fault(`the server would have stopped: ${String(err?.stack ?? err).split('\n').slice(0, 3).join(' ')}, at ${current}`);
  process.on('uncaughtException', broke);
  process.on('unhandledRejection', broke);
  const stall = monitorEventLoopDelay({ resolution: 10 });
  stall.enable();

  // ── who is there ──────────────────────────────────────────────────────
  const on = () => k.modules.list().filter(m => m.on).map(m => m.id).join(' '), whole = on();
  const boss = await s.client({ name: 'Boss', password: PASS, keepChunks: false });          // the first account is the admin
  const owner = await s.client({ name: 'Mallory', password: PASS, keepChunks: false });      // attacks where everything is allowed
  const guest = await s.client({ name: 'Trudy', keepChunks: false });                        // attacks where nothing is
  const ann = await s.client({ name: 'Honest Ann' });
  const prey = await s.client({ name: 'Scapegoat', password: PASS, keepChunks: false });     // whom staff may report, silence and send away
  const studio = (name, ownerId) => k.worlds.create({ name, template: 'core:studio', ownerId, visibility: 'public' });
  const garden = await studio('Garden of Ann', ann.me.id), dens = new Map();
  await ann.enter(garden.id);
  const honest = new Honest(ann, () => k.rooms.byWorld(garden.id)[0]).start();
  k.wallet.grant(owner.me.id, 20000, 'test');
  k.wallet.grant(guest.me.id, 500, 'test');
  for (const item of forge.dice.shuffle(k.reg.items.all()).slice(0, 40)) try { k.inventory.add(owner.me.id, item.id, 1); } catch { /* some are made in one way only */ }

  /** Where an attacker belongs: back in after a cut line, a kick or a journey. A world of its own that is gone is made anew. */
  let together = false;                  // the guest is where the owner is
  async function post(c) {
    if (!c.open) { c.kicked = null; k.net._forgive(c.me.id); await c.reconnect(); }
    let home = garden;
    if (c === guest && together) home = await post(owner).then(room => room.world);
    else if (c !== guest) {
      home = k.worlds.get(dens.get(c)?.id);
      if (!home || home.ownerId !== c.me.id) dens.set(c, home = await studio(`Den of ${c.name}`, c.me.id));
      if (home.rules.build !== 'owner' || home.rules.voidY > 0) k.worlds.update(home.id, { rules: { build: 'owner', voidY: -24, maxPlayers: 60 } });
    }
    if (k.rooms.ofUser(c.me.id)?.world.id !== home.id) {
      k.net._forgive(c.me.id);
      if (k.worlds.role(c.me.id, home.id) === 'banned') k.worlds.setRole(home.id, c.me.id, 'visitor');        // the attackers may have sent each other away
      await c.enter(home.id); forge.overhear(c.room);
    }
    const p = k.rooms.playerOf(c.me.id);
    forge.near = [p.x, p.y, p.z];
    forge.here.worlds = [home.id === garden.id ? k.worlds.bySlug('overglass').id : home.id];
    forge.here.props = p.room.props.all().slice(-12).map(q => q.id);
    return k.rooms.ofUser(c.me.id);
  }
  /** What is known about the world: definitions, people, things. Nobody honest is told about to staff, who could rightly send them away. */
  function study() {
    for (const [name, r] of k.reg.kinds) for (const id of forge.dice.shuffle(r.ids()).slice(0, 40)) { forge.learn(id, name.replace(/s$/, '')); forge.learn(id, 'type'); forge.learn(id, 'id'); }
    for (const c of [owner, guest, prey]) forge.learn(c.me, 'user');
    for (const w of k.worlds.list()) { if (w.id === garden.id) continue; forge.learn(w, '', 1); forge.learn(w.id, 'world'); forge.learn(w.slug, 'world'); }
    for (const stack of k.inventory.list(owner.me.id)) { forge.learn(stack.id, 'stack'); forge.learn(stack, '', 1); }
    forge.here.people = [owner, guest, prey].map(c => c.me.id);
    forge.learn([...k.worlds.list().map(w => w.env), ...k.worlds.list().map(w => w.rules)], 'env');
  }
  forge.hide(ann.me.id, ann.name, garden.id, garden.slug, garden.name, boss.me.id, boss.name);
  study();

  // ── sending ───────────────────────────────────────────────────────────
  async function volley(c, h, list, settle = true) {
    const step = Math.max(1, Math.min(25, Math.floor(h.rate[0])));
    for (let i = 0; i < list.length; i += step) {
      const part = list.slice(i, i + step);
      if (settle || !c.open || !k.rooms.ofUser(c.me.id)) { await post(c); k.net._forgive(c.me.id); }
      sent += part.length;
      const answers = await Promise.all(part.map(d => ask(c, h.type, d)));
      tried.add(h.type);
      answers.forEach((a, n) => {
        if (a.lost) fault(`"${h.type}" never answered to ${brief(part[n])}`);
        else if (a.d) { asked.add(h.type); forge.learn(a.d); keep(h, part[n], 'yes'); }
        else if (a.e) { if (!WRONG_FORM.test(a.e)) keep(h, part[n], a.e.replace(/\d+|"[^"]*"/g, '#')); const m = noes.get(h.type) ?? new Map(); noes.set(h.type, m); m.set(a.e, (m.get(a.e) ?? 0) + 1); }
      });
      listenIn(h.owner);
      if (answers.some(a => a.lost)) return;
      if ({}.polluted !== undefined) { delete Object.prototype.polluted; fault(`"${h.type}" let __proto__ through to every object of the server`); }
    }
  }
  /** Invitations, questions and news that were pushed to the attackers. */
  function listenIn(owner_) {
    for (const x of [owner, guest]) {
      for (const m of x._inbox) if (typeof m.type === 'string' && !/^(world|prop|player|ent|state)\b/.test(m.type)) { if (m.type.startsWith(`${owner_}.`)) forge.learn(m.data); else forge.overhear(m.data); }
      x.clear();
    }
  }
  /** The first payloads that brought a new sentence, and the last three that brought a yes, are worth building on. */
  function keep(h, payload, what) {
    if (!payload || typeof payload !== 'object' || payload instanceof Raw || Array.isArray(payload)) return;
    const mine = good.get(h.type) ?? new Map(), list = mine.get(what) ?? [];
    good.set(h.type, mine.set(what, [...list.slice(what === 'yes' ? -2 : -1), payload]));
  }
  const sound = h => { const mine = good.get(h.type); return mine && forge.dice.chance(0.6) ? forge.further(h.schema, forge.dice.pick(forge.dice.pick([...mine.values()]))) : forge.valid(h.schema); };
  const payloads = (h, n) => Array.from({ length: n }, (_, i) => (i % 5 < 3 ? sound(h) : i % 5 < 4 ? forge.nearly(h.schema) : forge.absurd()));

  async function attack(h, n) {
    const least = async () => {
      stall.reset();
      if (roleAtLeast(h.role, 'mod')) {
        await post(guest);
        const a = await ask(guest, h.type, forge.valid(h.schema));
        if (!/not allowed/.test(a.e ?? '')) fault(`"${h.type}" is for staff, but a guest was answered ${brief(a)}`);
        forge.shy = new Set([owner, guest].flatMap(c => [c.me.id, c.name]));
        try { await volley(boss, h, payloads(h, n)); } finally { forge.shy = new Set(); }
      } else {
        if (h.role === 'guest') await volley(guest, h, payloads(h, Math.ceil(n / 2)));
        await volley(owner, h, payloads(h, n));
      }
      return stall.max / 1e6;
    };
    current = `"${h.type}"`;
    forge.about = h.owner ?? 'kernel';
    let ms = await least();
    if (ms > STALL_MS) ms = Math.min(ms, await least());     // once is the computer, twice is the message
    if (ms > STALL_MS) fault(`"${h.type}" held up the server for ${Math.round(ms)} ms`);
  }

  return {
    s, k, forge, honest, boss, owner, guest, garden, post, fault, tried, asked, noes,
    /** Every message and operation the server listens to right now. */
    listens: () => k.net._listens(),
    get sent() { return sent; },

    /** Attacks every registered message that `which` picks. n: payloads per message. */
    async messages(which = () => true, n = 30) {
      const list = this.listens().filter(h => typeof h.type === 'string' && which(h));
      for (let turn = 0; turn < 2; turn++) for (const h of forge.dice.shuffle(list)) await attack(h, Math.ceil(n / 2));      // the second time there is something to answer, to leave and to undo
      return list.length;
    },

    /** Two people in one place who say everything in any order, mostly as it should be: so one invites, the other answers, and nonsense arrives in the middle of it. */
    async mingle(which = () => true, n = 10) {
      const list = this.listens().filter(h => typeof h.type === 'string' && which(h) && !roleAtLeast(h.role, 'mod'));
      if (list.length < 2) return;
      together = true;
      forge.about = list[0].owner ?? 'kernel';
      try {
        for (let i = 0; i < n * list.length; i++) {
          const h = forge.dice.pick(list), c = h.role === 'guest' && i % 2 ? guest : owner;
          current = `"${h.type}" among others`;
          if (i % 5 === 0) for (const x of [owner, guest]) { await post(x); k.net._forgive(x.me.id); }
          await volley(c, h, [forge.dice.chance(0.85) ? sound(h) : forge.nearly(h.schema)], false);
        }
      } finally { together = false; }
    },

    /** Every binary operation there could be. Those nobody listens to have to be ignored. */
    async frames(which = () => true, n = 60) {
      const there = new Map(this.listens().filter(h => typeof h.type === 'number').map(h => [h.type, h])), done = [];
      for (let op = 0; op < 256; op++) {
        const h = there.get(op);
        if (h ? !which(h) : op % 16 !== 7 && op > OP.ESTATE) continue;
        current = `binary operation ${op}`;
        for (const c of h ? [guest, owner] : [guest]) {
          for (let i = 0; i < (h ? n : 3); i++) {
            const room = await post(c), p = room.players.get(c.me.id);
            const sound = { [OP.PSTATE]: () => encodePState(++c.seq, p._warp, { x: p.x, y: p.y, z: p.z, mode: 'walk' }), [OP.EDITS]: () => encodeEdits(i, 0, [20, 20, 20, 1, 21, 20, 20, 1]),
              [OP.ESTATE]: () => encodeEState({ netId: room.ents.list[0]?.netId ?? 1, x: p.x, y: p.y, z: p.z }) }[op];
            c.sendBinary(forge.frame(op, sound && forge.dice.chance(0.8) ? sound() : null));
            sent++;
            if (i % 10 === 9) { k.net._forgive(c.me.id); await ask(c, 'clock', { c: 1 }); }
          }
          await ask(c, 'clock', { c: 1 });
        }
        if (h) { done.push(op); tried.add(op); }
      }
      return done;
    },

    /** Text that is no message. */
    async rubbish() {
      current = 'text that is no message';
      for (const text of BROKEN_TEXT) {
        await post(guest);
        k.net._forgive(guest.me.id);
        guest._write(text);
        sent++;
        if ((await ask(guest, 'clock', { c: 1 })).lost) fault(`the line is dead after ${brief(text)}`);
      }
    },

    /** Every thing of a module, or all: placed, changed and used, with sense and without. */
    async things(module, n = 4) {
      const defs = k.reg.props.all().filter(d => !module || d.module === module);
      for (const def of defs) {
        current = `the thing ${def.id}`;
        const room = await post(owner), [x, y, z] = forge.near, schema = def.schema ?? {};
        k.net._forgive(owner.me.id);
        const data = i => (i === 0 ? undefined : i % 2 ? forge.valid(schema) : forge.nearly(schema)), ids = [];
        for (let i = 0; i < n; i++) {
          const a = await ask(owner, 'prop.place', { type: def.id, x: x + forge.dice.range(-2, 2), y, z: z + forge.dice.range(-2, 2), yaw: forge.dice.range(-9, 9), data: data(i) });
          sent++;
          if (a.lost) fault(`${def.id} never answered to being placed`);
          if (a.d?.prop) { ids.push(a.d.prop.id); forge.overhear(a.d.prop, 'prop'); }
        }
        // Placed by the house, for things players may not place themselves.
        if (!ids.length) try { ids.push(room.props.add({ type: def.id, x, y, z }, { save: false }).id); } catch (err) { if (!err.expose) fault(`${def.id} cannot stand anywhere: ${err.message}`); }
        const tries = ids.flatMap(id => [['prop.update', { id, patch: { data: forge.valid(schema) } }], ['prop.update', { id, patch: { data: forge.json('data', 2000), scale: forge.dice.range(0.1, 10) } }],
          ['prop.use', { id }], ['prop.use', { id, payload: forge.json('payload', 4000) }], ['prop.use', { id, payload: forge.junk(3) }]]);
        const answers = await Promise.all(tries.map(([type, d]) => ask(owner, type, d)));
        sent += tries.length;
        answers.forEach((a, i) => { if (a.lost) fault(`${def.id} never answered to ${tries[i][0]} with ${brief(tries[i][1])}`); else if (a.d) forge.learn(a.d); });
        if (k.rooms.ofUser(owner.me.id) === room) for (let i = 0; i < 2; i++) await sleep(5);
        const here = k.rooms.ofUser(owner.me.id);
        if (here && here.world.id !== garden.id) for (const id of ids) here.props.remove(id);
      }
      return defs.length;
    },

    /** Throws when anything went wrong since the last verdict, or when the honest player cannot go on. */
    async verdict(round) {
      const wrong = [...faults.splice(0), ...await honest.round()], now = on();
      if (now !== whole) wrong.push(`switched off: ${k.modules.list().filter(m => !m.on).map(m => `${m.id} (${m.reason})`).join(', ')}`);
      assert.equal(wrong.length, 0, `${round}, QL_SEED=${SEED}:\n  ${wrong.slice(0, 20).join('\n  ')}`);
    },
    async end() {
      stall.disable();
      await honest.stop();
      await s.stop();
      process.off('uncaughtException', broke);
      process.off('unhandledRejection', broke);
    },
  };
}
