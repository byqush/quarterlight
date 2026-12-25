// What the platform says without being asked: toasts, banners, the fade over everything, the busy sign, and full-screen takeovers.
import { h, icon, safeMount, safeOff } from './ui-dom.js';

const TOAST_ICONS = { info: 'info', good: 'circle-check', warn: 'triangle-alert', bad: 'circle-alert', coin: null };
const MAX_TOASTS = 4;
const HURRY = 0.6;              // part of its time a message gets while others wait behind it and only one has room
const TONES = ['bulb', 'ember', 'rose', 'teal', 'ash'];
const STAGE_LIMIT = 30000;      // ms one sign may stay at most
const TRAVEL_LOOK = 200;
const SCENE_HOLD = 20000;       // ms a message waits at most for a scene to end
const FILM = /(^|\s)(cinema|worlds-igniting|worlds-falling)(\s|$)/;

/** True while a large panel lies in the middle, or one at the side leaves no room: whatever hangs over it covers its title and its tabs. */
const reading = root => /(^|\s)is-filled(\s|$)/.test(root.className) || (root.querySelector(':scope > .layer.is-panel')?.classList.contains('has-centre') ?? false);

/** True while a module shows a scene that must not be talked over. It says so with the class "cinema" on #ui; the coin ceremony has names of its own. */
export const filming = root => FILM.test(root.className);

/** What needs an answer first, then in the order in which it was said. */
export const nextToast = list => { const i = list.findIndex(t => t.kind === 'bad'); return list.splice(Math.max(0, i), 1)[0]; };

/** room(): how many messages may be seen at once. The answer carries fit(), to be called when that number may have changed. */
export function createToasts(lane, room = () => MAX_TOASTS) {
  const polite = h('div.toasts', { role: 'status', 'aria-live': 'polite' }), urgent = h('div.toasts', { role: 'alert' });
  lane.append(urgent, polite);
  const live = [], waiting = [], quiet = [];
  let look = 0;
  const ui = () => lane.closest('#ui') ?? lane, falling = () => ui().classList.contains('is-warping');      // the way from the title into the first world: the corner cannot be seen at all

  /** A scene is running: what is said in the corner waits until it is over, except bad news. */
  function later(t) {
    const at = quiet.length ? 0 : performance.now();
    quiet.push(t);
    if (at) look = setInterval(() => {
      if (falling() || (filming(ui()) && performance.now() - at < SCENE_HOLD)) return;
      clearInterval(look);
      for (const q of quiet.splice(0)) enter(q);
    }, TRAVEL_LOOK);
  }
  function enter(t) {
    waiting.push(t);
    if (waiting.length > 12) waiting.splice(Math.max(0, waiting.findIndex(w => w.kind !== 'bad')), 1);
    fit();
  }
  /** As many as there is room for. Where only one has room, bad news takes the place of the others, and they come back after it. */
  function fit() {
    const most = room();
    while (live.length > most) aside(live.findLast(t => t.kind !== 'bad') ?? live.at(-1));
    while (waiting.length && live.length < most) show(nextToast(waiting));
    const calm = live.length >= most && waiting.some(t => t.kind === 'bad') ? live.find(t => t.kind !== 'bad') : null;
    if (calm) { aside(calm); show(nextToast(waiting)); }
  }
  function aside(t) {
    live.splice(live.indexOf(t), 1);
    clearTimeout(t.timer);
    t.el.remove();
    t.el = t.badge = null;
    waiting.unshift(t);
  }

  function leave(t) {
    const i = live.indexOf(t);
    if (i < 0) return;
    live.splice(i, 1);
    clearTimeout(t.timer);
    t.el.classList.add('is-leaving');
    setTimeout(() => t.el.remove(), 200);
    fit();
  }
  const arm = t => { clearTimeout(t.timer); t.timer = setTimeout(leave, Math.max(t.text.split(/\s+/).length * 1000 / 3, room() === 1 && waiting.length ? t.ms * HURRY : t.ms), t); };       // a second for every three words, whoever waits

  function show(t) {
    t.badge = h('b.toast-count', { hidden: t.count < 2 }, `×${t.count}`);
    t.el = h('div.toast', { class: `is-${t.kind}`, onclick: () => leave(t), onpointerenter: () => clearTimeout(t.timer), onpointerleave: () => arm(t) },
      t.icon ? icon(t.icon) : h('span.coins', { 'aria-hidden': 'true' }), h('span.toast-text', null, t.text), t.badge);
    live.push(t);
    (t.kind === 'bad' ? urgent : polite).append(t.el);
    arm(t);
  }

  /** instead: the text of an earlier message that this one says better. */
  function toast(text, { kind = 'info', icon: name, ms, instead } = {}) {
    text = String(text ?? '').trim();
    if (!text) return;
    if (!(kind in TOAST_ICONS)) kind = 'info';
    if (instead) {
      for (const list of [waiting, quiet]) { const i = list.findIndex(t => t.text === instead); if (i >= 0) list.splice(i, 1); }
      const old = live.find(t => t.text === instead);
      if (old) leave(old);
    }
    const same = live.find(t => t.text === text && t.kind === kind) ?? [...waiting, ...quiet].find(t => t.text === text && t.kind === kind);
    if (same) {                                        // saying it five times does not make it five messages
      same.count++;
      if (same.el) { same.badge.hidden = false; same.badge.textContent = `×${same.count}`; arm(same); }
      return;
    }
    const t = { text, kind, icon: name ?? TOAST_ICONS[kind], ms: ms ?? Math.min(9000, 2600 + text.length * 45 + (kind === 'bad' ? 1500 : 0)), count: 1, timer: 0, el: null, badge: null };
    if (falling() || (kind !== 'bad' && filming(ui()))) later(t); else enter(t);
  }
  return Object.assign(toast, { fit });
}

/**
 * Signs over the world, one at a time. banner(title, opts) shows a lit marquee across the top of the screen.
 * banner(run), with a function instead of a title, lets another sign wait in the same line, so that two never cover each other: when it is its turn,
 * run({ layer, end, hold }) draws into layer and calls end() when it is over. hold() says that it still stands there and is read: without that a turn ends after
 * STAGE_LIMIT, and the next sign would lie on it. The answer to both is a function that takes the sign away, while it waits or while it hangs.
 */
export function createBanners(layer, root) {
  const queue = [];
  let now = null, timer = 0;

  function next() {
    clearTimeout(timer);
    const covered = root.dataset.mode === 'travel' || filming(root) || reading(root);      // nobody sees a sign behind the curtain, and nobody wants one in front of a scene or a page
    now = covered ? null : queue.shift() ?? null;
    if (covered && queue.length) timer = setTimeout(next, TRAVEL_LOOK);
    root.classList.toggle('has-banner', Boolean(now));
    if (!now) return;
    const turn = now;
    turn.end = () => { if (now === turn) next(); };
    const hold = () => { if (now === turn) { clearTimeout(timer); timer = setTimeout(turn.end, STAGE_LIMIT); } };                      // whoever forgets to leave is not waited for
    hold();
    try { turn.run({ layer, end: turn.end, hold }); } catch (err) { console.error('[ui] A sign could not be shown', err); turn.end(); }
  }

  function stage(run) {
    const turn = { run, end: null };
    queue.push(turn);
    if (!now && queue.length === 1) next();
    return () => {
      const i = queue.indexOf(turn);
      if (i >= 0) queue.splice(i, 1); else turn.end?.();
    };
  }

  function show({ title, sub, tone, ms }, { layer: place, end }) {
    const el = h('div.banner', { class: `tone-${tone}`, role: 'status', style: { '--chars': String(Math.max(8, [...title].length)) } },
      h('i.bulbs.chase', { 'aria-hidden': 'true' }), h('div.banner-face', null, h('strong.banner-title', null, title), sub ? h('span.banner-sub', null, sub) : null), h('i.bulbs.chase', { 'aria-hidden': 'true' }));
    place.append(el);
    const timers = [setTimeout(() => el.classList.add('is-leaving'), ms), setTimeout(() => { el.remove(); end(); }, ms + 320)];
    return () => { timers.forEach(clearTimeout); el.remove(); };
  }

  return function banner(title, { sub = '', tone = 'bulb', ms = 3800 } = {}) {
    if (typeof title === 'function') return stage(title);
    const b = { title: String(title), sub: String(sub ?? ''), tone: TONES.includes(tone) ? tone : 'bulb', ms: Math.min(STAGE_LIMIT - 1000, Math.max(800, Number(ms) || 3800)) };
    let down = null;
    const off = stage(turn => { down = show(b, turn); });
    return () => { down?.(); off(); };
  };
}

export function createFade(layer) {
  const el = h('div.fade', { 'aria-hidden': 'true' });
  layer.append(el);
  let done = null, timer = 0;

  /** 1 covers the screen, 0 clears it. A later call takes over, and the earlier promise ends with it. */
  return function fade(to, ms = 400, color = '') {
    clearTimeout(timer);
    done?.();
    if (color) el.style.backgroundColor = color; else if (to) el.style.backgroundColor = '';
    el.classList.toggle('is-shut', to > 0);
    el.style.transitionDuration = `${ms}ms`;
    void el.offsetWidth;                                // start from where it is now
    el.style.opacity = to ? '1' : '0';
    return new Promise(resolve => {
      done = resolve;
      timer = setTimeout(() => { done = null; resolve(); }, ms);
    });
  };
}

/** A small sign with a turning coin. It waits a moment before it shows, so quick work never flickers. */
export function createBusy(layer) {
  const text = h('span.busy-text');
  const el = h('div.busy', { role: 'status', hidden: true }, h('i.coin-turn', { 'aria-hidden': 'true' }), text);
  layer.append(el);
  let timer = 0;
  return function busy(on, words = 'One moment') {
    clearTimeout(timer);
    if (!on) { el.hidden = true; return; }
    text.textContent = words;
    if (el.hidden) timer = setTimeout(() => { el.hidden = false; }, 180);
  };
}

/** Full-screen takeovers, for a cabinet you play on or the title. The last one opened gets the focus. */
export function createScreens(app, layer, changed) {
  const open = new Map();        // id -> { el, off }

  function screen(id, mount) {
    const old = open.get(id);
    if (old) {
      open.delete(id);
      safeOff(app, `The screen "${id}"`, old.off);
      old.el.remove();
    }
    if (mount) {
      const el = h('div.takeover', { id: `screen-${id.replace(/[^\w-]/g, '-')}`, tabindex: '-1' }), rec = { el, off: null };
      open.set(id, rec);
      layer.append(el);
      rec.off = safeMount(app, `The screen "${id}"`, mount, el);
      if (el.isConnected && !el.contains(document.activeElement)) (el.querySelector('[data-autofocus]') ?? el).focus({ preventScroll: true });
    }
    if (old || mount) changed();
  }

  return {
    screen,
    any: () => open.size > 0,
    top: () => [...open.values()].at(-1)?.el ?? null,
    /** Escape on a takeover: its element gets a cancelable "escape" event. Returns true when somebody dealt with it. */
    escape() { const el = this.top(); return el ? !el.dispatchEvent(new CustomEvent('escape', { cancelable: true })) : false; },
  };
}
