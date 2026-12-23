// The consistency review, run by hand:  node modules/shell/test/review.mjs [--only core,shell] [--panel settings] [--world slug]
// Opens every registered panel of the platform on a desktop and on a phone, both ways up, saves a picture of each and lists what is wrong:
// things that stick out, text under 12 px, targets under 40 px for a finger, buttons without a name, contrast under 4.5:1 and colours that are
// no token. Faults are sorted by the module that registered the panel. Exit code 1 when a panel of the kernel or the shell has one.
import fs from 'node:fs';
import path from 'node:path';
import { TMP, main, rel, sleep } from '../../../tools/lib-args.mjs';
import { openBrowser, pageUrl } from '../../../tools/lib-browser.mjs';
import { startServer } from '../../../tools/lib-server.mjs';

const SIZES = [{ name: 'desktop', size: [1600, 900], touch: false }, { name: 'sideways', size: [844, 390], touch: true }, { name: 'upright', size: [390, 844], touch: true }];
const OURS = new Set(['kernel', 'shell']);
const SETTLE = 380;              // ms until a panel has moved in and its icons are there
const SPEC = {
  only: ['list', null, 'load only these modules (default: all)'],
  panel: ['list', null, 'look only at these panels'],
  world: ['text', null, 'world to stand in (default: the hub)'],
  port: ['number', 0, 'port of the private server'],
  out: ['text', path.join(TMP, 'W18.5', 'review'), 'folder for the pictures'],
};

/** Runs inside the page. Looks at everything visible below `root` and returns [{ kind, what, more }]. */
function inspect({ selector, touch }) {
  const root = document.querySelector(selector), found = [];
  if (!root) return [{ kind: 'missing', what: selector, more: 'nothing was drawn' }];
  const add = (kind, el, more) => found.push({ kind, what: nameOf(el), more });
  const px = v => parseFloat(v) || 0;

  function nameOf(el) {
    const own = el.id && !/^f-|\d{3}/.test(el.id) ? `#${el.id}` : `${el.localName}${[...el.classList].slice(0, 2).map(c => `.${c}`).join('')}`;
    const words = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28);
    return `${own}${words ? ` "${words}"` : ''}`;
  }

  // ── colours ─────────────────────────────────────────────────────────────
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  function rgba(css) {
    if (cache.has(css)) return cache.get(css);
    paint.clearRect(0, 0, 1, 1); paint.fillStyle = '#000'; paint.fillStyle = css; paint.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data, m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)/.exec(css);
    const out = m ? [+m[1], +m[2], +m[3], a / 255] : [r, g, b, a / 255];       // a faint colour loses its shade in the canvas, so it is read from the text
    cache.set(css, out);
    return out;
  }
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3])).concat(1);
  const light = c => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  function tokens() {
    const all = new Set(['255,255,255', '0,0,0']), probe = document.createElement('i');
    root.append(probe);
    for (const sheet of document.styleSheets) {
      if (!sheet.href?.endsWith('/client/style/tokens.css')) continue;
      for (const rule of sheet.cssRules) if (rule.selectorText === ':root') for (const name of rule.style) {
        if (!name.startsWith('--')) continue;
        const v = getComputedStyle(probe).getPropertyValue(name).trim();
        if (/^(#|rgb|hsl)/.test(v)) { probe.style.color = v; all.add(rgba(getComputedStyle(probe).color).slice(0, 3).map(Math.round).join()); }
      }
    }
    probe.remove();
    return all;
  }
  const known = tokens();
  /** Colours that are data, such as the one a player chose, arrive through the style attribute. */
  const isData = el => { for (let e = el; e && e !== root.parentElement; e = e.parentElement) if (/#[0-9a-f]{3}|rgb|hsl|--/i.test(e.getAttribute('style') ?? '')) return true; return false; };

  /** What lies behind the text of an element, or null when it is a picture. */
  function behind(el) {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e), c = rgba(s.backgroundColor);
      if (s.backgroundImage !== 'none' && c[3] < 1 && !['select', 'input'].includes(e.localName)) return null;
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) return layers.reverse().reduce((under, top) => over(top, under));
    }
    return null;
  }

  // ── every element once ──────────────────────────────────────────────────
  const frame = root.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  if (frame.left < -1 || frame.top < -1 || frame.right > W + 1 || frame.bottom > H + 1) add('sticks out', root, `${Math.round(frame.left)},${Math.round(frame.top)} to ${Math.round(frame.right)},${Math.round(frame.bottom)}`);
  const shown = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('.sr-only');
  const scrolls = el => { for (let e = el.parentElement; e && root.contains(e); e = e.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(e).overflowX)) return e; return null; };

  for (const el of root.querySelectorAll('*')) {
    if (el instanceof SVGElement || !shown(el)) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect(), words = [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim());
    if (r.width < 1 || r.height < 1) continue;
    const field = /^(input|select|textarea)$/.test(el.localName);

    // too wide
    if (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2 && !field && !el.matches('[data-scrolls]')) {
      const wide = [...el.querySelectorAll('*')].filter(c => c.getBoundingClientRect().right > r.right + 2 && c.checkVisibility()).at(-1);
      add('scrolls sideways', el, `${el.scrollWidth} in ${el.clientWidth}${wide ? `, because of ${nameOf(wide)}` : ''}`);
    }
    if (words && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2) add('text is cut', el, `${el.scrollWidth} in ${el.clientWidth}`);
    if ((words || field) && !scrolls(el) && (r.right > frame.right + 1 || r.left < frame.left - 1)) add('sticks out', el, `${Math.round(r.left)} to ${Math.round(r.right)}, the panel ${Math.round(frame.left)} to ${Math.round(frame.right)}`);

    // text
    if (words) {
      const size = px(s.fontSize);
      if (size < 11.95) add('small text', el, `${size.toFixed(1)} px`);
      const off = el.closest(':disabled, [aria-disabled=true]'), back = off ? null : behind(el);
      if (back) {
        let c = rgba(s.color), fade = 1;
        for (let e = el; e && root.contains(e); e = e.parentElement) fade *= px(getComputedStyle(e).opacity);
        c = over([c[0], c[1], c[2], c[3] * fade], back);
        const ratio = contrast(c, back), large = size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700);
        if (ratio < (large ? 3 : 4.5) - 0.02) add('contrast', el, `${ratio.toFixed(1)}:1`);
      }
    }
    const odd = [];
    if (words || field) odd.push(s.color);
    if (rgba(s.backgroundColor)[3] > 0) odd.push(s.backgroundColor);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (px(s[`border${side}Width`]) && s[`border${side}Style`] !== 'none' && rgba(s[`border${side}Color`])[3] > 0) odd.push(s[`border${side}Color`]);
    const strange = [...new Set(odd)].filter(c => !known.has(rgba(c).slice(0, 3).map(Math.round).join()));
    if (strange.length && !isData(el)) add('no token', el, strange.join(' and '));

    // things to press
    if (!el.matches('button, a[href], input, select, textarea, summary, [role=button]') || el.disabled) continue;
    const label = el.closest('label') ?? (el.id ? root.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null);
    const words2 = [...el.childNodes].map(function read(n) { return n.nodeType === 3 ? n.data : n.nodeType === 1 && n.getAttribute('aria-hidden') !== 'true' ? n.getAttribute('aria-label') ?? n.getAttribute('alt') ?? [...n.childNodes].map(read).join('') : ''; }).join('').trim();
    const by = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map(id => (id ? document.getElementById(id)?.textContent : '')).join('').trim();
    if (!(el.getAttribute('aria-label')?.trim() || by || (!field && words2) || label?.textContent.trim() || el.title)) add('no name', el, el.outerHTML.slice(0, 90));
    if (!touch || (el.localName === 'a' && s.display === 'inline')) continue;
    const pad = getComputedStyle(el, '::before'), grown = pad.content !== 'none' && pad.position === 'absolute', gx = grown ? Math.max(0, -px(pad.left)) + Math.max(0, -px(pad.right)) : 0, gy = grown ? Math.max(0, -px(pad.top)) + Math.max(0, -px(pad.bottom)) : 0;
    const around = el.closest('label')?.getBoundingClientRect(), w = Math.max(r.width + gx, around?.width ?? 0), hgt = Math.max(r.height + gy, around?.height ?? 0);
    if (w < 39.5 || hgt < 39.5) add('small target', el, `${Math.round(w)} x ${Math.round(hgt)}`);
  }
  return found;
}

/** Runs inside the page: parts of the HUD, and the touch controls, that lie on each other. */
function crowded() {
  const parts = [...document.querySelectorAll('.layer.is-hud .hud-part, [aria-label="Touch controls"] > [role=button]')].filter(el => el.checkVisibility({ opacityProperty: true }))
    .map(el => ({ name: el.dataset.hud ?? el.getAttribute('aria-label'), r: el.getBoundingClientRect() })).filter(p => p.r.width > 2 && p.r.height > 2);
  const out = parts.filter(p => p.r.left < -1 || p.r.top < -1 || p.r.right > innerWidth + 1 || p.r.bottom > innerHeight + 1).map(p => ({ kind: 'sticks out', what: p.name, more: `${Math.round(p.r.left)},${Math.round(p.r.top)} to ${Math.round(p.r.right)},${Math.round(p.r.bottom)}` }));
  parts.forEach((a, i) => { for (const b of parts.slice(i + 1)) if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) out.push({ kind: 'overlap', what: `${a.name} and ${b.name}`, more: 'lie on each other' }); });
  return out;
}

const SAMPLE = {
  title: 'Keep the name Copper Umbrella?', body: 'With a password this name is yours. You can come back to it from any browser.',
  fields: [{ key: 'a', label: 'Password, at least 8 characters', type: 'password' }, { key: 'b', label: 'Colour', type: 'color', value: '#ffd27a' }, { key: 'c', label: 'Who may come in', type: 'choice', options: ['Everybody', 'Friends', 'Nobody'] }, { key: 'd', label: 'Show it in the city', type: 'toggle', value: true }],
  actions: [{ id: 'out', label: 'Sign out anyway', danger: true }, { id: 'stay', label: 'Stay' }, { id: 'keep', label: 'Set a password', primary: true }],
};

await main('node modules/shell/test/review.mjs [--only core,shell] [--panel settings,help] [--world slug]', SPEC, async opts => {
  const started = Date.now(), faults = new Map(), skipped = new Map(), broken = [];
  fs.rmSync(opts.out, { recursive: true, force: true });
  fs.mkdirSync(opts.out, { recursive: true });
  const server = await startServer({ only: opts.only, port: opts.port || undefined });
  let browser = null, pictures = 0;

  function note(owner, where, size, list) {
    if (!faults.has(owner)) faults.set(owner, new Map());
    const mine = faults.get(owner);
    for (const f of list) {
      const like = f.what.split(' "')[0], key = `${where}|${f.kind}|${/[.#]/.test(like) ? like : f.what}`, old = mine.get(key);      // twenty swatches are one fault
      if (!old) mine.set(key, { where, ...f, sizes: new Set([size]), all: new Set([f.what]) }); else { old.sizes.add(size); old.all.add(f.what); }
    }
  }

  /** Waits until everything that moves in has arrived. Halfway through a fade every colour is wrong, and on a busy machine that can take a while. */
  async function settle(page, selector) {
    await sleep(SETTLE);
    await page.evaluate(async sel => {
      const moving = document.querySelector(sel)?.getAnimations({ subtree: true }).filter(a => a.effect?.getComputedTiming().endTime < 5000) ?? [];
      await Promise.race([Promise.allSettled(moving.map(a => a.finished)), new Promise(done => setTimeout(done, 3000))]);
    }, selector);
  }

  async function look(page, { name, touch }) {
    const wants = id => !opts.panel || opts.panel.includes(id);
    const shot = async id => { await page.screenshot({ path: path.join(opts.out, `${id.replace(/[^\w-]/g, '-')}-${name}.png`) }); pictures++; };
    if (wants('hud')) { note('shell', 'the HUD', name, await page.evaluate(crowded)); await shot('hud'); }

    for (const p of await page.evaluate(() => window.app.ui._panels().map(({ id, owner, usable }) => ({ id, owner, usable })))) {
      if (!wants(p.id)) continue;
      if (!p.usable) { skipped.set(p.id, 'cannot be opened here'); continue; }
      const drawn = await page.evaluate(id => {
        const { app } = window, panel = app.ui._panels().find(x => x.id === id);
        app.ui.closeAll();
        for (const t of document.querySelectorAll('.toast')) t.click();            // what the panel before had to say
        panel.open(id === 'player' ? { ...app.players.all()[0], me: false } : undefined);
        return `#panel-${id.replace(/[^\w-]/g, '-')}`;
      }, p.id).catch(err => { note(p.owner, p.id, name, [{ kind: 'does not open', what: p.id, more: err.message.split('\n')[0] }]); return null; });
      if (!drawn) continue;
      await settle(page, drawn);
      const state = await page.evaluate(sel => { const el = document.querySelector(sel); return !el ? 'gone' : el.querySelector('.panel-body').childElementCount ? 'drawn' : 'empty'; }, drawn);
      if (state !== 'drawn') { skipped.set(p.id, state === 'gone' ? 'closes itself without a subject' : 'is empty without a subject'); continue; }
      note(p.owner, p.id, name, await page.evaluate(inspect, { selector: drawn, touch }));
      await shot(p.id);
    }
    await page.evaluate(() => window.app.ui.closeAll());

    if (!wants('dialog')) return;
    await page.evaluate(d => { window.app.ui.dialog(d); }, SAMPLE);
    await settle(page, '.dialog');
    note('kernel', 'dialog', name, await page.evaluate(inspect, { selector: '.dialog', touch }));
    await shot('dialog');
    await page.evaluate(() => window.app.ui.closeAll());
  }

  try {
    browser = await openBrowser();
    for (const touch of [false, true]) {
      const sizes = SIZES.filter(s => s.touch === touch);
      const context = await browser.newContext({ viewport: { width: sizes[0].size[0], height: sizes[0].size[1] }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
      const page = await context.newPage();
      page.on('pageerror', err => broken.push(err.message));
      page.on('console', m => { if (m.type() === 'error') broken.push(m.text().split('\n')[0].slice(0, 220)); });
      await page.goto(pageUrl(server.url, { name: 'Ann', world: opts.world, quality: 0 }), { waitUntil: 'commit' });
      await page.waitForFunction(() => window.QL_READY === true, null, { timeout: 90000 });
      for (const s of sizes) {
        await page.setViewportSize({ width: s.size[0], height: s.size[1] });
        await sleep(700);
        if (touch) await page.touchscreen.tap(s.size[0] * 0.55, s.size[1] * 0.3);        // the kernel draws its stick and buttons after the first touch
        await sleep(300);
        await look(page, s);
      }
      await context.close();
    }
  } finally {
    await browser?.close().catch(() => {});
    await server.stop();
  }

  const lines = [];
  let ours = 0, theirs = 0;
  for (const [owner, list] of [...faults].sort(([a], [b]) => Number(OURS.has(b)) - Number(OURS.has(a)) || a.localeCompare(b))) {
    lines.push(`\n${owner}: ${list.size ? `${list.size} fault${list.size > 1 ? 's' : ''}` : 'no faults'}`);
    if (OURS.has(owner)) ours += list.size; else theirs += list.size;
    for (const f of list.values()) lines.push(`  ${f.where.padEnd(18)} ${f.kind.padEnd(16)} ${f.what}${f.all.size > 1 ? ` and ${f.all.size - 1} like it` : ''}  ${f.more}  [${[...f.sizes].join(', ')}]`);
  }
  if (skipped.size) lines.push(`\nNot looked at: ${[...skipped].map(([id, why]) => `${id} (${why})`).join(', ')}`);
  if (broken.length) lines.push(`\nErrors in the page:\n  ${[...new Set(broken)].join('\n  ')}`);
  fs.writeFileSync(path.join(opts.out, 'report.txt'), `${lines.join('\n').trim()}\n`);
  console.log(lines.join('\n'));
  console.log(`\n${pictures} pictures in ${rel(opts.out)}, ${ours} faults in kernel and shell, ${theirs} elsewhere, ${((Date.now() - started) / 1000).toFixed(0)} s`);
  return ours ? 1 : 0;
});
