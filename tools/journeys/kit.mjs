// What the journeys are played with: a private server on an empty database, people with real keys and a real mouse, and the truth.
//
//   const stage = await openStage({ id: 'newcomer' });
//   const ann = await stage.person('Ann');                      at the title screen, like somebody who has just opened the address
//   const bob = await stage.person('Bob', { as: true });        signed in as a guest and standing in the city
//   await ann.do('press PLAY', 'key e', 'walk worlds:wish');    every command of tools/drive.mjs, with real keys, clicks and mouse movements
//   await ann.arrives('overglass');
//   await stage.expect('Ann is known', () => stage.truth.user('Ann'));
//   await stage.close();
//
// The truth is read from the saved database of the server, never from the page of the player who acted. The only other source is a witness:
// a second player without a browser, who hears what the server tells everybody. A step without a proof does not count (tools/journeys.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { TMP, rel, sleep } from '../lib-args.mjs';
import { alive } from '../lib-lock.mjs';
import { launch, takeTurn } from '../lib-browser.mjs';
import { startServer } from '../lib-server.mjs';
import { Client, call } from '../lib-client.mjs';
import { command, enter, grab, moveBy, picture, press, sheet, where } from '../drive.mjs';
import { unpackCells } from '../../server/kernel/worlds-store.js';

// Node warns on every start that its database is new. That line would stand above every report, so it is loaded without a word.
const { DatabaseSync } = (() => { const say = process.emitWarning; process.emitWarning = () => {}; try { return process.getBuiltinModule('node:sqlite'); } finally { process.emitWarning = say; } })();
const DATA = path.join(TMP, 'data'), CLOSE_TRIES = 5;
const EVERY_MS = 100, WITHIN_MS = 6000;               // the server writes a change at the latest a good second after it happened

// ── the truth ───────────────────────────────────────────────────────────
/** Reads the database of a running, stopped or killed server. It opens the file for one question at a time, so it never holds on to it. */
export function truthOf(file, url) {
  function ask(fn) {
    const db = new DatabaseSync(file, { readOnly: true });
    try { db.exec('PRAGMA busy_timeout = 2000'); return fn(db); } finally { db.close(); }
  }
  const one = (sql, ...a) => ask(db => db.prepare(sql).get(...a) ?? null), all = (sql, ...a) => ask(db => db.prepare(sql).all(...a));
  const table = name => !!one("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name);
  const world = ref => {
    const w = one('SELECT * FROM worlds WHERE id = ? OR slug = ? OR name = ? ORDER BY created DESC', ref, ref, ref);
    return w && { ...w, rules: JSON.parse(w.rules), spawn: JSON.parse(w.spawn), marks: JSON.parse(w.marks), size: JSON.parse(w.size) };
  };
  return {
    one, all, table, world,
    user: name => one('SELECT id, name, role, avatar, created FROM users WHERE name = ?', name),
    worldsOf: userId => all('SELECT id, slug, name, visibility FROM worlds WHERE owner_id = ? ORDER BY created DESC', userId),
    /** The saved block at a place, 0 for air. */
    block(worldId, x, y, z) {
      const c = one('SELECT data FROM world_chunks WHERE world_id = ? AND cx = ? AND cy = ? AND cz = ?', worldId, x >> 5, y >> 5, z >> 5);
      return c ? unpackCells(c.data)[(x & 31) | (z & 31) << 5 | (y & 31) << 10] : 0;
    },
    /** Saved things of a world, all or of one type. */
    props(worldId, type = null) {
      const list = JSON.parse(one('SELECT props FROM world_props WHERE world_id = ?', worldId)?.props ?? '[]');
      return type ? list.filter(p => p.type === type) : list;
    },
    friends: (a, b) => !!one('SELECT 1 FROM social_friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a),
    visited: (worldId, userId) => !!one('SELECT 1 FROM world_visits WHERE world_id = ? AND user_id = ?', worldId, userId),
    lit: worldId => one('SELECT user_id, at FROM worlds_lit WHERE world_id = ?', worldId),
    coins: userId => one('SELECT balance FROM wallets WHERE user_id = ?', userId)?.balance ?? 0,
    things: userId => all('SELECT id, item, qty, equipped FROM stacks WHERE user_id = ?', userId),
    score: (board, userId) => one('SELECT score FROM scores WHERE board = ? AND user_id = ?', board, userId)?.score ?? null,
    /** A value a module has saved: truth.kept('shell', 'user:<id>', 'tour'). */
    kept(module, scope, key) { const row = one('SELECT value FROM kv WHERE module = ? AND scope = ? AND key = ?', module, scope, key); return row ? JSON.parse(row.value) : null; },
    sanctions: userId => all('SELECT kind, reason, by_name AS byName FROM accounts_sanctions WHERE user_id = ? ORDER BY id DESC', userId),
    /** What the server answers to somebody who wants to come in: { ok, status, says }. */
    async door(name, password) {
      const r = await call(`${url()}/api/login`, { method: 'POST', body: { name, password } });
      return { ok: r.status < 400, status: r.status, says: r.json?.error ?? null };
    },
  };
}

// ── people ──────────────────────────────────────────────────────────────
class Person {
  constructor(stage, p) { this.stage = stage; this.p = p; this.name = p.name; }
  get page() { return this.p.page; }

  /** Commands of tools/drive.mjs, one after another. Unlike there, a button that is switched off, covered or only a text is a failure. */
  async do(...lines) {
    let out;
    for (const line of lines) {
      const words = /^press\s+"?(.*?)"?$/s.exec(line)?.[1];
      try { out = words ? await this.press(words) : await command(this.stage.s, this.p, line); } catch (err) { throw new Error(`${this.name}, ${line}: ${err.message}`); }
      if (typeof out === 'string' && /^stopped /.test(out) && line.startsWith('walk ')) throw new Error(`${this.name}, ${line}: ${out}`);
    }
    return out;
  }
  async press(words) {
    const f = await press(this.p, words);
    if (f.kind === 'text') throw new Error(`there is no button "${words}", only the words "${f.label.slice(0, 80)}"`);
    if (f.disabled) throw new Error(`"${f.label}" is switched off`);
    if (f.by) throw new Error(`"${f.label}" is covered by ${f.by}`);
    return f;
  }
  /** Writes into a field that is named by its label, after emptying it. */
  async write(field, text) { await this.press(field); await this.page.keyboard.press('Control+A'); await this.page.keyboard.type(text, { delay: 25 }); }

  /** Looks something up in the page: fn(app, arg). For looking only: nothing that is found out this way is a proof. */
  see(fn, arg) { return this.page.evaluate(`(${fn})(window.app, ${JSON.stringify(arg) ?? 'undefined'})`); }
  /** Waits until the page of this person shows something. */
  async sees(what, fn, { within = WITHIN_MS, arg } = {}) {
    const until = Date.now() + within;
    for (let last; ;) {
      const v = await this.see(fn, arg).catch(err => { last = err; return null; });
      if (v) return v;
      if (Date.now() > until) throw new Error(`${this.name} does not see it after ${within / 1000} s: ${what}${last ? ` (${last.message.split('\n')[0]})` : ''}`);
      await sleep(EVERY_MS);
    }
  }
  /** Waits until these words stand on the screen. words: a text, or a RegExp. Answers the line. */
  async reads(words, within = WITHIN_MS) {
    const until = Date.now() + within, fits = l => (words instanceof RegExp ? words.test(l) : l.toLowerCase().includes(words.toLowerCase()));
    for (;;) {
      const line = (await this.screen()).find(fits);
      if (line) return line;
      if (Date.now() > until) throw new Error(`${this.name} waited ${within / 1000} s for the words ${words} on the screen`);
      await sleep(EVERY_MS);
    }
  }
  screen() { return this.page.evaluate(() => window.__drive?.read() ?? [document.body?.innerText ?? '']); }
  where() { return where(this.p); }
  id() { return this.see(app => app.store.get('me')?.id ?? null); }

  /** Until this person stands in a world and may walk. ref: slug, id or null for any. Answers the world as the page knows it. */
  async arrives(ref = null, within = 40000) {
    return this.sees(ref ? `standing in ${ref}` : 'standing in a world', (app, ref) => {
      const w = app?.store.get('world');
      return w && ['play', 'build'].includes(app.store.get('mode')) && !app.travel.busy && app.player.grounded && (!ref || w.slug === ref || w.id === ref || w.name === ref) ? { id: w.id, slug: w.slug, name: w.name } : null;
    }, { within, arg: ref });
  }
  /** Closes whatever is open, the way a person does: Escape. */
  async clear() {
    for (let i = 0; i < CLOSE_TRIES; i++) { if (!(await this.where())?.open) return; await this.do('key Esc', 'wait 350'); }
    if ((await this.where())?.open) throw new Error(`${this.name} pressed Escape ${CLOSE_TRIES} times and something is still open`);
  }
  /**
   * Opens the Escape menu and presses a line of it. When the first Escape does nothing, a person presses again: that is written down
   * with what was going on, because it is a small annoyance and no reason to stop.
   */
  async menu(words) {
    const before = await this.see(app => ({ mode: app.store.get('mode'), open: app.ui.anyOpen(), locked: !!document.pointerLockElement }));
    await this.do('key Esc');
    const there = () => this.reads(words, 2500).catch(() => null);
    if (!await there()) {
      this.stage.note(`${this.name} had to press Escape twice to see the menu (before: ${JSON.stringify(before)}, after: ${JSON.stringify(await this.see(app => ({ open: app.ui.anyOpen(), locked: !!document.pointerLockElement })))})`);
      await this.do('key Esc');
      if (!await there()) throw new Error(`${this.name} pressed Escape twice and the menu with "${words}" did not open`);
    }
    await this.do('wait 300', `press "${words}"`);
  }
  /** Looks through the own eyes: aiming is exact there. */
  async ownEyes() { for (let i = 0; i < 4 && await this.see(app => app.camera.mode) !== 'first'; i++) await this.do('key v', 'wait 350'); }

  /** Remembers the blocks this person changes from now on. Which cell it was says the page, whether it is so says the server. */
  async watchBlocks() { await this.see(app => { if (window.__blocks) return; window.__blocks = []; app.voxels.onEdit(e => { if (e.mine) for (let i = 0; i < e.cells.length; i += 4) window.__blocks.push([e.cells[i], e.cells[i + 1], e.cells[i + 2], e.cells[i + 3]]); }); }); }
  async blocks() { return this.see(() => window.__blocks ?? []); }
  /** Clicks with the mouse button and answers the cells this has changed: [[x, y, z, cell]]. */
  async build(button = 'left') {
    await this.watchBlocks();
    const before = (await this.blocks()).length;
    await this.do(`click ${button}`);
    await this.sees('a block changes', (app, n) => window.__blocks.length > n, { arg: before, within: 3000 });
    await sleep(250);
    return (await this.blocks()).slice(before);
  }

  /** Moves the mouse by so many pixels, catching it first if it is free. */
  async turn(dx, dy) { if (await this.see(() => !document.pointerLockElement)) await grab(this.p); await moveBy(this.p, dx, dy); }
  /**
   * Goes up to the front of a thing, looks at it and waits for its sign: await ann.before('hunt:lever', { data: { gap: 0 } }). at: metres in front of it, or from: [x, z].
   * Answers { id, label, x, y, z }. What the thing is and where it stands is what everybody sees who is in the room.
   */
  async before(type, { data = {}, at = 1.7, side = 0, from = null, run = false, within = 8000 } = {}) {
    const t = await this.sees(`a ${type}`, (app, [type, data]) => {
      const me = app.player, list = app.props.all(type).filter(p => Object.keys(data).every(k => p.data[k] === data[k]));
      list.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
      return list[0] && { id: list[0].id, x: list[0].x, y: list[0].y, z: list[0].z, yaw: list[0].yaw };
    }, { arg: [type, data], within });
    const [x, z] = from ?? [t.x + Math.sin(t.yaw) * at + Math.cos(t.yaw) * side, t.z + Math.cos(t.yaw) * at - Math.sin(t.yaw) * side];
    await this.do(`walk ${x.toFixed(2)} ${z.toFixed(2)}${run ? ' run' : ''}`, `face ${t.x.toFixed(2)} ${(t.y + (from ? 0.1 : 1)).toFixed(2)} ${t.z.toFixed(2)}`);
    t.label = await this.sees(`the sign of ${type}`, (app, id) => { const c = app.interact.current(); return c && `:${c.id}:`.includes(`:${id}:`) ? c.label : null; /* the id of a thing may have colons of its own */ }, { arg: t.id, within });
    return t;
  }

  picture(name) { return this.stage.picture(this, name); }
  /** Closes the page, as if the browser was shut. */
  async leaves() { await this.p.context.close().catch(() => {}); this.stage.s.players.delete(this.name); this.stage.people.delete(this.name); }
}

// ── the stage ───────────────────────────────────────────────────────────
/** Folders of runs that were killed before they could tidy up. */
function sweep() {
  for (const name of fs.existsSync(DATA) ? fs.readdirSync(DATA) : []) {
    const pid = /^journey-.*-(\d+)$/.exec(name)?.[1];
    if (pid && !alive(+pid)) fs.rmSync(path.join(DATA, name), { recursive: true, force: true, maxRetries: 3 });
  }
}

/** opts: id, only (modules, default all), size, quality, port, folder (for the pictures). */
export async function openStage({ id, only = null, size = [1280, 720], quality = 2, port = null, folder = path.join(TMP, 'journeys', id) }) {
  sweep();
  const data = path.join(DATA, `journey-${id}-${process.pid}`), people = new Map(), witnesses = new Set();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5 });
  fs.mkdirSync(data, { recursive: true });
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  fs.mkdirSync(folder, { recursive: true });
  const s = { id, opts: { size, quality, only, touch: false, pad: false, calm: false }, players: new Map(), count: 0, sheet: [], server: null, browser: null, url: null, data, folder };
  const truth = truthOf(path.join(data, 'quarterlight.db'), () => s.url);
  let closed = false;
  const took = { serverMs: 0, browserMs: 0 };             // the last start of each, without waiting for a free place

  const stage = {
    s, id, truth, people, folder, took,
    get url() { return s.url; },
    wait: sleep,

    /** Somebody opens the address. as: skip the title and arrive as a guest of this name. world: where. */
    async person(name, { as = false, world } = {}) {
      const q = await enter(s, name, as ? { as: name, world: world ?? 'overglass' } : {}), person = new Person(stage, q);
      people.set(name, person);
      return person;
    },
    /** A player without a browser who hears what the server says. Not a person: it presses no buttons. */
    async witness(name, opts = {}) {
      const c = await Client.connect({ url: s.url, name, ...opts });
      witnesses.add(c);
      return c;
    },

    /**
     * The heart of every step: asks until the answer is yes, and writes it down as a proof. ask: () => value, may be async; what: a sentence,
     * or value => sentence. Fails with the sentence when the server does not agree in time.
     */
    async expect(what, ask, { within = WITHIN_MS } = {}) {
      const until = Date.now() + within, said = v => (typeof what === 'function' ? what(v) : what);
      for (let last = null; ;) {
        let v = null;
        try { v = await ask(); last = null; } catch (err) { last = err; }
        if (v) { stage.proof(said(v)); return v; }
        if (Date.now() > until) throw new Error(`The server does not agree after ${within / 1000} s: ${said(v ?? {})}${last ? ` (${last.message})` : ''}`);
        await sleep(EVERY_MS);
      }
    },
    proof() {},                                     // these four are filled in by the runner, for the step that is being played
    mark() {},
    note() {},
    pictured() {},
    /** Times one thing inside a step: await j.clock('from PLAY to standing', () => ann.arrives()). */
    async clock(name, fn) { const t0 = performance.now(), v = await fn(); stage.mark(name, Math.round(performance.now() - t0)); return v; },

    async picture(person, name) { const file = await picture(person.p, s, name); stage.pictured(rel(file), `${person.name}: ${name}`); return file; },
    /** All pictures of this journey on one page. */
    sheet: () => sheet(s, 'sheet'),

    server: {
      /** Like a power cut. */
      async kill() { s.server.child.kill('SIGKILL'); await s.server.exited; },
      async stop() { await s.server.stop(); },
      async start() { await begin(s.server.port); },
      tail: n => s.server.tail(n),
      /** What the server itself reported as wrong. */
      troubles: () => s.server.lines.filter(l => /\b(error|ERROR)\b/.test(l)),
      /** The state of the modules, as the server tells this computer. */
      modules: async () => (await call(`${s.url}/metrics`)).json?.modules ?? [],
    },

    /** Errors that the pages have reported since the last question: [{ who, text }]. */
    errors() {
      const out = [];
      for (const p of s.players.values()) for (const text of p.errors.splice(0)) if (!text.startsWith('warning:')) out.push({ who: p.name, text });
      return out;
    },
    async close() {
      if (closed) return;
      closed = true;
      await Promise.allSettled([...witnesses].map(w => w.close()));
      await s.browser?.close().catch(() => {});
      await s.server?.stop();
      fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    },
  };
  async function begin(port) {
    const from = performance.now();
    s.server = await startServer({ port, only, data });
    s.url = s.server.url;
    took.serverMs = Math.round(performance.now() - from);
  }
  try {
    await begin(port);
    const release = await takeTurn();               // one of the places this machine has for browsers, kept until the browser is gone
    try {
      const from = performance.now();
      s.browser = await launch();
      took.browserMs = Math.round(performance.now() - from);
      s.browser.on('disconnected', release);
    } catch (err) { release(); throw err; }
  } catch (err) { await stage.close(); throw err; }
  return stage;
}

// ── ways that several journeys take ─────────────────────────────────────
/** From the title screen to the form where a name is asked for. The form still moves when its words can be read: nobody clicks that fast. */
async function toTheForm(person) { await person.do('until "PRESS START" 20000', 'press "PRESS START"', 'until "WHO HAS NEXT" 8000', 'wait 1000'); }

/** With a name and nothing else, as a guest. */
export async function comeIn(person, name = person.name) {
  await toTheForm(person);
  await person.write('YOUR NAME', name);
  await person.do('press PLAY');
}
/** page: 'Create an account' or 'Sign in'. */
async function withPassword(person, page, button, name, password) {
  await toTheForm(person);
  await person.do(`press "${page}"`);
  await person.sees(`the form behind "${page}"`, () => !!document.querySelector('input[type=password]'));
  await person.do('wait 300');
  await person.write('YOUR NAME', name);
  await person.write('PASSWORD', password);
  await person.do(`press "${button}"`);
}
export const signUp = (person, password, name = person.name) => withPassword(person, 'Create an account', 'CREATE ACCOUNT', name, password);
export const signIn = (person, password, name = person.name) => withPassword(person, 'Sign in', 'SIGN IN', name, password);

/** From the mirror of the first visit into the city. */
export async function throughTheMirror(person) {
  await person.do('until "STEP THROUGH" 40000', 'wait 700', 'press "STEP THROUGH"');
  return person.arrives('overglass');
}

/** A new world from the menu: its land (a word of the maker) and its name. Ends standing in it. took: hears the ms from MAKE IT until then. */
export async function makeWorld(person, land, name, took = () => {}) {
  await person.do('wait 800');
  await person.clear();
  await person.menu('Make a world');
  await person.do('until "MAKE IT" 10000', 'wait 500', `press ${land}`, 'wait 700');
  await person.write('What is it called?', name);
  await person.do('wait 300');
  const from = performance.now();
  await person.press('MAKE IT');
  const world = await person.arrives(name, 60000);
  took(Math.round(performance.now() - from));
  return world;
}
/** In a world of one's own: opens it to everybody without a coin. */
export async function openTheDoors(person) {
  await person.do('key l', 'until "World settings" 8000', 'wait 500', 'press People', 'wait 500', 'press Public', 'until "Open without light" 6000', 'wait 400', 'press "Open without light"', 'wait 600');
}

/** M, the list, a few letters, the page of the world, its door. */
export async function throughTheAtlas(person, name) {
  await person.clear();
  await person.do('key m', 'until "Sky" 8000', 'press List', 'wait 500');
  await person.write('Search worlds', name);
  await person.do('wait 1200', `press "${name}"`, 'until "Go there" 8000', 'wait 300', 'press "Go there"');
}
