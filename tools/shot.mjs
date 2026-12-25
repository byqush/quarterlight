// A picture of the real thing. Look at it before you say that something works.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { main, rel, sleep } from './lib-args.mjs';
import { play } from './play.mjs';

const SPEC = {
  out: ['text', '.tmp/shots/shot.png', 'where to save the picture'],
  only: ['list', null, 'load only these modules, for example core,race'],
  world: ['text', null, 'slug of the world (default: the hub)'],
  at: ['numbers', null, 'x,y,z,yaw,pitch: feet position in metres, angles in radians'],
  do: ['text', null, 'script to run first: export default async ({ page, app, key, look, wait, shot, second }) => {}'],
  size: ['size', [1600, 900], 'picture size'],
  wait: ['number', 500, 'milliseconds to wait before the picture'],
  quality: ['number', 2, 'drawing quality 0 to 3'],
  name: ['text', 'Ann', 'name of the player'],
  noHud: ['flag', false, 'hide the interface'],
  moving: ['flag', false, 'let the sky and the clock run'],
  url: ['text', null, 'use this running server instead of a private one'],
};

await main('node tools/shot.mjs --only core,race --world overglass --out .tmp/x.png [--do script.mjs]', SPEC, async opts => {
  const script = opts.do ? (await import(pathToFileURL(path.resolve(opts.do)).href)).default : null;
  if (opts.do && typeof script !== 'function') throw new Error(`${opts.do} must have a function as its default export`);
  await play({
    only: opts.only, world: opts.world, at: opts.at, size: opts.size, quality: opts.quality, name: opts.name,
    hud: !opts.noHud, still: !opts.moving, server: opts.url ? { url: opts.url.replace(/\/$/, '') } : undefined,
  }, async helpers => {
    await script?.(helpers);
    await sleep(opts.wait);
    const s = await helpers.app(app => app.engine.stats());
    const file = await helpers.shot(path.resolve(opts.out));
    console.log(`${rel(file)}  ready in ${(helpers.loadMs / 1000).toFixed(1)} s, ${s.calls} draw calls, ${s.triangles.toLocaleString('en-US')} triangles, frame ${s.frameMs.toFixed(1)} ms`);
  });
}, { words: false });
