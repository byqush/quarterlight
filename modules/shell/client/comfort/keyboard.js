// Writing with a gamepad. A on a line of text opens a keyboard inside the same panel, so it belongs to whatever is open. The focus stays in the
// text: the caret is where it always is, and everything that listens to the field gets the same events as from a real keyboard.
// Presses arrive as "ui:pad" events (client/kernel/ui-nav.js). Also here: the thin line at the bottom that says what the buttons do.

const PLAIN = ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm,.-'];
const SIGNS = ['!?:;"()…–•', '@#&*+=/\\_~', '<>[]{}%$€|', '^`´¨§£°¡¿×'];
const LETTERS = ['áàâäãåæçčć', 'éèêëęğíìîï', 'ıİñńóòôöõø', 'œśşšßúùûüý'];
export const LAYERS = [PLAIN, SIGNS, LETTERS];
const LAYER_NAMES = ['abc', '#+=', 'äéş'];
const WIDTH = 10;

const NUMBER = /^-?\d+(\.\d+)?$/;
const TEXT_TYPES = new Set(['text', 'password', 'search', 'email', 'url', 'tel', 'number']);

/** True for a line or a page of text somebody may write in. */
export const writable = el => !!el && !el.disabled && !el.readOnly && (el.localName === 'textarea' || (el.localName === 'input' && TEXT_TYPES.has(el.type)));

/** True when nobody may read over the player's shoulder, also while the field shows its text on request. */
export const secret = el => el.type === 'password' || /password/.test(el.autocomplete ?? '');

/** One keystroke on a text. state: { text, start, end }, the marked part goes from start to end. Returns a new state, or null when nothing can happen. */
export function edit(state, action, { ch = '', max = Infinity } = {}) {
  const { text, start, end } = state, before = text.slice(0, start), after = text.slice(end);
  if (action === 'insert') {
    if (!ch || before.length + ch.length + after.length > max) return null;
    return { text: before + ch + after, start: start + ch.length, end: start + ch.length };
  }
  const back = (Array.from(before).at(-1) ?? '').length, on = (Array.from(after)[0] ?? '').length;      // a letter may be two units long
  if (action === 'delete') {
    if (start !== end) return { text: before + after, start, end: start };
    return back ? { text: before.slice(0, -back) + after, start: start - back, end: start - back } : null;
  }
  if (action === 'left') { if (start !== end) return { text, start, end: start }; return back ? { text, start: start - back, end: start - back } : null; }
  if (action === 'right') { if (start !== end) return { text, start: end, end }; return on ? { text, start: end + on, end: end + on } : null; }
  return null;
}

/** The large form of a letter; signs and letters that would become two stay as they are. */
export const upper = ch => { const up = ch.toUpperCase(); return up.length === ch.length ? up : ch; };

/** Rows of keys for a layer: { id, ch?, span }. The last row is the same everywhere. */
export function rowsOf(layer, { digits = false, lines = false } = {}) {
  if (digits) return [[...'1234567890'].map(ch => ({ id: ch, ch, span: 1 })), [{ id: '-', ch: '-', span: 2 }, { id: '.', ch: '.', span: 2 }, { id: 'delete', span: 3 }, { id: 'done', span: 3 }]];
  const last = lines ? [['shift', 2], ['layer', 1], ['space', 2], ['line', 1], ['delete', 2], ['done', 2]] : [['shift', 2], ['layer', 1], ['space', 3], ['delete', 2], ['done', 2]];
  return [...LAYERS[layer].map(row => Array.from(row, ch => ({ id: ch, ch, span: 1 }))), last.map(([id, span]) => ({ id, span }))];
}

const middle = (row, i) => { let x = 0; for (let k = 0; k < i; k++) x += row[k].span; return x + row[i].span / 2; };

/** The key next to another one. Rows and columns are closed into a ring; going up or down keeps to the same place on the board. */
export function neighbour(rows, [r, i], dx, dy) {
  if (dx) return [r, (i + dx + rows[r].length) % rows[r].length];
  const x = middle(rows[r], i), next = (r + dy + rows.length) % rows.length;
  let best = 0;
  rows[next].forEach((_, k) => { if (Math.abs(middle(rows[next], k) - x) < Math.abs(middle(rows[next], best) - x) - 1e-9) best = k; });
  return [next, best];
}

const DIRS = { Up: [0, -1], Down: [0, 1], Left: [-1, 0], Right: [1, 0] };
const SPOKEN = { shift: 'Large letters', layer: 'More signs', space: 'Space', line: 'New line', delete: 'Delete', done: 'Done' };

export function createKeyboard({ app, device }) {
  const { h, icon, root } = app.ui;
  const caps = (...pairs) => pairs.filter(Boolean).map(([keys, text]) => h('span', null, keys.split(' ').map(k => h('kbd', null, k)), text));
  let on = null;                   // { field, el, rows, at, layer, shift, keys, first, loose }

  // ── the text ────────────────────────────────────────────────────────────
  /** Some kinds of fields do not tell where their caret is; for those the keyboard remembers. */
  function read() {
    const { field } = on;
    if (field.selectionStart !== null && field.selectionStart !== undefined) return { text: field.value, start: field.selectionStart, end: field.selectionEnd };
    if (on.loose.sent !== field.value) on.loose = { text: field.value, start: field.value.length, end: field.value.length, sent: field.value };
    return on.loose;
  }
  const valueOf = text => (on.field.type !== 'number' || NUMBER.test(text) ? text : /^-?\d+/.exec(text)?.[0] ?? '');        // half a number is not a value yet

  function type(action, ch = '') {
    const { field } = on, max = field.maxLength > 0 ? field.maxLength : Infinity, next = edit(read(), action, { ch, max });
    if (!next) { say('ui:error'); return; }
    if (action === 'left' || action === 'right') { place(next); show(); return; }
    const init = { bubbles: true, inputType: action === 'delete' ? 'deleteContentBackward' : ch === '\n' ? 'insertLineBreak' : 'insertText', data: action === 'delete' ? null : ch };
    if (!field.dispatchEvent(new InputEvent('beforeinput', { ...init, cancelable: true }))) return;
    field.value = valueOf(next.text);
    place(next);
    field.dispatchEvent(new InputEvent('input', init));
    if (!on) return;                                    // whoever listened closed the panel
    say('ui:type');
    show();
  }
  function place(next) {
    on.loose = { ...next, sent: on.field.value };
    try { on.field.setSelectionRange(next.start, next.end); } catch { /* a number has no caret to set */ }
  }
  const say = id => app.audio.play(id);

  // ── the board ───────────────────────────────────────────────────────────
  function face(key) {
    if (key.ch) return on.shift ? upper(key.ch) : key.ch;
    if (key.id === 'shift') return icon('arrow-big-up');
    if (key.id === 'delete') return icon('delete');
    if (key.id === 'space') return icon('space');
    if (key.id === 'line') return icon('corner-down-left');
    return key.id === 'layer' ? LAYER_NAMES[(on.layer + 1) % LAYERS.length] : 'Done';
  }
  function board() {
    on.rows = rowsOf(on.layer, { digits: on.field.type === 'number', lines: on.field.localName === 'textarea' });
    on.at[0] = Math.min(on.at[0], on.rows.length - 1);
    on.at[1] = Math.min(on.at[1], on.rows[on.at[0]].length - 1);
    on.keys = on.rows.map((row, r) => row.map((key, i) => h('button.shell-key', {
      tabindex: '-1', class: key.ch ? '' : `is-${key.id}`, style: { gridColumn: `span ${key.span}` }, 'aria-label': key.ch ? null : SPOKEN[key.id],
      onclick: () => { on.at = [r, i]; press(key); },
    }, face(key))));
    on.grid.replaceChildren(...on.keys.flat());
    show();
  }
  /** Brings what is seen in line with the field: the text with its caret, the chosen key, large letters. */
  function show() {
    const { text, start, end } = read(), hide = secret(on.field), mask = s => (hide ? '•'.repeat(Array.from(s).length) : s.replace(/\n/g, ' ↵ '));
    const caret = h('i.shell-keys-caret');
    on.line.replaceChildren(mask(text.slice(0, start)), start === end ? '' : h('mark', null, mask(text.slice(start, end))), caret, mask(text.slice(end)));
    on.line.scrollLeft = caret.offsetLeft - on.line.clientWidth * 0.8;
    const max = on.field.maxLength;
    on.count.textContent = max > 0 && !hide ? `${text.length} / ${max}` : '';
    on.keys.forEach((row, r) => row.forEach((el, i) => el.classList.toggle('is-here', r === on.at[0] && i === on.at[1])));
    on.keys.flat().find(el => el.classList.contains('is-shift'))?.setAttribute('aria-pressed', on.shift === 2 ? 'mixed' : on.shift === 1);
  }
  function shift(to) { on.shift = to; board(); }

  function press(key) {
    if (key.ch) {
      type('insert', on.shift ? upper(key.ch) : key.ch);
      if (on?.shift === 1) shift(0);
    } else if (key.id === 'space') type('insert', ' ');
    else if (key.id === 'line') type('insert', '\n');
    else if (key.id === 'delete') type('delete');
    else if (key.id === 'shift') { say('ui:tab'); shift((on.shift + 1) % 3); }                 // once for one letter, twice to keep it
    else if (key.id === 'layer') { say('ui:tab'); on.layer = (on.layer + 1) % LAYERS.length; board(); }
    else close();
  }

  // ── open and close ──────────────────────────────────────────────────────
  function nameOf(field) {
    const label = field.getAttribute('aria-label') || field.labels?.[0]?.querySelector('.field-label')?.textContent || field.labels?.[0]?.textContent || field.placeholder;
    return (label ?? '').trim() || 'Your text';
  }

  function open(field) {
    close();
    const number = field.type === 'number', grid = h('div.shell-keys-grid'), line = h('div.shell-keys-line'), count = h('span.num');
    const el = h('div.shell-keys', { role: 'group', 'aria-label': 'On-screen keyboard', onpointerdown: e => e.preventDefault() },         // a finger or a mouse must not take the focus out of the text
      h('div.shell-keys-head', null, h('span.truncate', null, nameOf(field)), count), line, grid,
      h('div.shell-pad-line', { 'aria-hidden': 'true' }, caps(['A', 'Type'], ['X', 'Delete'], !number && ['Y', 'Space'], !number && ['LB RB', 'Move'], ['B', 'Back'], field.localName !== 'textarea' && ['Menu', 'Enter'])));
    const capital = !field.value && !secret(field) && !number && field.type !== 'search' && field.type !== 'email' && field.getAttribute('autocapitalize') !== 'off';
    on = { field, el, grid, line, count, rows: [], keys: [], at: number ? [0, 4] : [1, 4], layer: 0, shift: capital ? 1 : 0, first: field.value, loose: { sent: null } };
    (field.closest('.dialog, .panel, .takeover') ?? root).append(el);
    if (document.activeElement !== field) field.focus();
    field.addEventListener('focusout', left);
    board();
    // It never lies on the words it writes: when the field is low on the screen, the keyboard goes to the top.
    const f = field.getBoundingClientRect(), tall = el.offsetHeight + 24;
    if (f.bottom > innerHeight - tall && f.top > tall) el.classList.add('is-top');
    say('ui:open');
    legend();
  }

  function left() { if (on && document.activeElement !== on.field) close(); }

  function close() {
    if (!on) return;
    const { field, el, first } = on;
    on = null;
    field.removeEventListener('focusout', left);
    el.remove();
    if (field.isConnected && field.value !== first) field.dispatchEvent(new Event('change', { bubbles: true }));
    legend();
  }

  /** The menu button: what Enter does on a real keyboard. */
  function enter() {
    const { field } = on;
    close();
    if (field.localName === 'textarea' || !field.isConnected) return;
    const e = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
    if (field.dispatchEvent(e) && field.isConnected) field.form?.requestSubmit();
  }

  document.addEventListener('ui:pad', e => {
    const { button, repeat } = e.detail;
    if (on && !on.el.isConnected) close();              // its panel went away underneath
    if (!on) {
      if (button !== 'A' || repeat || !writable(e.target)) return;
      e.preventDefault();
      open(e.target);
      return;
    }
    e.preventDefault();
    if (DIRS[button]) { on.at = neighbour(on.rows, on.at, ...DIRS[button]); show(); if (!repeat) say('ui:hover'); }
    else if (button === 'A') press(on.rows[on.at[0]][on.at[1]]);
    else if (button === 'X') type('delete');
    else if (button === 'Y' && on.field.type !== 'number') type('insert', ' ');
    else if (button === 'LB') type('left');
    else if (button === 'RB') type('right');
    else if (button === 'LS' || button === 'LT') press({ id: 'shift' });
    else if (button === 'RT') press({ id: 'layer' });
    else if (button === 'B') { say('ui:close'); close(); }
    else if (button === 'Start') enter();
  });
  // Somebody has a real keyboard after all: this one makes room. Escape only does that, one step at a time.
  window.addEventListener('keydown', e => {
    if (!on || !e.isTrusted) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); }
    close();
  }, true);

  // ── what the buttons do ─────────────────────────────────────────────────
  const help = h('div.shell-pad', { hidden: true, 'aria-hidden': 'true' });
  let shown = '', frame = 0;

  function wordFor(el) {
    if (writable(el)) return ['A', 'Write'];
    if (el?.localName === 'select' || el?.getAttribute?.('role') === 'radio' || (el?.localName === 'input' && ['range', 'color'].includes(el.type))) return ['← →', 'Change'];
    return el?.localName === 'input' ? ['A', 'Switch'] : ['A', 'Choose'];
  }
  function legend() {
    const active = device.kind === 'pad' && !on && app.ui.anyOpen() && !root.querySelector('.layer.is-screen [data-legend=off]'), at = document.activeElement;
    const word = active ? wordFor(at) : null;
    const pages = active && [...root.querySelectorAll('.tabs, [role=tablist], .set-side')].some(el => !el.closest('[inert]') && el.checkVisibility());
    const now = active ? `${word.join()}|${pages}` : '';
    if (now === shown) return;
    shown = now;
    help.hidden = !active;
    if (active) help.replaceChildren(...caps(word, pages && ['LB RB', 'Pages'], ['B', 'Back']));
  }

  return {
    start() {
      root.append(help);
      app.engine.onUpdate(() => { if (++frame % 10 === 0) legend(); }, 700);
      device.on(() => { if (on && device.kind !== 'pad') close(); });
    },
    close,
  };
}
