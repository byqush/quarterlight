// The hall while one is in it: every lamp, the glass, the own body and the dance, all led by one clock. Built when the world is known, thrown away
// when one leaves. Owner: W17.3.
import { STATE } from '../../shared/ids.js';
import { BAR_MS, evening } from '../../shared/drop.js';
import { EPOCH } from '../../shared/beat.js';
import { GLOBE } from '../../shared/defs/float.js';
import { Soft, newShow, show, words } from './program.js';
import { createFloor } from './floor.js';
import { createGlobe } from './globe.js';
import { createRing } from './ring.js';
import { createBeams } from './beams.js';
import { createFittings } from './fittings.js';
import { createMotes } from './motes.js';
import { createDance } from './dance.js';
import { createBodies } from './bodies.js';
import { createCrowd } from './crowd.js';
import { createAlong } from './along.js';

const STAND_EVERY = 0.15;                                // seconds between two looks at who stands where
const DANCED = { groove: true, thin: true, heart: true };
const HALL = 28;                                         // metres from the middle: farther out one still stands in the tunnel

export function createStage(club, world, letters) {
  const { app } = club, { engine, store } = app, { THREE, scene } = engine;
  const u = {};
  for (const key of ['Time', 'Step', 'Pulse', 'Groove', 'Density', 'Wave', 'WaveAt', 'Heart', 'HeartFar', 'Rose', 'Wash', 'Shock', 'Open', 'Bulbs', 'Stars', 'Beams', 'Up', 'Tubes', 'Chase', 'Beat', 'Lift', 'Sway']) u[`u${key}`] = { value: 0 };
  u.uSpill = u.uTubes;                                   // the neon lies on the floor as brightly as it burns
  const kit = { THREE, uniforms: u };
  const floor = createFloor(kit), globe = createGlobe(kit), ring = createRing(kit), beams = createBeams({ ...kit, spots: floor.spots }), motes = createMotes(kit);
  const group = new THREE.Group(), crowd = createCrowd(club, group), along = createAlong(club, crowd);
  const fittings = createFittings(club), dance = createDance(club, crowd.jumped, () => lit(false)), bodies = createBodies(club, world), lamps = new Soft();
  const parts = [floor, globe, ring, beams, motes];
  group.name = 'club.float';
  for (const p of parts) group.add(p.mesh);
  scene.add(group);

  const e = {}, f = {}, out = newShow(), order = { charge: 0, power: 0, flashes: true, calm: false, now: 0 }, talk = { charge: 0, bulbs: GLOBE.ring.bulbs, people: 0 };
  let burning = 0, bars = 0, slide = 0, stand = 0, before = '', full = false, saidPart = '';

  const state = key => store.get('state')?.[key];
  const drop = () => state(STATE.drop);
  /** The evening at a moment with the power people gave this Drop. */
  function at(ms, into) {
    const d = drop();
    evening(ms, 0, into);
    if (d && d.cycle === into.cycle && d.power) evening(ms, d.power, into);
    return into;
  }

  function changed(part) {
    const now = club.now();
    if (part === 'float' && before === 'hush') {
      letters.letGo(club.calm());
      if (!club.calm()) app.camera.fov(9, 900);
    }
    if (part === 'float' && order.power > 0.995 && now - e.dropAt < 2000) app.audio.play('club:float-open');
    before = part;
  }

  /** The bulbs walk to what the server says, one after the other. */
  function burn(dt) {
    const goal = state(STATE.charge) ?? 0;
    burning = goal < burning - 0.3 ? goal : burning + Math.max(-dt, Math.min(dt * 0.22, goal - burning));
    if (goal >= 0.996 && !full) { full = true; if (DANCED[e.part]) app.audio.play('club:float-full'); } else if (goal < 0.5) full = false;
    const music = app.audio.music.now();
    if (music.own) return;                                 // a song at the lanes, a record: not ours to steer
    const loud = e.part === 'float' || e.part === 'landing' ? order.power : goal;
    if (Math.abs(loud - music.heat) > 0.004) club.music.intensity(loud);
  }

  function draw(dt) {
    const now = club.now(), calm = club.calm(), flashes = club.flashes();
    at(now, e);
    const d = drop();
    order.power = d?.cycle === e.cycle ? d.power : 0;
    if (e.part !== before) changed(e.part);
    burn(dt);
    // During the hush the server has already written the power down, and at the Drop the charge is spent: the ring keeps what it had.
    order.charge = e.part === 'hush' && d?.cycle === e.cycle ? d.power : burning;
    order.flashes = flashes; order.calm = calm; order.now = now;
    show(e, order, out);
    if (flashes) lamps.forget(); else lamps.pass(out, dt);

    if (!calm) { bars += dt * 1000 / BAR_MS; u.uTime.value += dt; slide += dt * 0.0045; }
    u.uStep.value = out.step % 1024; u.uPulse.value = out.pulse; u.uGroove.value = out.groove; u.uDensity.value = out.density; u.uWave.value = out.wave; u.uWaveAt.value = out.waveAt;
    u.uHeart.value = out.heart; u.uHeartFar.value = out.heartFar; u.uRose.value = out.rose; u.uWash.value = out.wash; u.uShock.value = out.shock; u.uOpen.value = out.open;
    u.uBulbs.value = out.bulbs; u.uStars.value = out.stars; u.uBeams.value = out.beams; u.uUp.value = out.up; u.uTubes.value = out.tubes; u.uChase.value = out.chase;
    u.uBeat.value = e.beat + e.phase; u.uLift.value = out.lift; u.uSway.value = calm ? 0 : 1;
    motes.mesh.visible = out.wash > 0.01 && out.lift > 0;

    talk.charge = order.charge; talk.people = d?.cycle === e.cycle ? d.people : 0;
    ring.say(words(e, talk)); ring.slide(slide % 1);
    globe.turn((now - EPOCH) / 3.6e6 % 6.283185);        // once round in six hours: nobody sees it move, and every evening has other stars
    beams.update(bars, out.up);
    fittings.light(out.tubes, out.wash);
    hint();

    const people = app.players.all();
    if ((stand -= dt) <= 0) { stand = STAND_EVERY; floor.stand(people); }
    dance.others(floor, people, DANCED[e.part] === true, crowd.beatOf);
    along.update(e.part, people, dt);
    crowd.update(dt, now, order.power, d?.cycle === e.cycle - 1 ? d.power : 0, order.charge, people, along.partners);
    floor.update(dt, flashes);
  }

  /** Where a jump counts. once false: said again to somebody who jumps to the music beside the lit floor. */
  function lit(once) { app.tryUse('shell')?.hint?.('club.dance', 'Step on the lit floor and press [[jump]] on the beat. Every good jump lights bulbs in the ring.', { once }); }
  /** One sentence at the moment it is useful, once in a lifetime. Out in the tunnel there is no floor yet, and nobody drifts. */
  function hint() {
    if (e.part === saidPart || Math.hypot(app.player.x - GLOBE.x, app.player.z - GLOBE.z) > HALL) return;
    saidPart = e.part;
    if (e.part === 'groove') lit(true);
    else if (e.part === 'float') app.tryUse('shell')?.hint?.('club.float', 'You drift where you look. Near a wall, the ring or the glass, [[jump]] pushes you off.');
  }

  return {
    group, floor, crowd, along, out, evening: e,
    draw,
    /** Before the body moves. */
    weigh(dt) { bodies.step(at(club.now(), f).part, dt); },
    /** After it has moved. */
    dance() { dance.step(floor, DANCED[f.part] === true); },
    dispose() {
      scene.remove(group);
      for (const p of parts) p.dispose();
      along.dispose(); crowd.dispose(); fittings.dispose(); bodies.dispose(); dance.forget(); letters.clear();
    },
  };
}
