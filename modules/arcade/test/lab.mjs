// The bench for games: plays them without a browser and paints pictures of them. Frozen: ask the lead.
//
//   node modules/arcade/test/lab.mjs play <game> [--runs 20] [--players 2]     the machine plays by itself: scores, length, time per step, and whether the rules are kept
//   node modules/arcade/test/lab.mjs draw <game> --at 2,8,20,45 [--seed 7] [--players 2] [--out .tmp/x.jpg]     one sheet: large as on the glass, small as from the pavement
//   node modules/arcade/test/lab.mjs draw all --at 12 --out .tmp/x.jpg
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { GAMES, gameOf } from '../shared/games/index.js';
import { HZ } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';

const FORBIDDEN = /Math\.(random|sin|cos|tan|asin|acos|atan2?|pow|exp|log\w*|hypot|cbrt)\b|\*\*|\bDate\b|performance\.|structuredClone/;

/** What in the source of a game would not come out the same everywhere. */
export function rulesOf(id) {
  const file = fileURLToPath(new URL(`../shared/games/${id}.js`, import.meta.url));
  return fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' ')).split('\n').map((l, i) => [l.replace(/\/\/.*$/, ''), i + 1]).filter(([l]) => FORBIDDEN.test(l)).map(([l, n]) => `${id}.js:${n} ${l.trim()}`);
}

/** Lets the machine play a whole run. Returns the tape; tape.keys is what was pressed. */
export function demoRun(game, seed, players = 1) {
  const tape = new Tape(game, seed, { players });
  const held = [0, 0];
  while (!tape.over) {
    for (let side = 0; side < players; side++) { const keys = game.demo(tape.state, side) | 0; if (keys !== held[side]) { held[side] = keys; tape.push(side, tape.frame, keys); } }
    tape.step();
  }
  return tape;
}

function play(id, runs, players) {
  const game = gameOf(id), scores = [], long = [];
  let steps = 0, ms = 0;
  for (const text of rulesOf(id)) console.log(`  not allowed: ${text}`);
  for (let seed = 1; seed <= runs; seed++) {
    const t0 = performance.now(), a = demoRun(game, seed * 7919, players);
    ms += performance.now() - t0; steps += a.frame;
    scores.push(a.state.score); long.push(a.frame / HZ);
    const b = new Tape(game, seed * 7919, { players });
    for (const [side, frame, keys] of a.keys) b.push(side, frame, keys);
    b.advance(1e9);
    if (JSON.stringify(a.state) !== JSON.stringify(b.state)) console.log(`  seed ${seed}: the same keys gave another run`);
    if (JSON.stringify(a.fork().state) !== JSON.stringify(a.state)) console.log(`  seed ${seed}: the state cannot be copied, it is not plain data`);
  }
  const sorted = list => list.sort((x, y) => x - y), at = (list, p) => list[Math.floor((list.length - 1) * p)];
  sorted(scores); sorted(long);
  console.log(`${game.title}: score ${at(scores, 0)} / ${at(scores, 0.5)} / ${at(scores, 1)} (lowest, middle, highest), Ida ${game.ida}; length ${at(long, 0).toFixed(0)} / ${at(long, 0.5).toFixed(0)} / ${at(long, 1).toFixed(0)} s; ${(ms * 1000 / steps).toFixed(1)} microseconds a step with the demo`);
}

async function draw(id, { at, seed, players, out }) {
  const { play: browser } = await import('../../../tools/play.mjs');
  const ids = id === 'all' ? GAMES.map(g => g.id) : [id], jobs = ids.flatMap(game => at.map(second => ({ game, second })));
  await browser({ only: ['arcade'], world: 'tuppenny', hud: false }, async ({ app }) => {
    const url = await app(async (_, { jobs, seed, players }) => {
      const load = p => import(`/modules/arcade/${p}`), { gameOf } = await load('shared/games/index.js'), { Tape } = await load('shared/tape.js'), { show } = await load('client/games.js');
      const across = Math.min(3, jobs.length), sheet = document.createElement('canvas'), g = sheet.getContext('2d'), names = [{ name: 'Ann', initials: 'ANN', color: '#38d6c4' }, { name: 'Bob', initials: 'BOB', color: '#ff7a3d' }].slice(0, players);
      sheet.width = across * 810; sheet.height = Math.ceil(jobs.length / across) * 505;
      g.fillStyle = '#444'; g.fillRect(0, 0, sheet.width, sheet.height);
      jobs.forEach(({ game: id, second }, i) => {
        const game = gameOf(id), tape = new Tape(game, seed, { players }), held = [0, 0], big = document.createElement('canvas'), small = document.createElement('canvas'), fb = {}, fs = {};
        big.width = 640; big.height = 480; small.width = 160; small.height = 120;
        const paint = () => { const v = { t: tape.frame / 60, players: names, calm: false, flashes: true }; show(big.getContext('2d'), id, tape.state, { ...v, big: true, side: 0, fx: fb }); show(small.getContext('2d'), id, tape.state, { ...v, big: false, side: -1, fx: fs }); };
        while (!tape.over && tape.frame < second * 60) {
          for (let side = 0; side < players; side++) { const keys = game.demo(tape.state, side) | 0; if (keys !== held[side]) { held[side] = keys; tape.push(side, tape.frame, keys); } }
          tape.step();
          if (tape.frame > second * 60 - 40 || tape.over) paint();       // the last steps are painted too, so that sparks and trails are there
        }
        paint();
        const x = (i % across) * 810, y = Math.floor(i / across) * 505;
        g.drawImage(big, x, y); g.drawImage(small, x + 645, y);
        g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(`${id}, ${(tape.frame / 60).toFixed(1)} s${tape.over ? ', over' : ''}, ${tape.state.score}`, x + 8, y + 498);
      });
      return sheet.toDataURL('image/jpeg', 0.88);
    }, { jobs, seed, players });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
    console.log(out);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, id, ...rest] = process.argv.slice(2), opt = (name, fallback) => { const i = rest.indexOf(`--${name}`); return i < 0 ? fallback : rest[i + 1]; };
  const players = Number(opt('players', 1));
  if (what === 'play' && (id === 'all' || gameOf(id))) for (const g of id === 'all' ? GAMES.map(x => x.id) : [id]) play(g, Number(opt('runs', 20)), players);
  else if (what === 'draw' && (id === 'all' || gameOf(id))) await draw(id, { at: opt('at', '3,15,40').split(',').map(Number), seed: Number(opt('seed', 7)), players, out: opt('out', `.tmp/arcade-${id}.jpg`) });
  else console.log(`node modules/arcade/test/lab.mjs play|draw <game or all>. Games: ${GAMES.map(g => g.id).join(', ')}`);
}
