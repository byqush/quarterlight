// W11.5: the nine artifacts that do something at a place or to a person: coin, match, wind, understudy, ovation, moon, crank, bell and paper door.
import { FLAGS } from '../../../shared/constants.js';
import { rng } from '../../../shared/rng.js';
import { DAWN, GALE, LAMPS, MOON, ease, galeBox, moonBox } from '../shared/artifacts.js';
import { onTouch } from './cards.js';
import { coinFace } from './models/artifacts.js';

const TAU = Math.PI * 2;
const PICKS = 24;                                // so many own worlds fit into the simple list

/** A moon as a picture: seas, craters with a bright rim, a little dust. */
function moonSkin(THREE) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), r = rng(71);
  c.width = 1024; c.height = 512;
  g.fillStyle = '#e6dff2'; g.fillRect(0, 0, 1024, 512);
  const blob = (x, y, size, color, alpha) => { for (const dx of [-1024, 0, 1024]) { const f = g.createRadialGradient(x + dx, y, 0, x + dx, y, size); f.addColorStop(0, color); f.addColorStop(0.7, color); f.addColorStop(1, 'rgba(230,223,242,0)'); g.globalAlpha = alpha; g.fillStyle = f; g.fillRect(x + dx - size, y - size, size * 2, size * 2); } };
  for (let i = 0; i < 26; i++) blob(r() * 1024, 130 + r() * 250, 30 + r() * 75, '#a79fc4', 0.34);
  for (let i = 0; i < 90; i++) {
    const x = r() * 1024, y = 40 + r() * 430, size = 4 + r() ** 3 * 34, wide = 1 / Math.max(0.35, Math.sin(y / 512 * Math.PI));
    g.globalAlpha = 0.75;
    for (const [dx, dy, k, color] of [[-0.12, -0.12, 1.12, '#fffaff'], [0, 0, 0.95, '#948bb5'], [0.13, 0.13, 0.78, '#b9b0d2']]) { g.fillStyle = color; g.beginPath(); g.ellipse(x + dx * size, y + dy * size, size * k * wide, size * k, 0, 0, TAU); g.fill(); }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function createPowers(tools) {
  const { app, use, THREE, kit, scene, veil, pool, many, lamps, cue, draw, calm, ceiling, nameOf } = tools, { engine, fx, audio, players, physics, ui } = app, { h, icon } = ui;
  const drop = object => { object.removeFromParent(); engine.dispose(object); };
  const add = object => { scene.add(object); engine.lit(object); return object; };

  fx.define('economy:updraft', { shape: 'streak', count: 5, color: ['#eaf5ff', '#a9d0ff'], glow: 0.9, life: [0.7, 1.3], size: [0.012, 0.022], grow: 0.3, speed: [9, 14], cone: 0.03, radius: 1.1, extra: 0.05 });
  fx.define('economy:motes', { shape: 'soft', count: 3, color: 'tint', base: '#e8e2ff', glow: 1.3, life: [2.2, 4], size: [0.025, 0.055], grow: 0.4, speed: [0.05, 0.25], cone: 1, lift: 0.15, radius: 1, extra: 0.3 });

  // ── the coin: the server knows, the coin only shows it ──────────────────
  draw('twice-struck-coin', u => {
    const { x, y, z, yaw, side } = u.data, r = 1.05, quiet = calm(), coin = add(kit.join(coinFace(kit, r, side))), light = pool(1.9, '#ffce7a', { power: 0 }), end = u.ms / 1000;
    light.mesh.position.set(x, y + 0.03, z);
    scene.add(light.mesh);
    const turns = quiet ? 1 : 7, down = 1.35, still = 3.7;
    const cues = [
      cue(0, () => audio.play('economy:flip', { at: [u.x, u.y + 1.4, u.z] })),
      cue(down, () => { audio.play('economy:coin-lands', { at: [x, y, z] }); fx.burst('dust', [x, y + 0.1, z], { count: 16, scale: 1.6 }); }),
      cue(still, () => { audio.play('economy:verdict', { at: [x, y + 1, z] }); fx.burst('coin', [x, y + 1.4, z], { count: 14, scale: 1.4 }); fx.label(side.toUpperCase(), [x, y + 2.5, z], { color: '#ffd27a', ms: (end - still) * 1000, rise: 0.25, size: 0.85 }); }),
    ];
    return {
      step(age) {
        for (const c of cues) c(age);
        const air = Math.min(1, age / down), spin = 1 - Math.min(1, Math.max(0, age - 0.2) / (still - 0.2)), up = air < 1 ? 7.5 * 4 * air * (1 - air) + (u.y + 1.4 - y) * (1 - air) : Math.max(0, Math.sin((age - down) * 9)) * 0.22 * Math.exp((down - age) * 5);
        const k = ease(0, 0.4, age) * (1 - ease(end - 0.45, end, age)), lean = air < 1 ? 0 : Math.sin(age * 13) * 0.09 * spin;
        coin.position.set(u.x + (x - u.x) * air, y + up + r * k, u.z + (z - u.z) * air);
        coin.rotation.set(air < 1 && !quiet ? (1 - air) * TAU * 3 : 0, yaw + turns * TAU * spin ** 2, lean, 'YXZ');
        coin.scale.setScalar(Math.max(0.001, k));
        light.power = (age > still ? 0.9 : 0.25 * air) * k;
      },
      end() { light.end(); drop(coin); },
    };
  });

  // ── the match: lamps along the way somebody has gone ────────────────────
  function streetLamp() {
    const brass = kit.mat({ color: '#a87c3a', metal: 0.7, rough: 0.4 }), dark = kit.mat({ color: '#2b2740', rough: 0.7 }), flame = kit.mat({ color: '#ffd9a0', glow: '#ff9a3d', glowPower: 2.2 });
    return kit.join(kit.group(kit.cyl(0.05, 0.09, 0.05, dark, [0, 0.025, 0], 8), kit.cyl(0.016, 0.02, 0.44, brass, [0, 0.26, 0], 6), kit.cyl(0.075, 0.05, 0.03, brass, [0, 0.49, 0], 8), kit.ball(0.07, flame, [0, 0.575, 0]), kit.cyl(0.015, 0.085, 0.06, brass, [0, 0.665, 0], 8)));
  }
  draw('lamplighters-match', u => {
    const row = many(streetLamp(), LAMPS.most), light = lamps(u.id), born = new Map(), end = u.ms / 1000, start = cue(0, () => { audio.play('economy:strike', { at: [u.x, u.y + 1.2, u.z] }); fx.burst('embers', [u.x, u.y + 1.4, u.z], { count: 10, scale: 0.6 }); });
    let list = [];
    return {
      step(age) {
        start(age);
        const next = app.store.get('state')?.[u.data.key] ?? list;
        if (next !== list) {
          const fresh = age - 1;
          for (const l of next) {
            const key = l.join();
            if (born.has(key)) continue;
            const seen = born.size > 0 || age < 1.5;                      // who comes in later finds them burning
            born.set(key, seen ? age : fresh);
            light.set(key, [l[0], l[1] + 0.9, l[2]], '#ffb45e', 13);
            if (seen) { audio.play('economy:lamp', { at: l }); fx.burst('embers', [l[0], l[1] + 0.9, l[2]], { count: 5, scale: 0.4 }); }
          }
          const there = new Set(next.map(l => l.join()));
          for (const key of born.keys()) if (!there.has(key)) { born.delete(key); light.set(key, null); }
          list = next;
        }
        const out = 1 - ease(end - 1, end, age);
        list.forEach(([x, y, z], i) => { const t = age - (born.get(list[i].join()) ?? 0), k = Math.min(1, t * 4); row.set(i, x, y, z, 1.45 * k * (1 + Math.sin(Math.min(1, t * 2.4) * Math.PI) * 0.18) * out, x * 3 + z); });
        row.count(list.length);
      },
      end() { row.end(); light.end(); },
    };
  });

  // ── the wind: a ring first, so that everybody can step out of it ────────
  draw('borrowed-gale', u => {
    const d = u.data, { box, props } = galeBox(d), zone = `economy:gale:${u.id}`, warm = GALE.warm / 1000, end = u.ms / 1000, r = GALE.half, turn = new THREE.Group(), quiet = calm();
    const column = (radius, color, power, stripes, run) => { const v = veil(new THREE.CylinderGeometry(radius * 1.12, radius, d.height, 28, 1, true).translate(0, d.height / 2, 0), color, { low: 1, high: 0.12, soft: 0.5, stripes, run }); v.most = power; turn.add(v.mesh); return v; };
    const walls = [column(r, '#6aa8ff', 0.75, 14, quiet ? 0.35 : 1.1), column(r * 0.62, '#dcefff', 0.6, 8, quiet ? 0.45 : 1.5)], ring = pool(r * 1.2, '#8fc4ff', { form: 'ring', high: 0.83, soft: 0.1 }), floor = pool(r, '#6aa8ff', { low: 0 });
    turn.position.set(d.x, d.y + 0.04, d.z);
    turn.add(ring.mesh, floor.mesh);
    scene.add(turn);
    const wind = audio.loop('economy:gale', { at: [d.x, d.y + 2, d.z], volume: 0 }), start = cue(0, () => audio.play('economy:uncork', { at: [d.x, d.y + 1, d.z] })), at = [d.x, d.y + 0.4, d.z];
    let blows = false, since = 0;
    return {
      step(age, dt) {
        start(age);
        if (!blows && age >= warm) { blows = true; physics.colliders.zone(zone, box, props); fx.burst('dust', [d.x, d.y + 0.1, d.z], { count: 26, scale: 2 }); }
        const k = ease(warm - 0.25, warm + 0.6, age) * (1 - ease(end - 0.8, end, age));
        for (const w of walls) { w.power = w.most * k; w.mesh.scale.y = 0.15 + 0.85 * k; }
        ring.power = (blows ? 0.75 : 0.5 + age / warm) * (1 - ease(end - 0.4, end, age));
        ring.mesh.scale.setScalar(ease(0, warm, age) * 0.98 + 0.02);
        floor.power = 0.3 * k;
        wind.set({ volume: k });
        if (blows && k > 0.4 && (since += dt) > (quiet ? 0.3 : 0.09)) { since = 0; fx.burst('economy:updraft', at); }
      },
      end() { physics.colliders.remove(zone); wind.stop(500); for (const v of [...walls, ring, floor]) v.end(); turn.removeFromParent(); },
    };
  });

  // ── the understudy ──────────────────────────────────────────────────────
  draw('understudy', u => {
    const d = u.data, end = u.ms / 1000, figure = app.avatars.create(d.recipe ?? players.get(u.by)?.recipe ?? {}, { name: d.name }), stage = new THREE.Group(), glow = pool(1.15, '#d58bff', { form: 'ring', high: 0.8, soft: 0.13 });
    const motion = { mode: 'walk', speed: 0, vy: 0, flags: FLAGS.GROUND, yaw: d.yaw, pitch: 0 }, sign = kit.sign(`UNDERSTUDY\nfor ${d.name}`, { color: '#f5ecdd', back: '#3a2450', size: 0.13, font: 'barlow' });
    let yaw = d.yaw, wave = 0.7;
    sign.position.set(0, 0.24, 0.62); sign.rotation.x = -0.42;
    stage.add(sign, glow.mesh);
    glow.mesh.position.y = 0.03;
    stage.position.set(d.x, d.y, d.z);
    stage.rotation.y = d.yaw + Math.PI;
    add(stage);
    figure.object.position.set(d.x, d.y, d.z);
    figure.object.rotation.y = yaw;
    figure.motion(motion);
    scene.add(figure.object);
    engine.lit(figure.object);
    const greet = app.interact.add({ id: `economy.understudy:${u.id}`, at: [d.x, d.y + 1.1, d.z], range: 2.6, label: `Say hello to the understudy`, run() { figure.play('bow'); audio.play('economy:introduce', { at: [d.x, d.y + 1, d.z], volume: 0.6 }); wave = 4; } });
    const start = cue(0, () => { audio.play('economy:introduce', { at: [d.x, d.y + 1, d.z] }); fx.burst('warp', [d.x, d.y + 1, d.z], { color: '#d58bff', count: 18, scale: 0.8 }); });
    /** Looks at whoever is nearest, like somebody who was told to be friendly. */
    function facing() {
      let best = null, most = 9;
      for (const p of players.all()) { const far = Math.hypot(p.x - d.x, p.z - d.z); if (far > 0.7 && far < most) { most = far; best = p; } }
      return best ? Math.atan2(d.x - best.x, d.z - best.z) : d.yaw;
    }
    return {
      step(age, dt) {
        start(age);
        const k = ease(0, 0.9, age) * (1 - ease(end - 1, end, age)), turn = ((facing() - yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
        yaw += turn * Math.min(1, dt * 3);
        motion.yaw = yaw;
        figure.object.rotation.y = yaw;
        figure.appear(k, '#d58bff');
        figure.motion(motion);
        figure.update(dt);
        stage.scale.setScalar(Math.max(0.001, k));
        glow.power = 0.7 * k;
        if ((wave -= dt) < 0) { wave = 5.5; figure.play('wave'); }
      },
      end() { greet(); figure.dispose(); glow.end(); drop(stage); },
    };
  });

  // ── the ovation: whoever is meant gets the light, the owner gets nothing ──
  function clappingHand() {
    const white = kit.mat({ color: '#fffaf0', rough: 0.8, glow: '#ffe3cf', glowPower: 0.12 }), rose = kit.mat({ color: '#ff4f7b', rough: 0.7 }), out = kit.group(kit.box(0.055, 0.15, 0.15, white, [0, 0.12, 0], { bevel: 0.02 }), kit.cyl(0.055, 0.062, 0.05, rose, [0, 0.02, 0], 10));
    for (let i = 0; i < 4; i++) { const f = kit.box(0.04, 0.12, 0.032, white, [0, 0.245, 0.057 - i * 0.038], { bevel: 0.012 }); f.rotation.x = (1.5 - i) * 0.09; out.add(f); }
    const thumb = kit.box(0.04, 0.1, 0.036, white, [0, 0.15, 0.1], { bevel: 0.012 });
    thumb.rotation.x = 0.7;
    out.add(thumb);
    return kit.join(out);
  }
  draw('ovation', u => {
    const { target, name } = u.data, end = u.ms / 1000, quiet = calm(), pairs = 14, crowd = many(clappingHand(), pairs * 2), up = 9.5, r = 1.5, light = lamps(u.id);
    const cone = veil(new THREE.CylinderGeometry(0.16, r, up, 32, 1, true).translate(0, up / 2, 0), '#ffe3b0', { low: 0.28, high: 1, soft: 1.3 }), spot = pool(r * 1.15, '#ffe3b0', { low: 0.62 }), group = new THREE.Group();
    const at = [0, 0, 0], loud = audio.loop('economy:applause', { at, volume: 0 });
    let placed = false, since = 9, cell = '';
    group.add(cone.mesh, spot.mesh);
    spot.mesh.position.y = 0.04;
    scene.add(group);
    const start = cue(0, () => { if (players.get(target)?.me) ui.banner('That is for you', { sub: `An ovation, arranged by ${nameOf(u.by)}`, tone: 'rose', ms: 4200 }); else fx.label(`BRAVO, ${name.toUpperCase()}!`, [at[0], at[1] + 2.9, at[2]], { color: '#ffb3c5', ms: 3600, rise: 0.5, size: 0.6 }); audio.play('crowd:cheer', { at }); });
    return {
      step(age, dt) {
        const p = players.get(target);
        if (p) { const k = placed ? Math.min(1, dt * 9) : 1; placed = true; at[0] += (p.x - at[0]) * k; at[1] += (p.y - at[1]) * k; at[2] += (p.z - at[2]) * k; }
        if (!placed) return;
        start(age);
        const k = ease(0, 0.5, age) * (1 - ease(end - 1, end, age));
        group.position.set(at[0], at[1], at[2]);
        cone.power = 0.55 * k; spot.power = 1.1 * k;
        loud.set({ at, volume: k });
        const here = `${Math.floor(at[0])},${Math.floor(at[1] + 1.5)},${Math.floor(at[2])},${k > 0.5}`;
        if (here !== cell) { cell = here; light.set(0, k > 0.5 ? [at[0], at[1] + 1.5, at[2]] : null, '#ffe3b0', 12); }
        for (let i = 0; i < pairs; i++) {
          const a = i / pairs * TAU + 0.2, far = 2.5 + (i % 3) * 0.42, pace = quiet ? 5 : 11 + i % 4, open = 0.09 + Math.abs(Math.sin(age * pace + i * 1.7)) * (quiet ? 0.08 : 0.17), y = at[1] + 0.75 + (i % 3) * 0.45 + Math.sin(age * 2 + i) * 0.05, x = at[0] + Math.sin(a) * far, z = at[2] + Math.cos(a) * far;
          const eye = engine.camera.position, size = 1.15 * k * ease(1.8, 3.2, Math.hypot(x - eye.x, y - eye.y, z - eye.z));       // nobody wants a glove before the lens
          for (const s of [-1, 1]) crowd.set(i * 2 + (s + 1) / 2, x + Math.cos(a) * s * open, y, z - Math.sin(a) * s * open, size, a + Math.PI, -0.25, -s * open * 1.4);
        }
        crowd.count(pairs * 2);
        if (k > 0.6 && (since += dt) > (quiet ? 4 : 1.1)) { since = 0; const a = Math.random() * TAU; fx.burst('confetti', [at[0] + Math.sin(a) * 1.8, at[1] + 3.1, at[2] + Math.cos(a) * 1.8], { count: quiet ? 24 : 55 }); }
      },
      end() { loud.stop(700); light.end(); crowd.end(); cone.end(); spot.end(); group.removeFromParent(); },
    };
  });

  // ── the moon ────────────────────────────────────────────────────────────
  draw('pocket-moon', u => {
    const d = u.data, { box, props } = moonBox(d), zone = `economy:moon:${u.id}`, end = u.ms / 1000, quiet = calm(), size = 1.35, light = lamps(u.id);
    const up = Math.max(2.9, Math.min(MOON.hangs, ceiling(d.x, d.y + 1.9, d.z, 8) + 1.9 - size - 0.2)), map = moonSkin(THREE), skin = kit.mat({ map, rough: 1, glow: '#ffffff', glowPower: 0.62, rim: 0.4, own: true });
    const ball = add(new THREE.Mesh(new THREE.SphereGeometry(size, 36, 24), skin)), halo = veil(new THREE.PlaneGeometry(size * 5, size * 5), '#cfc6ff', { form: 'pool', low: 0.1, power: 0 }), floor = pool(MOON.half * 0.8, '#b9b0ff', { low: 0 });
    const stones = many(kit.join(kit.group(kit.ball(0.07, kit.mat({ color: '#e8e2ff', glow: '#cfc6ff', glowPower: 0.9 }), [0, 0, 0]))), 72), edge = [];
    for (let i = 0; i < 72; i++) { const s = Math.floor(i / 18), t = (i % 18) / 9 - 1, H = MOON.half; edge.push([[t * H, -H], [H, t * H], [-t * H, H], [-H, -t * H]][s]); }
    halo.mesh.position.set(d.x, d.y + up, d.z);
    floor.mesh.position.set(d.x, d.y + 0.04, d.z);
    scene.add(halo.mesh, floor.mesh);
    physics.colliders.zone(zone, box, props);
    light.set(0, [d.x, d.y + up - size - 0.4, d.z], '#d9d2ff', 13);
    const start = cue(0, () => audio.play('economy:moonrise', { at: [d.x, d.y + up, d.z] }));
    let since = 0;
    return {
      step(age, dt) {
        start(age);
        const k = ease(0, 1.1, age) * (1 - ease(end - 0.9, end, age)), y = d.y + up * (0.45 + 0.55 * ease(0, 1.4, age)) + (quiet ? 0 : Math.sin(age * 0.8) * 0.08);
        ball.position.set(d.x, y, d.z);
        ball.rotation.y = 0.6 + age * 0.09;
        ball.scale.setScalar(Math.max(0.001, k));
        halo.mesh.position.y = y;
        halo.mesh.quaternion.copy(engine.camera.quaternion);
        halo.power = 0.34 * k; floor.power = 0.26 * k;
        for (let i = 0; i < 72; i++) stones.set(i, d.x + edge[i][0], d.y + 0.16 + Math.sin(age * 1.3 + i * 0.7) * 0.07, d.z + edge[i][1], k);
        stones.count(72);
        if (k > 0.5 && (since += dt) > 0.22) { since = 0; fx.burst('economy:motes', [d.x + (Math.random() - 0.5) * 14, d.y + 0.5 + Math.random() * 4, d.z + (Math.random() - 0.5) * 14], { color: '#e8e2ff' }); }
      },
      end() { physics.colliders.remove(zone); light.end(); halo.end(); floor.end(); stones.end(); drop(ball); map.dispose(); },
    };
  });

  // ── the crank: the own steps, back along a line of light ────────────────
  draw('rewind-crank', u => {
    const path = u.data.path.map(p => new THREE.Vector3(p[0], p[1] + 0.95, p[2])).filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > 0.05), end = u.ms / 1000, quiet = calm();
    const curve = new THREE.CatmullRomCurve3(path.length > 1 ? path : [path[0], path[0].clone().add(new THREE.Vector3(0, 0.1, 0))], false, 'centripetal'), line = veil(new THREE.TubeGeometry(curve, Math.min(120, path.length * 7), 0.055, 6), '#38d6c4', { low: 1, high: 1, soft: 0.2 });
    const rings = [0, 1].map(k => { const v = pool(0.95, '#38d6c4', { form: 'ring', high: 0.8, soft: 0.14 }); v.mesh.position.copy(curve.getPointAt(k)).y -= 0.9; scene.add(v.mesh); return v; }), here = new THREE.Vector3(), first = path[0];
    line.mesh.frustumCulled = false;
    scene.add(line.mesh);
    const start = cue(0, () => audio.play('economy:rewind', { at: first.toArray() }));
    let last = 1;
    return {
      step(age) {
        start(age);
        const k = Math.min(1, age / (end * 0.72)), out = 1 - ease(end * 0.7, end, age);
        line.power = 1.5 * out; rings[0].power = 1.3 * ease(0.3, 1, k) * out; rings[1].power = 1.3 * (1 - k);
        players.get(u.by)?.avatar?.appear(quiet ? 1 : ease(0.15, 1, k), '#38d6c4');
        for (; last > 1 - k && last > 0; last -= 0.045) { curve.getPointAt(Math.max(0, last), here); fx.burst('glow-motes', [here.x, here.y, here.z], { color: '#8ef0e3', count: 4, scale: 0.7 }); }
      },
      end() { players.get(u.by)?.avatar?.appear(1); line.end(); for (const v of rings) v.end(); },
    };
  });

  // ── the bell: everybody hears it, nobody has to come ────────────────────
  let card = null, call = null;
  const hud = ui.hud({ id: 'economy.call', slot: 'bottom', order: 2, modes: ['play', 'build'], mount(el) { card = h('div.economy-call', { role: 'status' }); el.append(card); } });
  hud.show(false);
  function hush(id) { if (call && (!id || call.id === id)) { call = null; hud.show(false); card.replaceChildren(); } }
  async function come() {
    if (!call) return;
    const { id, name } = call;
    hush();
    try { await app.net.request('economy.follow', { use: id }); ui.toast(`You followed the bell to ${name}.`, { icon: 'bell' }); } catch (err) { ui.toast(err.message, { kind: 'warn' }); }
  }
  app.input.action('economy.follow', { label: 'Follow a bell', group: 'People', keys: ['KeyJ'], when: () => !!call }, { down: come });
  function invite(u) {
    const glyph = onTouch(app) ? '' : app.input.glyph('economy.follow'), bar = h('i.economy-call-time');
    call = { id: u.id, name: u.data.name };
    bar.style.animationDuration = `${Math.max(300, u.ms - u.age)}ms`;
    card.replaceChildren(icon('bell', 26), h('div.economy-call-words', null, h('strong', null, u.data.name), h('span', null, 'rings a bell. Do you want to go there?')),
      h('div.economy-call-buttons', null, h('button.small', { type: 'button', onclick: () => hush() }, 'Stay here'), h('button.primary.small', { type: 'button', onclick: come }, 'Go there', glyph ? h('kbd', null, glyph) : null)), bar);
    hud.show(true);
  }
  draw('bell-of-here', u => {
    const d = u.data, end = u.ms / 1000, quiet = calm(), high = 70, light = lamps(u.id), group = new THREE.Group(), at = [d.x, d.y + 1.5, d.z];
    const wall = (r, color, soft) => veil(new THREE.CylinderGeometry(r, r, high, 24, 1, true).translate(0, high / 2, 0), color, { low: 1, high: 0, soft }), pillar = [wall(0.85, '#ffb13d', 1.4), wall(0.12, '#ffe2a0', 0.8)], waves = [0, 1].map(() => pool(7, '#ffc861', { form: 'ring', high: 0.93, soft: 0.06 }));
    for (const v of [...pillar, ...waves]) group.add(v.mesh);
    group.position.set(d.x, d.y + 0.05, d.z);
    scene.add(group);
    light.set(0, at, '#ffc46a', 14);
    if (u.by !== app.store.get('me')?.id) invite(u);
    let next = Math.ceil(u.age / 4000);
    return {
      step(age) {
        if (age >= next * 4 && age < end - 3) { audio.play('economy:bell', { at, volume: next ? 0.55 : 1 }); next++; }
        const k = ease(0, 0.6, age) * (1 - ease(end - 1.2, end, age));
        pillar[0].power = 0.5 * k * (quiet ? 1 : 0.88 + 0.12 * Math.cos(age * TAU / 4)); pillar[1].power = 0.6 * k;
        waves.forEach((v, i) => { const t = quiet ? 0.35 + i * 0.3 : (age / 4 + i * 0.12) % 1; v.mesh.scale.setScalar(0.06 + t * 0.94); v.power = (quiet ? 0.45 : 1.1 * (1 - t) ** 1.5) * k; });
      },
      end() { hush(u.id); light.end(); for (const v of [...pillar, ...waves]) v.end(); group.removeFromParent(); },
    };
  });

  // ── the paper door: a real door between folded paper ────────────────────
  use.prepare('economy:paper-door', async () => {
    const worlds = app.tryUse('worlds');
    if (worlds?.pick) return (await worlds.pick({ title: 'Where should the door lead?', mine: true }))?.id ?? null;
    const here = app.store.get('world')?.id, mine = (await app.http.get('/api/economy/homes')).worlds.filter(w => w.id !== here).slice(0, PICKS);
    if (!mine.length) throw new Error('The door leads to a world of your own. Make one first, then unfold it.');
    const answer = await ui.dialog({ title: 'Where should the door lead?', body: 'It stays open for a minute, for everybody here.', fields: [{ key: 'world', label: 'One of your worlds', type: 'choice', value: mine[0].id, options: mine.map(w => ({ value: w.id, label: w.name })) }], actions: [{ id: 'cancel', label: 'Not now' }, { id: 'ok', label: 'Unfold', primary: true }] });
    return answer?.action === 'ok' ? answer.values.world : null;
  });
  draw('paper-door', u => {
    const d = u.data, end = u.ms / 1000, group = new THREE.Group(), leaves = [], wide = 0.78, light = lamps(u.id);
    for (const side of [-1, 1]) {
      let parent = kit.group();
      parent.position.set(side * 1.92, 0, 0.1);
      group.add(parent);
      for (let i = 0; i < 3; i++) {                                       // three folds on either side, each one hangs on the one before
        const h0 = 4.3 - i * 0.75, white = kit.mat({ color: i % 2 ? '#e6d8c2' : '#f8f0e2', rough: 0.9, glow: '#ffd9a0', glowPower: 0.1 }), line = kit.mat({ color: '#c98a5a', rough: 0.9 }), leaf = kit.group();
        const sheet = kit.group(kit.box(wide, h0, 0.03, white, [side * wide / 2, h0 / 2, 0], { bevel: 0.004 }), kit.box(wide, 0.05, 0.045, line, [side * wide / 2, h0, 0], { bevel: 0.004 }));
        for (const y of [0.27, 0.72]) for (const f of [-1, 1]) sheet.add(kit.box(wide * 0.62, h0 * 0.32, 0.008, line, [side * wide / 2, h0 * y, f * 0.017], { bevel: 0 }), kit.box(wide * 0.62 - 0.05, h0 * 0.32 - 0.05, 0.01, white, [side * wide / 2, h0 * y, f * 0.019], { bevel: 0 }));
        leaf.add(kit.join(sheet));
        if (i) leaf.position.x = side * wide;
        parent.add(leaf);
        leaves.push({ leaf, side, i });
        parent = leaf;
      }
    }
    group.position.set(d.x, d.y, d.z);
    group.rotation.y = d.yaw;
    add(group);
    light.set(0, [d.x + Math.sin(d.yaw) * 1.2, d.y + 1.5, d.z + Math.cos(d.yaw) * 1.2], '#ffdca8', 11);
    const cues = [cue(0, () => { audio.play('economy:paper', { at: [d.x, d.y + 2, d.z] }); fx.burst('dust', [d.x, d.y + 0.1, d.z], { color: '#f5ecdd', count: 22, scale: 1.8 }); }), cue(end - 1, () => audio.play('economy:paper', { at: [d.x, d.y + 2, d.z], rate: 0.85 }))];
    return {
      step(age) {
        for (const c of cues) c(age);
        const k = ease(0, 1, age) * (1 - ease(end - 1, end, age));
        for (const { leaf, side, i } of leaves) leaf.rotation.y = -side * (i ? (i % 2 ? 1 : -1) * (Math.PI - (Math.PI - 1.15) * k) : -(1.5 - 1 * k)) * (i ? 1 : -1);
        group.scale.set(1, Math.max(0.001, 0.05 + 0.95 * k), 1);
      },
      end() { light.end(); drop(group); fx.burst('dust', [d.x, d.y + 0.5, d.z], { color: '#f5ecdd', count: 18, scale: 1.5 }); },
    };
  });

  /** The Second Dawn is spent at once, so its model is lifted for a while by itself. */
  use.on('economy:second-dawn', u => {
    const hand = tools.hold(u.by, u.item, u.no), off = engine.onUpdate(() => hand.step());
    const stop = () => { clearTimeout(timer); off(); away(); hand.end(); }, timer = setTimeout(stop, DAWN.ms / 6), away = app.bus.on('world:leave', stop);
  });
}
