// Hands for things that nobody can play with a list of commands: a cart, a fight, a cabinet. The eyes look into the page many times a second, the
// keys and the mouse are real ones. Used by the journeys. Nobody here is a champion: they play like somebody who has understood the rules.
//
//   await drive(ann, { track: 'mile', until: () => truth });       help: stops for the racer who is stranded
//   await fight([ann, bob], { until: () => truth });
//   await playCabinet(bob, { ms: 4000 });
import { sleep } from './lib-args.mjs';

const PER_PIXEL = 0.0022, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Keys that stay down until they are not wanted any more. */
function keysOf(person) {
  const held = new Set(), kb = person.page.keyboard;
  return {
    async want(list) {
      for (const k of [...held]) if (!list.includes(k)) { held.delete(k); await kb.up(k); }
      for (const k of list) if (!held.has(k)) { held.add(k); await kb.down(k); }
    },
    free() { return this.want([]); },
  };
}

// The addresses in import() below belong to the page, not to Node, and tools/check.mjs knows them by the braces.

// ── a cart ──────────────────────────────────────────────────────────────
/** Runs in the page: which keys a driver would hold now. */
async function eyesOfDriver(app, { track, help }) {
  const { houseTracks, FEN } = await import(`/modules/${'race/shared/defs/tracks.js'}`), { axesOf } = await import(`/modules/${'race/shared/ribbon.js'}`);
  const { tracks, road } = houseTracks(), main = tracks.get(track).ribbon, spot = {}, ax = {}, aim = {};
  let helped = !help, stood = 0;
  window.__driver = () => {
    const me = app.store.get('me')?.id, c = app.ents.all('race:cart').find(e => e.owner === me);
    if (!c || !road.near(c.x, c.y + 0.2, c.z, spot)) return { keys: [] };
    const speed = Math.hypot(c.vx, c.vy, c.vz), { ribbon, s } = spot, keys = [];
    let u = 0, gas = true, brake = false, ask = false;
    if (!helped && ribbon === main && s > FEN.s - 90 && s < FEN.s + 6) {
      const left = FEN.s - 1 - s, want = Math.max(0, Math.sqrt(Math.max(0, left) * 28));
      u = 2.5; gas = speed < want - 1 && left > 1; brake = speed > want + 0.5 && speed > 0.6;
      if (left < 4 && speed < 1.2) { stood ||= performance.now(); if (performance.now() - stood > 1500) { ask = true; helped = true; } }
    }
    ribbon.point(s + 8 + speed * 0.42, u, 0, aim); axesOf(c.q, ax);
    const rx = ax.ty * ax.uz - ax.tz * ax.uy, ry = ax.tz * ax.ux - ax.tx * ax.uz, rz = ax.tx * ax.uy - ax.ty * ax.ux, dx = aim.x - c.x, dy = aim.y - c.y, dz = aim.z - c.z;
    const turn = Math.atan2(dx * rx + dy * ry + dz * rz, dx * ax.tx + dy * ax.ty + dz * ax.tz);
    if (turn < -0.05) keys.push('a');
    if (turn > 0.05) keys.push('d');
    if (gas) keys.push('w');
    if (brake) keys.push('s');
    return { keys, ask, s: Math.round(s), speed: Math.round(speed) };
  };
  return true;
}
/** Drives until until() answers something, and answers that. Throws after so many ms. */
export async function drive(person, { track, help = false, until, ms = 150000 }) {
  await person.see(eyesOfDriver, { track, help });
  const keys = keysOf(person), from = Date.now();
  let asked = 0, last = null;
  try {
    for (;;) {
      if (Date.now() - asked > 500) { asked = Date.now(); const v = await until(); if (v) return v; }
      if (Date.now() - from > ms) throw new Error(`${person.name} did not get there within ${ms / 1000} s, the last thing seen: ${JSON.stringify(last)}`);
      last = await person.see(() => window.__driver());
      await keys.want(last.keys);
      if (last.ask) await person.page.keyboard.press('e', { delay: 70 });
      await sleep(20);
    }
  } finally { await keys.free(); }
}

// ── a fight ─────────────────────────────────────────────────────────────
/** Runs in the page: where the nearest machine is, and whether a sign lies under the own feet. */
async function eyesOfFighter(app) {
  const { ENT, TELL } = await import(`/modules/${'arena/shared/ids.js'}`), { FOES } = await import(`/modules/${'arena/shared/foes.js'}`), { inside } = await import(`/modules/${'arena/shared/shapes.js'}`);
  if (window.__fighter) return true;
  const signs = [];
  app.net.on(TELL.sign, s => signs.push(s));
  window.__fighter = () => {
    const p = app.player, now = app.net.now(), friend = app.players.all().find(q => !q.me && q.mode === 'down' && Math.hypot(q.x - app.player.x, q.z - app.player.z) < 30);
    let best = null, far = Infinity;
    for (const e of app.ents.all(ENT.foe)) {
      if (e.state.hp <= 0 || e.state.act?.n === 'wait') continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < far) { far = d; best = { x: e.x, y: e.y, z: e.z, r: FOES[e.state.kind]?.r ?? 0.5, h: FOES[e.state.kind]?.h ?? 1.2, d }; }
    }
    while (signs[0]?.until < now) signs.shift();
    // Whoever lies there comes first, as long as nothing stands right in front of us.
    if (friend && far > 3.5) best = { x: friend.x, y: friend.y, z: friend.z, r: 0, h: 0.8, d: Math.hypot(friend.x - p.x, friend.z - p.z), friend: true };
    return { best, danger: signs.some(s => s.until > now && s.tone !== 'gift' && inside(s, p.x, p.y, p.z)), at: [p.x, p.y, p.z, p.yaw, p.pitch], open: app.ui.anyOpen(), lift: app.interact.current()?.label?.startsWith('Lift ') ?? false };
  };
  return true;
}
/** Everybody strikes until until() answers something. */
export async function fight(people, { until, ms = 240000 }) {
  let found = null, over = false;
  const from = Date.now();
  const one = async person => {
    await person.see(eyesOfFighter);
    const keys = keysOf(person), { page } = person, sens = await person.see(app => app.settings.get('camera.sensitivity') ?? 1);
    let safe = 0;
    try {
      while (!over) {
        const w = await person.see(() => window.__fighter());
        if (w.open) { await keys.free(); await sleep(2500); if (!over && (await person.see(app => app.ui.anyOpen()))) await page.keyboard.press('Enter'); await sleep(1200); continue; }      // CONTINUE? Of course
        if (!w.best) { await keys.free(); await sleep(120); continue; }
        if (w.lift && w.best.friend) { await keys.want(['e']); await sleep(2700); await keys.free(); continue; }
        const { best } = w, dx = best.x - w.at[0], dz = best.z - w.at[2];
        const a = wrap(Math.atan2(-dx, -dz) - w.at[3]), b = Math.max(-0.9, Math.min(0.9, Math.atan2(best.y + best.h * 0.55 - w.at[1] - 1.6, Math.max(0.5, best.d)))) - w.at[4];
        if (Math.abs(a) > 0.03 || Math.abs(b) > 0.05) await person.turn(-a / PER_PIXEL / sens, -b / PER_PIXEL / sens);
        if (w.danger && Date.now() - safe > 700) { safe = Date.now(); await keys.want(['s', 'a']); await sleep(300); await keys.free(); continue; }
        const reach = best.r + 1.7;
        await keys.want(best.d > reach ? ['w'] : []);
        if (!best.friend && best.d < reach + 0.5) { await page.mouse.down(); await sleep(60); await page.mouse.up(); await sleep(150); } else await sleep(30);
      }
    } finally { await keys.free(); }
  };
  const watch = (async () => {
    try {
      while (!(found = await until())) { if (Date.now() - from > ms) throw new Error(`the fight was not decided within ${ms / 1000} s`); await sleep(300); }
    } finally { over = true; }
  })();
  await Promise.all([watch, ...people.map(one)]);
  return found;
}

// ── a cabinet ───────────────────────────────────────────────────────────
const BITS = [[1, 'a'], [2, 'd'], [4, 'w'], [8, 's'], [16, ' '], [32, 'k']];
/** Presses once when the rules of a machine wait for that, and plays the run the way the machine shows it to those who pass by. Lets go after ms and leaves with Escape. */
export async function playCabinet(person, { ms }) {
  await person.see(async () => {
    const { probe } = await import(`/modules/${'arcade/client/cabinets.js'}`), { gameOf } = await import(`/modules/${'arcade/shared/games/index.js'}`);
    window.__cabinet = () => { const a = probe.api.playing(); return { phase: a?.phase ?? null, keys: a?.phase === 'play' ? gameOf(a.game).demo(a.state, a.side) | 0 : 0 }; };
  });
  await person.sees('the rules or the run', () => ['rule', 'count', 'play'].includes(window.__cabinet().phase), { within: 15000 });
  if (await person.see(() => window.__cabinet().phase) === 'rule') {
    await sleep(700);                      // long enough to be seen, as somebody would who has read them
    await person.page.keyboard.press('Space');
  }
  await person.sees('the run begins', () => window.__cabinet().phase === 'play', { within: 15000 });
  const keys = keysOf(person), from = Date.now();
  try {
    while (Date.now() - from < ms) {
      const w = await person.see(() => window.__cabinet());
      if (w.phase !== 'play') break;
      await keys.want(BITS.filter(([bit]) => w.keys & bit).map(([, k]) => k));
      await sleep(8);
    }
  } finally { await keys.free(); }
}
