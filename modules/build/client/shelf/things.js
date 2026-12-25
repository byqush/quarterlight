// The tool "Things". Without a selection the thing from the bar hangs at the crosshair as a ghost; a click on a standing thing selects it.
// A selected thing never moves on this screen before the server has agreed: a ghost shows where it will go, and one update follows
// when the hand lets go or rests. So a friend who moves or removes the same thing can never leave two truths behind.
import { BODY } from '../../../../shared/constants.js';
import { FAR, TONE } from '../../shared/ids.js';
import { forGlass } from '../place/signs.js';
import { AXIS_TONE } from '../handles.js';
import { createJoin } from './join.js';
import { createRow } from './row.js';
import { GRID, STEP, degrees, nextScale, snapTo, spotFor, tidy, towards, traps, wrap } from './spot.js';

const REST = 380;                      // ms without another turn or size until it is sent
const SAY = 1500;                      // ms a word stays under the crosshair
const FINE = 0.1;                      // metres of one press of an arrow key without the half-metre grid
const TWICE = 350;                     // ms in which a second click on the same spot is a tremble of the hand, not a second thing
const OVER = 1.006;                    // the ghost is a little larger than what stands in the same place, so the two never flicker
const KEYS = ['x', 'y', 'z', 'yaw', 'scale'];
const AS_NEW = Object.freeze({ data: Object.freeze({}), scale: 1 });        // one object, so that a ghost at rest is seen to be the same
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const SOLID = { solid: true };         // for a ray that looks for something to stand on

const percent = v => `${Math.round(v * 100)} %`;

export function createThings(app, core, { looks, tag, form, plate }) {
  const { aim, handles, things } = core, { props, reg, bus, audio, fx } = app;
  const spot = { x: 0, y: 0, z: 0, yaw: 0, ok: false, why: '' }, drawn = { type: null, x: 0, y: 0, z: 0, yaw: 0, scale: 1, ok: true, data: null };
  let spin = 0, snap = false, hover = null, sel = null, live = null, sent = 0, timer = 0, origin = null, dragging = null, pressed = null, last = { at: 0, x: 0, z: 0 };

  const titleOf = type => reg.props.get(type)?.title ?? 'Thing';
  const inHand = () => { const s = core.selected(); return s?.kind === 'prop' ? s : null; };
  const lookOf = type => looks.get(type) ?? AS_NEW;
  let stack = false;                                                          // with fingers, which have no key to hold: chosen in the line of buttons
  const onTop = () => app.input.held('sprint') || (stack && core.glass);
  const bounds = () => app.voxels.world.size;
  const inside = (x, y, z) => { const [sx, sy, sz] = bounds(); return x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz; };
  /** The ground below a point. What one can walk through carries nothing, so there whatever is solid below it counts: a floor, or a table. */
  function floor(x, y, z, far) {
    const hit = app.physics.ray([x, y, z], [0, -1, 0], far, SOLID);
    return hit ? hit.point[1] : null;
  }
  const stateOf = p => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.scale });
  const refuse = text => { audio.play('build:no'); tag.say(forGlass(core, text), true, SAY); };

  /** The kernel compares the whole description of a ghost each time, so it is asked only when something is different. */
  function ghost(type, p, scale, data, ok) {
    if (type === null) { if (drawn.type !== null) { props.ghost(null); drawn.type = null; } return; }
    if (drawn.type === type && drawn.x === p.x && drawn.y === p.y && drawn.z === p.z && drawn.yaw === p.yaw && drawn.scale === scale && drawn.ok === ok && drawn.data === data) return;
    Object.assign(drawn, { type, x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale, ok, data });
    props.ghost(type, drawn);
  }
  function light(id, color) {
    const key = id && `${id} ${color}`;
    if (hover === key) return;
    hover = key;
    props.outline(id, color);
  }

  // ── somebody stands there ─────────────────────────────────────────────
  function trapped(def, p) {
    for (const v of app.players.all()) {
      const b = v.me ? app.player : v;
      if (traps(def, p, { x: b.x, y: b.y, z: b.z, half: BODY.width / 2, height: BODY.height })) return v.me ? 'You are standing there' : `${v.name} is standing there`;
    }
    return '';
  }

  const join = createJoin(app, core, { floor, inside });

  // ── carrying ──────────────────────────────────────────────────────────
  function carry() {
    const hand = inHand(), over = aim.kind === 'prop' ? aim.prop : null;
    if (over && !(onTop() && aim.normal[1] === 1)) { join.clear(); ghost(null); light(over.id, TONE.paper); tag.hold(titleOf(over.type), false); return; }
    light(null);
    if (!hand) { join.clear(); ghost(null); tag.hold('', false); return; }
    if (aim.kind === 'none') { join.clear(); ghost(null); tag.hold('', false); spot.ok = false; spot.why = FAR.place; return; }
    const { data, scale } = lookOf(hand.id);
    spotFor(aim, hand.def, { spin, scale, snap, floor, inside }, spot);
    if (snap || onTop() || aim.kind === 'air') join.clear(); else join.apply(hand.def, spot, { spin, scale, data });       // who measures by half metres does not want to be pulled
    ghost(hand.id, spot, scale, data, spot.ok);
    tag.hold(spot.why, true);
  }

  async function putDown() {
    const hand = inHand();
    if (!hand) { tag.say('Choose a thing first', false, SAY); bus.emit('build:shelf', {}); return; }
    const { data, scale } = lookOf(hand.id), now = performance.now();
    if (!spot.ok) { refuse(spot.why || 'Not here'); return; }
    const who = trapped(hand.def, { ...spot, scale });
    if (who) { refuse(who); return; }
    if (now - last.at < TWICE && last.x === spot.x && last.z === spot.z) return;
    last = { at: now, x: spot.x, z: spot.z };
    const p = { type: hand.id, x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw, scale, data: structuredClone(data) };
    if (row.begin(hand.def, p)) { join.clear(); return; }                                       // a fence, a hedge, a lamp: the button is held for as many as one wants
    if (!(await things.place(p, { label: `Placing: ${hand.def.title}` }))) audio.play('build:no');
  }

  const row = createRow(app, core, { floor, inside, trapped, tag, ghost: (p, data) => ghost(p ? p.type : null, p, p?.scale, data, true), failed: () => audio.play('build:no') });

  async function takeAway(prop) {
    const { id, type } = prop;
    if (id === sel) drop();
    await things.remove([id], { label: `Taking away: ${titleOf(type)}` });
  }

  bus.on('build:thing', ({ step }) => {                                       // also when another tool puts a thing down
    if (step.do === 'update') return;
    const { x, y, z, type } = step.prop, adds = step.do === 'place', at = [x, y + 0.3, z], [w, , d] = reg.props.get(type)?.size ?? [1, 1, 1], r = Math.min(1.6, Math.max(w, d) / 2);
    audio.play(adds ? 'place:wood' : 'break:wood', { at });
    if (adds) audio.play('build:pop', { at, rate: 0.75 });
    for (let i = 0; i < 4; i++) fx.burst('place', [x + Math.cos(i * 1.57) * r, y + 0.1, z + Math.sin(i * 1.57) * r], { color: adds ? TONE.bulb : '#a89a88', count: 5 });
  });

  // ── a selected thing ──────────────────────────────────────────────────
  const selected = () => (sel === null ? null : props.get(sel));
  const shown = p => live ?? p;

  function select(id) {
    const p = props.get(id);
    if (!p) return;
    if (sel !== null) letGo();
    sel = id;
    join.clear();
    ghost(null);
    light(id, TONE.sky);
    tag.hold('', false);
    grips();
    plate.show(p, stateOf(p));
    audio.play('ui:tab');
  }
  /** Puts everything of a selection away without sending anything. */
  function drop() {
    clearTimeout(timer);
    timer = 0;
    form.forget();
    sel = live = origin = dragging = pressed = null;
    handles.hide();
    form.close();
    plate.hide();
    ghost(null);
    light(null);
  }
  function letGo() {
    if (sel === null) return;
    form.flush();
    commit();
    drop();
  }

  // Handles: three arrows and a ring around the feet, always outside of the body of the thing.
  const radius = (p, s) => { const [w, , d] = reg.props.get(p.type)?.size ?? [1, 1, 1]; return Math.min(6, Math.hypot(w, d) / 2 * s.scale + 0.45); };
  function gripAt(p, s, id) {
    const h = (reg.props.get(p.type)?.size?.[1] ?? 1) * s.scale, r = radius(p, s) + 0.12, low = s.y + Math.min(0.25, h / 2);
    if (id === 'x') return [s.x + r, low, s.z];
    if (id === 'z') return [s.x, low, s.z + r];
    return id === 'y' ? [s.x, s.y + Math.min(h + 0.12, 2.4), s.z] : [s.x, s.y + 0.06, s.z];                      // the arrow up stays within sight, also on a tree
  }
  function grips() {
    const p = selected();
    if (!p) return;
    const s = shown(p), ring = radius(p, s);
    handles.show([...Object.keys(AXES).map(id => ({ id, kind: 'arrow', at: gripAt(p, s, id), dir: AXES[id], color: AXIS_TONE[id] })), { id: 'turn', kind: 'ring', at: gripAt(p, s, 'turn'), radius: ring, color: TONE.bulb }], { start, move, end });
    grips.scale = s.scale;
  }
  function follow() {
    const p = selected();
    if (!p) return;
    const s = shown(p);
    if (s.scale !== grips.scale && !dragging) { grips(); return; }
    for (const id of ['x', 'y', 'z', 'turn']) handles.move(id, gripAt(p, s, id));
  }

  /** A new place, turn or size: shown at once, sent after a rest, or by commit() when soon is false. */
  function change(next, soon = true) {
    const p = selected();
    if (!p) return;
    const [sx, sy, sz] = bounds(), s = { ...stateOf(p), ...live, ...next };
    s.x = tidy(Math.min(sx, Math.max(0, s.x))); s.y = tidy(Math.min(sy, Math.max(0, s.y))); s.z = tidy(Math.min(sz, Math.max(0, s.z)));
    s.yaw = wrap(s.yaw);
    live = s;
    sent++;
    ghost(p.type, s, s.scale * OVER, p.data, true);
    follow();
    plate.show(p, s);
    form.place(s);
    clearTimeout(timer);
    timer = soon ? setTimeout(commit, REST) : 0;
  }

  /** Sends what is different, once. The ghost stays until the thing itself has arrived there. */
  async function commit() {
    clearTimeout(timer);
    timer = 0;
    const p = selected(), mine = live, turn = sent, id = sel;
    if (!p || !mine) return;
    const patch = {};
    for (const k of KEYS) if (Math.abs(mine[k] - (k === 'yaw' ? wrap(p.yaw) : p[k])) > 1e-4) patch[k] = mine[k];
    const label = 'scale' in patch ? 'Sizing' : 'x' in patch || 'y' in patch || 'z' in patch ? 'Moving' : 'Turning';
    if (Object.keys(patch).length) {
      const done = await things.update(id, patch, { label: `${label}: ${titleOf(p.type)}` });
      if (done) audio.play('place:wood', { at: [mine.x, mine.y + 0.3, mine.z], volume: 0.7 });
    }
    if (sel !== id || sent !== turn) return;                                   // let go, or already moving on
    live = null;
    ghost(null);
    follow();
    const now = selected();
    if (now) plate.show(now, stateOf(now));
  }

  function start(id) { const p = selected(); if (!p) return; clearTimeout(timer); timer = 0; dragging = id; origin = { ...shown(p) }; }
  function move(id, delta) {
    if (!origin || Math.abs(delta) < 1e-3) return;
    if (id === 'turn') change({ yaw: snapTo(origin.yaw + delta, snap ? STEP : Math.PI / 180) }, false);
    else change({ [id]: snap ? snapTo(origin[id] + delta, GRID) : origin[id] + delta }, false);
    const s = live;
    if (s) tag.hold(id === 'turn' ? `${degrees(s.yaw)}°` : `${id === 'y' ? 'Height' : id.toUpperCase()} ${s[id].toFixed(snap ? 1 : 2)}`, false);
  }
  function end(id, delta) {
    dragging = null;
    tag.hold('', false);
    if (delta === 0 && origin && live) { live = null; ghost(null); }           // called off, or never moved
    origin = null;
    if (live) commit(); else follow();
  }

  function nudge(name) {
    const by = snap ? GRID : FINE, yaw = towards(aim.dir[0], aim.dir[2]), p = selected(), s = shown(p);
    if (name === 'up' || name === 'down') { change({ y: s.y + (name === 'up' ? by : -by) }); return; }
    const ax = Math.round(-Math.sin(yaw)), az = Math.round(-Math.cos(yaw)), ahead = name === 'further' ? by : name === 'closer' ? -by : 0, side = name === 'right' ? by : name === 'left' ? -by : 0;
    change({ x: s.x + ax * ahead - az * side, z: s.z + az * ahead + ax * side });
  }

  // ── news of others ────────────────────────────────────────────────────
  bus.on('prop:remove', ({ prop }) => { if (prop.id === sel) drop(); if (hover?.startsWith(`${prop.id} `)) hover = null; });
  bus.on('prop:update', ({ prop, patch }) => {
    if (prop.id !== sel) return;
    if (patch.data) form.refresh(prop);
    if (!live) { follow(); plate.show(prop, stateOf(prop)); form.place(stateOf(prop)); }
  });
  bus.on('build:slots', () => { row.cancel(); if (sel !== null && core.tool() === tool) letGo(); });

  const snapWord = () => (snap ? 'Half metres: on' : 'Half metres: off');
  const act = (name, over) => {
    if (sel !== null) {
      if (name === 'turn' || name === 'turnBack') change({ yaw: snapTo(shown(selected()).yaw, STEP) + (name === 'turn' ? STEP : -STEP) });
      else if (name === 'shape') form.open();
      else if (name === 'remove') takeAway(selected());
      else if (name === 'all') { audio.play('ui:close'); letGo(); } else if (name === 'copy') { const p = selected(); letGo(); take(p); } else nudge(name);
      return;
    }
    if (name === 'turn' || name === 'turnBack') {
      if (inHand()?.def.mount === 'wall') { tag.say('It turns with its wall', false, SAY); return; }
      spin = wrap(spin + (name === 'turn' ? STEP : -STEP));
      audio.play('ui:tab', { volume: 0.6 });
      return;
    }
    if (!over) return;
    if (name === 'shape') { select(over.id); form.open(); } else if (name === 'remove') takeAway(over); else if (name === 'copy') take(over);
  };

  /** Into the hand with its settings and its size. */
  function take(p) {
    const def = reg.props.get(p.type);
    if (!def || def.hidden) { refuse('Nobody can put down another one of these'); return false; }
    const own = new Set([...Object.keys(def.data ?? {}), ...(def.fields ?? []).map(f => f.key)]);
    looks.set(p.type, { data: Object.fromEntries(Object.entries(structuredClone(p.data ?? {})).filter(([k]) => own.has(k))), scale: p.scale });
    const i = core.slots().findIndex(s => s?.kind === 'prop' && s.id === p.type);
    if (i >= 0) core.setSlot(i); else core.putSlot(core.slot, { kind: 'prop', id: p.type });
    return true;
  }

  const SELECTED = new Set(['turn', 'turnBack', 'shape', 'remove', 'all', 'copy', 'left', 'right', 'further', 'closer', 'up', 'down']);
  const tool = {
    id: 'things', title: 'Things', icon: 'armchair', order: 40, takes: 'prop',
    // With fingers a fence is drawn, and everything else is carried until the finger lets go.
    glass: { ways: ['Put down', 'Take away'], hold: () => { const hand = inHand(); return core.way === 'main' && hand && aim.kind !== 'prop' && row.step(hand.def, 1) ? 'draw' : 'carry'; }, tells: way => (way === 'alt' ? 'Tap a thing to take it away.' : sel !== null ? 'Pull an arrow, or turn the ring.' : inHand() ? 'Tap to put it down. Tap a thing to change it.' : 'Choose a thing on the shelf, or tap one to change it.') },
    enter() { hover = null; spot.ok = false; },
    exit() { row.cancel(); join.clear(); letGo(); ghost(null); light(null); hover = null; tag.hide(); },
    arrows: () => sel !== null,
    frame() {
      if (row.on) { row.frame(); return; }
      if (sel === null) { carry(); return; }
      if (!selected()) drop();
    },
    pointer(e) {
      const over = aim.kind === 'prop' ? aim.prop : null;
      if (row.on) { if (e.button === 'main' && !e.down && !e.cancelled) row.finish(); else if (e.down || e.button === 'main') row.cancel(); return; }
      if (e.button === 'main') {
        if (!e.down) { const again = pressed; pressed = null; if (!e.cancelled && again !== null && again === sel && over?.id === sel) form.open(); return; }
        if (over && !(sel === null && onTop() && aim.normal[1] === 1)) { if (over.id === sel) pressed = sel; else select(over.id); return; }
        if (sel !== null) { audio.play('ui:close'); letGo(); return; }
        putDown();
      } else if (!e.down) return;
      else if (e.button === 'pick') { if (core.pick?.()) audio.play('ui:tab'); } else if (over) takeAway(over);
      else if (sel !== null) { audio.play('ui:close'); letGo(); } else refuse('There is no thing to take away.');
    },
    wheel(step, e) {
      if (!e.shift) return false;
      // What has just been put down is what the crosshair rests on. On a gamepad the size then means that one; with Shift held a mouse means the next one, on top of it.
      if (sel === null && app.input.device === 'pad' && aim.kind === 'prop' && !onTop()) select(aim.prop.id);
      const p = selected(), hand = p ? null : inHand();
      if (p) change({ scale: nextScale(shown(p).scale, -step) });
      else if (hand) { const look = lookOf(hand.id); looks.set(hand.id, { data: look.data, scale: nextScale(look.scale, -step) }); } else return true;
      tag.say(percent(p ? live.scale : lookOf(hand.id).scale), false, SAY);
      audio.play('ui:tab', { volume: 0.5 });
      return true;
    },
    key(name, down) {
      if (name === 'extra') { if (down) { snap = !snap; tag.say(snapWord(), false, SAY); audio.play('ui:tab'); } return true; }
      if (!SELECTED.has(name) && name !== 'tip' && name !== 'shapeBack') return false;
      if (down && SELECTED.has(name)) act(name, aim.kind === 'prop' ? aim.prop : null);
      return true;                                                             // shape and tip mean nothing to a thing, and must not change the blocks unseen
    },
    hud() {
      if (form.isOpen) return [];                                              // the keys belong to the form now
      if (row.on) return [{ keys: [], text: 'Let go to put down', press: 'build.main' }, { keys: ['build.alt'], text: 'Cancel' }];
      const grid = { keys: ['build.extra'], text: snapWord() }, size = [{ keys: ['Shift', 'Wheel'], text: 'Size' }], top = core.glass ? [{ keys: [], text: 'Put on top', on: stack, run: () => { stack = !stack; } }] : [];
      if (dragging) return [{ keys: [], text: 'Let go to leave it there', press: 'build.main' }, grid];
      const pad = app.input.device === 'pad';
      if (sel !== null) {
        // A gamepad has one button for both: on a thing it takes away, beside it it lets go.
        const end = pad ? [{ keys: ['build.alt'], text: aim.kind === 'prop' ? 'Take away' : 'Unselect' }] : [...(core.glass ? [] : [{ keys: ['build.remove'], text: 'Take away' }]), { keys: ['build.all'], text: 'Unselect' }];          // the switch for thumbs says it already
        return [{ keys: ['build.main'], text: handles.hover ? 'Hold and look' : 'Pull an arrow', press: false }, ...(handles.hover ? [] : [{ keys: ['build.shape'], text: 'Change it' }]), { keys: ['build.turn'], text: 'Turn' }, ...size, grid, ...end];
      }
      if (aim.kind === 'prop') return [{ keys: ['build.main'], text: 'Select' }, { keys: ['build.alt'], text: 'Take away' }, { keys: ['build.pick'], text: 'Take one like this' }, ...(pad && !onTop() ? size : []), ...(core.glass ? [] : [{ keys: ['sprint'], text: 'Put on top' }])];
      if (!inHand()) return [{ keys: ['panel.build.shelf'], text: 'Choose a thing' }];
      return [{ keys: ['build.main'], text: join.on ? 'Put down and join' : row.step(inHand().def, 1) ? 'Put down, hold for a row' : 'Put down' }, { keys: ['build.turn'], text: 'Turn' }, ...size, grid, ...top];
    },
  };

  return {
    tool, take, select, letGo, selected,
    /** For the form: a new size or turn, shown at once and sent after a rest. */
    change, commit,
    remove() { const p = selected(); if (p) takeAway(p); },
    state() { const p = selected(); return p ? { ...stateOf(p), ...live } : null; },
    get snap() { return snap; },
  };
}
