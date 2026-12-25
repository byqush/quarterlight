// Building blocks of the interface: h() makes elements, icon() draws Lucide icons, and a few helpers find what can take the focus.
// Data always becomes text nodes or properties. There is no way to hand markup to these functions.

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'path', 'g', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'tspan']);
const PROPS = new Set(['value', 'checked', 'selected', 'disabled', 'indeterminate', 'readOnly', 'muted', 'srcObject', 'scrollTop']);

/** Appends children of any kind: nodes, text, numbers, nested lists. null, undefined, true and false add nothing. */
export function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false || c === true) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

function setAttr(el, key, v) {
  if (v === undefined || v === null) return;
  if (key.startsWith('on')) {
    if (typeof v !== 'function') throw new TypeError(`ui.h: ${key} must be a function`);
    el.addEventListener(key.slice(2).toLowerCase(), v);
  } else if (key === 'class' || key === 'className') {
    for (const name of (Array.isArray(v) ? v : String(v).split(/\s+/))) if (name) el.classList.add(name);
  } else if (key === 'style') {
    if (typeof v === 'string') el.style.cssText = v;
    else for (const [k, x] of Object.entries(v)) { if (x === null || x === undefined) continue; if (k.startsWith('--')) el.style.setProperty(k, x); else el.style[k] = x; }
  } else if (key === 'data' || key === 'dataset') Object.assign(el.dataset, v);
  else if (key === 'innerHTML' || key === 'outerHTML' || key === 'srcdoc') throw new Error(`ui.h does not take ${key}: build elements instead`);
  else if (PROPS.has(key)) el[key] = v;
  else if ((key === 'href' || key === 'src') && /^\s*(javascript|vbscript):/i.test(String(v))) throw new Error(`ui.h: refused a script address in ${key}`);
  else if (key.startsWith('aria-')) el.setAttribute(key, String(v));          // here "false" is a value, not an absence
  else if (v === true) el.setAttribute(key, '');
  else if (v === false) el.removeAttribute(key);
  else el.setAttribute(key, String(v));
}

/** h('button.primary#go', { onclick, disabled, style: { width: '4rem' } }, 'Go', icon). The attributes may be left out. */
export function h(tag, attrs, ...children) {
  const m = /^([a-zA-Z][\w-]*)?(.*)$/.exec(tag), name = m[1] || 'div';
  const el = SVG_TAGS.has(name) ? document.createElementNS(SVG_NS, name) : document.createElement(name);
  for (const part of m[2].match(/[.#][^.#]+/g) ?? []) { if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1); }
  if (name === 'button') el.type = 'button';
  if (attrs !== null && typeof attrs === 'object' && !Array.isArray(attrs) && !(attrs instanceof Node)) {
    let late;
    for (const key in attrs) {
      if (key === 'value') late = attrs.value;              // a select only accepts its value once it has options, a range once it has limits
      else setAttr(el, key, attrs[key]);
    }
    append(el, children);
    if (late !== undefined && late !== null) { if ('value' in el) el.value = late; else el.setAttribute('value', late); }
  } else append(el, [attrs, ...children]);
  return el;
}

// ── icons ─────────────────────────────────────────────────────────────────
const ICON_TAGS = { path: ['d'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'], polyline: ['points'], polygon: ['points'] };
const icons = new Map();          // name -> Promise<SVGElement>, or the SVGElement once it is here

/** Rebuilds an icon from its file, taking over shapes and numbers only. */
function parseIcon(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
  for (const src of doc.documentElement.querySelectorAll('*')) {
    const allowed = Object.hasOwn(ICON_TAGS, src.localName) ? ICON_TAGS[src.localName] : null;
    if (!allowed) continue;
    const el = document.createElementNS(SVG_NS, src.localName);
    for (const k of allowed) { const v = src.getAttribute(k); if (v !== null && /^[\w\s.,+-]*$/.test(v)) el.setAttribute(k, v); }
    if (src.getAttribute('fill') === 'currentColor') el.setAttribute('fill', 'currentColor');
    svg.append(el);
  }
  return svg;
}

function loadIcon(name) {
  if (!/^[a-z0-9-]{1,60}$/.test(name)) return Promise.reject(new Error(`"${name}" is not an icon name`));
  return fetch(`/vendor/lucide-static/icons/${name}.svg`).then(res => {
    if (!res.ok) throw new Error(`there is no icon "${name}"`);
    return res.text();
  }).then(parseIcon);
}

/** An icon in the colour of the text around it. size is in pixels at normal text size and grows with the text. */
export function icon(name, size) {
  const el = h('span.icon', { 'aria-hidden': 'true' });
  if (size) el.style.width = el.style.height = `${size / 16}rem`;
  const put = svg => el.replaceChildren(svg.cloneNode(true));
  let found = icons.get(name);
  if (!found) {
    icons.set(name, found = loadIcon(name).then(svg => { icons.set(name, svg); return svg; }));
    found.catch(err => console.warn(`[ui] ${err.message}`));
  }
  if (found instanceof Node) put(found);
  else found.then(put, () => { if (name !== 'square') el.replaceChildren(icon('square')); });
  return el;
}

/** The button beside a password that shows what was typed. */
export function eyeButton(input, size) {
  const b = h('button.ghost.square', { 'aria-label': 'Show the password', 'aria-pressed': false, onclick: () => {
    const on = input.type === 'password';
    input.type = on ? 'text' : 'password';
    b.setAttribute('aria-pressed', on);
    b.replaceChildren(icon(on ? 'eye-off' : 'eye', size));
  } }, icon('eye', size));
  return b;
}

// ── focus ─────────────────────────────────────────────────────────────────
const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"]), [contenteditable=true], summary';

export function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(el => !el.disabled && el.tabIndex >= 0 && !el.closest('[inert]') && el.checkVisibility({ visibilityProperty: true }));
}

/** True while the player is writing, when letters must stay letters. */
export function isTyping(el = document.activeElement) {
  if (!el) return false;
  if (el.isContentEditable || el.localName === 'textarea') return true;
  return el.localName === 'input' && !['checkbox', 'radio', 'range', 'color', 'button', 'submit', 'file'].includes(el.type);
}

/** Where one begins in a view that nobody has walked through yet: at what it marked itself, otherwise after its head. The buttons up there lead out again. */
export function firstOf(all) { return all.find(el => el.matches('[data-autofocus]')) ?? all.find(el => !el.closest('.panel-head')) ?? all[0]; }

/** Keeps Tab inside the given elements. */
export function trapTab(e, roots) {
  const all = roots.flatMap(focusables);
  if (!all.length) { e.preventDefault(); return; }
  const here = all.indexOf(document.activeElement), last = all.length - 1;
  if (e.shiftKey ? here > 0 : here >= 0 && here < last) return;     // the browser can do this step itself
  e.preventDefault();
  (e.shiftKey ? all[last] : here < 0 ? firstOf(all) : all[0]).focus();
}

/**
 * Moves the focus to the nearest element in a direction, the way a joystick would.
 * Distance along the direction counts once, distance beside it counts more, so rows and columns are followed.
 */
export function moveFocus(roots, dx, dy) {
  const all = roots.flatMap(focusables), from = document.activeElement;
  if (!all.length) return false;
  if (!all.includes(from)) { firstOf(all).focus({ focusVisible: true }); return true; }
  const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of all) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const ahead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom);
    if (ahead < -Math.min(dx ? a.width : a.height, dx ? b.width : b.height) * 0.5) continue;
    const apart = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
    const centre = dx ? Math.abs(b.top + b.height / 2 - ay) : Math.abs(b.left + b.width / 2 - ax);
    const score = Math.max(0, ahead) + apart * 4 + centre * 0.35;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (!best) return false;
  best.focus({ focusVisible: true });
  best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

/** Runs a mount function of a module: a mistake in it shows a sentence in its place instead of breaking the page. */
export function safeMount(app, what, mount, el, data) {
  try {
    const off = mount(el, data);
    return typeof off === 'function' ? off : null;
  } catch (err) {
    app.log.error(`${what} could not be drawn`, err);
    el.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, 'This part is out of order. Close it and try again.')));
    return null;
  }
}

export function safeOff(app, what, off) {
  if (!off) return;
  try { off(); } catch (err) { app.log.error(`${what} did not close cleanly`, err); }
}

/** 1234567 -> "1,234,567". */
export const fmt = n => Math.round(Number(n) || 0).toLocaleString('en-US');

/** Shows how full a slider is through a custom property, because not every browser can style the filled part. */
export function paintRange(el) {
  const min = Number(el.min || 0), max = Number(el.max || 100);
  el.style.setProperty('--fill', `${max > min ? (Number(el.value) - min) / (max - min) * 100 : 0}%`);
}
