// What can be done with a selection. Every action is one entry of the history: its blocks and the things that travel along come back together.
import { clipCells, clipProps, cutClip, propsIn } from '../../shared/clip.js';
import { sizeOf } from '../../shared/volume.js';
import { boxAt, boxFits, carryCells, clearCells, fillCells, hollowCells, onlyChanges, reflectProps, replaceCells, shapeClip, turnedCorner } from '../../shared/transform.js';
import { groundUnder } from '../../shared/ground.js';
import { LIMIT } from '../../shared/ids.js';
import { areThere, bodiesNow, namesOf, shutIn, spare } from '../bodies.js';

const TOGETHER = 8;                                                                   // things that are asked for at the same time; client/pace.js knows how many the server takes
const SLOW_MS = 2000;                                                                 // things that need longer than this to follow are announced
const WAITING = 12;                                                                   // steps that may wait for the one before
const GIVE_UP = 3;                                                                    // refusals after which the rest is not even tried

const some = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const contents = (blocks, things) => [blocks && some(blocks, 'block', 'blocks'), things && some(things, 'thing', 'things')].filter(Boolean).join(', ') || 'Empty';

export function createWork(app, core, mirrors) {
  const jobs = [];
  let travelling = 0;
  const say = (text, kind = 'info') => app.ui.toast(text, { kind }), world = () => app.voxels.world;
  /** What puts a copy down: a key, or the word on the list and on the strip for whoever has none. */
  const paste = () => (app.input.device === 'keys' ? app.input.glyph('build.paste') : '"Paste"');
  const inside = box => propsIn(app.props.all(), box);

  /** One thing after the other: a second step on the same selection waits until the server has moved the things of the first. */
  function queue(fn) {
    if (jobs.length < WAITING) jobs.push({ fn, here: world() }); else say('The things of the last steps are still on their way. Give them a moment.', 'warn');
    pump();
  }
  function pump() {
    while (!travelling && jobs.length) {
      const { fn, here } = jobs.shift();
      if (here === world()) fn();
    }
  }
  function follow(promise) {
    travelling++;
    promise.catch(err => app.log.error('Things could not follow their blocks', err)).then(() => { travelling--; pump(); });
  }

  /** Runs fn for every item, a few at a time. How fast they may follow each other is one count for the whole page, see client/pace.js. */
  async function follows(kind, items, fn) {
    if (!items.length) return;
    const here = world(), ms = core.editor.pace.later(kind, items.length);
    let bad = 0, next = 0;
    if (ms > SLOW_MS) say(`That is a lot of things at once. They follow within ${Math.ceil(ms / 1000)} seconds.`);
    const hand = async () => { while (next < items.length && bad < GIVE_UP && world() === here) if (!(await fn(items[next++]))) bad++; };
    await Promise.all(Array.from({ length: Math.min(TOGETHER, items.length) }, hand));
  }

  /**
   * The one way in which this part changes the world.
   * cells: flat list. places: things to put down. moves: [{ id, to }]. removes: ids. carried: the cells come from somewhere else, so none may be left out.
   * stands: something new that stands on the ground, and where that is half a block high it is filled, as under a single block.
   * Returns true when something will happen, false when nothing would change, null when it is not possible now (the player has been told).
   */
  function act(label, { cells = [], places = [], moves = [], removes = [], carried = false, stands = false }) {
    if (core.refuse()) return null;
    if (core.editor.busy) { say('The last step is still being built. Give it a moment.', 'warn'); return null; }
    if (stands) cells = cells.concat(groundUnder(world(), app.voxels.info, cells));
    const wish = onlyChanges(world(), cells), { cells: list, met } = spare(wish, bodiesNow(app), app.voxels.info.solid), entry = core.editor.entry(label), waits = [];
    // No block closes around anybody. Something new leaves room for whoever stands there; something carried has left its old place, so it waits until there is room for all of it.
    if (met.length && carried) { say(`${areThere(met)} standing where it would go. ${met.some(b => b.me) ? 'Step aside and try again.' : 'Wait a moment, or find another place.'}`, 'warn'); return null; }
    places = places.filter(p => !isThere(p));
    if (!list.length && !places.length && !moves.length && !removes.length) {
      if (met.length) { say(`${areThere(met)} standing there.`, 'warn'); return null; }
      return false;
    }
    const shut = met.filter(b => shutIn(b, list, world(), app.voxels.info.solid));           // inside something solid the room that is left has no door
    // What is carried far away counts twice, once where it was and once where it goes, so it may need two portions.
    for (let i = 0; i < list.length; i += LIMIT.volume * 4) { core.edit(list.slice(i, i + LIMIT.volume * 4), { label, into: entry, mirror: false, careful: carried }); waits.push(entry.done); }
    if (places.length || moves.length || removes.length) {
      const things = (async () => {
        if (removes.length) await core.things.remove(removes, { label, into: entry });
        await follows('update', moves, m => core.things.update(m.id, m.to, { label, into: entry }));
        await follows('place', places, p => core.things.place(p, { label, into: entry }));
      })();
      waits.push(things);
      follow(things);
    }
    entry.done = Promise.all(waits);
    core.history.push(entry);
    if (shut.length) say(`Left room for ${namesOf(met)}, but there is no way out of it. Take the step back, or open a way.`, 'warn');
    else if (met.length) say(`Left room for ${namesOf(met)}.`);
    return true;
  }

  /** The same thing in exactly this place: whoever does something once more, because room was left for somebody, must not get every bench twice. */
  const same = (a, b) => Math.abs(a - b) < 1e-3;
  const isThere = p => app.props.all().some(q => q.type === p.type && same(q.x, p.x) && same(q.y, p.y) && same(q.z, p.z) && same(q.yaw ?? 0, p.yaw ?? 0) && same(q.scale ?? 1, p.scale ?? 1));

  /** Things that the player could not place by hand cannot be copied either. */
  const mayCopy = p => { const def = app.reg.props.get(p.type); return !!def && !def.hidden; };
  function take(box) { const clip = cutClip(world(), box, app.props.all()); clip.props = clip.props.filter(mayCopy); return clip; }

  /** Moves everything in a box somewhere else, turned and mirrored on the way. The things stay the same things. */
  function carry(box, at, turns, mirror, label) {
    const props = inside(box), clip = shapeClip(cutClip(world(), box, props), turns, mirror), next = boxAt(at, clip.size);
    if (!boxFits(next, world().size)) { say('There is no room for that: the world ends here.', 'warn'); return null; }
    const moves = clipProps(clip, at).map((p, i) => ({ id: props[i].id, to: { x: p.x, y: p.y, z: p.z, yaw: p.yaw } }));
    return act(label, { cells: carryCells(clip, at, box, turns, mirror), moves, carried: true }) === null ? null : next;
  }

  /** Where the player looks: along x or z, as { axis, sign }. */
  function ahead() { const d = core.aim.dir, axis = Math.abs(d[0]) > Math.abs(d[2]) ? 0 : 2; return { axis, sign: d[axis] < 0 ? -1 : 1 }; }

  const work = {
    ahead,
    /** Everything in a box as a clip, for showing it. */
    look: box => cutClip(world(), box, app.props.all()),
    /** The mirror that swaps left and right for somebody who looks this way. */
    sideways: () => (ahead().axis === 0 ? 'z' : 'x'),

    copy(quiet = false) {
      const clip = take(core.selection), blocks = clip.cells.reduce((n, c) => n + (c ? 1 : 0), 0);
      if (!blocks && !clip.props.length) { say('There is nothing in there to copy.', 'warn'); return false; }
      core.clip = clip;
      if (!quiet) say(`Copied ${contents(blocks, clip.props.length).toLowerCase()}. ${paste()} puts it down.`, 'good');
      return true;
    },
    cut() {
      each(box => {
        const things = inside(box), left = things.filter(p => !mayCopy(p)).length, old = core.clip;
        if (!work.copy(true)) return;
        if (!act('Cutting out', { cells: clearCells(world(), box), removes: things.filter(mayCopy).map(p => p.id) })) { core.clip = old; return; }
        say(`Cut out. ${paste()} puts it down again.${left ? ' What cannot be copied stayed.' : ''}`, 'good');
      });
    },
    remove() {
      each(box => { if (act('Taking away',{ cells: clearCells(world(), box), removes: inside(box).map(p => p.id) }) === false) say('It is empty already.'); });
    },

    /** Something else in the same place, and the selection goes with it. */
    turn(back = false) { again(box => carry(box, turnedCorner(box), back ? 3 : 1, '', 'Turning')); },
    mirror() { const axis = work.sideways(); again(box => carry(box, box.min, 0, axis, 'Mirroring')); },
    shift(dx, dy, dz) { again(box => carry(box, [box.min[0] + dx, box.min[1] + dy, box.min[2] + dz], 0, '', 'Moving')); },
    /** Called by the stamp when something that was lifted is put down. */
    carry,

    fill() {
      const def = core.block();
      if (!def) { say('Take a block into your hand first.', 'warn'); return; }
      each(box => { if (act('Filling', { cells: fillCells(world(), box, core.cell(), { exact: !!def.push }), stands: true }) === false) say(`It is full of ${def.title.toLowerCase()} already.`); });
    },
    /** from: the number of the block that has to go. */
    replace(from) {
      const def = core.block(), old = app.voxels.info.defs[from];
      if (!def) { say('Take a block into your hand first.', 'warn'); return; }
      if (!old) { say('There is no block in there to replace.', 'warn'); return; }
      if (def.num === from) { say(`Take another block into your hand: this would put ${def.title.toLowerCase()} in the place of ${old.title.toLowerCase()}.`, 'warn'); return; }
      each(box => { if (act('Replacing', { cells: replaceCells(world(), box, from, def.num) }) === false) say(`There is no ${old.title.toLowerCase()} in there.`); });
    },
    hollow() {
      each(box => { if (act('Hollowing out', { cells: hollowCells(world(), box) }) === false) say('There is nothing inside that could come out.'); });
    },

    /** Which way "stack" goes: { axis, sign, word }. */
    way() {
      const d = core.aim.dir;
      if (Math.abs(d[1]) > 0.7) return { axis: 1, sign: d[1] < 0 ? -1 : 1, word: d[1] < 0 ? 'down' : 'up' };
      return { ...ahead(), word: 'ahead' };
    },
    stack() {
      const { axis, sign } = work.way();
      again(box => {
        const at = [...box.min], clip = take(box);
        at[axis] += sign * sizeOf(box)[axis];
        const next = boxAt(at, clip.size);
        if (!boxFits(next, world().size)) { say('There is no room for another one: the world ends here.', 'warn'); return null; }
        const done = act('Stacking', { cells: clipCells(clip, at), places: clipProps(clip, at), stands: true });
        if (done === false) say('There is nothing in there to stack, or the next one stands already.', 'warn');
        return done ? next : null;
      });
    },

    /** Puts a clip down as something new, with its reflections while mirrors stand. */
    place(clip, at, label) {
      const cells = clipCells(clip, at), props = clipProps(clip, at).filter(mayCopy);
      return act(label, { cells: core.symmetry ? core.symmetry(cells) : cells, stands: true, places: mirrors.on ? props.flatMap(p => reflectProps(mirrors.on, p)) : props });
    },
  };

  /** Runs fn(box) with the box that is selected when its turn comes. */
  function each(fn) { queue(() => { if (core.selection) fn(core.selection); }); }
  /** The same for steps that take the selection along: fn returns the box that is selected afterwards, or null when nothing came of it. */
  function again(fn) { each(box => { const next = fn(box); if (next) core.select(next); }); }
  return work;
}
