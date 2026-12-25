// Play the platform from the command line, step by step, like a person at the keyboard: the session stays open between two commands.
//
//   node tools/drive.mjs open me                                  a fresh private server and a hidden browser that shows the title screen
//   node tools/drive.mjs open me --as Ann --world overglass       skip the title and arrive at once
//   node tools/drive.mjs me "press PRESS START" "wait 1500" shot  do things in order, then read what happened
//   node tools/drive.mjs me                                       what can be done
//   node tools/drive.mjs close me
//
// Only real keys, real mouse movements and real clicks reach the game. After every call the tool says what appeared on the screen, which
// sounds started, what went wrong and where you stand. Between two calls the page draws nothing, so an open session costs the machine next to nothing.
//
// The hands and eyes are exported for tools/journeys: enter, command, press, picture, sheet, where. They work on a session
//   { id, opts: { size, quality, only, touch, pad, calm, port? }, url, browser, server, data, players: Map, sheet: [], count: 0, folder? }
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TMP, help, isMain, main, rel, sleep } from './lib-args.mjs';
import { launch, roomForPage, takeTurn } from './lib-browser.mjs';
import { startServer } from './lib-server.mjs';
import { eyes } from './lib-drive-page.mjs';

const SPEC = {
  as: ['text', null, 'skip the title screen and arrive under this name'],
  world: ['text', null, 'arrive in this world (its address, for example overglass); needs --as'],
  only: ['list', null, 'load only these modules (default: all)'],
  size: ['size', [1600, 900], 'size of the window'],
  quality: ['number', 2, 'graphics quality 0 to 3'],
  touch: ['flag', false, 'a phone: touch instead of a mouse (use --size 844x390)'],
  pad: ['flag', false, 'a gamepad is plugged in'],
  calm: ['flag', false, 'the system asks for reduced motion'],
  join: ['text', null, 'use the server of another open session, or one that runs already, for example http://127.0.0.1:9620 (START.bat --port 9620)'],
  data: ['text', null, 'keep the data in this folder (default: a fresh one, removed at the end)'],
  keep: ['number', 12, 'minutes without a command after which the session closes itself'],
  daemon: ['flag', false, 'internal'],
};
const USAGE = 'node tools/drive.mjs open <session> [options]   |   node tools/drive.mjs <session> "command" ...   |   node tools/drive.mjs close <session>';
const DIR = path.join(TMP, 'drive');
const fileOf = id => path.join(DIR, `${id}.json`);
const folderOf = s => s.folder ?? path.join(DIR, s.id);
const WAIT_NOTE_MS = 15000;                // a command that waits this long for its turn says so
const OPEN_MS = 540000;                                             // three browsers draw at a time on this machine, so it may have to wait for its turn
const LOCAL = /^http:\/\/127\.0\.0\.1:\d+\/?$/;
const RAD = Math.PI / 180, PER_PIXEL = 0.0022;                       // the constant of client/kernel/input.js
const NAMES = { esc: 'Escape', escape: 'Escape', enter: 'Enter', return: 'Enter', space: 'Space', shift: 'Shift', ctrl: 'Control', control: 'Control', alt: 'Alt', tab: 'Tab', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', backspace: 'Backspace', delete: 'Delete', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown' };
const keyOf = k => NAMES[k.toLowerCase()] ?? (/^f\d+$/i.test(k) ? k.toUpperCase() : k);
const words = line => [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
const num = (v, fallback) => { if (v === undefined) return fallback; const n = Number(v); if (!Number.isFinite(n)) throw new Error(`"${v}" is not a number`); return n; };
const pct = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))] ?? 0;
const side = deg => Math.abs(deg) < 8 ? 'ahead' : Math.abs(deg) > 172 ? 'behind' : `${Math.abs(deg)}° ${deg > 0 ? 'right' : 'left'}`;

// ── the hands of one player ─────────────────────────────────────────────
export const where = p => p.page.evaluate(() => window.__drive.where());

export async function moveBy(p, dx, dy) {
  // Firefox takes no movement beyond the edge of its window: there the hand goes in strokes and is put back in between, which the game does not see.
  const strokes = p.edges ? Math.ceil(Math.max(Math.abs(dx) / p.size[0], Math.abs(dy) / p.size[1]) / 0.45) || 1 : 1;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / strokes / 40));
  for (let i = 0; i < strokes; i++) {
    if (p.edges) await p.page.mouse.move(...(p.mouse = [p.size[0] / 2, p.size[1] / 2]));
    await p.page.evaluate(() => { window.__drive.ours = true; });
    p.mouse = [p.mouse[0] + dx / strokes, p.mouse[1] + dy / strokes];
    await p.page.mouse.move(...p.mouse, { steps });
    await p.page.evaluate(() => { window.__drive.ours = false; });
  }
}

/** Catches the mouse like a person who clicks into the world. */
export async function grab(p) {
  const w = await where(p);
  if (w?.locked) return;
  if (w?.open) throw new Error('something is open on the screen, so the mouse is free: close it first (key Esc) or use "press"');
  p.mouse = [p.size[0] / 2, p.size[1] / 2];
  await p.page.mouse.click(...p.mouse);
  await p.page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 3000 }).catch(() => { throw new Error('the world did not catch the mouse after a click into it'); });
}

async function turn(p, right, up = 0) {
  await grab(p);
  const sens = await p.page.evaluate(() => window.app.settings.get('camera.sensitivity') ?? 1), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const from = await where(p), yaw = from.yaw - right * RAD, pitch = Math.max(-1.5, Math.min(1.5, from.pitch + up * RAD));
  let w = from;
  for (let i = 0; i < 4; i++) {
    const a = i ? wrap(w.yaw - yaw) : right * RAD, b = w.pitch - pitch;
    if (Math.abs(a) < 0.012 && Math.abs(b) < 0.012) break;
    await moveBy(p, a / PER_PIXEL / sens, b / PER_PIXEL / sens);
    await sleep(60);
    w = await where(p);
  }
  return w;
}

async function target(p, args) {
  const n = args.map(Number);
  if (args.length >= 2 && args.length <= 3 && n.every(Number.isFinite)) return { what: 'the point', at: n.length === 2 ? [n[0], null, n[1]] : n, near: 1 };
  const text = args.join(' ').toLowerCase(), all = await p.page.evaluate(() => window.__drive.things(500));
  const t = all.find(t => t.id === args[0]) ?? all.find(t => `${t.what} ${t.name} ${t.text ?? ''}`.toLowerCase().includes(text));
  if (!t) throw new Error(`there is no "${text}" within 500 m. Try: around 60`);
  return { what: t.what, at: t.at, near: 1.7 };
}

async function walk(p, args) {
  const run = args.at(-1) === 'run' && args.pop(), t = await target(p, args), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  await grab(p);
  const sens = await p.page.evaluate(() => window.app.settings.get('camera.sensitivity') ?? 1), started = Date.now();
  let best = Infinity, since = Date.now(), jumps = 0, w = await where(p), far = 0, why = 'after 40 s';
  if (run) await p.page.keyboard.down('Shift');
  await p.page.keyboard.down('w');
  try {
    while (Date.now() - started < 40000) {
      const dx = t.at[0] - w.x, dz = t.at[2] - w.z;
      far = Math.hypot(dx, dz);
      if (far <= t.near) { why = null; break; }
      const off = wrap(w.yaw - Math.atan2(-dx, -dz));
      if (Math.abs(off) > 0.03) await moveBy(p, Math.max(-0.6, Math.min(0.6, off)) / PER_PIXEL / sens, 0);
      if (far < best - 0.25) { best = far; since = Date.now(); jumps = 0; }
      else if (Date.now() - since > 900) {
        if (++jumps > 3) { why = 'something is in the way'; break; }
        since = Date.now();
        await p.page.keyboard.press('Space');
      }
      await sleep(60);
      w = await where(p);
      if (!w || w.open || w.mode === 'travel') { why = w?.mode === 'travel' ? 'the journey to another world began' : 'something opened on the screen'; break; }
    }
  } finally { await p.page.keyboard.up('w'); if (run) await p.page.keyboard.up('Shift'); }
  return why ? `stopped ${far.toFixed(1)} m short of ${t.what}: ${why}` : `reached ${t.what} in ${((Date.now() - started) / 1000).toFixed(1)} s`;
}

const QUICK = 100;                                                   // the finger of tap and swipe: the held ones have smaller numbers

/** Tells the page about fingers. touchStart and touchMove want all that are on the glass, touchEnd those that leave it, or none for all. */
async function glass(p, type, ids = [...p.fingers.keys()]) {
  p.cdp ??= await p.context.newCDPSession(p.page);
  await p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: ids.map(id => { const [x, y] = p.fingers.get(id); return { id, x, y }; }) });
}
const putDown = (p, id, at) => { p.fingers.set(id, at); return glass(p, 'touchStart'); };
async function lift(p, id) { try { await glass(p, 'touchEnd', [id]); } finally { p.fingers.delete(id); } }
async function slide(p, id, to, ms) {
  const a = p.fingers.get(id), steps = Math.max(1, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) { await sleep(16); p.fingers.set(id, [a[0] + (to[0] - a[0]) * i / steps, a[1] + (to[1] - a[1]) * i / steps]); await glass(p, 'touchMove'); }
}
/** One finger that comes, moves from a to b in ms, stays for hold ms and goes. Fingers that are held stay where they are. */
async function finger(p, a, b, ms, hold = 0) {
  await putDown(p, QUICK, a);
  try { await slide(p, QUICK, b, ms); await sleep(hold); } finally { await lift(p, QUICK); }
}

/** "finger 1 down 120 300", "finger 1 move 120 230 [ms]", "finger 1 up": it stays on the glass until it is lifted, also between two calls. */
async function heldFinger(p, [n, what, x, y, ms]) {
  const id = num(n);
  if (!Number.isInteger(id) || id < 0 || id >= QUICK) throw new Error(`a finger has a number from 0 to ${QUICK - 1}, for example: finger 1 down 120 300`);
  if (!p.touch) throw new Error('open the session with --touch');
  if (!['down', 'move', 'up'].includes(what)) throw new Error('a finger can go down, move and up');
  if (what === 'down' ? p.fingers.has(id) : !p.fingers.has(id)) throw new Error(what === 'down' ? `finger ${id} is on the glass already` : `finger ${id} is not on the glass: finger ${id} down <x> <y>`);
  if (what === 'up') await lift(p, id);
  else {
    if (x === undefined || y === undefined) throw new Error(`finger ${id} ${what} needs a place: finger ${id} ${what} <x> <y>`);
    const at = [num(x), num(y)];
    if (what === 'down') await putDown(p, id, at); else await slide(p, id, at, num(ms, 160));
  }
  await sleep(40);
}

// ── the gamepad ─────────────────────────────────────────────────────────
const STICKS = { left: 0, right: 2 }, PRINTED = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'LS', 'RS'];
/** "A" and "0" are the same button. */
const partOf = part => { const i = PRINTED.indexOf(String(part).toUpperCase()); return i < 0 ? part : String(i); };
const padSet = (p, kind, i, v) => p.page.evaluate(([kind, i, v]) => {
  const g = window.__drive.pad;
  if (!g) throw new Error('open the session with --pad');
  if (kind === 'axis') g.axes[i] = v; else g.buttons[i] = { pressed: v > 0, touched: v > 0, value: v };
  g.timestamp = performance.now();
}, [kind, i, v]);
/** Puts a button (0 to 16) down or lets it go, or pushes a stick (left, right) and lets it back to the middle. */
async function padPart(p, part, down, x, y) {
  if (part in STICKS) {
    await padSet(p, 'axis', STICKS[part], down ? num(x, 0) : 0);
    await padSet(p, 'axis', STICKS[part] + 1, down ? num(y, 0) : 0);
  } else {
    const i = Number(part);
    if (!Number.isInteger(i) || i < 0 || i > 16) throw new Error(`a gamepad has the buttons ${PRINTED.join(' ')}, or 0 to 16, and the sticks left and right, not "${part}"`);
    await padSet(p, 'button', i, down ? 1 : 0);
  }
}
async function pad(p, args) {
  const a = args.map((v, i) => (i < 2 ? partOf(v) : v));
  if (a[0] === 'hold') {
    if (a[1] === undefined) throw new Error('pad hold needs a button or a stick: pad hold 0, pad hold left 0 -1');
    await padPart(p, a[1], true, a[2], a[3]);
    p.pads.add(a[1]);
  } else if (a[0] === 'release') {
    for (const part of a[1] === undefined ? [...p.pads] : [a[1]]) { await padPart(p, part, false); p.pads.delete(part); }
  } else {
    if (a[0] === undefined) throw new Error('pad needs a button or a stick: pad 0, pad left 0 -1 800');
    const stick = a[0] in STICKS;
    await padPart(p, a[0], true, a[1], a[2]);
    await sleep(stick ? num(a[3], 500) : num(a[1], 90));
    await padPart(p, a[0], false);
    p.pads.delete(a[0]);
  }
  await sleep(60);
}

export const picture = async (p, s, name) => {
  const file = path.join(folderOf(s), `${String(++s.count).padStart(3, '0')}-${(name ?? 'shot').replace(/[^\w-]+/g, '-')}.jpg`);
  await p.page.screenshot({ path: file, type: 'jpeg', quality: 82 });
  s.sheet.push({ file, label: `${p.name}: ${name ?? 'shot'}` });
  return file;
};

/** All pictures since the last sheet on one page: one look instead of ten. */
export async function sheet(s, name = 'sheet', cols) {
  const list = s.sheet.splice(0);
  if (!list.length) throw new Error('there are no pictures since the last sheet');
  const n = cols ?? (list.length <= 4 ? Math.min(2, list.length) : 3), wide = n === 1 ? 1600 : n === 2 ? 800 : 620;
  const context = await s.browser.newContext({ viewport: { width: n * wide, height: 300 } }), page = await context.newPage();
  try {
    const box = ({ file, label }) => `<figure><img src="data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}"><figcaption>${label.replace(/[<&]/g, '')}</figcaption></figure>`;
    await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${n},1fr);gap:4px;background:#000}figure{margin:0}img{width:100%;display:block}figcaption{font:14px sans-serif;color:#fff;padding:2px 6px}</style>${list.map(box).join('')}`, { waitUntil: 'load' });
    const file = path.join(folderOf(s), `${String(++s.count).padStart(3, '0')}-${name.replace(/[^\w-]+/g, '-')}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 84, fullPage: true });
    return `${rel(file)}  (${list.map(l => l.label).join(' | ')})`;
  } finally { await context.close(); }
}

/** Clicks the control a person would click, or taps it. Answers what was hit: { kind, label, x, y, scrolled, disabled, by: what lay over it }. */
export async function press(p, text) {
  const f = await p.page.evaluate(t => window.__drive.find(t), text);
  if (f.missing) throw new Error(`nothing on the screen says "${text}". There is: ${f.near.join(' / ') || 'no control at all'}`);
  if (p.touch && p.fingers.size) await finger(p, [f.x, f.y], [f.x, f.y], 16, 60); else if (p.touch) await p.page.touchscreen.tap(f.x, f.y); else { p.mouse = [f.x, f.y]; await p.page.mouse.move(f.x, f.y); await sleep(60); await p.page.mouse.click(f.x, f.y, { delay: 50 }); }
  await sleep(120);
  return f;
}

// ── the commands ────────────────────────────────────────────────────────
const COMMANDS = {
  shot: ['shot [name]', 'saves a picture and says where', async (p, [name], s) => rel(await picture(p, s, name))],
  strip: ['strip <count> <ms>', 'several pictures in a row, for things that move', async (p, [n, ms], s) => { for (let i = 0; i < num(n, 4); i++) { await picture(p, s, `strip-${i + 1}`); await sleep(num(ms, 250)); } return 'use "sheet" to see them'; }],
  sheet: ['sheet [name] [columns]', 'one page with all pictures taken since the last sheet: open this instead of the single ones', (p, [name, cols], s) => sheet(s, name, cols && num(cols))],
  read: ['read [lines]', 'the screen as text: words, buttons with their place, fields, what is covered', async (p, [n]) => { const all = await p.page.evaluate(() => window.__drive.read()), max = num(n, 80); return [...all.slice(0, max), ...(all.length > max ? [`... and ${all.length - max} more lines (read 300)`] : [])]; }],
  key: ['key <key> [ms]', 'presses a key, or several like Shift+w, and holds them', async (p, [k, ms]) => { const list = k.length > 1 ? k.split('+').map(keyOf) : [keyOf(k)]; for (const x of list) await p.page.keyboard.down(x); await sleep(num(ms, 70)); for (const x of list.reverse()) await p.page.keyboard.up(x); await sleep(40); }],
  hold: ['hold <key>', 'keeps a key down until "release"', async (p, [k]) => { await p.page.keyboard.down(keyOf(k)); }],
  release: ['release <key>', '', async (p, [k]) => { await p.page.keyboard.up(keyOf(k)); }],
  type: ['type "<text>"', 'types into the field that has the focus', async (p, args) => { await p.page.keyboard.type(args.join(' '), { delay: 25 }); }],
  press: ['press "<words on a button>"', 'clicks the control a person would click, or taps it on a phone', async (p, args) => {
    const f = await press(p, args.join(' '));
    return `${f.kind} "${f.label}" at ${f.x},${f.y}${f.scrolled ? ', after scrolling to it' : ''}${f.disabled ? ', IT IS DISABLED' : ''}${f.by ? `, BUT ${f.by} LIES OVER IT and got the click` : ''}${p.fingers.size ? '. Another finger is down: as on a real phone that is a touch, but no click' : ''}`;
  }],
  click: ['click [x y] [left|right|middle] [ms]', 'without a place: where the crosshair or the mouse is', async (p, args) => {
    const xy = args.length >= 2 && Number.isFinite(+args[0]) && Number.isFinite(+args[1]) ? [+args.shift(), +args.shift()] : null, button = /^(left|right|middle)$/.test(args[0] ?? '') ? args.shift() : 'left';
    if (xy) { p.mouse = xy; await p.page.mouse.move(...xy); await sleep(40); }
    await p.page.mouse.down({ button }); await sleep(num(args[0], 60)); await p.page.mouse.up({ button }); await sleep(60);
  }],
  drag: ['drag <x1> <y1> <x2> <y2> [ms]', 'with the left button, for sliders and lists', async (p, a) => { const [x1, y1, x2, y2] = a.slice(0, 4).map(v => num(v)); await p.page.mouse.move(x1, y1); await p.page.mouse.down(); await p.page.mouse.move(x2, y2, { steps: Math.max(4, Math.round(num(a[4], 300) / 16)) }); await p.page.mouse.up(); p.mouse = [x2, y2]; }],
  wheel: ['wheel <notches>', 'positive is down', async (p, [n]) => { const k = num(n, 1); for (let i = 0; i < Math.abs(k); i++) { await p.page.mouse.wheel(0, Math.sign(k) * 100); await sleep(90); } }],
  turn: ['turn <degrees right> [degrees up]', 'turns the head with the mouse; the first time it clicks into the world', async (p, [r, u]) => { const w = await turn(p, num(r), num(u, 0)); return `now looking ${Math.round(w.pitch / RAD)}° up`; }],
  face: ['face <x y z | name>', 'looks at a point, a player or a thing', async (p, args) => {
    const t = await target(p, args), b = await p.page.evaluate(at => window.__drive.bearing(at), [t.at[0], t.at[1] ?? 0, t.at[2]]), w = await where(p);
    const above = args.length > 2 && Number.isFinite(+args[0]) ? 0 : 1;                        // of a thing or a person that is named: a metre above the ground they stand on
    await turn(p, b.right, t.at[1] === null ? 0 : Math.atan2(b.up + above - 1.6, b.far) / RAD - w.pitch / RAD);
    // The eyes look there now. A person puts the crosshair on it, and over the shoulder that is a little more.
    for (let i = 0; i < 4 && t.at[1] !== null; i++) {
      await sleep(120);
      const off = await p.page.evaluate(at => window.__drive.beside(at), [t.at[0], t.at[1] + above, t.at[2]]);
      if (Math.abs(off.right) < 0.8 && Math.abs(off.up) < 0.8) break;
      await turn(p, off.right, off.up);
    }
    return `${t.what}, ${b.far.toFixed(1)} m away`;
  }],
  walk: ['walk <x z | name> [run]', 'walks there with real keys, jumps over a step, says when something is in the way', (p, args) => walk(p, args)],
  around: ['around [metres]', 'what stands near you: players, things to use, machines', async (p, [r]) => {
    const list = await p.page.evaluate(m => window.__drive.things(m), num(r, 25)), rows = new Map();
    for (const t of list) { const row = rows.get(t.what) ?? { n: 0, t }; row.n++; rows.set(t.what, row); }
    return rows.size ? [...rows.values()].slice(0, 40).map(({ n, t }) => `${t.far.toFixed(0).padStart(4)} m ${side(t.right).padEnd(11)} ${t.what}${t.text ? ` "${String(t.text).slice(0, 40)}"` : ''}${n > 1 ? ` and ${n - 1} more` : ''}  at ${t.at.map(v => v.toFixed(1)).join(' ')}`) : 'nothing';
  }],
  wait: ['wait <ms>', '', (p, [ms]) => sleep(Math.min(num(ms, 500), 60000))],
  until: ['until "<words>" [ms]', 'waits until the screen says this', async (p, args) => {
    const ms = args.length > 1 && Number.isFinite(+args.at(-1)) ? +args.pop() : 15000, text = args.join(' ').toLowerCase(), t0 = Date.now();
    for (;;) {
      if ((await p.page.evaluate(() => window.__drive.read())).join('\n').toLowerCase().includes(text)) return `after ${Date.now() - t0} ms`;
      if (Date.now() - t0 > ms) throw new Error(`"${text}" did not appear within ${ms} ms`);
      await sleep(100);
    }
  }],
  fps: ['fps [ms]', 'measures how smooth it runs right now', async (p, [ms]) => { const list = await p.page.evaluate(m => window.__drive.frames(m), num(ms, 2000)), st = await p.page.evaluate(() => { const s = window.app.engine.stats(); return { calls: s.calls, triangles: s.triangles, cpu: s.cpuMs, gpu: s.gpuMs }; }); return `${list.length} frames, median ${pct(list, 0.5).toFixed(1)} ms, 95th percentile ${pct(list, 0.95).toFixed(1)}, worst ${Math.max(...list).toFixed(0)}; ${st.calls} draw calls, ${st.triangles} triangles, processor ${st.cpu?.toFixed?.(1)} ms, graphics ${st.gpu?.toFixed?.(1)} ms`; }],
  tap: ['tap <x> <y> [ms]', 'a finger on a phone (--touch)', (p, [x, y, ms]) => finger(p, [num(x), num(y)], [num(x), num(y)], 16, num(ms, 60))],
  swipe: ['swipe <x1> <y1> <x2> <y2> [ms] [hold ms]', 'a finger that moves and may stay, for the stick and for looking around', (p, a) => finger(p, [num(a[0]), num(a[1])], [num(a[2]), num(a[3])], num(a[4], 200), num(a[5], 0))],
  finger: ['finger <n> down <x> <y>  |  finger <n> move <x> <y> [ms]  |  finger <n> up', 'a finger that stays until it goes up, also between two calls: several at once, and tap, swipe and press beside them (--touch)', heldFinger],
  pad: ['pad <button 0-16> [ms]  |  pad left|right <x> <y> [ms]  |  pad hold <button>  |  pad hold left|right <x> <y>  |  pad release [button|left|right]', 'a gamepad (--pad): A or 0, B or 1, X or 2, Y or 3, LB RB LT RT BACK START LS RS, 12 to 15 the cross; sticks from -1 to 1, up is -1. hold keeps it down while you do something else, release alone lets go of everything', pad],
  size: ['size <width>x<height>', 'changes the window', async (p, [v]) => { const [, w, h] = /^(\d+)x(\d+)$/.exec(v) ?? []; if (!w) throw new Error('size needs something like 1280x720'); p.size = [+w, +h]; await p.page.setViewportSize({ width: +w, height: +h }); await sleep(300); }],
  join: ['join <name> [world | title]', 'another player comes in, to the city if nothing is said. Then begin a command with "Bob:" to play for them', async (p, [name, world], s) => { const q = await enter(s, name, world === 'title' ? {} : { as: name, world }); return `${name} is here after ${q.loadMs} ms`; }],
  leave: ['leave', 'this player closes the page', async (p, args, s) => { await p.context.close(); s.players.delete(p.name); }],
  reload: ['reload', 'the player presses F5', async p => { if (p.fingers.size) { await glass(p, 'touchEnd', []); p.fingers.clear(); } p.pads.clear(); await p.page.reload({ waitUntil: 'commit' }); await started(p); }],
  line: ['line <ms>', 'the network of this player is gone for that long', async (p, [ms]) => { await p.context.setOffline(true); await sleep(num(ms, 3000)); await p.context.setOffline(false); }],
  server: ['server restart | kill | stop | start', 'kill: like a power cut', async (p, [what], s) => {
    if (!s.server) throw new Error('this session uses the server of another one');
    const { port } = s.server;
    if (what === 'kill') { s.server.child.kill('SIGKILL'); await s.server.exited; } else if (what !== 'start') await s.server.stop({ back: what === 'restart' });
    if (what === 'stop' || what === 'kill') return 'the server is gone. Bring it back with: server start';
    s.server = await startServer({ port, only: s.opts.only, data: s.data });
    s.url = s.server.url;
    return 'the server runs again';
  }],
  log: ['log [lines]', 'the last lines of the server', (p, [n], s) => s.server ? s.server.tail(num(n, 20)).split('\n') : 'this session uses the server of another one'],
  js: ['js <expression>', 'looks something up in the page, for example: js app.store.get(\'coins\'). For looking only', async (p, args, s, raw) => { const v = await p.page.evaluate(`(async () => { const app = window.app; return (${raw}); })()`); return (typeof v === 'string' ? v : JSON.stringify(v) ?? 'undefined').slice(0, 3000); }],
};

// ── the session, a process of its own ───────────────────────────────────
async function started(p) {
  await p.page.waitForFunction(() => window.QL_READY === true || window.app?.store?.get?.('mode') === 'title' || document.getElementById('ql-halt'), null, { timeout: 90000, polling: 100 });
  const halt = await p.page.evaluate(() => document.getElementById('ql-halt')?.innerText);
  if (halt) throw new Error(`the page gave up: ${halt}`);
}

/** A new player with an own browser context: at the title screen, or at once in a world when `as` is given. */
export async function enter(s, name, { as, world } = {}) {
  if (s.players.has(name)) throw new Error(`${name} is here already`);
  if (s.players.size && !await roomForPage(60000)) throw new Error(FULL);
  const { opts } = s, [width, height] = opts.size, t0 = Date.now();
  const context = await s.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: opts.calm ? 'reduce' : 'no-preference', ...(opts.touch && { hasTouch: true, isMobile: true }) });
  const page = await context.newPage(), p = { name, context, page, size: [width, height], mouse: [width / 2, height / 2], edges: context.browser().browserType().name() === 'firefox', touch: opts.touch, fingers: new Map(), pads: new Set(), errors: [] };
  page.on('pageerror', err => p.errors.push(`uncaught ${err.stack || err.message}`));
  page.on('crash', () => p.errors.push('the page crashed'));
  page.on('response', r => {
    if (r.status() >= 400) r.text().catch(() => '').then(text => p.errors.push(`refused: ${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '')} with ${r.status()} ${text.slice(0, 200)}`));
  });
  const known = as ? /^Failed to load resource: the server responded|was preloaded using link preload/ : /^Failed to load resource: the server responded/;          // said better above; without a title its icon is not needed
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !known.test(m.text())) p.errors.push(`${m.type()}: ${m.text()}`); });
  await page.addInitScript(eyes, { pad: opts.pad });
  const url = new URL('/', s.url), q = url.searchParams;
  q.set('mute', '1');                                                // never through the speakers of this computer
  q.set('q', opts.quality);
  if (as) q.set('auto', as);
  if (as && world) q.set('world', world);
  try {
    await page.goto(url.href, { waitUntil: 'commit', timeout: 30000 });
    await started(p);
  } catch (err) {
    const file = path.join(folderOf(s), 'failed.jpg');
    await page.screenshot({ path: file, type: 'jpeg', timeout: 5000 }).catch(() => {});
    await context.close();
    throw new Error(`${err.message}\n${p.errors.join('\n')}\nWhat it looked like: ${rel(file)}`);
  }
  p.loadMs = Date.now() - t0;
  s.players.set(name, p);
  return p;
}

/** What a person would have noticed since the last command. */
async function report(p, say, several) {
  const tag = several ? `${p.name}: ` : '';
  const got = await p.page.evaluate(() => window.__drive?.take?.()).catch(() => null), w = await where(p).catch(() => null);
  if (got?.news.length) { say(`${tag}appeared:`); for (const n of got.news.slice(-14)) say(`  ${n}`); }
  const sounds = Object.entries(got?.sounds ?? {});
  if (sounds.length) say(`${tag}heard: ${sounds.map(([id, n]) => n > 1 ? `${id} x${n}` : id).join(', ')}`);
  if (p.errors.length) { say(`${tag}WENT WRONG IN THE PAGE:`); for (const e of [...new Set(p.errors.splice(0))].slice(0, 8)) say(`  ${e.slice(0, 700)}`); }
  const still = [...[...p.fingers].map(([id, at]) => `finger ${id} at ${at.map(Math.round).join(',')}`), ...[...p.pads].map(b => (b in STICKS ? `the ${b} stick` : `button ${PRINTED[b] ?? b} of the gamepad`))];
  if (still.length) say(`${tag}still held: ${still.join(', ')}`);
  if (!w) return say(`${tag}the game has not started`);
  const at = w.world && Number.isFinite(w.x) ? `${w.world} at ${w.x.toFixed(1)} ${w.y.toFixed(1)} ${w.z.toFixed(1)}, ${w.move}${w.grounded ? '' : ', in the air'}` : w.mode;
  say(`${tag}now: ${at}${w.mode && w.mode !== 'play' ? `, mode ${w.mode}` : ''}${w.open ? ', something is open on the screen' : ''}${w.prompt ? `, prompt "${w.prompt}"` : ''}${w.online === false ? ', NOT CONNECTED' : ''}`);
}

/** Does one line for one player and answers what the command has to say. */
export async function command(s, p, text) {
  const [word, ...args] = words(text), found = COMMANDS[word];
  if (!found) throw new Error(`there is no command "${word}". There are: ${Object.keys(COMMANDS).join(' ')}`);
  if (!p) throw new Error('nobody is left in this session');
  return found[2](p, args, s, text.slice(word.length).trim());
}

async function run(s, list, say) {
  let late = 0;
  const release = await takeTurn(() => { late = setTimeout(() => say('Three browsers are drawing already. Waiting for a turn, that can take minutes.'), WAIT_NOTE_MS); }).finally(() => clearTimeout(late)), pages = () => [...s.players.values()].filter(p => !p.page.isClosed());
  const all = on => Promise.all(pages().map(p => p.page.evaluate(v => window.__drive?.hold(v), on).catch(() => {})));
  try {
    await all(false);
    await sleep(120);
    for (const line of list) {
      const named = /^([^\s:]+):\s+(.*)$/s.exec(line), who = named && s.players.has(named[1]) ? named[1] : null, text = who ? named[2] : line;
      say(`> ${line}`);
      const out = await command(s, who ? s.players.get(who) : s.players.values().next().value, text);
      for (const l of out === undefined ? [] : [out].flat()) say(`  ${l}`);
    }
  } catch (err) {
    say(`  STOPPED: ${err.message.split('\n    at ')[0]}`);
  } finally {
    for (const p of pages()) await report(p, say, s.players.size > 1).catch(err => say(`  ${err.message}`));
    await all(true);
    release();
  }
}

async function daemon(id, opts) {
  const token = randomBytes(16).toString('hex'), file = fileOf(id), folder = path.join(DIR, id);
  const note = more => fs.writeFileSync(file, JSON.stringify({ pid: process.pid, token, ...more }));
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  fs.mkdirSync(folder, { recursive: true });
  const s = { id, opts, players: new Map(), count: 0, sheet: [], server: null, browser: null, url: null, data: null };
  let closing = null, queue = Promise.resolve(), idle;
  const leave = () => closing ??= (async () => {
    clearTimeout(idle);
    fs.rmSync(file, { force: true });
    await s.browser?.close().catch(() => {});
    await s.server?.stop();
    if (s.data && !opts.data) fs.rmSync(s.data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    process.exit(0);
  })();
  const touch = () => { clearTimeout(idle); idle = setTimeout(leave, opts.keep * 60000); };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, leave);
  try {
    if (LOCAL.test(opts.join ?? '')) s.url = opts.join;
    else if (opts.join) s.url = JSON.parse(fs.readFileSync(fileOf(opts.join), 'utf8')).url;
    else {
      s.data = opts.data ? path.resolve(opts.data) : path.join(TMP, 'data', `drive-${id}-${process.pid}`);     // kept while the session lives, so that the server can be restarted
      fs.mkdirSync(s.data, { recursive: true });
      s.server = await startServer({ only: opts.only, data: s.data });
      s.url = s.server.url;
    }
    const release = await takeTurn();
    let first;
    try {
      s.browser = await launch();
      first = await enter(s, opts.as ?? 'Me', { as: opts.as, world: opts.world });
      await sleep(900);
      await first.page.evaluate(() => window.__drive.hold(true));
    } finally { release(); }
    const web = http.createServer(async (req, res) => {
      if (req.headers.authorization !== token) { res.writeHead(403).end(); return; }
      let body = '';
      for await (const part of req) body += part;
      const { list, close } = JSON.parse(body);
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      if (close) { res.end('closed\n'); leave(); return; }
      clearTimeout(idle);
      queue = queue.then(() => !res.destroyed && run(s, list, line => res.write(`${line}\n`))).catch(err => res.write(`${err.stack}\n`)).then(() => { res.end(); touch(); });
    });
    web.listen(0, '127.0.0.1', () => { note({ port: web.address().port, url: s.url, loadMs: first.loadMs }); touch(); });
  } catch (err) {
    note({ error: err.message });
    await s.browser?.close().catch(() => {});
    await s.server?.stop();
    process.exit(1);
  }
}

// ── the command line ────────────────────────────────────────────────────
const FULL = 'There is no memory for another page on this computer right now: too many are open, over all tools. Close every session you do not need, do something else for a few minutes, and try again.';
const alive = pid => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } };
const session = id => { try { const s = JSON.parse(fs.readFileSync(fileOf(id), 'utf8')); return alive(s.pid) ? s : null; } catch { return null; } };

const ask = (s, message) => new Promise((done, fail) => {
  const req = http.request({ host: '127.0.0.1', port: s.port, method: 'POST', headers: { authorization: s.token } }, res => {
    let text = '';
    res.setEncoding('utf8');
    res.on('data', d => { process.stdout.write(d); text += d; });
    res.on('end', () => done(text));
    res.on('error', fail);
  });
  req.on('error', fail);
  req.end(JSON.stringify(message));
});

const list = () => Object.values(COMMANDS).map(([form, text]) => (form.length > 45 ? `  ${form}\n${' '.repeat(48)}${text}` : `  ${form.padEnd(46)}${text}`)).join('\n');

if (isMain(import.meta.url)) await main(`${USAGE}\n\nCommands:\n${list()}\n\nOptions of open:`, SPEC, async opts => {
  const [first, second] = opts._;
  if (opts.daemon) return daemon(first, opts);
  if (!first) { console.log(`${help(USAGE, SPEC)}\nCommands:\n${list()}`); return 1; }
  if (first === 'open') {
    if (!/^[\w-]{1,30}$/.test(second ?? '')) throw new Error('A session needs a name of letters and digits, for example: node tools/drive.mjs open l07');
    if (session(second)) throw new Error(`The session ${second} is open already. Use it, or close it first.`);
    if (opts.join && !LOCAL.test(opts.join) && !session(opts.join)) throw new Error(`There is no open session ${opts.join} to join.`);
    if (!await roomForPage(90000)) throw new Error(FULL);
    fs.mkdirSync(DIR, { recursive: true });
    fs.rmSync(fileOf(second), { force: true });
    const log = fs.openSync(path.join(DIR, `${second}.log`), 'w');
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', fileURLToPath(import.meta.url), '--daemon', ...process.argv.slice(2).filter(a => a !== 'open')], { detached: true, stdio: ['ignore', log, log], windowsHide: true });
    let gone = false, told = false;
    child.once('exit', () => { gone = true; });
    child.unref();
    for (const from = Date.now(); Date.now() - from < OPEN_MS; await sleep(100)) {
      if (!told && Date.now() - from > 20000) { told = true; console.log(`Still opening. ${fs.readFileSync(path.join(DIR, `${second}.log`), 'utf8').trim()}`); }
      let s = null;
      try { s = JSON.parse(fs.readFileSync(fileOf(second), 'utf8')); } catch { /* not written yet */ }
      if (s?.error) { fs.rmSync(fileOf(second), { force: true }); throw new Error(s.error); }
      if (s?.port) { console.log(`The session ${second} is open: ${s.url}, on the screen after ${s.loadMs} ms. It closes itself after ${opts.keep} quiet minutes.\nPictures go to ${rel(path.join(DIR, second))}/. Commands: node tools/drive.mjs ${second}`); return 0; }
      if (gone) throw new Error(`The session ended while opening.\n${fs.readFileSync(path.join(DIR, `${second}.log`), 'utf8').slice(-2000)}`);
    }
    child.kill();                                                    // or it would open later, and nobody would close it
    throw new Error(`The session did not open within ${OPEN_MS / 60000} minutes.`);
  }
  const id = first === 'close' ? second : first, s = session(id);
  if (!s) throw new Error(`There is no open session "${id}". Open one: node tools/drive.mjs open ${id ?? 'me'}`);
  if (first === 'close') { await ask(s, { close: true }); for (let i = 0; i < 200 && alive(s.pid); i++) await sleep(100); return 0; }
  const commands = opts._.slice(1);
  if (!commands.length) { console.log(list()); return 0; }
  const text = await ask(s, { list: commands });
  return /^ {2}STOPPED: /m.test(text) ? 1 : 0;
});
