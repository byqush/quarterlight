// The settings panel draws itself from what every part and module defined in app.settings and app.input. Changes apply at once.
// A definition may carry sample(el) -> off: a small live picture under the row that shows what the setting does.
import { h, icon, paintRange, safeMount, safeOff } from './ui-dom.js';
import { field } from './ui-dialog.js';
import { PAD_BUTTONS, keyLabel, padLabel } from './player-keys.js';
import { deviceOf, signOf } from './ui-signs.js';

const FIRST = ['Picture', 'Graphics', 'Sound', 'Audio', 'Controls', 'Camera', 'Interface', 'Comfort'];   // the rest follows as it was defined
const KEYS = 'Keys', PAD = 'Gamepad';
const BINDINGS = 'input.bindings';                      // where app.input keeps the player's own keys
const STICK = new Set(['forward', 'back', 'left', 'right']);     // on a gamepad these are the left stick, whatever else is chosen
const PAD_WIDE = '10rem';
/** Pressing a stick is not moving it. */
export const padName = b => ({ LS: 'Press left stick', RS: 'Press right stick' })[b] ?? padLabel(b);
const PATIENCE = 12000;                                 // ms to press the new key before everything stays as it was

/** A slider's value in words: shares as percent, whole steps as they are. */
function readable(d, v) {
  if (d.unit) return `${Math.round(v * 100) / 100} ${d.unit}`;
  if ((d.min ?? 0) >= 0 && (d.max ?? 1) <= 2 && (d.step ?? 0.01) < 1) return `${Math.round(v * 100)}%`;
  return String(Math.round(v * 100) / 100);
}

/**
 * Actions that share a key or a gamepad button with this one because the player chose so. Pairs that share one from the start do it on purpose:
 * they never apply at the same moment. own: the saved bindings by action id. Returns [{ label, on }], on is the key or button.
 */
export function doubles(actions, action, own = {}) {
  const out = [], mine = own[action.id];
  for (const a of actions) {
    if (a.id === action.id || a.hidden) continue;
    const theirs = own[a.id];
    for (const key of action.keys) if (a.keys.includes(key) && (mine?.keys || theirs?.keys) && !(action.defaults.includes(key) && a.defaults.includes(key))) out.push({ label: a.label, on: keyLabel(key) });
    if (action.pad && a.pad === action.pad && (mine?.pad || theirs?.pad)) out.push({ label: a.label, on: padName(a.pad) });
  }
  return out;
}

const TEXT_SAMPLE = app => el => {
  const cap = signOf(app, 'interact.use')?.cap;         // a finger has no key to look at
  el.append(h('p', { style: { fontWeight: '600', fontSize: 'var(--t-lg)' } }, 'What would you build?'),
    h('p.sub', null, `A door, a lamp, a whole city. This is how large words are now${cap ? `, and this is a ${deviceOf(app) === 'pad' ? 'button' : 'key'}: ` : '.'}`, cap ? h('kbd', null, cap) : null));
};

export function createSettingsPanel(app, ui) {
  let group = null;                                     // stays where you left it

  /** On a phone there is no key to change, and nothing about a gamepad until one is there. */
  const bare = () => deviceOf(app) === 'touch' && !padHere();
  function groupsOf(defs) {
    const names = [...new Set(defs.map(d => d.group))];
    const rank = n => { const i = FIRST.indexOf(n); return i < 0 ? FIRST.length : i; };
    return [...names.sort((a, b) => rank(a) - rank(b)), ...(bare() ? [] : [KEYS])];
  }

  const padHere = () => { for (const p of navigator.getGamepads?.() ?? []) if (p?.connected) return true; return app.input.device === 'pad'; };
  const ownKeys = () => { const all = app.settings.get(BINDINGS); return all && typeof all === 'object' ? all : {}; };

  function row({ id, name, help, notes, control, changed, reset }) {
    const helpId = help ? `set-help-${id.replace(/[^\w-]/g, '-')}` : null;
    const back = h('button.ghost.square.small.set-reset', { onclick: () => { reset(); (el.isConnected ? el : null)?.querySelector('.set-control :is(input, select, button:not([tabindex="-1"]))')?.focus({ focusVisible: true }); }, 'aria-label': `Reset ${name}`, title: 'Back to the default' }, icon('rotate-ccw', 16));
    const el = h('div.set-row', { data: { row: id } }, h('div', null, h('div.set-name', null, name), help ? h('div.set-help', { id: helpId }, help) : null, notes), h('div.set-control', null, control), back);
    el.classList.toggle('is-changed', changed);
    return el;
  }

  function settingRow(d, offs) {
    const { settings } = app, helpId = d.help ? `set-help-${d.key.replace(/[^\w-]/g, '-')}` : null;
    let own = settings.get(d.key), control, show = () => {};
    const set = v => { own = v; settings.set(d.key, v); own = settings.get(d.key); mark(); };
    const mark = () => { el.classList.toggle('is-changed', !Object.is(settings.get(d.key), d.default)); el.dispatchEvent(new CustomEvent('set-changed', { bubbles: true })); };

    if (d.type === 'range') {
      const out = h('output');
      const input = h('input', { type: 'range', min: d.min ?? 0, max: d.max ?? 1, step: d.step ?? 0.01, value: own, 'aria-label': d.label, 'aria-describedby': helpId, oninput: () => { set(Number(input.value)); out.textContent = readable(d, own); input.setAttribute('aria-valuetext', out.textContent); } });
      show = v => { input.value = v; paintRange(input); out.textContent = readable(d, v); input.setAttribute('aria-valuetext', out.textContent); };
      show(own);
      control = [input, out];
    } else {
      const make = v => {
        const f = field({ key: d.key, label: d.label, type: d.type, options: d.options, value: v }, set), named = f.control ?? f.input;
        named.setAttribute('aria-label', d.label);
        if (helpId) named.setAttribute('aria-describedby', helpId);
        return d.type === 'toggle' ? f.input : f.el;
      };
      control = make(own);
      show = v => { const next = make(v); control.replaceWith(next); control = next; };
    }
    const el = row({ id: d.key, name: d.label, help: d.help, control, changed: !Object.is(own, d.default), reset: () => { settings.set(d.key, d.default); own = settings.get(d.key); show(own); mark(); } });
    offs.push(settings.on(d.key, v => { if (!Object.is(v, own)) { own = v; show(v); mark(); } }));

    const sample = typeof d.sample === 'function' ? d.sample : d.key === 'ui.textSize' ? TEXT_SAMPLE(app) : null;
    if (!sample) return el;
    const box = h('div.set-sample', { 'aria-hidden': 'true', style: { margin: 'var(--s3) 0 var(--s4)', padding: 'var(--s3) var(--s4)', background: 'var(--well)', borderRadius: 'var(--corner)', boxShadow: 'inset 0 0 0 1px var(--line)' } });
    const off = safeMount(app, `The sample of "${d.key}"`, sample, box);
    offs.push(() => safeOff(app, `The sample of "${d.key}"`, off));
    return [el, box];
  }

  /**
   * Waits for the next key, mouse button or gamepad button and gives it to the action. Escape and the menu button leave everything as it was.
   * kind: 'keys' or 'pad'. Returns a function that ends the waiting.
   */
  function listen(action, button, kind, again) {
    const mods = e => `${e.ctrlKey ? 'Ctrl+' : ''}${e.shiftKey ? 'Shift+' : ''}${e.altKey ? 'Alt+' : ''}`;
    const isMod = code => /^(Control|Shift|Alt|Meta)/.test(code), onPad = kind === 'pad';
    let lone = null, live = true;                       // lone: Shift alone is a key too, once it is let go without another
    button.classList.add('is-listening');
    button.textContent = onPad ? 'Press a button' : 'Press a key';
    const free = app.input.capture('kernel', {});       // nothing that is pressed now may do its usual work
    const stop = () => {
      if (!live) return;
      live = false;
      clearTimeout(timer);
      free();
      window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onUp, true); window.removeEventListener('pointerdown', onMouse, true);
      setTimeout(() => document.removeEventListener('ui:pad', onButton, true), 0);      // the same press still arrives here a moment later
      again();
    };
    const timer = setTimeout(() => stop(), PATIENCE);
    const take = (keys, pad) => {
      app.input.rebind(action.id, keys, pad);
      const now = app.input.actions(), clash = doubles(now, now.find(a => a.id === action.id), ownKeys())[0];
      if (clash) ui.toast(`${clash.on} is also used for "${clash.label}".`, { kind: 'warn' });
      stop();
    };
    const onKey = e => { e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape' || onPad) stop(); else if (isMod(e.code)) lone = e.code; else take([mods(e) + e.code]); };
    const onUp = e => { if (e.code === lone) take([e.code]); };
    const onMouse = e => { e.preventDefault(); e.stopImmediatePropagation(); if (e.button === 0 || onPad) stop(); else take([`Mouse${e.button}`]); };
    const onButton = e => {
      e.preventDefault();
      const { button: b, repeat, stick } = e.detail;
      if (!live || repeat || stick) return;
      if (onPad && b !== 'Start' && PAD_BUTTONS.includes(b)) take(action.keys, b); else stop();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('pointerdown', onMouse, true);
    document.addEventListener('ui:pad', onButton, true);
    return stop;
  }

  function keyRow(a, all, own, again, cleanup) {
    const bind = (kind, text, spoken) => {
      const button = h('button.key', { 'aria-label': spoken, title: kind === 'pad' ? 'Gamepad' : 'Keyboard and mouse', style: kind === 'pad' ? { width: PAD_WIDE } : {}, onclick: () => { cleanup.stop?.(); cleanup.stop = listen(a, button, kind, () => { cleanup.stop = null; again(); }); } }, text);
      return button;
    };
    const keys = a.keys.map(keyLabel).join(' / ') || 'None', pad = a.pad ? padName(a.pad) : 'None';
    const control = [bind('keys', keys, `${a.label}: ${keys}. Press to change the key`), !cleanup.pad ? null : STICK.has(a.id) && !a.pad ? h('span.sub', { style: { width: PAD_WIDE, textAlign: 'center' } }, 'Left stick') : bind('pad', [icon('gamepad-2', 16), pad], `${a.label} on the gamepad: ${pad}. Press to change the button`)];
    const notes = doubles(all, a, own).map(d => h('div.set-help', { style: { color: 'var(--bulb)' } }, `${d.on} is also used for "${d.label}".`));
    return row({ id: `key:${a.id}`, name: a.label, notes, control, changed: Boolean(own[a.id]) && (a.keys.join() !== a.defaults.join() || 'pad' in own[a.id]), reset: () => { app.input.rebind(a.id, null); again(); } });
  }

  function mount(el, data) {
    const offs = [], cleanup = { stop: null, pad: padHere() };
    const defs = app.settings.all().filter(d => d.group !== PAD || !bare()), names = groupsOf(defs);
    if (typeof data?.group === 'string' && names.includes(data.group)) group = data.group;
    if (!names.includes(group)) group = names[0];

    const search = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search the settings', oninput: () => draw() });
    const tabs = names.map(n => h('button', { onclick: () => { group = n; search.value = ''; draw(); }, data: n === group ? { autofocus: '' } : {} }, n));
    const list = h('div.set-list');
    el.append(h('nav.set-side', { 'aria-label': 'Groups of settings' }, h('label.search', null, icon('search'), search), tabs), list);

    /** A heading with its rows. reset puts all of them back; its button shows only while there is something to put back. */
    function section(title, rows, reset) {
      if (!rows.length) return [];
      const all = h('button.ghost.small', { onclick: reset, 'aria-label': `Reset everything in ${title}`, style: { margin: '0' } }, icon('rotate-ccw', 16), 'Reset all');
      const head = h('h3', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--s3)', minHeight: '2rem' } }, title, all), flat = rows.flat();
      const look = () => { all.style.visibility = flat.some(r => r.classList.contains('is-changed')) ? '' : 'hidden'; };
      for (const r of flat) r.addEventListener('set-changed', look);
      look();
      return [head, ...flat];
    }
    const settingsOf = (n, list) => section(n, list.map(d => settingRow(d, offs)), () => {
      for (const d of defs) if (d.group === n) app.settings.reset(d.key);
      ui.toast(`${n} is back to how it came.`, { kind: 'good' });
      draw(true);
    });

    function keys(words) {
      const again = () => draw(true), all = app.input.actions(), own = ownKeys();
      const actions = all.filter(a => !a.hidden && (a.keys.length || (cleanup.pad && a.pad)) && words.every(w => `${a.label} ${a.group} keys gamepad`.toLowerCase().includes(w)));
      const parts = [...new Set(actions.map(a => a.group))].flatMap(g => section(g, actions.filter(a => a.group === g).map(a => keyRow(a, all, own, again, cleanup)), async () => {
        if (!await ui.confirm(`Put all keys of "${g}" back?\nThe ones you chose yourself are forgotten.`, { yes: 'Put them back', no: 'Keep mine' })) return;
        for (const a of app.input.actions()) if (a.group === g) app.input.rebind(a.id, null);
        draw(true);
      }));
      return !words.length && !cleanup.pad ? [...parts, h('p.sub', { style: { paddingTop: 'var(--s5)' } }, 'Playing with a gamepad? Connect it and press any button: its buttons can be changed here too.')] : parts;
    }

    function draw(keep = false) {
      const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean), top = list.scrollTop;
      const here = keep ? document.activeElement?.closest?.('[data-row]') : null, id = here?.dataset.row, at = here ? [...here.querySelectorAll('.set-control button')].indexOf(document.activeElement) : -1;
      const inside = list.contains(document.activeElement);
      for (const off of offs.splice(0)) off();
      const hits = d => words.every(w => `${d.label} ${d.help ?? ''} ${d.group}`.toLowerCase().includes(w));
      let content;
      if (words.length) content = [...names.filter(n => n !== KEYS).flatMap(n => settingsOf(n, defs.filter(d => d.group === n && hits(d)))), ...(names.includes(KEYS) ? keys(words) : [])];
      else if (group === KEYS) content = keys([]);
      else content = settingsOf(group, defs.filter(d => d.group === group));
      list.replaceChildren(...content.length ? content : [h('div.empty', null, icon('search'), h('p', null, `No setting is called "${search.value.trim()}".`))]);
      names.forEach((n, i) => tabs[i].setAttribute('aria-current', !words.length && n === group));
      if (!words.length) tabs[names.indexOf(group)].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      list.scrollTop = keep ? top : 0;
      if (!keep || !inside) return;
      const again = id ? [...list.querySelectorAll('[data-row]')].find(r => r.dataset.row === id) : null, controls = again?.querySelectorAll('.set-control button');
      (controls?.[Math.max(0, at)] ?? list.querySelector('.set-control :is(input, select, button)'))?.focus({ preventScroll: true, focusVisible: true });
    }
    draw();

    const plugged = () => { const now = padHere(); if (now === cleanup.pad || cleanup.stop) return; cleanup.pad = now; if (group === KEYS || search.value) draw(true); };
    window.addEventListener('gamepadconnected', plugged);
    window.addEventListener('gamepaddisconnected', plugged);
    return () => {
      cleanup.stop?.();
      window.removeEventListener('gamepadconnected', plugged);
      window.removeEventListener('gamepaddisconnected', plugged);
      for (const off of offs) off();
    };
  }

  return ui.panel({ id: 'settings', title: 'Settings', icon: 'sliders-horizontal', size: 'lg', menu: { label: 'Settings', order: 80, group: 'system' }, mount });
}
