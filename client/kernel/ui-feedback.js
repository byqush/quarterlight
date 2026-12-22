// What the platform says without being asked: toasts, banners, the fade over everything, the busy sign, and full-screen takeovers.
import { h, icon, safeMount, safeOff } from './ui-dom.js';

const TOAST_ICONS = { info: 'info', good: 'circle-check', warn: 'triangle-alert', bad: 'circle-alert', coin: null };
const MAX_TOASTS = 4;
const TONES = ['bulb', 'ember', 'rose', 'teal', 'ash'];

export function createToasts(lane) {
  const polite = h('div.toasts', { role: 'status', 'aria-live': 'polite' }), urgent = h('div.toasts', { role: 'alert' });
  lane.append(urgent, polite);
  const live = [], waiting = [];

  function leave(t) {
    const i = live.indexOf(t);
    if (i < 0) return;
    live.splice(i, 1);
    clearTimeout(t.timer);
    t.el.classList.add('is-leaving');
    setTimeout(() => t.el.remove(), 200);
    while (waiting.length && live.length < MAX_TOASTS) show(waiting.shift());
  }
  const arm = t => { clearTimeout(t.timer); t.timer = setTimeout(leave, t.ms, t); };

  function show(t) {
    t.badge = h('b.toast-count', { hidden: t.count < 2 }, `×${t.count}`);
    t.el = h('div.toast', { class: `is-${t.kind}`, onclick: () => leave(t), onpointerenter: () => clearTimeout(t.timer), onpointerleave: () => arm(t) },
      t.icon ? icon(t.icon) : h('span.coins', { 'aria-hidden': 'true' }), h('span.toast-text', null, t.text), t.badge);
    live.push(t);
    (t.kind === 'bad' ? urgent : polite).append(t.el);
    arm(t);
  }

  return function toast(text, { kind = 'info', icon: name, ms } = {}) {
    text = String(text ?? '').trim();
    if (!text) return;
    if (!(kind in TOAST_ICONS)) kind = 'info';
    const same = live.find(t => t.text === text && t.kind === kind) ?? waiting.find(t => t.text === text && t.kind === kind);
    if (same) {                                        // saying it five times does not make it five messages
      same.count++;
      if (same.el) { same.badge.hidden = false; same.badge.textContent = `×${same.count}`; arm(same); }
      return;
    }
    const t = { text, kind, icon: name ?? TOAST_ICONS[kind], ms: ms ?? Math.min(9000, 2600 + text.length * 45 + (kind === 'bad' ? 1500 : 0)), count: 1, timer: 0, el: null, badge: null };
    if (live.length < MAX_TOASTS) show(t);
    else { waiting.push(t); if (waiting.length > 12) waiting.shift(); }
  };
}

/** Big moments, one at a time: a lit marquee across the top of the screen. */
export function createBanners(layer, root) {
  const queue = [];
  let busy = false;

  function next() {
    const b = queue.shift();
    root.classList.toggle('has-banner', Boolean(b));
    busy = Boolean(b);
    if (!b) return;
    const el = h('div.banner', { class: `tone-${b.tone}`, role: 'status', style: { '--chars': String(Math.max(8, [...b.title].length)) } },
      h('i.bulbs.chase', { 'aria-hidden': 'true' }), h('div.banner-face', null, h('strong.banner-title', null, b.title), b.sub ? h('span.banner-sub', null, b.sub) : null), h('i.bulbs.chase', { 'aria-hidden': 'true' }));
    layer.append(el);
    setTimeout(() => el.classList.add('is-leaving'), b.ms);
    setTimeout(() => { el.remove(); next(); }, b.ms + 320);
  }

  return function banner(title, { sub = '', tone = 'bulb', ms = 3800 } = {}) {
    queue.push({ title: String(title), sub: String(sub ?? ''), tone: TONES.includes(tone) ? tone : 'bulb', ms: Math.max(800, ms) });
    if (!busy) next();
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
