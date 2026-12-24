// A crowd that behaves like people on ordinary lines: some walk, some build, some travel, and some lose their line and come back.
//
//   node --disable-warning=ExperimentalWarning modules/net/test/bots.mjs --walkers 12 --builders 8 --travellers 6 --droppers 4 --seconds 30
//
// Starts a private server of its own, prints its address, so that you can join and look, and says at the end how it went. Every one of them is named as a bot.
// With --url it joins a private server that runs already; soak.mjs does that. It never joins the server people play on.
//
// crowd({ url, worlds, walkers, builders, travellers, droppers }) -> { bots, play(seconds), report(), leave() }
//   worlds: ids or slugs. Everybody meets in the first one, travellers go around all of them.
import { FLAGS, TICK_HZ } from '../../../shared/constants.js';
import { makeCell } from '../../../shared/cells.js';
import { isMain, main, sleep } from '../../../tools/lib-args.mjs';
import { floorAt, percentiles } from '../../../tools/lib-bots.mjs';
import { Client } from '../../../tools/lib-client.mjs';
import { assertAllowed } from '../../../tools/lib-port.mjs';
import { server } from '../../../tools/testkit.mjs';

const SPEED = 4.6, FALL = 0.5;           // m/s, metres per step downwards
const BLOCKS = 10;                       // a builder keeps this many blocks and takes the oldest away first
const TRIP = [3, 6];                     // s a traveller stays in a world
const HERE = [3, 7], AWAY = [0.5, 4];    // s a dropper stays, and stays away
const SAME_PLACE = 4;                    // m: a body that was kept stands where it stood, give or take the last step that was never heard
const PROBLEMS = 20;                     // sentences are enough to understand what went wrong

const between = ([a, b]) => a + Math.random() * (b - a);
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Bots only ever visit private servers of this computer. */
export function assertPrivate(url) {
  const { hostname, port } = new URL(url), n = Number(port);
  if (!['127.0.0.1', 'localhost'].includes(hostname) || !(n >= 9100 && n <= 9999)) throw new Error(`${url} is not a private test server. Bots only join servers of this computer on the ports 9100 to 9999.`);
  assertAllowed(n);
}

class Bot {
  constructor(client, role, team) {
    this.client = client; this.role = role; this.team = team;
    this.yaw = Math.random() * Math.PI * 2; this.turnIn = 0; this.pause = 0;
    this.busy = false;                   // on the way, or without a line
    this.next = between(role === 'dropper' ? HERE : role === 'traveller' ? TRIP : [0.5, 2]);
    this.stop = 0;                       // which of the worlds a traveller is in
    this.blocks = []; this.edits = 0; this.refused = new Map(); this.trips = 0; this.drops = 0; this.returns = [];
  }
  get name() { return this.client.name; }
  problem(text) { if (this.team.problems.length < PROBLEMS) this.team.problems.push(`${this.name} ${text}`); }

  step(dt) {
    if (this.busy) return;
    if (!this.client.open) { this.busy = true; this.problem(`lost the line without wanting to${this.client.kicked ? `: ${this.client.kicked}` : ''}`); return; }
    this.walk(dt);
    if ((this.next -= dt) > 0 || this.team.closing) return;
    const act = { builder: () => this.build(), traveller: () => this.travel(), dropper: () => this.drop() }[this.role];
    if (!act) { this.next = Infinity; return; }
    this.team.work.add(act().catch(err => this.problem(`could not go on: ${err.message}`)).finally(() => { this.busy = false; }));
  }

  walk(dt) {
    const c = this.client, { x, y, z } = c.you, cell = this.team.sight.get(c.room.world.id);
    if (this.pause > 0) { this.pause -= dt; c.move(x, y, z, { yaw: this.yaw }); return; }
    if ((this.turnIn -= dt) < 0) { this.turnIn = between([1, 5]); this.yaw += (Math.random() - 0.5) * 2; if (Math.random() < 0.15) this.pause = between([1, 3]); }
    const vx = -Math.sin(this.yaw) * SPEED, vz = -Math.cos(this.yaw) * SPEED, nx = x + vx * dt, nz = z + vz * dt, floor = floorAt(cell, nx, y, nz);
    if (floor === null) { this.yaw += Math.PI * between([0.5, 1.5]); c.move(x, y, z, { yaw: this.yaw }); return; }
    const ny = Math.max(floor, y - FALL), falling = ny > floor;
    c.move(nx, ny, nz, { yaw: this.yaw, vx, vz, vy: falling ? -FALL / dt : 0, mode: falling ? 'air' : 'walk', flags: falling ? FLAGS.MOVING : FLAGS.GROUND | FLAGS.MOVING });
  }

  /** One block in front of the nose. When there are enough of them, the oldest goes. */
  async build() {
    this.next = between([0.4, 1.2]);
    const { you, room } = this.client, full = this.blocks.length >= BLOCKS, cell = this.team.sight.get(room.world.id);
    const at = full ? this.blocks[0] : [Math.floor(you.x - Math.sin(this.yaw) * 2.5), Math.floor(you.y + 0.01) + Math.floor(Math.random() * 3), Math.floor(you.z - Math.cos(this.yaw) * 2.5)];
    const spot = `${room.world.id} ${at}`;
    if (!full && (cell(...at) || this.team.taken.has(spot))) return;       // two hands on one spot would argue about whose block it is
    this.team.taken.add(spot);
    const r = await this.client.edit([...at, full ? 0 : makeCell(1)]);
    if (r.ok === full) this.team.taken.delete(spot);
    if (r.ok) { this.edits++; if (full) this.blocks.shift(); else this.blocks.push(at); return; }
    if (/^no answer/.test(r.reason)) this.problem(`built a block and never heard what became of it`);
    this.refused.set(r.reason, (this.refused.get(r.reason) ?? 0) + 1);
  }

  async travel() {
    this.busy = true;
    const { worlds } = this.team, to = worlds[this.stop = (this.stop + 1) % worlds.length];
    const { world } = await this.client.enter(to, { timeout: 15000 });
    if (world.id !== to && world.slug !== to) this.problem(`wanted to go to "${to}" and came out in ${world.name}`);
    this.trips++;
    this.next = between(TRIP);
  }

  /** Pulls the cable, waits, and must stand in the same room on the same spot afterwards. */
  async drop() {
    this.busy = true;
    const c = this.client, before = { room: c.room.room, x: c.you.x, y: c.you.y, z: c.you.z };
    await c.drop();
    this.drops++;
    await sleep(between(AWAY) * 1000);
    const t0 = performance.now();
    await c.reconnect();
    await c.next('world.enter', null, 10000);
    this.returns.push(performance.now() - t0);
    if (c.room.room !== before.room) this.problem(`came back into ${c.room.room} instead of ${before.room}`);
    else if (near(c.you, before) > SAME_PLACE) this.problem(`came back ${near(c.you, before).toFixed(1)} m away from where the line broke`);
    this.next = between(HERE);
  }
}

export async function crowd({ url, worlds, walkers = 0, builders = 0, travellers = 0, droppers = 0 }) {
  assertPrivate(url);
  const roles = Object.entries({ walker: walkers, builder: builders, traveller: travellers, dropper: droppers }).flatMap(([role, n]) => Array.from({ length: n }, (_, i) => [role, `Bot ${role} ${i + 1}`]));
  if (!roles.length) throw new Error('A crowd needs at least one bot.');
  const team = { worlds, sight: new Map(), taken: new Set(), problems: [], work: { list: new Set(), add(job) { this.list.add(job); job.finally(() => this.list.delete(job)); } }, closing: false };
  const scouts = [], bots = [];
  let timer = null, pings = null, seconds = 0;
  const rtt = [];

  const leave = async () => {
    team.closing = true;
    clearInterval(timer); clearInterval(pings);
    await Promise.allSettled([...team.work.list]);
    await Promise.allSettled([...scouts, ...bots.map(b => b.client)].map(c => c.close()));
  };
  try {
    // One stands still in every world and keeps the ground in memory, so the others need not.
    for (const [i, world] of worlds.entries()) {
      const c = await Client.connect({ url, name: `Bot scout ${i + 1}` });
      scouts.push(c);
      const { world: w } = await c.enter(world, { timeout: 60000 });
      team.sight.set(w.id, (x, y, z) => c.cell(x, y, z));
    }
    for (let i = 0; i < roles.length; i += 5) {              // a few at a time: the start itself is not the test
      const group = await Promise.allSettled(roles.slice(i, i + 5).map(([, name]) => Client.connect({ url, name, keepChunks: false })));
      group.forEach((g, k) => { if (g.status === 'fulfilled') bots.push(new Bot(g.value, roles[i + k][0], team)); });
      const failed = group.find(g => g.status === 'rejected');
      if (failed) throw failed.reason;
      await Promise.all(bots.slice(i).map(b => b.client.enter(worlds[0], { timeout: 60000 })));
    }
  } catch (err) { await leave(); throw err; }

  /** Lets them live for a while. Afterwards nobody is on the way any more, everybody stands somewhere. */
  async function play(s) {
    team.closing = false;
    let last = performance.now(), turn = 0;
    timer = setInterval(() => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const b of bots) { try { b.step(dt); } catch (err) { b.problem(`stumbled: ${err.message}`); } }
    }, 1000 / TICK_HZ);
    pings = setInterval(() => {
      const c = bots[turn++ % bots.length].client, sent = performance.now();
      if (c.open) c.request('clock', { c: sent }).then(() => rtt.push(performance.now() - sent), () => {});
    }, 50);
    await sleep(s * 1000);
    team.closing = true;
    await Promise.allSettled([...team.work.list]);
    clearInterval(timer); clearInterval(pings);
    seconds += s;
  }

  function report() {
    const sum = f => bots.reduce((a, b) => a + f(b), 0), refused = {}, returns = bots.flatMap(b => b.returns);
    for (const b of bots) for (const [why, n] of b.refused) refused[why] = (refused[why] ?? 0) + n;
    return {
      bots: bots.length, connected: bots.filter(b => b.client.open).length, seconds,
      trips: sum(b => b.trips), drops: sum(b => b.drops), returns: returns.length, slowestReturn: Math.round(Math.max(0, ...returns)),
      edits: sum(b => b.edits), refused, rtt: percentiles(rtt),
      inPerClient: Math.round(sum(b => b.client.bytesIn) / bots.length / Math.max(1, seconds)), outPerClient: Math.round(sum(b => b.client.bytesOut) / bots.length / Math.max(1, seconds)),
      people: bots.map(b => ({ id: b.client.me.id, name: b.name, room: b.client.room.room })),
      blocks: bots.flatMap(b => b.blocks.map(at => ({ world: b.client.room.world.id, at }))),
      problems: team.problems.slice(),
    };
  }
  return { bots, play, report, leave };
}

export function describe(r) {
  const kb = v => `${(v / 1000).toFixed(1)} kB/s`, no = Object.entries(r.refused);
  return [
    `${r.connected} of ${r.bots} bots are still there after ${r.seconds} s`,
    `${r.trips} journeys, ${r.drops} broken lines, ${r.returns} came back, the slowest in ${r.slowestReturn} ms`,
    `${r.edits} blocks set or taken away${no.length ? `, refused: ${no.map(([why, n]) => `${n}x "${why}"`).join(', ')}` : ''}`,
    `to one bot ${kb(r.inPerClient)}, from one bot ${kb(r.outPerClient)}, round trip p50 ${r.rtt.p50} ms, p95 ${r.rtt.p95} ms`,
    ...r.problems.map(p => `! ${p}`),
  ].join('\n');
}

/** Worlds where every bot may build. k is the kernel of a private server. */
export async function makeWorlds(k, n, most = 100) {
  const ids = [];
  for (let i = 0; i < n; i++) ids.push((await k.worlds.create({ name: `Bot yard ${i + 1}`, template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone', maxPlayers: most } })).id);
  return ids;
}

const SPEC = {
  walkers: ['number', 12, 'how many only walk'],
  builders: ['number', 8, 'how many set blocks'],
  travellers: ['number', 6, 'how many go from world to world'],
  droppers: ['number', 4, 'how many lose their line and come back'],
  seconds: ['number', 30, 'how long they stay'],
  only: ['list', null, 'load only these modules in the private server'],
  url: ['text', null, 'join this private server instead of starting one; needs --worlds'],
  worlds: ['list', null, 'ids or addresses of the worlds, the first one is where they meet'],
};

if (isMain(import.meta.url)) {
  await main('node --disable-warning=ExperimentalWarning modules/net/test/bots.mjs --walkers 12 --builders 8 --travellers 6 --droppers 4 --seconds 30', SPEC, async opts => {
    if (opts.url && !opts.worlds) throw new Error('--url needs --worlds: which worlds do they go to?');
    if (process.send) process.once('disconnect', () => process.exit(1));               // whoever started us is gone, so nobody needs a crowd
    const own = opts.url ? null : await server({ only: opts.only });
    let group = null;
    try {
      const worlds = opts.worlds ?? await makeWorlds(own.kernel, 2);
      if (own) console.log(`Look for yourself: ${own.url}/?auto=Me&world=${worlds[0]}`);
      group = await crowd({ url: own?.url ?? opts.url, worlds, ...opts });
      process.send?.({ arrived: group.bots.length });
      await group.play(opts.seconds);
      const result = group.report();
      if (process.send) await new Promise(done => { process.once('message', done); process.send({ report: result }); });      // they stay until the other side has counted them
      else console.log(describe(result));
      return result.problems.length || result.connected < result.bots ? 1 : 0;
    } finally { await group?.leave(); await own?.stop(); if (process.connected) process.disconnect(); }
  });
}
