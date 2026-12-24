// Test kit: the real server inside the test process, and players that need no browser.
//
//   const s = await server({ only: ['core', 'race'] });
//   const ann = await s.client({ name: 'Ann' });
//   await ann.enter('overglass');
//   await ann.request('race.join', { track: 'mile' });
//   await ann.next('race.start');
//   await s.stop();
//
// Every method of a client is described in lib-client.mjs. s.kernel is the live kernel, for looking behind the curtain.
import './lib-assert.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib-args.mjs';
import { claimPort, assertAllowed } from './lib-port.mjs';
import { freshData, dropData, withHub } from './lib-server.mjs';
import { Client, call } from './lib-client.mjs';

export { Client, call };
export { sleep } from './lib-args.mjs';
export { calm, timed } from './lib-calm.mjs';

const KERNEL = pathToFileURL(path.join(ROOT, 'server', 'kernel', 'index.js')).href;

/**
 * Starts a kernel in this process on a free port with an empty data folder.
 * opts: only (modules, the hub comes along), port, data (a folder that is kept, to test restarts), dev, verbose (show the server log),
 * modulesDir (another folder of modules, for tests of the platform itself).
 */
export async function server(opts = {}) {
  const { data = null, dev = false, verbose = false, modulesDir } = opts;
  const only = modulesDir ? opts.only : withHub(opts.only);
  const { createKernel } = await import(KERNEL);
  let { port } = opts, release = () => {};
  if (port) assertAllowed(port); else ({ port, release } = await claimPort());

  let dataDir = null, kernel;
  const cleanUp = () => { release(); if (!data && dataDir) dropData(dataDir); };
  try {
    dataDir = data ? path.resolve(data) : freshData(port);
    kernel = await createKernel({ port, host: '127.0.0.1', dataDir, only, dev, quiet: !verbose, modulesDir });
  } catch (err) { cleanUp(); throw err; }

  const url = `http://127.0.0.1:${port}`, clients = new Set();
  let stopping = null;
  return {
    kernel, url, port, dataDir,
    /** Signs a player in and connects it. opts: name, password, cookie, keepChunks. */
    async client(who = {}) {
      const c = await Client.connect({ name: `Tester ${clients.size + 1}`, ...who, url });
      clients.add(c);
      return c;
    },
    http: (method, where, body, cookie) => call(url + where, { method, body, cookie }),
    stop: () => stopping ??= (async () => {
      await Promise.allSettled([...clients].map(c => c.close()));
      try { await kernel.close(); } finally { cleanUp(); }
    })(),
  };
}
