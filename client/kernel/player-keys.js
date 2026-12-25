// Names of keys, mouse buttons and gamepad buttons: how modules write them, how the browser reports them, how players read them.
// A binding is a KeyboardEvent.code ('KeyE', 'Space'), 'Mouse0' to 'Mouse4', 'WheelUp', 'WheelDown', or one of these behind
// modifiers: 'Ctrl+KeyZ', 'Ctrl+Shift+KeyZ'. Short forms such as 'E', '1', 'Shift' or 'Esc' are understood too.

const ALIASES = {
  shift: 'ShiftLeft', ctrl: 'ControlLeft', control: 'ControlLeft', alt: 'AltLeft', esc: 'Escape', return: 'Enter', ' ': 'Space', spacebar: 'Space',
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', del: 'Delete', ins: 'Insert', '+': 'Equal', '-': 'Minus',
  mouseleft: 'Mouse0', leftmouse: 'Mouse0', mousemiddle: 'Mouse1', middlemouse: 'Mouse1', mouseright: 'Mouse2', rightmouse: 'Mouse2',
  shiftright: 'ShiftLeft', controlright: 'ControlLeft', metaleft: 'ControlLeft', metaright: 'ControlLeft', altright: 'AltLeft', numpadenter: 'Enter',
};
const CODES = ['Space', 'Enter', 'Escape', 'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'CapsLock', 'ShiftLeft', 'ControlLeft', 'AltLeft',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Backquote', 'Comma', 'Period', 'Slash',
  'IntlBackslash', 'WheelUp', 'WheelDown', 'Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'Mouse4'];
const byLower = new Map(CODES.map(c => [c.toLowerCase(), c]));

/** The one spelling used inside. Left and right Shift, Ctrl and Alt are the same key. */
export function keyCode(name) {
  const low = String(name).toLowerCase();
  if (ALIASES[low]) return ALIASES[low];
  if (/^[a-z]$/.test(low)) return `Key${low.toUpperCase()}`;
  if (/^key[a-z]$/.test(low)) return `Key${low[3].toUpperCase()}`;
  if (/^\d$/.test(low)) return `Digit${low}`;
  if (/^f\d{1,2}$/.test(low)) return low.toUpperCase();
  if (/^digit\d$/.test(low)) return `Digit${low[5]}`;
  return byLower.get(low) ?? String(name);
}

/** 'Ctrl+KeyZ' -> { text, code, ctrl, shift, alt, mods } */
export function parseBinding(text) {
  const parts = String(text).split('+').map(s => s.trim()).filter(Boolean), last = String(text).endsWith('+') ? '+' : parts.pop() ?? '';
  const mods = parts.map(p => keyCode(p)), code = keyCode(last);
  const ctrl = mods.includes('ControlLeft'), shift = mods.includes('ShiftLeft'), alt = mods.includes('AltLeft');
  return { text: `${ctrl ? 'Ctrl+' : ''}${shift ? 'Shift+' : ''}${alt ? 'Alt+' : ''}${code}`, code, ctrl, shift, alt, mods: ctrl + shift + alt };
}

const LABELS = {
  Space: 'Space', Escape: 'Esc', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192',
  PageUp: 'Page up', PageDown: 'Page down', CapsLock: 'Caps lock', Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
  WheelUp: 'Wheel up', WheelDown: 'Wheel down', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/',
};
let layout = null;                                     // what the letters are on this keyboard: KeyW is Z on a French one
globalThis.navigator?.keyboard?.getLayoutMap?.().then(map => { layout = map; }, () => {});

/** What is printed on the key, for prompts and settings. */
export function keyLabel(text) {
  const b = typeof text === 'string' ? parseBinding(text) : text, { code } = b;
  const own = layout?.get(code), name = LABELS[code] && !/^(Minus|Equal|Bracket|Back[sq]|Semi|Quote|Comma|Period|Slash)/.test(code) ? LABELS[code]
    : own ? own.toUpperCase() : LABELS[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
  return `${b.ctrl ? 'Ctrl + ' : ''}${b.shift ? 'Shift + ' : ''}${b.alt ? 'Alt + ' : ''}${name}`;
}

// ── gamepad, standard mapping ─────────────────────────────────────────────
export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'];
const PAD_ALIASES = { SELECT: 'Back', VIEW: 'Back', SHARE: 'Back', MENU: 'Start', OPTIONS: 'Start', L1: 'LB', R1: 'RB', L2: 'LT', R2: 'RT', L3: 'LS', R3: 'RS', CROSS: 'A', CIRCLE: 'B', SQUARE: 'X', TRIANGLE: 'Y' };
const PAD_LABELS = { Back: 'View', Start: 'Menu', LS: 'Press left stick', RS: 'Press right stick', Up: 'D-pad up', Down: 'D-pad down', Left: 'D-pad left', Right: 'D-pad right' };

/** Any common spelling of a gamepad button ('dpad-up', 'L1', 'a') as one of PAD_BUTTONS, or null. */
export function padButton(name) {
  if (!name) return null;
  const up = String(name).toUpperCase().replace(/[\s_-]/g, '').replace(/^(DPAD|BUTTON|PAD)(?=.)/, '');
  return PAD_BUTTONS.find(b => b.toUpperCase() === up) ?? PAD_ALIASES[up] ?? null;
}
export const padLabel = button => PAD_LABELS[button] ?? button;

/** A stick with a round dead zone and a gentle curve near the middle. Writes x and y into out. */
export function stick(x, y, out, dead = 0.16) {
  const r = Math.hypot(x, y);
  if (r <= dead) { out.x = out.y = 0; return out; }
  const k = Math.min(1, (r - dead) / (0.96 - dead)) / r;
  out.x = x * k; out.y = y * k;
  return out;
}
