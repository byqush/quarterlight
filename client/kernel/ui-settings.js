// The settings panel draws itself from what every part and module defined in app.settings and app.input. Changes apply at once.
import { h, icon, paintRange } from './ui-dom.js';
import { field } from './ui-dialog.js';

const FIRST = ['Picture', 'Graphics', 'Sound', 'Audio', 'Controls', 'Camera', 'Interface', 'Comfort'];   // the rest follows as it was defined
const KEYS = 'Keys';

/** A slider's value in words: shares as percent, whole steps as they are. */
function readable(d, v) {
  if (d.unit) return `${Math.round(v * 100) / 100} ${d.unit}`;
  if ((d.min ?? 0) >= 0 && (d.max ?? 1) <= 2 && (d.step ?? 0.01) < 1) return `${Math.round(v * 100)}%`;
  return String(Math.round(v * 100) / 100);
}

export function createSettingsPanel(app, ui) {
  let group = null;                                     // stays where you left it

  function groupsOf(defs) {
    const names = [...new Set(defs.map(d => d.group))];
    const rank = n => { const i = FIRST.indexOf(n); return i < 0 ? FIRST.length : i; };
    return [...names.sort((a, b) => rank(a) - rank(b)), KEYS];
  }

  function row({ name, help, control, changed, reset }) {
    const el = h('div.set-row', null, h('div', null, h('div.set-name', null, name), help ? h('div.set-help', null, help) : null), h('div.set-control', null, control),
      h('button.ghost.square.small.set-reset', { onclick: reset, 'aria-label': `Reset ${name}`, title: 'Back to the default' }, icon('rotate-ccw', 16)));
    el.classList.toggle('is-changed', changed);
    return el;
  }

  function settingRow(d, offs) {
    const { settings } = app;
    let own = settings.get(d.key), control, show = () => {};
    const set = v => { own = v; settings.set(d.key, v); own = settings.get(d.key); mark(); };
    const mark = () => el.classList.toggle('is-changed', !Object.is(settings.get(d.key), d.default));

    if (d.type === 'range') {
      const out = h('output');
      const input = h('input', { type: 'range', min: d.min ?? 0, max: d.max ?? 1, step: d.step ?? 0.01, value: own, 'aria-label': d.label, oninput: () => { set(Number(input.value)); out.textContent = readable(d, own); } });
      show = v => { input.value = v; paintRange(input); out.textContent = readable(d, v); input.setAttribute('aria-valuetext', out.textContent); };
      show(own);
      control = [input, out];
    } else {
      const make = v => { const f = field({ key: d.key, label: d.label, type: d.type, options: d.options, value: v }, set); f.input.setAttribute('aria-label', d.label); return d.type === 'toggle' ? f.input : f.el; };
      control = make(own);
      show = v => { const next = make(v); control.replaceWith(next); control = next; };
    }
    const el = row({ name: d.label, help: d.help, control, changed: !Object.is(own, d.default), reset: () => { settings.set(d.key, d.default); show(settings.get(d.key)); mark(); } });
    offs.push(settings.on(d.key, v => { if (!Object.is(v, own)) { own = v; show(v); mark(); } }));
    return el;
  }

  /** Waits for the next key or mouse button and gives it to the action. Escape leaves everything as it was. */
  function listen(action, button, again) {
    const mods = e => `${e.ctrlKey ? 'Ctrl+' : ''}${e.shiftKey ? 'Shift+' : ''}${e.altKey ? 'Alt+' : ''}`;
    const isMod = code => /^(Control|Shift|Alt|Meta)/.test(code);
    let lone = null;                                    // Shift alone is a key too, once it is let go without another
    button.classList.add('is-listening');
    button.textContent = 'Press a key';
    const stop = () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onUp, true); window.removeEventListener('pointerdown', onMouse, true); again(); };
    const take = code => {
      const clash = app.input.actions().find(a => a.id !== action.id && a.keys.includes(code) && !a.hidden);
      app.input.rebind(action.id, [code]);
      if (clash) ui.toast(`${app.input.glyph(action.id)} is also used for "${clash.label}".`, { kind: 'warn' });
      stop();
    };
    const onKey = e => { e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape') stop(); else if (isMod(e.code)) lone = e.code; else take(mods(e) + e.code); };
    const onUp = e => { if (e.code === lone) take(e.code); };
    const onMouse = e => { e.preventDefault(); e.stopImmediatePropagation(); if (e.button === 0) stop(); else take(`Mouse${e.button}`); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('pointerdown', onMouse, true);
    return stop;
  }

  function keyRow(a, again, cleanup) {
    const button = h('button.key', { onclick: () => { cleanup.stop?.(); cleanup.stop = listen(a, button, () => { cleanup.stop = null; again(); }); }, 'aria-label': `${a.label}: ${app.input.glyph(a.id)}. Press to change` }, app.input.glyph(a.id) || 'None');
    return row({ name: a.label, control: button, changed: a.keys.join() !== a.defaults.join(), reset: () => { app.input.rebind(a.id, null); again(); } });
  }

  function mount(el, data) {
    const offs = [], cleanup = { stop: null };
    const defs = app.settings.all(), names = groupsOf(defs);
    if (typeof data?.group === 'string' && names.includes(data.group)) group = data.group;
    if (!names.includes(group)) group = names[0];

    const search = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search the settings', oninput: () => draw() });
    const tabs = names.map(n => h('button', { onclick: () => { group = n; search.value = ''; draw(); } }, n));
    const list = h('div.set-list');
    el.append(h('nav.set-side', { 'aria-label': 'Groups of settings' }, h('label.search', null, icon('search'), search), tabs), list);

    function section(title, rows) { return rows.length ? [h('h3', null, title), ...rows] : []; }
    function keys(words) {
      const again = () => draw(true), actions = app.input.actions().filter(a => !a.hidden && a.keys.length && words.every(w => `${a.label} ${a.group} keys`.toLowerCase().includes(w)));
      return [...new Set(actions.map(a => a.group))].flatMap(g => section(g, actions.filter(a => a.group === g).map(a => keyRow(a, again, cleanup))));
    }

    function draw(keep = false) {
      const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean), top = list.scrollTop;
      const at = keep ? [...list.querySelectorAll('button')].indexOf(document.activeElement) : -1;
      for (const off of offs.splice(0)) off();
      const hits = d => words.every(w => `${d.label} ${d.help ?? ''} ${d.group}`.toLowerCase().includes(w));
      let content;
      if (words.length) content = [...names.slice(0, -1).flatMap(n => section(n, defs.filter(d => d.group === n && hits(d)).map(d => settingRow(d, offs)))), ...keys(words)];
      else if (group === KEYS) content = keys([]);
      else content = section(group, defs.filter(d => d.group === group).map(d => settingRow(d, offs)));
      list.replaceChildren(...content.length ? content : [h('div.empty', null, icon('search'), h('p', null, `No setting is called "${search.value.trim()}".`))]);
      names.forEach((n, i) => tabs[i].setAttribute('aria-current', !words.length && n === group));
      list.scrollTop = keep ? top : 0;
      if (at >= 0) list.querySelectorAll('button')[at]?.focus();
    }
    draw();
    return () => { cleanup.stop?.(); for (const off of offs) off(); };
  }

  return ui.panel({ id: 'settings', title: 'Settings', icon: 'sliders-horizontal', size: 'lg', menu: { label: 'Settings', order: 80, group: 'system' }, mount });
}
