// What stands on the screen for an action, on the device in the hands: a key, a button, a word on the glass, or, where there is nothing to press,
// the way through the menu. Whoever writes a sentence asks here, so that nobody is sent looking for a key that is not there.
import { padName } from './ui-settings.js';

/** What stands on the round buttons under the right thumb (player-touch.js). */
const ROUND = { jump: 'Jump', crouch: 'Down', 'interact.use': 'Use' };
const STICK = /^(Left|Right) stick /;

/**
 * 'keys', 'pad' or 'touch'. The shell knows a phone before the first finger has touched the picture, so its word counts as long as the input says keys.
 * A gamepad and a finger the input knows first: the shell looks only now and then, and a menu opened with START would show keys for a moment.
 */
export const deviceOf = ({ input, ui }) => (input.device === 'keys' && ui.root.dataset?.device) || input.device;

/**
 * { cap } what to press, { word } what stands on the button on the glass, { way } how to get there without a button, or null when this device cannot do it.
 * Panels have a way as soon as they stand in the menu.
 */
export function signOf(app, id, device = deviceOf(app)) {
  const { input, ui } = app, a = input.actions().find(x => x.id === id);
  if (!a) return null;
  if (device === 'pad') {
    if (a.pad) return { cap: padName(a.pad) };
    const stick = input.glyph(id);
    if (STICK.test(stick)) return { cap: stick };
  } else if (device === 'touch') {
    const word = ROUND[id] ?? a.touch?.label ?? ui._dock?.().find(k => k.action === id)?.label;
    if (word) return { word };
  } else if (input.glyph(id)) return { cap: input.glyph(id) };
  const entry = ui._menuLabel?.(id);
  return entry ? { way: `Menu, then ${entry}` } : null;
}
