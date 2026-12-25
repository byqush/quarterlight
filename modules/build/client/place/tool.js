// The tool "Blocks". A click changes one block at once. Holding the button and looking elsewhere draws a rectangle in the plane of the
// face where the press began; the wheel makes it thick. Both together are one entry of the history.
import { SHAPE } from '../../../../shared/cells.js';
import { groundUnder } from '../../shared/ground.js';
import { FAR as SAY, LIMIT, TONE } from '../../shared/ids.js';
import { orient } from '../../shared/orient.js';
import { sizeOf, sizeText, volumeOf } from '../../shared/volume.js';
import { bodiesNow, bodyIn } from '../bodies.js';
import { MARQUEE, marqueeStays } from '../marquee.js';
import { MODES, cellsOf, countCells, drawnBox, planeOf, trim } from './box.js';
import { createFront } from './front.js';
import { createGap } from './gap.js';

const HOLD_MS = 170;                 // shorter than this is a click, however much the hand trembles or the feet walk
const LINGER_MS = 130;               // a preview stays until the real blocks have been drawn in its place
const LOOK_MS = 200;                 // how often the preview at rest asks again who stands where and what the mirrors say
const FAR = LIMIT.reach * 1.5;
const FRESH = 64;                    // more cells than this do not get a second ghost of their own
const NOTHING = { cells: [], under: [] };
const PLAIN = new Set([SHAPE.CUBE, SHAPE.SLAB, SHAPE.POST, SHAPE.PLATE]);        // look the same however they are turned

/** tag: { size(text, detail), say(text), hide() }, the words under the crosshair. feel: see feel.js. lesson: see lesson.js. redraw: the strip of the bar has to ask again. */
export function createBlocks(app, core, { tag, feel, lesson, redraw }) {
  const { aim } = core, point = [0, 0, 0], reach = [0, 0, 0], hover = { x: NaN, y: 0, z: 0, cell: 0, at: 0, face: -1 };
  const front = createFront(app, core), gap = createGap(app, core);
  const going = new Set();               // ids of things that are being taken away
  let drag = null, mode = 0, lingers = 0, fresh = 0;

  /** The flower in the crosshair, when it is meant: one looks at its foot, or at nothing else that is within reach. Otherwise one looks through it, at the ground behind. */
  function flower() {
    const { plant, cell } = aim;
    return plant && (aim.kind === 'none' || (aim.kind === 'block' && cell[0] === plant.cell[0] && cell[1] === plant.cell[1] - 1 && cell[2] === plant.cell[2])) ? plant : null;
  }
  /** Where a click places something. */
  const spot = () => gap.find() ?? front() ?? flower() ?? aim;
  const reached = () => aim.plant ?? aim;                                         // to take away there has to be something in the crosshair

  // ── who stands where ──────────────────────────────────────────────────
  const bodies = () => bodiesNow(app);
  const refuse = text => { feel.refuse(); tag.say(text); };
  const standing = body => (body.me ? 'You are standing there.' : `${body.name} is standing there.`);
  /** What really happens: { cells, met, under }, see trim(). under: the ground that is filled so that nothing of it hangs in the air. */
  function cut(list, remove) {
    const { world, info } = app.voxels, how = { world, bodies: remove ? [] : bodies(), solid: info.solid, remove }, { cells, met } = trim(core.symmetry ? core.symmetry(list) : list, how);
    return { cells, met, under: remove ? [] : trim(groundUnder(world, info, cells), how).cells };
  }
  /** After the blocks and without a sound: they are what one hears and sees. */
  const fill = (under, into) => { if (under.length) core.edit(under, { into, quiet: true, mirror: false }); };

  // ── the preview while nothing is held ─────────────────────────────────
  function rest() {
    core.frames.set('place:face', null); core.frames.set('place:box', null);
    if (hover.cell) app.voxels.ghost('build:place', null);
    hover.x = NaN; hover.cell = 0; hover.face = -1;
  }

  /** The face that the crosshair rests on, as a flat square of light. filled: the ground there will be as high as the block begins. */
  function face(tone, on, filled) {
    if (on.kind === 'front' || on.kind === 'gap') { core.frames.set('place:face', { min: [...on.at], max: on.at.map(v => v + 1) }, { color: tone, exact: true, width: 0.8 }); return; }
    if (on.kind === 'plant') {                                                                // the whole cell: right takes the plant, left puts the block into its place
      core.frames.set('place:face', { min: [...aim.plant.cell], max: aim.plant.cell.map(v => v + 1) }, { color: tone, exact: true, width: 0.8 });
      return;
    }
    if (aim.kind !== 'block') { core.frames.set('place:face', null); return; }
    const axis = aim.normal[0] ? 0 : aim.normal[1] ? 1 : 2, box = { min: [...aim.cell], max: aim.cell.map(v => v + 1) };
    box.min[axis] = box.max[axis] = (filled && aim.normal[1] === 1 ? aim.at[1] : aim.point[axis]) + aim.normal[axis] * 0.004;       // a slab has its top half way up
    core.frames.set('place:face', box, { color: tone, exact: true, width: 0.8 });
  }

  function look() {
    const now = performance.now(), less = core.way === 'alt', on = less ? reached() : spot(), cell = on.inside && !less ? core.cell(on) : 0, [x, y, z] = on.at;
    const code = on !== aim ? -2 : aim.kind === 'block' ? aim.normal[0] + 2 * aim.normal[1] + 3 * aim.normal[2] + aim.height * 10 : -1;
    if (hover.x === x && hover.y === y && hover.z === z && hover.cell === cell && hover.face === code && now - hover.at < LOOK_MS) return;
    Object.assign(hover, { x, y, z, cell, at: now, face: code });
    const blocked = cell !== 0 && bodyIn(x, y, z, cell, bodies(), app.voxels.info.solid) !== null;
    const { cells, under } = cell ? cut([x, y, z, cell], false) : NOTHING;
    face(blocked || !cell ? TONE.rose : TONE.bulb, on, under[0] === x && under[1] === y - 1 && under[2] === z);
    if (!cell) { hover.seen = ''; app.voxels.ghost('build:place', null); return; }                 // also while a finger is about to take away
    const all = [...cells, ...under], seen = all.join();
    if (seen === hover.seen && !hover.dirty) return;
    hover.seen = seen; hover.dirty = false;
    app.voxels.ghost('build:place', all);
  }

  /** Keeps something of the new block on the screen until the workers have drawn it. */
  function show(cells) {
    if (cells.length > FRESH * 4) return;
    app.voxels.ghost('build:fresh', cells);
    fresh = performance.now() + LINGER_MS;
  }

  /** A boulder in the way of a wall: one does not want to change the tool for it. What cannot be set again by hand, and the marquee, need more than a click in passing. */
  async function clear({ id, type }) {
    const def = app.reg.props.get(type), name = def?.title ?? 'Thing';
    if (type === MARQUEE) { refuse(marqueeStays(app)); return; }
    if (def?.hidden) { refuse(`Nobody can set this by hand again: ${name}. Only the tool "Things" takes it away.`); return; }
    if (going.has(id)) return;                                                       // asked for already, and the answer is on its way
    going.add(id);
    try { await core.things.remove([id], { label: `Taking away: ${name}` }); } finally { going.delete(id); }
  }

  // ── a press ───────────────────────────────────────────────────────────
  function press(button, finger) {
    const remove = button === 'alt', on = remove ? reached() : spot(), thing = remove && aim.kind !== 'prop' ? aim.seen() : null;
    if (thing) { clear(thing); return; }                                             // a bush or a wall lamp: one looks through it to build, and at it to take it away
    if (on === aim && (remove ? aim.kind !== 'block' : !aim.inside)) {
      if (aim.kind === 'none') refuse(remove ? SAY.take : SAY.place);
      else if (remove && aim.prop) clear(aim.prop);
      else if (remove) refuse('There is no block.');
      else refuse(SAY.edge);
      return;
    }
    const cell = remove ? 0 : core.cell(on), start = [...(remove ? on.cell : on.at)];
    if (!remove && !cell) { refuse('Your bar holds no block.'); return; }
    const entry = core.editor.entry(remove ? 'Taking away' : 'Placing'), { cells, met, under } = cut([...start, cell], remove);
    if (cells.length) {
      if (!core.edit(cells, { into: entry, mirror: false })) return;               // no right to build any more: that has been said
      fill(under, entry);
      if (!remove) show([...cells, ...under]);
    } else if (met) refuse(standing(met));
    drag = {
      button, remove, entry, start, end: [...start], plane: planeOf(on, remove), from: on.point.map(Math.floor), depth: 1, cell, at: finger ? -Infinity : performance.now(),
      view: { look: [...aim.dir], normal: on.kind === 'air' ? null : [...on.normal], height: on.height }, moved: false, dirty: false, box: null, count: 0,
    };                                                                               // a finger has waited for its ring already, so for it a drawing begins at once
    hover.dirty = true;
    redraw();
  }

  // ── while it is held ──────────────────────────────────────────────────
  function follow() {
    const d = drag, { axis, value } = d.plane, { size } = app.voxels.world;
    if (!aim.onPlane(axis, value, FAR, point)) return;
    for (let i = 0; i < 3; i++) {
      reach[i] = i === axis ? d.start[i] : Math.min(size[i] - 1, Math.max(0, d.start[i] + Math.floor(point[i]) - d.from[i]));
      if (reach[i] === d.end[i]) continue;
      if (!d.moved && performance.now() - d.at < HOLD_MS) return;
      d.end[i] = reach[i];
      d.dirty = true;
    }
  }

  function draw() {
    const d = drag;
    d.dirty = false;
    if (!d.moved) { d.moved = true; core.frames.set('place:face', null); redraw(); }
    d.box = drawnBox(d.start, d.end, d.plane, d.depth, app.voxels.world.size);
    d.count = countCells(d.box, MODES[mode].id);
    core.work = d.box;
    core.frames.set('place:box', d.box, { color: d.remove ? TONE.rose : TONE.bulb, fill: d.count > LIMIT.ghost });
    const { cells, under } = d.count > LIMIT.ghost ? { cells: null } : cut(cellsOf(d.box, d.cell, MODES[mode].id), d.remove), much = cells !== null && cells.length <= LIMIT.ghost * 4;
    app.voxels.ghost('build:place', much ? cells.concat(under) : null, { ok: !d.remove });
    if (much) d.count = cells.length / 4 + (d.remove ? d.entry.cells.length / 5 : 0);          // what the press has taken already counts as well
    tag.size(sizeText(d.box), `${d.count.toLocaleString('en-US')} ${d.count === 1 ? 'block' : 'blocks'}${mode ? `, ${MODES[mode].title.toLowerCase()}` : ''}`);
  }

  // ── and the end of it ─────────────────────────────────────────────────
  function letGo() {
    const d = drag;
    drag = null;
    core.work = null;
    tag.hide();
    hover.x = NaN; hover.dirty = true;
    redraw();
    return d;
  }

  function finish() {
    const d = letGo();
    if (d.moved && d.box && volumeOf(d.box) > 1) {
      const { cells, met, under } = cut(cellsOf(d.box, d.cell, MODES[mode].id), d.remove);
      d.entry.label = `${d.remove ? 'Taking away' : 'Placing'} ${sizeText(d.box)}`;
      const done = cells.length > 0 && core.edit(cells, { into: d.entry, mirror: false }), slow = done && cells.length > LIMIT.slice * 4;
      if (done) fill(under, d.entry);
      if (done && !d.remove) lingers = performance.now() + LINGER_MS;
      core.frames.set('place:box', null);
      if (slow) rise(d);
      if (met) tag.say(met.me ? 'Left room for you.' : `Left room for ${met.name}.`);
      if (slow) { core.history.push(d.entry); learn(d); return; }                            // its first cells may still have to wait their turn
    }
    if (d.entry.cells.length) { core.history.push(d.entry); learn(d); }
    if (d.remove && d.entry.cells.length === 5) gap.taken([...d.start]); else if (!d.remove) gap.placed(d.start);
  }

  const learn = d => lesson.deed(d.remove ? 'take' : 'place', d.moved && d.box ? sizeOf(d.box) : null, MODES[mode].id === 'hollow');

  /** A large action arrives in slices: its frame stands until the last one is there. */
  function rise({ entry, box, remove }) {
    core.frames.set('place:rising', box, { color: remove ? TONE.rose : TONE.bulb });
    entry.done.then(() => core.frames.set('place:rising', null));
  }

  /** Changes its mind: the block of the press goes back too. */
  function cancel() {
    const d = letGo(), { world } = app.voxels, back = [], rows = d.entry.cells;
    core.frames.set('place:box', null);
    for (let i = 0; i < rows.length; i += 5) if (world.get(rows[i], rows[i + 1], rows[i + 2]) === rows[i + 4]) back.push(rows[i], rows[i + 1], rows[i + 2], rows[i + 3]);
    core.edit(back, { into: core.editor.entry('Changing my mind'), quiet: true, mirror: false });
    app.voxels.ghost('build:fresh', null);
    app.audio.play('ui:close', { volume: 0.5 });
  }

  // R, T, X and the number keys also work while drawing. The view of the press still decides which way a step rises.
  function restyle() {
    const def = drag && !drag.remove ? core.block() : null;
    if (!def) return;
    drag.cell = orient(def.num, core.shape, { ...drag.view, turn: core.turn, tip: core.tip, def });
    drag.dirty = drag.moved;
  }
  app.bus.on('build:style', restyle);
  app.bus.on('build:slots', restyle);

  const turns = () => { const def = core.block(); return !!def && (!PLAIN.has(core.shape) || !!def.push); };

  return {
    id: 'blocks', title: 'Blocks', icon: 'blocks', order: 10, takes: 'block', through: true,
    glass: { ways: ['Place', 'Take away'], hold: 'draw', tells: way => (way === 'alt' ? 'Tap a block and it goes. Hold, then drag, for many.' : 'Tap to place. Hold until the ring is full, then drag to draw.') },
    exit() {
      if (drag) { const d = letGo(); if (d.entry.cells.length) core.history.push(d.entry); }      // the ground may be gone already: what stands, stands
      rest();
      for (const id of ['build:place', 'build:fresh']) app.voxels.ghost(id, null);
      lingers = fresh = 0;
      hover.seen = '';
    },
    frame() {
      const now = performance.now();
      if (fresh && now > fresh) { fresh = 0; app.voxels.ghost('build:fresh', null); }
      if (drag) {
        follow();
        if (drag.dirty) draw();
        if (!drag.moved && hover.cell) { app.voxels.ghost('build:place', null); hover.cell = 0; core.frames.set('place:face', null); }
        return;
      }
      if (lingers) { if (now < lingers) return; lingers = 0; }
      look();
    },
    pointer(e) {
      if (e.button === 'pick') { if (e.down && !drag && core.pick?.()) app.audio.play('ui:tab'); return; }
      if (e.down) { if (drag) cancel(); else press(e.button, e.finger); return; }
      if (!drag || drag.button !== e.button) return;
      if (e.cancelled && (drag.moved || e.finger)) cancel(); else finish();
    },
    wheel(step, e) {
      if (!drag) return false;
      const before = drag.depth;
      drag.depth = Math.min(LIMIT.side, Math.max(1, drag.depth - step * (e?.shift ? 5 : 1)));
      if (drag.depth !== before) {
        draw();
        const { axis } = drag.plane, real = drag.box.max[axis] - drag.box.min[axis] + 1;
        if (real < drag.depth) { drag.depth = real; feel.refuse(); } else app.audio.play('ui:tab', { volume: 0.6, rate: 0.8 + Math.min(1, real * 0.03) });
      }
      return true;
    },
    key(name, down) {
      if (name !== 'extra') return false;
      if (down) { mode = (mode + 1) % MODES.length; if (drag?.moved) drag.dirty = true; else tag.say(`Boxes: ${MODES[mode].title.toLowerCase()}`); app.audio.play('ui:tab'); redraw(); }
      return true;
    },
    hud() {
      const fill = { keys: ['build.extra'], text: MODES[(mode + 1) % MODES.length].make };
      if (drag) {
        const up = drag.plane.axis === 1 && drag.plane.grow > 0, go = { text: drag.remove ? 'Let go to take away' : 'Let go to build', keys: [] }, stop = { text: 'Cancel', keys: [drag.remove ? 'build.main' : 'build.alt'] };
        return [
          { ...(drag.remove ? stop : go), press: 'build.main' }, { ...(drag.remove ? go : stop), press: 'build.alt' },
          { keys: ['build.prev'], text: up ? 'Higher' : 'Thicker' }, { keys: ['build.next'], text: up ? 'Lower' : 'Thinner' }, fill,
        ];
      }
      return [
        { keys: ['build.main'], text: 'Place, hold to draw' }, { keys: ['build.alt'], text: 'Take away' }, { keys: ['build.pick'], text: 'Take one like this' },
        // With fingers the shape has a large button of its own, and what turns has both here.
        ...(core.glass ? [] : [{ keys: ['build.shape', 'build.shapeBack'], text: 'Shape' }]), ...(turns() ? [{ keys: ['build.turn'], text: 'Turn' }] : []), ...(core.glass && core.shape ? [{ keys: ['build.tip'], text: 'Upside down', on: core.tip }] : []), ...(mode ? [{ keys: ['build.extra'], text: `Boxes: ${MODES[mode].title.toLowerCase()}` }] : []),
      ];
    },
    /** What is being drawn, for tests and the curious. */
    get drawing() { return drag && { box: drag.box, count: drag.count, mode: MODES[mode].id, depth: drag.depth }; },
  };
}
