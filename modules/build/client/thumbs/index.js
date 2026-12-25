// Building with two thumbs: a phone or a tablet in the hands. With mouse, keyboard and gamepad nothing of this part is to be seen.
//   reading.js   tap, hold or neither     fingers.js   where a finger builds     deck.js   the buttons around the thumbs and their trays
//
// What fingers do with a tool stands in tool.glass, everything optional:
//   ways     [word, word], what the big switch offers: the main button of a mouse and the other one. Without it both come from hud(), when it names both
//   hold     a finger that holds still is 'press', a button held down; 'draw', the same, but only once the finger goes on; or 'carry', nothing happens before it
//            lets go. May be a function, for a tool that has more than one in the hand
//   tells    (way) -> one sentence that says how it is done, shown until somebody has done it a few times
//   once     the second of the two ways is a choice and not a work: after one tap the first is back
//   confirm  a tap only shows the place, a button does it
//   turns    this tool looks through the crosshair and not through core.aim: a tap turns the view there first
import { createDeck } from './deck.js';
import { createFingers } from './fingers.js';

const KNOWS = 4;                       // so often somebody has done it, and the sentence is gone
const KEPT = 'ql.build.fingers';
/** The tools of other modules that were made before there were fingers. One that brings its own glass is left alone. */
const OTHERS = {
  'logic.wires': { turns: true },
  'logic.place': { turns: true, tells: () => 'Tap where it shall stand.' },
  ground: { hold: 'press', once: true, tells: way => (way === 'alt' ? 'Tap the ground you want to paint with.' : 'Hold on the ground and go over it.') },
  'race.road': { ways: ['Put down', 'Take away'], hold: 'carry', tells: () => 'Tap the ground, or the end of a road.' },
};

/** The two words of a tool that says in its hud() what both buttons of a mouse do: "Raise, hold for more" and "Lower" -> ['Raise', 'Lower']. Null when it names only one. */
export function waysOf(hud) {
  const text = id => hud?.find(e => e.keys?.length === 1 && e.keys[0] === `build.${id}`)?.text?.split(',')[0] ?? null, both = [text('main'), text('alt')];
  return both.every(Boolean) ? both : null;
}

export function create(app, core) {
  const { bus } = app;
  let done = {};
  try { done = JSON.parse(localStorage.getItem(KEPT)) ?? {}; } catch { /* a private window learns anew */ }
  const place = () => `${core.tool()?.id} ${core.way}`;
  /** Something was built. */
  function deed() {
    if (!core.glass || !core.active) return;
    const id = place();
    if ((done[id] ?? 0) >= KNOWS) return;
    done[id] = (done[id] ?? 0) + 1;
    try { localStorage.setItem(KEPT, JSON.stringify(done)); } catch { /* the same */ }
  }
  bus.on('build:edit', ({ quiet }) => { if (!quiet) deed(); });
  bus.on('build:thing', deed);
  bus.on('build:selection', ({ box }) => { if (box && core.tool()?.id === 'select') deed(); });

  const adopt = () => { for (const tool of core.tools()) if (!tool.glass && OTHERS[tool.id]) tool.glass = OTHERS[tool.id]; };
  bus.on('build:tools', adopt);
  adopt();

  const fingers = createFingers(app, core);
  core.thumbs = Object.assign(fingers, {
    ways(tool) {
      if (!tool || tool.glass?.turns || tool.glass?.confirm) return null;
      if (tool.glass?.ways) return tool.glass.ways;
      try { return tool.hidden || ['select', 'symmetry'].includes(tool.id) ? null : waysOf(tool.hud?.()); } catch { return null; }          // the line above the buttons has reported it
    },
    /** The sentence for the line above the buttons, as a list of one or none. */
    tells(tool) {
      const text = tool.glass?.tells?.(core.way);
      return text && (tool.glass.confirm || (done[place()] ?? 0) < KNOWS) ? [{ keys: [], text, press: false }] : [];
    },
  });
  createDeck(app, core, fingers);
}
