// Free ports for private servers. Ports are claimed with a lock file, so tools started at the same moment never collide.
import net from 'node:net';
import { tryLock } from './lib-lock.mjs';

const FIRST = 9130, LAST = 9199;                                  // below is for people who choose a port by hand
const LOWEST = 9100;                                              // everything below belongs to the platform itself and to other programs

export function assertAllowed(port) {
  if (port && port < LOWEST) throw new Error(`Port ${port} is not for tests: below ${LOWEST} is reserved for the platform itself and other programs. Use one from 9100 to 9199.`);
}

export const isFree = (port, host = '127.0.0.1') => new Promise(done => {
  const probe = net.createServer();
  probe.once('error', () => done(false));
  probe.listen({ port, host, exclusive: true }, () => probe.close(() => done(true)));
});

/** Returns { port, release }. */
export async function claimPort() {
  const count = LAST - FIRST + 1, start = Math.floor(Math.random() * count);
  for (let i = 0; i < count; i++) {
    const port = FIRST + (start + i) % count, release = tryLock('port', port);
    if (!release) continue;
    if (await isFree(port)) return { port, release };
    release();
  }
  throw new Error(`No free port between ${FIRST} and ${LAST}. Too many private servers are running.`);
}
