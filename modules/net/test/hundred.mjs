// What a full room costs: a private server, one world for a hundred people, and bots in a process of their own that all walk and build in it.
//
//   node --disable-warning=ExperimentalWarning modules/net/test/hundred.mjs [people] [seconds]
//
// Prints what the bots measured, then the ticks and the traffic by kind as the server counted them. Run it alone and rarely: the computer is shared.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { server } from '../../../tools/testkit.mjs';

const [people = '100', seconds = '8'] = process.argv.slice(2), TOOL = fileURLToPath(new URL('../../../tools/bots.mjs', import.meta.url));
const s = await server({ only: null }), k = s.kernel;

const show = map => [...map].sort((a, b) => b[1][1] - a[1][1]).slice(0, 8).map(([kind, [frames, bytes]]) => `  ${kind.padEnd(16)} ${String(frames).padStart(8)} frames ${(bytes / 1024).toFixed(0).padStart(8)} kB`).join('\n');
const times = t => (t ? `p50 ${t.p50} ms, p95 ${t.p95} ms, max ${t.max} ms` : 'none');

try {
  const world = await k.worlds.create({ name: 'Full House', template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone', maxPlayers: 100 } });
  const args = ['--disable-warning=ExperimentalWarning', TOOL, '--n', people, '--seconds', seconds, '--world', world.id, '--url', s.url ?? `http://127.0.0.1:${k.config.port}`];
  await new Promise(done => spawn(process.execPath, args, { stdio: 'inherit' }).once('exit', done));
  const { timings } = k.metrics.snapshot(), { in: heard, out: told } = k.net._traffic;
  console.log(`\nserver.tick ${times(timings['server.tick'])}\n\ntold\n${show(told)}\n\nheard\n${show(heard)}`);
} finally { await s.stop(); }
process.exit(0);
