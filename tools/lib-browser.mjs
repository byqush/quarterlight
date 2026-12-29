// One hidden browser that really uses the graphics chip, and players inside it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, firefox } from 'playwright-core';
import { TMP, rel, sleep } from './lib-args.mjs';
import { lockOneOf } from './lib-lock.mjs';

const MAX_BROWSERS = 3;            // on this machine, over all tools and all agents
const FLAGS = [
  ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
];
const UNCAPPED = ['--disable-frame-rate-limit', '--disable-gpu-vsync'];

/** One of the places for a browser that is drawing right now. Returns the function that gives it back. onWait: called once when all are taken. */
export const takeTurn = onWait => lockOneOf('browser', MAX_BROWSERS, {
  onWait: onWait ?? (() => console.error(`${MAX_BROWSERS} browsers are already running on this machine, waiting for a free place ...`)),
});

const PAGE = Math.min(2.6e9, os.totalmem() * 0.09);          // bytes that have to be free for one more page: with the whole city in it, one holds more than two gigabytes
/** Waits until there is memory for one more page, at most ms: too many at once, and the whole computer stands still. False when there still is none. */
export async function roomForPage(ms, onWait = () => console.error('Too little memory for another page right now, waiting ...')) {
  for (let from = Date.now(), told = false; os.freemem() < PAGE; await sleep(1500 + Math.random() * 2500)) {      // not all of those who wait in the same moment
    if (Date.now() - from > ms) return false;
    if (!told) { told = true; onWait(); }
  }
  return true;
}

/**
 * Starts Edge, or Chrome when there is no Edge, without waiting for a place: whoever calls this takes a turn while it draws.
 * Another browser for once: QL_BROWSER=C:/path/firefox.exe node tools/drive.mjs open me. A Firefox has no fingers and no gamepad here, only keys and mouse.
 */
export async function launch({ uncapped = false } = {}) {
  const args = uncapped ? [...FLAGS, ...UNCAPPED] : FLAGS, problems = [], other = process.env.QL_BROWSER;
  if (other) return /firefox/i.test(path.basename(other)) ? firefox.launch({ channel: 'moz-firefox', executablePath: other, headless: true }) : chromium.launch({ executablePath: other, headless: true, args });
  for (const channel of ['msedge', 'chrome']) {
    try { return await chromium.launch({ channel, headless: true, args }); } catch (err) { problems.push(`${channel}: ${err.message.split('\n')[0]}`); }
  }
  throw new Error(`Neither Edge nor Chrome could be started.\n${problems.join('\n')}`);
}

/** Waits for a free place, then starts a browser that keeps it until it is closed. uncapped: draw as fast as possible, for measuring. */
export async function openBrowser(opts) {
  await roomForPage(240000);                 // after that it goes on anyway: what holds the memory may be something else
  const release = await takeTurn();
  try {
    const browser = await launch(opts);
    browser.on('disconnected', release);
    return browser;
  } catch (err) { release(); throw err; }
}

export function pageUrl(base, { name = 'Ann', world, at, quality = 2, hud = true, still = true, mute = true, params = {} }) {
  const url = new URL('/', base), q = url.searchParams;
  q.set('auto', name);
  if (world) q.set('world', world);
  if (at) q.set('at', at.join(','));
  if (quality !== null) q.set('q', quality);
  if (!hud) q.set('hud', '0');
  if (mute) q.set('mute', '1');
  if (still) q.set('still', '1');
  for (const [k, v] of Object.entries(params)) q.set(k, v);
  return url.href;
}

/** Collects everything that goes wrong inside a page. */
function watch(page, who, tolerate) {
  const errors = [];
  const add = text => { if (!tolerate?.test(text)) errors.push(`[${who}] ${text}`); };
  page.on('pageerror', err => add(`uncaught ${err.stack || err.message}`));
  page.on('crash', () => add('the page crashed'));
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    const { url, lineNumber } = msg.location();
    add(`${msg.text()}${url ? ` (${url.replace(/^https?:\/\/[^/]+/, '')}:${lineNumber + 1})` : ''}`);
  });
  return errors;
}

/** Resolves when the page says QL_READY. Fails at once when the server dies, and early when the page never started. */
async function untilReady(page, server, errors, timeout) {
  const started = Date.now();
  let dead = null;
  server.exited?.then(({ code }) => { dead = `the server stopped (exit ${code})`; });
  for (;;) {
    const state = await page.evaluate(() => ({ ready: window.QL_READY === true, app: !!window.app, halt: document.getElementById('ql-halt')?.innerText })).catch(() => ({}));
    if (state.ready) return Date.now() - started;
    const waited = Date.now() - started;
    const why = dead
      ?? (state.halt ? `the page gave up: ${state.halt.replace(/\s*\n\s*/g, ' ')}` : null)
      ?? (!state.app && errors.length && waited > 4000 ? 'the page failed while loading' : null)
      ?? (waited > timeout ? `it was not ready after ${timeout / 1000} s` : null);
    if (why) throw new Error(why);
    await sleep(50);
  }
}

export function failure(title, errors, server) {
  const log = server.tail?.(25);
  return new Error([title, errors.length ? `Errors in the page:\n  ${errors.join('\n  ')}` : 'The page reported no errors.', log ? `Last lines of the server:\n${log}` : ''].filter(Boolean).join('\n\n'));
}

/**
 * The hand on the real mouse of this computer reaches a hidden page as soon as that page has caught the pointer: then the head of the player turns
 * by itself, and a test fails for no reason. So a page listens only to movements that the test makes. Events made inside the page pass as well.
 */
function shield() {
  const mine = window.__qlMouse = { moving: 0 };
  window.addEventListener('mousemove', e => { if (e.isTrusted && document.pointerLockElement && !mine.moving) e.stopImmediatePropagation(); }, true);
}
async function shieldMouse(page) {
  await page.addInitScript(shield);
  const move = page.mouse.move.bind(page.mouse), mark = by => page.evaluate(n => { if (window.__qlMouse) window.__qlMouse.moving += n; }, by).catch(() => {});
  page.mouse.move = async (...args) => { await mark(1); try { await move(...args); } finally { await mark(-1); } };
}

/**
 * Opens one player in its own browser context (own cookies) and waits until the world is on screen.
 * Returns the helpers that play() hands to its callback.
 */
export async function openPlayer(browser, server, opts = {}) {
  const { name = 'Ann', size = [1600, 900], timeout = 90000, tolerate = null } = opts;
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
  const page = await context.newPage(), errors = watch(page, name, tolerate);
  await shieldMouse(page);
  const url = pageUrl(server.url, opts);
  let handle, loadMs;
  try {
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'commit', timeout: 30000 });
    await untilReady(page, server, errors, timeout - (Date.now() - t0));
    loadMs = Date.now() - t0;
    handle = await page.evaluateHandle(() => window.app);
    const here = await handle.evaluate(app => { const w = app.store.get('world'); return w && [w.id, w.slug]; });
    if (opts.world && !here?.includes(opts.world)) throw new Error(`the world "${opts.world}" could not be entered, the player stands in "${here?.[1]}"`);
  } catch (err) {
    fs.mkdirSync(path.join(TMP, 'shots'), { recursive: true });
    const file = path.join(TMP, 'shots', `failed-${process.pid}.png`);
    const seen = await page.screenshot({ path: file, timeout: 5000 }).then(() => `\nWhat it looked like: ${rel(file)}`, () => '');
    throw failure(`${url} did not get ready: ${err.message}${seen}`, errors, server);
  }

  let mouse = null;
  return {
    page, name, errors, loadMs, url,
    /** Runs fn(app, arg) inside the page. fn cannot see variables of the test: pass them as arg. */
    app: (fn, arg) => handle.evaluate(fn, arg),
    /** Saves a picture. name: a path ending in .png, or a plain word for .tmp/shots/<word>.png. Returns the path. */
    async shot(file, { clip, selector } = {}) {
      const target = /[\\/]|\.png$/.test(file) ? path.resolve(file) : path.join(TMP, 'shots', `${file}.png`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (selector) await page.locator(selector).first().screenshot({ path: target });
      else await page.screenshot({ path: target, clip });
      return target;
    },
    /** Presses a key by its Playwright name ('w', 'Space', 'Escape'), and holds it for ms when given. */
    async key(k, ms = 60) { await page.keyboard.down(k); await sleep(ms); await page.keyboard.up(k); },
    type: text => page.keyboard.type(text, { delay: 15 }),
    /** Turns the head like a hand on the mouse, in pixels. The first call clicks into the world to catch the pointer. */
    async look(dx, dy = 0) {
      const locked = await page.evaluate(() => !!document.pointerLockElement);
      if (!locked) {
        mouse = [size[0] / 2, size[1] / 2];
        await page.mouse.click(...mouse);
        await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 5000 }).catch(() => { throw new Error('look(): the world did not catch the mouse. Is a panel open?'); });
      }
      mouse ??= [size[0] / 2, size[1] / 2];
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 60)), from = mouse;
      mouse = [from[0] + dx, from[1] + dy];
      await page.mouse.move(...mouse, { steps });
    },
    /** wait(500) waits milliseconds, wait(app => app.player.grounded) waits until that is true. */
    async wait(what, timeoutMs = 10000, arg) {
      if (typeof what === 'number') return sleep(what);
      const until = Date.now() + timeoutMs;
      for (;;) {
        const value = await handle.evaluate(what, arg);
        if (value) return value;
        if (Date.now() > until) throw failure(`Waited ${timeoutMs} ms for: ${what}`, errors, server);
        await sleep(40);
      }
    },
    close: () => context.close(),
  };
}
