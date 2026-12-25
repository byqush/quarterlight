// Which sign stands for an action right now. The kernel knows the one button of an action; what a gamepad does while LB is held
// (client/keys.js, LAYER) is a second meaning of that button, and only here both are written together: "LB + X".
import { hands } from '../hands.js';
import { BARE, LAYER } from '../keys.js';

const ID = { shelf: 'panel.build.shelf', tool: 'build.tool', undo: 'build.undo', redo: 'build.redo', extra: 'build.extra' };
const SECOND = new Map(LAYER.filter(([name]) => ID[name]).map(([name]) => [ID[name], `build.pad.${name}`]));

// Whoever builds with the keyboard alone is shown its keys instead of the buttons and the wheel of a mouse that is not there.
const MOUSELESS = new Map(BARE.map(([name]) => [`build.${name}`, `build.bare.${name}`]));
const bareSign = (input, key) => (input.device === 'keys' && hands.bare(input) && MOUSELESS.has(key) ? input.glyph(MOUSELESS.get(key)) : '');
/** The same for a sentence with [[build.main]] in it. */
export const spoken = (app, text) => (app.input.device === 'keys' && hands.bare(app.input) ? text.replaceAll(/\[\[(build\.\w+)\]\]/g, (all, id) => (MOUSELESS.has(id) ? `[[${MOUSELESS.get(id)}]]` : all)) : text);

export const isAction = key => /^[a-z][\w-]*\.[\w.-]+$/i.test(key);

/** Does an entry of a strip change a size? With a mouse that is always the wheel with Shift. */
export const isSize = keys => !!keys?.includes('Shift') && keys.includes('Wheel');

const FRESH_MS = 2000;                 // the settings may give an action another button, so the list is read anew now and then
let bound = null, readAt = 0;
/** Has this action a button on the gamepad? Without one the kernel names its key on the keyboard, which is no help to two thumbs. */
function onPad(input, id) {
  const now = performance.now();
  if (typeof input.actions !== 'function') return true;
  if (!bound || now - readAt > FRESH_MS) { bound = new Set(input.actions().filter(a => a.pad).map(a => a.id)); readAt = now; }
  return bound.has(id);
}

/** Two buttons of one cross are written as one: "D-pad left / right". */
function pair(a, b) {
  const n = a.lastIndexOf(' ') + 1;
  return n && a.slice(0, n) === b.slice(0, n) ? [`${a} / ${b.slice(n)}`] : [a, b].filter(Boolean);
}
/** The signs of all keys of an entry together. The size has no wheel on a gamepad but two buttons of the second layer. */
export function signsFor(app, keys = []) {
  const { input } = app;
  if (input.device === 'pad' && isSize(keys)) return [input.glyph('build.prev'), ...pair(input.glyph('build.pad.smaller'), input.glyph('build.pad.larger'))].filter(Boolean);
  return keys.flatMap(key => signsOf(app, key));
}

const MOVES = { sprint: 'Shift', jump: 'Space', crouch: 'C' };
/** The signs of one key of an entry, a list. Plain words such as "Shift" and "Wheel" stand for themselves; on a gamepad the wheel is two buttons. 'sprint', 'jump' and 'crouch' are the keys one moves with. */
export function signsOf(app, key) {
  const { input } = app, pad = input.device === 'pad';
  if (key === 'Wheel' && pad) return [input.glyph('build.prev'), input.glyph('build.next')];
  if (key === 'Wheel' && bareSign(input, 'build.prev')) return [bareSign(input, 'build.prev'), bareSign(input, 'build.next')];
  if (Object.hasOwn(MOVES, key)) return [input.glyph(key) || MOVES[key]];
  if (!isAction(key)) return [key];
  const bare = bareSign(input, key);
  if (bare) return [bare];
  const second = pad ? SECOND.get(key) : undefined, sign = second ? input.glyph(second) : pad && !onPad(input, key) ? '' : input.glyph(key);
  return second && sign ? [input.glyph('build.prev'), sign] : sign ? [sign] : [];
}
/** Whoever builds with a finger does not look at a place to press there, but taps it. */
export const forGlass = (core, text) => (core.glass ? text.replace(/^Look (down )?at /, 'Tap ') : text);
/** The same in one line, for a hint or a sentence. */
export const signOf = (app, key) => signsOf(app, key).join(' + ');
/** How to take a step back, or bring it back, on the device in use. On glass that is a button at the top. */
export const stepSign = (app, back = true) => (app.input?.device === 'touch' ? `"${back ? 'Take back' : 'Bring back'}"` : app.input && signOf(app, back ? 'build.undo' : 'build.redo')) || 'the same key';
