// Fills a world with bots that walk, build and chat, and says what that costs the server and every player.
import { main } from './lib-args.mjs';
import { runBots } from './lib-bots.mjs';
import { startServer } from './lib-server.mjs';

const SPEC = {
  n: ['number', 40, 'how many bots'],
  world: ['text', 'overglass', 'slug of the world they meet in'],
  seconds: ['number', 60, 'how long to measure'],
  only: ['list', null, 'load only these modules in the private server'],
  url: ['text', null, 'join this running server instead of a private one, to watch the crowd in your own browser'],
  noBuild: ['flag', false, 'the bots leave the blocks alone'],
  chat: ['text', 'social.say', 'message type of the chat, gets { channel: "here", text }'],
  noChat: ['flag', false, 'the bots stay quiet'],
};

export function describe(r) {
  const kb = v => `${(v / 1000).toFixed(1)} kB/s`, ms = p => `p50 ${p.p50} ms, p95 ${p.p95} ms, max ${p.max} ms`;
  const ticks = Object.entries(r.timings).filter(([name]) => /tick/.test(name));
  return [
    `${r.connected} of ${r.bots} bots in ${r.world} for ${r.seconds} s, walked ${r.moved} m from their start on average`,
    ...(ticks.length ? ticks.map(([name, t]) => `${name.padEnd(12)}${ms(t)}`) : ['tick        the server does not publish a tick time']),
    `to a client ${kb(r.inPerClient)} on average, ${kb(r.inWorst)} for the busiest`,
    `from client ${kb(r.outPerClient)}`,
    `round trip  ${ms(r.rtt)}`,
    `memory      ${r.memoryMb ?? '?'} MB`,
    `builds      ${r.edits} done, ${r.editsRefused} refused${r.buildStopped ? ` ("${r.buildStopped}")` : ''}`,
    `chat        ${r.chats} lines${r.chatStopped ? `, refused ("${r.chatStopped}")` : ''}`,
    `corrections ${r.corrections} times the server moved a bot back`,
    ...(r.kicked ? [`kicked      ${r.kicked}`] : []),
  ].join('\n');
}

await main('node tools/bots.mjs --n 40 --world overglass --seconds 60', SPEC, async opts => {
  if (opts.n < 1 || !Number.isInteger(opts.n)) throw new Error('--n needs a whole number from 1');
  const own = opts.url ? null : await startServer({ only: opts.only, onLine: (line, isError) => { if (isError) console.error(line); } });
  const stop = new Promise(done => { process.once('SIGINT', done); });
  own?.exited.then(() => { if (!own.leaving) console.error('The server stopped while the bots were playing.'); });
  try {
    const url = own?.url ?? opts.url.replace(/\/$/, '');
    console.log(`${opts.n} bots enter ${opts.world} at ${url} ...`);
    const result = await runBots({ url, n: opts.n, world: opts.world, seconds: opts.seconds, build: !opts.noBuild, chat: opts.noChat ? null : opts.chat, onNote: text => console.log(text), stop });
    console.log(`\n${describe(result)}`);
    return result.connected === result.bots ? 0 : 1;
  } finally {
    if (own) { own.leaving = true; await own.stop(); }
  }
}, { words: false });
