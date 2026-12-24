// A crowd without browsers. The bots walk on the real ground, look around, build where they may, chat, and measure.
import { FLAGS, TICK_HZ } from '../shared/constants.js';
import { cellBoxes, makeCell } from '../shared/cells.js';
import { sleep } from './lib-args.mjs';
import { Client, call } from './lib-client.mjs';

const SPEED = 4.6, HALF = 0.3, FALL = 0.5;             // m/s, half a body, metres per step downwards
const LINES = ['Anyone up for a race?', 'I built a lamp today.', 'Which way is the Tuppenny?', 'Your marquee looks great.', 'Continue? Always.', 'Back in a minute.'];
const TOPS = new Map();
const topOf = cell => { let t = TOPS.get(cell); if (t === undefined) TOPS.set(cell, t = Math.max(...cellBoxes(cell).map(b => b[4]))); return t; };

export function percentiles(values) {
  if (!values.length) return { p50: 0, p95: 0, p99: 0, max: 0 };
  const s = Float64Array.from(values).sort(), at = p => Math.round(s[Math.floor((s.length - 1) * p)] * 100) / 100;
  return { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) };
}

/** Height a body can stand on at x, z near y, or null when there is a wall, a deep hole or water without a floor. */
export function floorAt(cell, x, y, z) {
  const xs = [Math.floor(x - HALF), Math.floor(x + HALF)], zs = [Math.floor(z - HALF), Math.floor(z + HALF)], feet = Math.floor(y + 0.01);
  for (let top = feet + 1; top >= feet - 3; top--) {
    let ground = -1;
    for (const cx of xs) for (const cz of zs) {
      if (cell(cx, top, cz) || cell(cx, top + 1, cz) || cell(cx, top + 2, cz)) { ground = NaN; break; }
      const under = cell(cx, top - 1, cz);
      if (under) ground = Math.max(ground, top - 1 + topOf(under));
    }
    if (ground >= 0) return ground;
  }
  return null;
}

class Bot {
  constructor(client, sight, opts) {
    this.client = client; this.sight = sight; this.opts = opts;
    this.yaw = Math.random() * Math.PI * 2; this.turnIn = 0; this.pause = 0;
    this.placed = null; this.nextBuild = 1 + Math.random() * 3; this.nextChat = 2 + Math.random() * 8;
    this.count = { edits: 0, refused: 0, chats: 0 };
    this.stopped = {};                                  // what the server does not allow this bot: { build: reason, chat: reason }
  }

  /** Counting starts here. */
  begin() {
    const c = this.client;
    c.clear();
    c.bytesIn = c.bytesOut = 0;
    this.from = { x: c.you.x, z: c.you.z, warp: c.warp };
  }
  get moved() { return Math.hypot(this.client.you.x - this.from.x, this.client.you.z - this.from.z); }
  get corrections() { return this.client.warp - this.from.warp; }

  step(dt) {
    const c = this.client;
    if (!c.open) return;
    this.walk(dt);
    if (this.opts.build && !this.stopped.build && (this.nextBuild -= dt) < 0) { this.nextBuild = 1.5 + Math.random() * 2; this.build(); }
    if (this.opts.chat && !this.stopped.chat && (this.nextChat -= dt) < 0) { this.nextChat = 6 + Math.random() * 10; this.talk(); }
  }

  walk(dt) {
    const c = this.client, { x, y, z } = c.you, cell = this.sight;
    if (this.pause > 0) { this.pause -= dt; c.move(x, y, z, { yaw: this.yaw }); return; }
    if ((this.turnIn -= dt) < 0) { this.turnIn = 1 + Math.random() * 4; this.yaw += (Math.random() - 0.5) * 2; if (Math.random() < 0.15) this.pause = 1 + Math.random() * 3; }
    const vx = -Math.sin(this.yaw) * SPEED, vz = -Math.cos(this.yaw) * SPEED, nx = x + vx * dt, nz = z + vz * dt;
    const floor = floorAt(cell, nx, y, nz);
    if (floor === null) { this.yaw += Math.PI * (0.5 + Math.random()); c.move(x, y, z, { yaw: this.yaw }); return; }
    const ny = Math.max(floor, y - FALL), falling = ny > floor;
    c.move(nx, ny, nz, { yaw: this.yaw, vx, vz, vy: falling ? -FALL / dt : 0, mode: falling ? 'air' : 'walk', flags: falling ? FLAGS.MOVING : FLAGS.GROUND | FLAGS.MOVING });
  }

  /** Puts one block in front of its nose, and takes it away again the next time. */
  async build() {
    const { x, y, z } = this.client.you, at = this.placed ?? [Math.floor(x - Math.sin(this.yaw) * 2.5), Math.floor(y + 0.01) + Math.floor(Math.random() * 3), Math.floor(z - Math.cos(this.yaw) * 2.5)];
    if (!this.placed && this.sight(...at)) return;
    const r = await this.client.edit([...at, this.placed ? 0 : makeCell(1)]);
    if (r.ok) { this.count.edits++; this.placed = this.placed ? null : at; } else if (this.client.open) { this.count.refused++; this.placed = null; if (this.count.refused >= 3 && !this.count.edits) this.stopped.build = r.reason; }
  }

  async talk() {
    try { await this.client.request(this.opts.chat, { channel: 'here', text: LINES[Math.floor(Math.random() * LINES.length)] }); this.count.chats++; } catch (err) { if (this.client.open && !this.count.chats) this.stopped.chat = err.message; }
  }
}

/** Signs in n bots, a few at a time so that the start itself is not the test. */
async function arrive({ url, n, world, onNote }) {
  const clients = [];
  try {
    for (let i = 0; i < n; i += 5) {
      const group = await Promise.allSettled(Array.from({ length: Math.min(5, n - i) }, (_, k) => Client.connect({ url, name: `Bot ${i + k + 1}`, keepChunks: i + k === 0 })));
      clients.push(...group.filter(g => g.status === 'fulfilled').map(g => g.value));
      const lost = group.find(g => g.status === 'rejected');
      if (lost) throw lost.reason;
      await Promise.all(clients.slice(i).map(c => c.enter(world, { timeout: 60000 })));
    }
  } catch (err) { await leave(clients); throw err; }
  const rooms = new Set(clients.map(c => c.room.room));
  if (rooms.size > 1) onNote?.(`the bots were spread over ${rooms.size} rooms`);
  return clients;
}
const leave = clients => Promise.allSettled(clients.map(c => c.close()));

export const metricsOf = async url => { const r = await call(`${url}/metrics`); return r.status === 200 ? r.json : null; };

/**
 * Runs a crowd and returns what it cost. opts: url, n, world, seconds, build (true), chat (message type or null), onNote(text), stop (a promise that ends it early).
 */
export async function runBots({ url, n = 40, world = 'overglass', seconds = 60, build = true, chat = null, onNote, stop = null }) {
  const clients = await arrive({ url, n, world, onNote });
  const guide = clients[0], sight = (x, y, z) => guide.cell(x, y, z);
  const bots = clients.map(c => new Bot(c, sight, { build, chat }));
  const rtt = [];
  let timer = null, pings = null;
  try {
    let last = performance.now();
    timer = setInterval(() => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const b of bots) b.step(dt);
    }, 1000 / TICK_HZ);
    await sleep(Math.min(2000, seconds * 200));                              // walk apart first, then measure
    let turn = 0;
    pings = setInterval(() => {
      const c = clients[turn++ % clients.length], sent = performance.now();
      if (c.open) c.request('clock', { c: sent }).then(() => rtt.push(performance.now() - sent), () => {});
    }, Math.max(20, 1000 / n));
    for (const b of bots) b.begin();
    const began = performance.now();
    await Promise.race([sleep(seconds * 1000), stop].filter(Boolean));
    const real = (performance.now() - began) / 1000, server = await metricsOf(url);
    const sum = f => bots.reduce((a, b) => a + f(b), 0), first = key => bots.map(b => b.stopped[key]).find(Boolean) ?? null;
    return {
      bots: n, world: guide.room.world.slug, seconds: Math.round(real * 10) / 10,
      connected: clients.filter(c => c.open).length,
      kicked: clients.map(c => c.kicked).find(Boolean) ?? null,
      inPerClient: Math.round(sum(b => b.client.bytesIn) / n / real), outPerClient: Math.round(sum(b => b.client.bytesOut) / n / real),
      inWorst: Math.round(Math.max(...clients.map(c => c.bytesIn)) / real),
      rtt: percentiles(rtt),
      moved: Math.round(sum(b => b.moved) / n * 10) / 10,
      corrections: sum(b => b.corrections),
      edits: sum(b => b.count.edits), editsRefused: sum(b => b.count.refused), chats: sum(b => b.count.chats),
      buildStopped: first('build'), chatStopped: first('chat'),
      timings: server?.timings ?? {}, memoryMb: server ? Math.round(server.memory.rss / 1048576) : null,
    };
  } finally {
    clearInterval(timer);
    clearInterval(pings);
    await leave(clients);
  }
}
