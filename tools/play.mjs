// Browser tests: a private server, a real hidden browser, and you inside the world.
//
//   import { play } from '../../../tools/play.mjs';
//   await play({ only: ['core', 'race'], world: 'overglass' }, async ({ app, shot, key, look, wait, second }) => {
//     await key('w', 1000);
//     const x = await app(app => app.player.x);
//     await wait(app => app.player.grounded);
//     const bob = await second('Bob');
//     await shot('two-of-us');
//   });
//
// Options: only, world, at [x,y,z,yaw,pitch], name, size [1600,900], quality 0..3, hud, still, mute, params (more address parameters),
//   tolerate (a RegExp for errors the test provokes on purpose), timeout (ms until ready), data and port (see serve.mjs),
//   server (use a running one: anything with a url, for example the result of server() in testkit.mjs, whose s.kernel you can reach),
//   uncapped (no frame limit, for measuring).
// The run fails when the page logged an error, even if every check passed.
import { startServer } from './lib-server.mjs';
import { openBrowser, openPlayer, failure } from './lib-browser.mjs';

export async function play(opts, fn) {
  const own = opts.server ? null : await startServer({ only: opts.only, data: opts.data, port: opts.port });
  const server = own ?? opts.server, players = [];
  let browser = null;
  const errors = () => players.flatMap(p => p.errors);
  try {
    browser = await openBrowser({ uncapped: opts.uncapped });
    const join = async more => { const p = await openPlayer(browser, server, { ...opts, ...more }); players.push(p); return p; };
    const first = await join({});
    let result;
    try {
      result = await fn({ ...first, server, browser, second: (name = 'Bob', more = {}) => join({ ...more, name }) });
    } catch (err) {
      const found = errors();
      if (found.length) err.message += `\n\nErrors in the page:\n  ${found.join('\n  ')}`;
      throw err;
    }
    if (errors().length) throw failure('The page logged errors during the run.', errors(), server);
    return result;
  } finally {
    await browser?.close().catch(() => {});
    await own?.stop();
  }
}
