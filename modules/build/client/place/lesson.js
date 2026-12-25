// From the first block to the first house. Nobody finds out by looking at the bar that a held button draws a wall, or that a house is one hollow box,
// so somebody who places one block after the other is told, one sentence at a time, and each only once the one before has been done.
// Whoever does it without being told never hears of it. The sentences go through the service "shell", so they share one place with all other hints.
import { spoken } from './signs.js';

const FIRST_MS = 1400;                 // between a deed and the next sentence: first one sees what one has done
const LONG = 14000;                    // ms a sentence stays, for it is to be read and done at the same time
const TWICE = 8;                       // so many deeds later it is said once more, and then never again
const FLOOR = 4, ROOM = 3;             // blocks of a drawing that is more than a tremble, and cells every side of a house has at least

// by: which deed calls for the sentence. The glyphs come from the shell. touch, pad: the same for thumbs and for a gamepad, where the hand does something else.
export const LESSONS = [
  {
    id: 'draw', keys: 'Look down at the ground, hold [[build.main]] and look along it: that draws a whole floor.',
    touch: 'Hold a finger on the ground until the ring is full, then drag: that draws a whole floor.',
  },
  {
    // "on that floor": from the side of something a drawing grows sideways. "before you let go": afterwards the wheel goes through the bar.
    id: 'house', keys: 'Now a house: draw on that floor again. Before you let go, [[build.prev]] makes it higher and [[build.extra]] makes it hollow.',
    pad: 'Now a house: draw on that floor again. Before you let go, a tap on [[build.prev]] makes it higher, and [[build.prev]] with [[build.pad.extra]] makes it hollow.',
    touch: 'Now a house: draw on that floor again. Before you let go, the other thumb taps "Higher" and "Make it hollow".',
  },
  {
    id: 'door', keys: 'Now a way in. Aim at the foot of the wall, hold [[build.alt]] and look a little higher.',
    touch: 'Now a way in. Tap "Take away", hold a finger on the foot of the wall and drag it up.',
  },
  {
    id: 'home', last: true, keys: 'That is a house. Lamps and benches for it lie on the shelf: [[panel.build.shelf]].',
    pad: 'That is a house. Lamps and benches for it lie on the shelf: [[build.prev]] with [[build.pad.shelf]].',
    touch: 'That is a house. Lamps and benches for it lie on the shelf: tap the material, then "Shelf".',
  },
];

/** What somebody has learned so far. deed(kind, size, hollow) -> the lesson to speak of now, or null. No clock and no page, so that Node can test it. */
export function createCourse(kept = {}) {
  const done = new Set(Array.isArray(kept.done) ? kept.done : []), told = { ...kept.told }, count = {};
  const open = () => LESSONS.find(l => !done.has(l.id)) ?? null;
  return {
    kept: () => ({ done: [...done], told: { ...told } }),
    open,
    isDone: id => done.has(id),
    /** kind: 'place' or 'take'. size: [x, y, z] of what was drawn, or null for a single block. */
    deed(kind, size = null, hollow = false) {
      const cells = size ? size[0] * size[1] * size[2] : 1;
      if (kind === 'place' && cells >= FLOOR && size.filter(n => n > 1).length > 1) {            // a line is no floor yet
        done.add('draw');
        if (hollow && size.every(n => n >= ROOM)) done.add('house');
      } else if (kind === 'take' && done.has('house')) done.add('door');
      const next = open();
      if (!next || (next.id === 'door' && kind === 'take')) return null;
      const n = count[next.id] = (count[next.id] ?? 0) + 1;
      return (told[next.id] ?? 0) === 0 || (told[next.id] === 1 && n > TWICE) ? next : null;
    },
    /** It has been said. */
    tell(id) { told[id] = (told[id] ?? 0) + 1; count[id] = 0; if (LESSONS.find(l => l.id === id)?.last) done.add(id); },
  };
}

export function createLesson(app, core) {
  const { store } = app;
  let who = null, course = null, timer = 0;
  const key = () => `ql.build.lesson.${who}`;
  function mine() {
    const id = store.get('me')?.id ?? null;
    if (id === who && course) return course;
    who = id;
    let kept = {};
    try { kept = JSON.parse(localStorage.getItem(key())) ?? {}; } catch { /* a private window learns anew */ }
    return course = createCourse(kept);
  }
  const save = () => { try { localStorage.setItem(key(), JSON.stringify(course.kept())); } catch { /* the same */ } };

  const placing = () => core.active && core.tool()?.id === 'blocks';             // whoever has gone on to something else is not called back

  // On a phone the sentence lies over what is being drawn. Once somebody draws, the buttons above the bar say the rest.
  const inTheWay = () => core.glass && !!core.work;

  function say(lesson) {
    const { device } = app.input, world = store.get('world'), of = course;
    if (!placing() || world?.system) return;
    const text = spoken(app, lesson[device] ?? lesson.keys);
    if (app.tryUse('shell')?.hint?.(`build.first.${lesson.id}`, text, { once: false, ms: lesson.last ? LONG / 2 : LONG, still: () => placing() && !inTheWay() && (lesson.last || !of.isDone(lesson.id)) })) { of.tell(lesson.id); save(); }
  }

  app.bus.on('world:leave', () => clearTimeout(timer));
  return {
    /** The tool Blocks has done something. In a world of the house, where one builds what is asked for, nobody is taught. */
    deed(kind, size, hollow) {
      if (store.get('world')?.system) return;
      const had = mine().kept().done.length, next = course.deed(kind, size, hollow);
      if (course.kept().done.length !== had) save();
      if (!next) return;
      clearTimeout(timer);
      timer = setTimeout(say, FIRST_MS, next);
    },
  };
}
