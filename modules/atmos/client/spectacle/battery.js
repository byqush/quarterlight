// The rocket battery: a crate of paper tubes with a fuse. Whoever lights it asks the server; the server tells the whole room when it begins and with which
// seed, and every screen draws the same rockets. Owner: W02.4.
import { TELL } from '../../shared/messages.js';
import { BATTERY } from '../../shared/props.js';
import { FUSE_MS, batteryShots, lasts } from '../../shared/shows.js';
import { noise } from './rockets.js';

const MOUTH = 0.74;                          // metres above the ground where the rockets leave
const FUSE = [[0.4, 0.5, 0.33], [0.47, 0.58, 0.39], [0.53, 0.42, 0.42], [0.55, 0.22, 0.4], [0.53, 0.05, 0.41]];
const SPARK_MS = 65;
const WORDS = { mix: 'SURPRISES', shell: 'FLOWERS', willow: 'WILLOWS', ring: 'RINGS', coin: 'COINS' };

/** A plywood crate, open at the top, with one tube for every rocket. */
function build(kit, data) {
  const { THREE } = kit, wood = kit.mat({ color: '#9a6b41', rough: 0.85 }), slat = kit.mat({ color: '#7d5333', rough: 0.85 }), dark = kit.mat({ color: '#120d16', rough: 0.95 });
  const paint = [data.color, '#f0dfc0', '#b8324f'].map(color => kit.mat({ color, rough: 0.8 })), string = kit.mat({ color: '#d8c7a2', rough: 0.95 }), flat = { bevel: 0 };
  const parts = kit.group(
    kit.box(1, 0.06, 0.72, slat, [0, 0.05, 0], flat),
    kit.box(1, 0.36, 0.04, wood, [0, 0.24, 0.34]), kit.box(1, 0.36, 0.04, wood, [0, 0.24, -0.34]),
    kit.box(0.04, 0.36, 0.64, wood, [0.48, 0.24, 0], flat), kit.box(0.04, 0.36, 0.64, wood, [-0.48, 0.24, 0], flat),
    [-0.47, 0.47].map(x => kit.box(0.09, 0.42, 0.03, slat, [x * 0.97, 0.23, 0.375], flat)), kit.box(1.04, 0.05, 0.05, slat, [0, 0.43, 0.35], flat), kit.box(1.04, 0.05, 0.05, slat, [0, 0.43, -0.35], flat),
  );
  const n = Math.min(12, Math.max(3, Math.round(data.count))), rows = n > 8 ? 3 : n > 4 ? 2 : 1, round = new THREE.CircleGeometry(0.078, 8);
  for (let i = 0, row = 0; row < rows; row++) {
    const here = Math.ceil((n - i) / (rows - row));
    for (let k = 0; k < here; k++, i++) {
      const x = (k - (here - 1) / 2) * 0.215, z = (row - (rows - 1) / 2) * 0.205, h = i % 2 ? 0.6 : 0.66;
      const hole = new THREE.Mesh(round, dark);
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(x, 0.081 + h, z);
      parts.add(kit.cyl(0.095, 0.095, h, paint[(i + row) % 3], [x, 0.08 + h / 2, z], 8), hole);
    }
  }
  parts.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(FUSE.map(p => new THREE.Vector3(...p))), 9, 0.012, 4), string));
  const label = kit.sign(`${n} ${WORDS[data.shape] ?? WORDS.mix}\nLIGHT IT, THEN STAND BACK`, { color: '#1b1530', back: '#f0dfc0', size: 0.12, font: 'barlow' }), [w] = label.userData.size;
  label.scale.setScalar(Math.min(1, 0.8 / w));
  label.position.set(0, 0.24, 0.375);
  label.rotation.z = 0.02;
  parts.add(label);
  return parts;
}

export function setupBattery(app, a, rockets) {
  const { fx, audio, voxels } = app, lit = [], waiting = [];
  app.props.model(BATTERY, { build });

  fx.define('atmos:fuse', [
    { shape: 'streak', count: 5, color: ['#ffd27a', '#fff2c8', '#ff9a4a'], glow: 2.8, life: [0.14, 0.36], size: [0.006, 0.011], grow: 0.4, speed: [0.8, 2.6], cone: 0.9, lift: 0.5, gravity: 6, drag: 1.5, extra: 0.4 },
    { shape: 'soft', count: 1, color: '#ffb35c', glow: 2.4, life: [0.09, 0.12], size: [0.05, 0.08], speed: [0, 0] },
  ]);
  fx.define('atmos:muzzle', [
    { shape: 'streak', count: 12, color: ['#ffd27a', '#ff9a4a'], glow: 2.8, life: [0.15, 0.4], size: [0.012, 0.022], grow: 0.4, speed: [4, 9], cone: 0.12, gravity: 9, drag: 2, extra: 0.4 },
    { shape: 'puff', count: 5, color: '#8f8798', life: [1.1, 2.4], size: [0.12, 0.22], grow: 5, speed: [0.5, 2], cone: 0.25, lift: 0.4, gravity: -0.3, drag: 1.6, extra: 0.5 },
  ]);
  fx.define('atmos:muzzle-light', [{ shape: 'soft', count: 1, color: '#ffb35c', glow: 2.2, life: [0.12, 0.12], size: [0.42, 0.42], grow: 1.6, speed: [0, 0] }]);
  audio.define('atmos:fuse', { bus: 'sfx', volume: 0.42, seconds: FUSE_MS / 1000, near: 3, far: 32, caption: 'a fuse burns', make(ctx, out, at) {
    noise(ctx, out, at, { type: 'highpass', from: 3200, to: 5200, gain: 0.5, up: 0.08, long: FUSE_MS / 1000 + 1.4 });
    for (let i = 0; i < 40; i++) noise(ctx, out, at + Math.random() * FUSE_MS / 1000, { type: 'bandpass', from: 3000 + Math.random() * 4000, q: 3, gain: 0.7, up: 0.001, long: 0.02 });
  } });

  function start(told, prop) {
    const id = `atmos.battery:${told.prop}`, shots = batteryShots(told.seed, told.shape, told.color, told.count, prop.yaw), b = { id, at: told.at, ends: told.at + lasts(shots) - 1500, mouth: null, fuse: null, spark: 0 };
    stand(b, prop);
    rockets.fire(id, shots, told.at, b.mouth, (shot, late) => {
      if (late >= 0.3) return;
      fx.burst('atmos:muzzle', b.mouth, { scale: prop.scale });
      if (!a.steady()) fx.burst('atmos:muzzle-light', b.mouth, { scale: prop.scale });
    });
    if (app.net.now() < told.at + 500) audio.play('atmos:fuse', { at: b.fuse[4], when: told.at });
    lit.push(b);
  }
  /** Where its rockets leave, where its fuse runs, and its light. */
  function stand(b, { x, y, z, yaw, scale }) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    b.mouth = [x, y + MOUTH * scale, z];
    b.fuse = FUSE.map(p => [x + (p[0] * c + p[2] * s) * scale, y + p[1] * scale, z + (p[2] * c - p[0] * s) * scale]);
    voxels.emitter(b.id, [x, y + 1.1 * scale, z], [14, 9, 4]);
  }
  app.net.on(TELL.rockets, told => { if (!waiting.some(w => w.prop === told.prop && w.at === told.at) && !lit.some(b => b.id === `atmos.battery:${told.prop}` && b.at === told.at)) waiting.push(told); });

  function out(i) { voxels.emitter(lit[i].id, null); lit.splice(i, 1); }
  app.bus.on('world:leave', () => { waiting.length = 0; for (let i = lit.length - 1; i >= 0; i--) { rockets.stop(lit[i].id); out(i); } });
  // Taken away while it burns: what has left the box flies on, the rest is gone with it.
  app.bus.on('prop:remove', ({ prop }) => { const i = lit.findIndex(b => b.id === `atmos.battery:${prop.id}`); if (i >= 0) { rockets.stop(lit[i].id); out(i); } });

  // Moved while it burns: light, fuse and the next rockets go along.
  app.bus.on('prop:update', ({ prop, patch }) => {
    const b = prop.type === BATTERY && ['x', 'y', 'z', 'yaw', 'scale'].some(key => key in patch) ? lit.find(l => l.id === `atmos.battery:${prop.id}`) : null;
    if (b) { stand(b, prop); rockets.move(b.id, b.mouth); }
  });

  const tip = [0, 0, 0];
  /** In every frame: batteries that were announced, and the sparks on a burning fuse. */
  return function update() {
    if (!waiting.length && !lit.length) return;
    const now = app.net.now();
    for (let i = waiting.length - 1; i >= 0; i--) {         // somebody who has just arrived may hear of a battery before it stands
      const told = waiting[i], prop = a.inWorld() ? app.props.get(told.prop) : null;
      if (prop) { waiting.splice(i, 1); start(told, prop); } else if (now > told.at + 30000) waiting.splice(i, 1);
    }
    for (let i = lit.length - 1; i >= 0; i--) {
      const b = lit[i], k = (now - b.at) / FUSE_MS;
      if (now > b.ends) { out(i); continue; }
      if (k < 0 || k >= 1 || now < b.spark) continue;
      b.spark = now + SPARK_MS;
      const along = (1 - k) * (FUSE.length - 1), j = Math.min(Math.floor(along), FUSE.length - 2), f = along - j, p = b.fuse[j], q = b.fuse[j + 1];
      for (let n = 0; n < 3; n++) tip[n] = p[n] + (q[n] - p[n]) * f;
      fx.burst('atmos:fuse', tip);
    }
  };
}
