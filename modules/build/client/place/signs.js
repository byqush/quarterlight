// Which sign stands for an action right now. The kernel knows the one button of an action; what a gamepad does while LB is held
// (client/keys.js, LAYER) is a second meaning of that button, and only here both are written together: "LB + X".
import { LAYER } from '../keys.js';

const ID = { shelf: 'panel.build.shelf', tool: 'build.tool', undo: 'build.undo', redo: 'build.redo', extra: 'build.extra' };
const SECOND = new Map(LAYER.map(([name]) => [ID[name], `build.pad.${name}`]));

export const isAction = key => /^[a-z][\w-]*\.[\w.-]+$/i.test(key);

/** The signs of one key of an entry, a list. Plain words such as "Shift" and "Wheel" stand for themselves; on a gamepad the wheel is two buttons. */
export function signsOf(app, key) {
  const { input } = app, pad = input.device === 'pad';
  if (key === 'Wheel' && pad) return [input.glyph('build.prev'), input.glyph('build.next')];
  if (!isAction(key)) return [key];
  const second = pad ? SECOND.get(key) : undefined, sign = second ? input.glyph(second) : input.glyph(key);
  return second && sign ? [input.glyph('build.prev'), sign] : sign ? [sign] : [];
}
/** The same in one line, for a hint or a sentence. */
export const signOf = (app, key) => signsOf(app, key).join(' + ');
