// A private server for one person's work: own port, own temporary data, gone when this process ends.
import { main } from './lib-args.mjs';
import { assertAllowed } from './lib-port.mjs';
import { startServer } from './lib-server.mjs';

const SPEC = {
  port: ['number', 0, 'port from 9100 to 9199 (default: any free one)'],
  host: ['text', '127.0.0.1', 'address to listen on'],
  only: ['list', null, 'load only these modules, for example core,race'],
  data: ['text', null, 'keep the data in this folder (default: a fresh one in .tmp/data, removed at the end)'],
  dev: ['flag', false, 'start the server in developer mode'],
  quiet: ['flag', false, 'print only READY and errors'],
};

await main('node tools/serve.mjs --port 9101 --only core,race', SPEC, async opts => {
  assertAllowed(opts.port);
  const server = await startServer({
    ...opts,
    onLine: (line, isError) => {
      if (isError) console.error(line);
      else console.log(line);
    },
  });
  let asked = false;
  const leave = () => { asked = true; server.stop(); };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, leave);
  process.on('uncaughtException', err => { console.error(err); leave(); });
  const { code } = await server.exited;
  if (asked) return 0;
  console.error(`The server stopped by itself (exit ${code}).`);
  return 1;
}, { words: false });
