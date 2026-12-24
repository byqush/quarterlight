// The ring line as one sees, hears and rides it. Where a car is says shared/tram.js; here it gets its body, its bell, its benches and its passengers.
import * as THREE from 'three';
import { ORDER } from '../../../../shared/constants.js';
import { CARS, SEATS, SHELTERS, SPEED, aboard, inCar, inWorld, meet, mount, nextCar, plan, pose } from '../../shared/tram.js';
import { car as buildCar, chains } from './car.js';
import { createLine } from './line.js';
import { passengers } from './passengers.js';
import { createSigns } from './signs.js';
import { sounds } from './sounds.js';
import { brushes, materials, melted } from './weld.js';

const READ = 42;                                        // metres from which letters are drawn
const SHADOW = 34;                                      // metres from which a car throws a shadow
const HEAR = 60;                                        // metres from which a car is heard
const FREE = new Set(['seat', 'fly', 'down']);          // ways of moving that a car leaves alone
const HINT_AT = 9;                                      // metres to a shelter at which the hint appears

export function createTram(hub) {
  const { app } = hub;
  let shape = null, links = null, live = null;
  sounds(app);

  hub.whileInCity(() => {
    const { scene, camera } = app.engine, { player } = app, root = new THREE.Group(), offs = [mount(app.physics.colliders)];
    shape ??= (() => { const m = brushes(app.props.kit)(); buildCar(m); return melted(app.props.kit, m.done()); })();
    links ??= (() => { const m = brushes(app.props.kit)(); chains(m); return melted(app.props.kit, m.done()).paint; })();
    root.name = 'hub:tram';
    scene.add(root);
    const line = createLine(app), signs = createSigns(app), mats = materials(app.props.kit);
    const body = new THREE.InstancedMesh(shape.paint, mats.paint, CARS), glow = new THREE.InstancedMesh(shape.glow, mats.glow, CARS), chain = new THREE.InstancedMesh(links, mats.paint, CARS * 2), matrix = new THREE.Matrix4(), other = new THREE.Matrix4(), round = new THREE.Matrix4().makeRotationY(Math.PI), up = new THREE.Vector3(0, 1, 0);
    body.name = 'hub:tram-cars';
    for (const mesh of [body, glow, chain]) { mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    root.add(line.object, signs.stops, signs.board, body, glow, chain);
    for (let i = 0; i < CARS; i++) { body.setMatrixAt(i, matrix); glow.setMatrixAt(i, matrix); chain.setMatrixAt(i, matrix); chain.setMatrixAt(CARS + i, matrix); }
    app.engine.lit(body); app.engine.lit(chain);
    glow.castShadow = chain.castShadow = false;

    const poses = Array.from({ length: CARS }, () => ({ x: 0, y: 0, z: 0, yaw: 0 })), plans = Array.from({ length: CARS }, () => ({ stop: 0, standing: false, left: 0 })), was = new Array(CARS).fill(null);
    const p = {}, w = {}, old = {}, gone = new THREE.Matrix4().makeScale(0, 0, 0);
    let sat = null, roll = null, tick = 0;

    // ── feet ──────────────────────────────────────────────────────────
    offs.push(app.engine.onFixed(() => {
      if (sat || !player.alive || FREE.has(player.mode)) return;
      meet(player.body, app.physics.colliders.time || hub.now());
    }, ORDER.PLAYER + 1));

    // ── benches ───────────────────────────────────────────────────────
    const spot = [0, 0, 0];
    /** The car one stands in, or -1. */
    function riding() {
      for (let i = 0; i < CARS; i++) if (Math.abs(player.x - poses[i].x) < 5 && Math.abs(player.z - poses[i].z) < 5 && aboard(inCar(poses[i], player.x, player.y, player.z, p))) return i;
      return -1;
    }
    /** The free place one looks at most; the number of the seat or -1. */
    function free(car) {
      let best = -1, least = 1.9;
      inCar(poses[car], player.x, player.y, player.z, p);
      const px = p.x, pz = p.z, look = player.yaw - poses[car].yaw, lx = -Math.sin(look), lz = -Math.cos(look);
      for (let i = 0; i < SEATS.length; i++) {
        const s = SEATS[i], d = Math.hypot(s.x - px, s.z - pz), turn = ((s.x - px) * lx + (s.z - pz) * lz) / (d || 1), worth = d - turn * 0.6;
        if (d < 2 && worth < least && !friends.sits(car, i)) { best = i; least = worth; }
      }
      return best;
    }
    const friends = passengers(app, poses);
    offs.push(friends.off);
    offs.push(app.interact.add({
      id: 'hub:tram-seat', range: 2.6, label: 'Sit down', enabled: () => !sat && player.mode !== 'seat',
      at() {
        const car = sat ? -1 : riding(), i = car < 0 ? -1 : free(car);
        if (i < 0) return null;
        inWorld(poses[car], SEATS[i].x, SEATS[i].y + 0.6, SEATS[i].z, w);
        spot[0] = w.x; spot[1] = w.y; spot[2] = w.z;
        return spot;
      },
      run() {
        const car = riding(), i = car < 0 ? -1 : free(car);
        if (i < 0) return;
        const seat = SEATS[i], here = [0, 0, 0];
        sat = { car, seat, yaw: poses[car].yaw };
        player.setMode('seat', { at() { pose(car, hub.now(), old); inWorld(old, seat.x, seat.y, seat.z, w); here[0] = w.x; here[1] = w.y; here[2] = w.z; return here; }, yaw: poses[car].yaw + seat.yaw });
        app.audio.play('hub:tram-seat', { volume: 0.5 });
      },
    }));
    /** Up again: into the aisle, and as fast as the car. */
    function rise() {
      const { car, seat } = sat, now = hub.now();
      sat = null;
      if (!player.alive) return;
      pose(car, now - 50, old);
      const { x, y, z } = old;
      pose(car, now, old);
      inWorld(old, seat.stand, seat.y + 0.02, seat.z, w);
      player.x = w.x; player.y = w.y; player.z = w.z;
      player.vx = (old.x - x) * 20; player.vy = (old.y - y) * 20; player.vz = (old.z - z) * 20;
    }
    // Whoever is taken elsewhere while sitting (a respawn, a friend who calls) must not be fetched back into the car.
    offs.push(app.engine.onUpdate(() => {
      if (!sat) return;
      const { car, seat } = sat, q = poses[car];
      if (player.mode !== 'seat') { if (Math.hypot(player.x - q.x, player.z - q.z) < 8) rise(); else sat = null; return; }
      pose(car, hub.now(), q);
      inWorld(q, seat.x, seat.y, seat.z, w);
      player.x = w.x; player.y = w.y; player.z = w.z;
      player.yaw += q.yaw - sat.yaw;
      sat.yaw = q.yaw;
    }, ORDER.PLAYER + 1));

    // ── every frame ───────────────────────────────────────────────────
    offs.push(app.engine.onUpdate(() => {
      const now = hub.now(), eye = camera.position;
      let near = -1, least = Infinity;
      for (let i = 0; i < CARS; i++) {
        const q = pose(i, now, poses[i]), d = Math.hypot(q.x - eye.x, q.y + 1.5 - eye.y, q.z - eye.z), a = plan(i, now, plans[i]);
        if (d < least) { least = d; near = i; }
        matrix.makeRotationAxis(up, q.yaw).setPosition(q.x, q.y, q.z);
        body.setMatrixAt(i, matrix); glow.setMatrixAt(i, matrix);
        chain.setMatrixAt(i, a.standing ? gone : matrix);                              // the outer side stays closed, see chained() in shared/tram.js
        chain.setMatrixAt(CARS + i, other.multiplyMatrices(matrix, round));
        if (was[i] !== null && was[i] !== a.standing && d < HEAR) {
          spot[0] = q.x; spot[1] = q.y + 2.6; spot[2] = q.z;
          app.audio.play(a.standing ? 'hub:tram-stop' : 'hub:tram-bell', { at: spot });
        }
        was[i] = a.standing;
      }
      body.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = true;
      chain.visible = least < READ; chain.instanceMatrix.needsUpdate = chain.visible;
      body.castShadow = least < SHADOW;
      line.look();

      let stop = 0, way = Infinity;
      for (let i = 0; i < SHELTERS.length; i++) { const d = Math.hypot(SHELTERS[i].x - eye.x, SHELTERS[i].z - eye.z) + Math.abs(eye.y - 42); if (d < way) { way = d; stop = i; } }
      body.getMatrixAt(near, matrix);
      signs.show(now, way < READ, least < READ ? near : -1, matrix);
      hum(near, least, now);
      if (++tick % 40 === 0 && way < HINT_AT && riding() < 0) {
        const s = nextCar(stop, now);
        if (s < 40) app.tryUse('shell')?.hint('hub:tram', 'The tram costs nothing. Walk in through its open side and see the city from above.', { once: true });
      }
    }, ORDER.SIM));

    /** Wheels on the rail, louder the faster they turn. One voice for the nearest car is enough: they are never close to each other. */
    function hum(car, d, now) {
      if (d > HEAR) { roll?.stop(400); roll = null; return; }
      const q = poses[car];
      pose(car, now - 100, old);
      const speed = Math.hypot(q.x - old.x, q.y - old.y, q.z - old.z) * 10 / SPEED;
      spot[0] = q.x; spot[1] = q.y + 0.6; spot[2] = q.z;
      wheel.at = spot; wheel.volume = 0.04 + Math.min(1.2, speed) * 0.5; wheel.rate = 0.7 + Math.min(1.2, speed) * 0.4;
      if (roll) roll.set(wheel); else roll = app.audio.loop('hub:tram-roll', wheel);
    }
    const wheel = { at: spot, volume: 0, rate: 1 };

    live = { poses, signs, seated: () => sat && { car: sat.car, seat: SEATS.indexOf(sat.seat) } };
    return () => {
      live = null; sat = null;
      roll?.stop(100);
      for (const off of offs) off?.();
      line.free(); signs.free();
      root.removeFromParent();
      body.dispose(); glow.dispose(); chain.dispose(); mats.paint.dispose(); mats.glow.dispose();
    };
  });

  return {
    /** What the ring line does right now, for whoever wants to talk about it: { cars: [{ x, y, z, yaw }], signs, seated }; null outside of the city. */
    now: () => live && { cars: live.poses.map(q => ({ ...q })), signs: live.signs.said(), seated: live.seated() },
  };
}
