// Leaves a crowd alone with a private server for a while and then looks whether anything stayed behind that should not:
// lost people, blocks nobody has, rooms that never close, timers that never end, memory that only grows, steps that got slow.
//
//   node --disable-warning=ExperimentalWarning modules/net/test/soak.mjs [minutes] [--walkers 12 --builders 8 --travellers 6 --droppers 4] [--only core,net]
//
// One minute without a number. Ends with exit code 0, or with 1 and one sentence for everything that went wrong.
// The server runs in this process, so that it can be looked into; the bots run in one of their own, so that their work and their memory do not count.
//
// soak({ seconds, walkers, builders, travellers, droppers, only, onNote, meddle }) -> { ok, failures: [sentence], report, numbers }
//   meddle(k) runs when everybody has arrived. Break something in it to see whether it is noticed.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import v8 from 'node:v8';
import vm from 'node:vm';
import { isMain, main, sleep } from '../../../tools/lib-args.mjs';
import { server } from '../../../tools/testkit.mjs';
import { describe, makeWorlds } from './bots.mjs';

const BOTS = fileURLToPath(new URL('./bots.mjs', import.meta.url));
const EMPTY_MS = 60000;                  // an empty room stays open for this long, see server/kernel/rooms.js
const CLOSING = 6000;                    // ms everything has to be tidied up in once nobody is here
const ARRIVING = 120000, LEAVING = 60000;
const STEP_MOST = 12;                    // ms of an ordinary step of the server: noise of the neighbours lifts the slow ones, not the usual one
const GROWS_MOST = 24;                   // MB more than after the warm-up, with the same people in the same worlds
const LEFT_MOST = 32;                    // MB more than before anybody came: what stays known on purpose, such as accounts, names and compiled code
const TIMERS_MOST = 2;
const SETTLING = 25000;                  // ms short timers have to run out: modules wait a little before they tell friends that somebody has left

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');
/** MB that are really in use, block data included. */
async function memory() {
  for (let i = 0; i < 2; i++) { gc(); await sleep(20); }          // buffers are given back after the first round
  const m = process.memoryUsage();
  return (m.heapUsed + m.external) / 1048576;
}
const timers = () => process.getActiveResourcesInfo().filter(kind => kind === 'Timeout').length;
const mb = v => `${v.toFixed(1)} MB`;

async function until(fn, ms) {
  for (const end = performance.now() + ms; performance.now() < end; await sleep(50)) if (fn()) return true;
  return fn();
}

/** True when the promise was settled in time. Leaves no timer behind. */
function within(promise, ms) {
  return new Promise(done => {
    const timer = setTimeout(done, ms, false), settled = () => { clearTimeout(timer); done(true); };
    promise.then(settled, settled);
  });
}

/** The next message of the bots with this name in it. Their end before that is an error, never an endless wait. */
function hear(child, name, ms) {
  return new Promise((done, fail) => {
    const end = () => { clearTimeout(timer); child.off('message', onMessage); child.off('exit', onExit); };
    const onMessage = m => { if (m[name] !== undefined) { end(); done(m[name]); } };
    const onExit = code => { end(); fail(new Error(`The bots stopped too early (exit ${code}).`)); };
    const timer = setTimeout(() => { end(); fail(new Error(`The bots said nothing about "${name}" for ${Math.round(ms / 1000)} s.`)); }, ms);
    child.on('message', onMessage);
    child.on('exit', onExit);
  });
}

export async function soak({ seconds = 60, walkers = 12, builders = 8, travellers = 6, droppers = 4, only = null, onNote = () => {}, meddle = null } = {}) {
  const failures = [], s = await server({ only }), k = s.kernel;
  let child = null;
  try {
    const worlds = await makeWorlds(k, 2), roomsBefore = new Set(k.rooms.all().map(r => r.key)), gone = [];
    k.bus.on('room:leave', ({ room, player, reason }) => { if (reason === 'lost' || reason === 'kicked') gone.push(`${player.name} (${room.world.name}, ${reason})`); });
    await sleep(300);
    const before = { memory: await memory(), timers: timers() };

    const args = Object.entries({ walkers, builders, travellers, droppers, seconds, url: s.url, worlds: worlds.join(',') }).flatMap(([key, v]) => [`--${key}`, String(v)]);
    child = fork(BOTS, args, { execArgv: ['--disable-warning=ExperimentalWarning'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'], windowsHide: true });
    const people = await hear(child, 'arrived', ARRIVING);
    onNote(`${people} bots play for ${seconds} s at ${s.url}`);

    meddle?.(k);

    const told = hear(child, 'report', seconds * 1000 + LEAVING);
    told.catch(() => {});                                    // it is awaited below, after the first look at the memory
    await within(told, Math.min(20000, seconds * 300));
    const warm = await memory();
    const report = await told;
    const during = { memory: await memory(), tick: k.metrics.snapshot().timings['server.tick'], late: k.metrics.snapshot().counters['server.lateTicks'] ?? 0, rooms: k.rooms.all().length };

    // ── while everybody is still here ───────────────────────────────────
    failures.push(...report.problems.map(p => `${p}.`));
    if (report.connected < report.bots) failures.push(`${report.bots - report.connected} of ${report.bots} bots have no line at the end.`);
    for (const p of report.people) {
      const there = k.rooms.playerOf(p.id);
      if (!there) failures.push(`${p.name} is lost: the server does not have them in any room.`);
      else if (there.room.key !== p.room) failures.push(`${p.name} believes to be in ${p.room}, the server says ${there.room.key}.`);
      else if (there._lostAt) failures.push(`${p.name} is here, but the server still waits for them.`);
    }
    if (gone.length) failures.push(`People were given up on the way: ${gone.join(', ')}.`);
    const missing = report.blocks.filter(({ world, at }) => !k.rooms.byWorld(world).some(r => r.voxels.get(...at)));
    if (missing.length) failures.push(`${missing.length} of ${report.blocks.length} blocks that were built are not there.`);
    if (droppers && !report.drops) failures.push('Nobody lost a line, so nothing was tested about that.');
    if (travellers && !report.trips) failures.push('Nobody travelled, so nothing was tested about that.');
    if (during.tick.p50 > STEP_MOST) failures.push(`An ordinary step of the server takes ${during.tick.p50} ms, more than ${STEP_MOST}.`);
    if (during.memory - warm > GROWS_MOST) failures.push(`Memory grew by ${mb(during.memory - warm)} while the same people did the same things.`);

    // ── when everybody has left ─────────────────────────────────────────
    const left = new Promise(done => child.once('exit', done));
    child.send('leave');
    if (!await within(left, LEAVING)) failures.push('The bots did not leave.');
    if (!await until(() => !k.users.online().length, CLOSING)) failures.push(`${k.users.online().length} people are still online after everybody left.`);
    const open = () => k.rooms.all().filter(r => !roomsBefore.has(r.key) && !r.keep);
    for (const room of open()) if (!room.players.size) room.emptySince -= EMPTY_MS;       // instead of waiting for a minute; the rest is the ordinary way
    if (!await until(() => !open().length, CLOSING)) failures.push(`These rooms stay open with nobody in them: ${open().map(r => `${r.world.name} (${r.players.size} people)`).join(', ')}.`);
    const settled = performance.now();
    await until(() => timers() - before.timers <= TIMERS_MOST, SETTLING);
    onNote(`everything had settled ${((performance.now() - settled) / 1000).toFixed(1)} s after the last room closed`);
    const after = { memory: await memory(), timers: timers() };
    if (after.timers - before.timers > TIMERS_MOST) failures.push(`${after.timers - before.timers} timers are still running ${SETTLING / 1000} s after everybody left.`);
    if (after.memory - before.memory > LEFT_MOST) failures.push(`${mb(after.memory - before.memory)} of memory are not given back.`);
    const broken = k.modules.list().filter(m => m.errors || !m.on);
    if (broken.length) failures.push(`Modules with errors: ${broken.map(m => `${m.id} (${m.errors})`).join(', ')}.`);

    return { ok: !failures.length, failures, report, numbers: { before, warm, during, after, gone: gone.length, rooms: { most: during.rooms, left: open().length } } };
  } finally {
    if (child && child.exitCode === null) child.kill('SIGKILL');
    await s.stop();
  }
}

export function summary({ failures, report, numbers: n }) {
  return [
    describe({ ...report, problems: [] }),
    `server step p50 ${n.during.tick.p50} ms, p95 ${n.during.tick.p95} ms, ${n.during.late} times late`,
    `memory ${mb(n.before.memory)} before, ${mb(n.warm)} after the warm-up, ${mb(n.during.memory)} at the end, ${mb(n.after.memory)} when all had left`,
    `rooms ${n.rooms.most} at the end, ${n.rooms.left} left over, timers ${n.before.timers} before, ${n.after.timers} after`,
    '', ...(failures.length ? failures.map(f => `FAILED  ${f}`) : ['Nobody was lost, and nothing stayed behind.']),
  ].join('\n');
}

const SPEC = {
  walkers: ['number', 12, 'how many only walk'], builders: ['number', 8, 'how many set blocks'],
  travellers: ['number', 6, 'how many go from world to world'], droppers: ['number', 4, 'how many lose their line and come back'],
  only: ['list', null, 'load only these modules'],
};
if (isMain(import.meta.url)) {
  await main('node --disable-warning=ExperimentalWarning modules/net/test/soak.mjs [minutes]', SPEC, async ({ _: [minutes = '1'], ...opts }) => {
    const seconds = Number(minutes) * 60;
    if (!(seconds >= 5 && seconds <= 86400)) throw new Error(`"${minutes}" is not a number of minutes.`);
    const result = await soak({ ...opts, seconds, onNote: text => console.log(text) });
    console.log(`\n${summary(result)}`);
    return result.ok ? 0 : 1;
  });
}
