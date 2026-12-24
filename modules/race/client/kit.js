// The racing shelf in the browser: the roads of the world, and the hand that puts them down. How everything looks is in kit/models.js. Owner: W14.5.
//
// Whenever a part of a track is in the hand while building, the hidden tool "Road" takes over from "Things": its ghost shows the piece where it will really lie, already
// in its joint. It uses the same settle() as the server, so what one sees is what everybody gets. Selecting, moving and settings stay with "Things".
import { ORDER } from '../../../shared/constants.js';
import { PROP } from '../shared/ids.js';
import { MAGNET, isPiece, isTrackPart, leadFrom, network, nextNumber, openEnds, settle, snapPiece, troubleOf } from '../shared/defs/kit.js';
import { addModels, createRoads } from './kit/models.js';

const TOOL = 'race.road', QUARTER = Math.PI / 2;
const BESIDE = 5;                            // metres: so near to an open end a click on a road goes on with it; farther away it selects the piece
const SIGHT = 3.2;                           // metres the line of sight may pass an open end that hangs in the air
const AHEAD = 9;                             // metres in front of somebody who looks at the horizon
const TOWARDS = 4;                           // metres an end counts as farther away when its road would come at whoever builds: one builds away from oneself
const FEET = 700;                            // ms after an edit until the legs of the roads are measured again

const near = (a, step) => Math.round(a / step) * step;

export function create(race) {
  const { app } = race, { bus, props, audio, ui } = app;
  addModels(race);
  const roads = createRoads(race);
  let dirty = false, ground = 0, build = null, tool = null, things = null;

  // ── the roads of the world ──────────────────────────────────────────────
  bus.on('race:layout', () => { dirty = true; });
  bus.on('world:enter', () => { dirty = true; });
  bus.on('world:leave', () => { dirty = false; ground = 0; roads.clear(); }, { order: 900 });
  bus.on('edit', () => { if (roads.count().pieces) ground = performance.now() + FEET; });          // somebody has built or dug below a road
  app.settings.on?.('shell.flashes', () => roads.steady(!race.flashes()));

  // ── the hand ────────────────────────────────────────────────────────────
  const hand = () => { const s = build.selected(); return s?.kind === 'prop' && isTrackPart(s.id) ? s : null; };
  const spot = { type: '', x: 0, y: 0, z: 0, yaw: 0, ok: false, why: '', open: null, on: false };
  let flip = 0, spin = 0, over = null, lit = null, ghost = '', busy = false, joint = '', known = null, pieces = [];

  /** The roads that lie here, joined. Only worked out again when something has changed. */
  function lying() { const now = race.layout(); if (now !== known) { known = now; pieces = network(props.all()); } return pieces; }
  const keyOf = o => `${o.prop.id}.${o.end}`;

  /** The open end somebody means: the one the line of sight passes closely, else the one nearest to the point on the ground. */
  function meant(aim) {
    let best = null, least = Infinity;
    for (const e of openEnds(lying())) {
      const dx = e.x - aim.origin[0], dy = e.y - aim.origin[1], dz = e.z - aim.origin[2], t = dx * aim.dir[0] + dy * aim.dir[1] + dz * aim.dir[2], miss = t > 0 && t < 48 ? Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - t * t)) : Infinity;
      const flat = aim.kind === 'none' ? Infinity : Math.hypot(e.x - aim.point[0], e.z - aim.point[2]) + Math.abs(e.y - aim.point[1]) * 0.4;
      const facing = e.dx * aim.dir[0] + e.dz * aim.dir[2] < 0 ? TOWARDS : 0, d = (miss < SIGHT ? miss * 0.5 : flat < (aim.kind === 'prop' ? BESIDE : MAGNET) ? flat : Infinity) + facing;
      if (d < least) { least = d; best = e; }
    }
    return best;
  }

  /** Whoever looks at the horizon means the ground some steps in front of them. */
  function ahead(look) {
    const { player } = app, x = player.x - Math.sin(look) * AHEAD, z = player.z - Math.cos(look) * AHEAD, hit = app.physics.ray([x, player.y + 6, z], [0, -1, 0], 40, { props: false });
    return hit ? { x, y: hit.point[1], z } : null;
  }

  function show(on) {
    const key = on ? `${spot.type} ${spot.x} ${spot.y} ${spot.z} ${spot.yaw} ${spot.ok}` : '';
    if (key === ghost) return;
    ghost = key;
    props.ghost(on ? spot.type : null, on ? { x: spot.x, y: spot.y + 0.02, z: spot.z, yaw: spot.yaw, scale: 1, data: spot.type === PROP.gate ? { n: nextNumber(props.all(PROP.gate)) } : {}, ok: spot.ok } : undefined);
  }
  function light(id) { if (lit !== id) { lit = id; props.outline(id, '#f5ecdd'); } }

  /** Works out where the piece in the hand goes. over: the thing one would select instead. */
  function carry() {
    const s = hand(), { aim } = build;
    over = null; spot.ok = false; spot.why = '';
    if (!s) { show(false); light(null); return; }
    const type = s.id, look = Math.atan2(-aim.dir[0], -aim.dir[2]), at = aim.kind === 'none' ? ahead(look) : { x: aim.point[0], y: aim.point[1], z: aim.point[2] };
    let to = null;
    if (isPiece(type)) {
      const e = meant(aim);
      if (e) to = snapPiece(type, { x: e.x, y: e.y, z: e.z, yaw: look }, lying(), { flip, magnet: 3 });
      else if (aim.kind === 'prop') over = aim.prop;
      else if (at) to = settle(type, leadFrom(type, { ...at, yaw: near(look, QUARTER) + spin }, flip), lying());
    } else if (aim.kind === 'prop' && !isPiece(aim.prop.type)) over = aim.prop;
    else if (at) {
      const turned = near(look, QUARTER / 2) + spin;
      to = settle(type, { ...at, yaw: turned }, lying());
    }
    light(over?.id ?? null);
    if (!to) { spot.why = at ? '' : 'Look at the ground, or at the end of a road'; show(false); joint = ''; return; }
    Object.assign(spot, { type, x: to.x, y: to.y, z: to.z, yaw: to.yaw, open: to.open, on: to.on ?? true });
    spot.why = troubleOf(type, spot, lying(), app.voxels.world.size);
    spot.ok = !spot.why;
    const now = to.open ? keyOf(to.open) : '';
    if (now !== joint) { joint = now; if (now) audio.play('race:click'); }
    show(true);
  }

  async function putDown() {
    if (busy) return;
    if (!spot.ok) { if (spot.why) { audio.play('ui:error'); ui.toast(spot.why, { kind: 'warn' }); } return; }
    busy = true;
    const { type, x, y, z, yaw } = spot;
    try { if (await build.things.place({ type, x, y, z, yaw, scale: 1 }, { label: `Placing: ${app.reg.props.get(type).title}` })) { spin = 0; advise(type); } } finally { busy = false; }
  }

  /** One sentence after each step that says what comes next, and never the same one twice. */
  function advise(type) {
    const hint = (id, text) => app.tryUse('shell')?.hint(`race.kit.${id}`, text, { once: true, ms: 8000 });
    const { tracks, problems } = race.layout(), all = lying();
    if (type === PROP.start && !problems.length && tracks.size) hint('ready', 'The track is ready. Go up to the arch and use it: [[interact.use]].');
    else if (type === PROP.start) hint('arch', 'The arch is up. It tells you what the track still needs.');
    else if (type === PROP.gate) hint('gate', 'Checkpoints count on by themselves. One drives through them in this order.');
    else if (openEnds(all).length === 0) { if (!tracks.size) hint('closed', 'The road is closed. Now put the start arch across it, looking the way people shall drive.'); } else if (all.length === 1) hint('first', 'Look at one of the bright arrows and put down the next piece. [[build.turn]] turns it the other way round.');
  }

  /** Hands the thing one looks at over to the tool that can select, move and change it. */
  function give(step) { if (!things) return; build.use('things'); step(things); }
  const alike = type => type === PROP.straight || !isPiece(type);

  const road = {
    id: TOOL, title: 'Road', icon: 'route', order: 41, hidden: true,
    doing: () => 'Road',
    enter() { roads.building = true; ghost = ''; joint = ''; lit = null; },
    exit() { show(false); light(null); roads.building = false; over = null; },
    frame: carry,
    pointer(e) {
      if (!e.down) return;
      if (e.button === 'pick') { if (over ?? build.aim.prop) give(t => t.pointer(e)); return; }
      if (e.button === 'alt') { const prop = over ?? (build.aim.kind === 'prop' ? build.aim.prop : null); if (prop) build.things.remove([prop.id], { label: `Taking away: ${app.reg.props.get(prop.type)?.title ?? 'Thing'}` }); return; }
      if (over) give(t => t.pointer(e)); else putDown();
    },
    key(name, down) {
      const type = hand()?.id;
      if (name === 'turn' || name === 'turnBack') {
        if (!down || !type) return true;
        if (!isPiece(type)) spin += spot.on ? Math.PI : (name === 'turn' ? 1 : -1) * QUARTER / 2;
        else if (spot.open || !alike(type)) flip ^= 1; else spin += name === 'turn' ? QUARTER : -QUARTER;
        audio.play('ui:tab', { volume: 0.6 });
        return true;
      }
      if (name === 'extra') { if (down && type && isPiece(type) && !spot.open) { spin += QUARTER; audio.play('ui:tab', { volume: 0.6 }); } return true; }
      if (name === 'shape' || name === 'copy' || name === 'remove') { if (down && build.aim.kind === 'prop') give(t => t.key(name, true)); return true; }
      return name === 'tip' || name === 'shapeBack';                              // they mean nothing to a road, and must not change the blocks unseen
    },
    hud() {
      const away = { keys: ['build.alt'], text: 'Take away' };
      if (over) return [{ keys: ['build.main'], text: 'Select' }, { keys: ['build.shape'], text: 'Change it' }, away];
      if (!spot.type || (!spot.ok && !ghost)) return [{ keys: [], text: spot.why || 'Look at the ground' }];
      const type = hand()?.id, list = [{ keys: ['build.main'], text: spot.open ? 'Click onto the road' : 'Put down' }];
      if (!type || type !== PROP.straight || !spot.open) list.push({ keys: ['build.turn'], text: isPiece(type) && !alike(type) ? (type === PROP.bend ? 'Left or right' : type === PROP.ramp ? 'Up or down' : 'Other way round') : 'Turn' });
      if (type && isPiece(type) && !alike(type) && !spot.open) list.push({ keys: ['build.extra'], text: 'Quarter turn' });
      if (build.aim.kind === 'prop') list.push(away);
      return list;
    },
  };

  app.engine.onUpdate(() => {
    if (ground && performance.now() > ground) { ground = 0; dirty = true; }
    if (dirty) { dirty = false; roads.rebuild(); }
    // The tool changes hands with what lies in the hand, but never while "Things" holds something it has selected.
    if (build?.active && tool?.id === 'things' && hand() && !tool.arrows?.()) build.use(TOOL);
  }, ORDER.CAMERA + 9);

  // For tests and journeys, which only see the page: what is drawn, and where the piece in the hand would lie.
  bus.on('race:probe', e => { e.roads = roads.count(); e.spot = { ...spot, open: spot.open ? keyOf(spot.open) : null }; e.tracks = [...race.layout().tracks.values()].map(({ id, title, laps, length }) => ({ id, title, laps, length })); e.problems = race.layout().problems; });

  return {
    api: { count: roads.count },
    start() {
      build = app.tryUse('build');
      if (!build?.tool) { build = null; return; }
      bus.on('build:tool', e => { ({ tool } = e); if (tool?.id === 'things') things = tool; });
      bus.on('build:mode', ({ active }) => { if (!active) tool = null; });
      bus.on('build:slots', () => { flip = 0; spin = 0; });
      build.tool(road);
    },
  };
}
