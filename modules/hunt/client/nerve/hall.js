// The hall with the meter: ten rings of bulbs, a grey cabinet, and everything that happens around them. It only shows what the room says (hunt.nerve). Owner: W13.2.
import { NERVE, REACH, RINGS, SITE, STATE, STEP } from '../../shared/defs/nerve.js';
import { lightOf } from '../lib.js';
import { ASH, ASH_DARK, BRASS, BULB, DEAD, EMBER, IRON, PAPER, bulbs, facing } from './models.js';
import { sound } from './sounds.js';

const W = 512, H = 400;                                  // pixels of the screen
const GREEN = '#9fe8c0', WARN = '#ff6a58';
const CASE = { from: 250, length: 850 };                 // ms after the end of the silence, and how long a part falls
const SHOW = { screen: 1250, laugh: 1700, bulb: 2200, coin: 2500, rest: 3900 };
const WARM = '#ffc98a';
const FRONT = 0.88;                                      // where the grey front stands, metres before the middle

// ── the cabinet ───────────────────────────────────────────────────────────
function paper(kit, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const map = new kit.THREE.CanvasTexture(c);
  map.colorSpace = kit.THREE.SRGBColorSpace;
  return { g: c.getContext('2d'), map };
}

export function meterModel(hall) {
  return {
    build(kit) {
      const { THREE } = kit, wood = kit.mat({ color: '#6b4630', rough: 0.5 }), dark = kit.mat({ color: '#1b1420', rough: 0.5 }), brass = kit.mat({ color: BRASS, rough: 0.3, metal: 0.8 }), rose = kit.mat({ color: '#8f2f48', rough: 0.35 }), iron = kit.mat({ color: IRON, rough: 0.4, metal: 0.5 });
      const ash = kit.mat({ color: ASH, rough: 0.5, metal: 0.2 }), grey = kit.mat({ color: ASH_DARK, rough: 0.5, metal: 0.3 }), bolt = kit.mat({ color: '#c4c0cc', rough: 0.3, metal: 0.7 });
      // hers, underneath
      const old = kit.group();
      old.add(kit.box(1.9, 3.1, 0.9, wood, [0, 1.55, 0]), kit.box(1.62, 1.12, 0.06, dark, [0, 2, 0.45]), kit.box(1.94, 0.12, 0.96, brass, [0, 0.06, 0]), kit.box(1.94, 0.07, 0.96, brass, [0, 1.32, 0]), kit.box(1.94, 0.07, 0.96, brass, [0, 2.66, 0]));
      old.add(kit.box(1.66, 0.36, 0.08, rose, [0, 2.9, 0.44]), kit.box(1.3, 0.05, 0.4, brass, [0, 0.82, 0.62]), kit.box(1.3, 0.14, 0.04, brass, [0, 0.89, 0.81]), kit.box(0.04, 0.14, 0.4, brass, [-0.64, 0.89, 0.62]), kit.box(0.04, 0.14, 0.4, brass, [0.64, 0.89, 0.62]), kit.box(1.1, 0.3, 0.04, dark, [0, 1.08, 0.45]));
      const name = kit.sign('A GAME BY IDA', { color: BULB, size: 0.3, font: 'bungee' }), [nw] = name.userData.size;
      name.scale.setScalar(Math.min(1, 1.5 / nw)); name.position.set(0, 2.905, 0.485);
      const hers = kit.sign("YOU'VE\nGOT NEXT.", { color: BULB, font: 'vt323', size: 0.5, glow: 0.55 }); hers.position.set(0, 2, 0.487);
      const bulb = kit.ball(0.12, kit.mat({ color: DEAD, rough: 0.2 }), [0, 3.42, 0.25]);
      old.add(kit.cyl(0.05, 0.08, 0.2, brass, [0, 3.2, 0.25]));
      // the quarter: a fourth of a coin of brass, with its pane
      const coin = kit.group(), wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 14, 1, false, 0, Math.PI / 2), kit.mat({ color: '#e0ac52', rough: 0.25, metal: 0.8 }));
      const pane = kit.box(0.19, 0.03, 0.19, kit.mat({ color: EMBER, glow: EMBER, glowPower: 1.8 }), [0.17, 0.035, 0.17]);
      coin.add(wedge, pane); coin.visible = hers.visible = false;

      // the grey case, in five pieces, each turning about the edge it stands on
      const part = (x, y, z, ...things) => { const g = kit.group(kit.join(kit.group(...things))); g.position.set(x, y, z); return g; };
      const bolts = (w, h, y) => [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([s, t]) => facing(kit.cyl(0.045, 0.045, 0.05, bolt, [s * (w / 2 - 0.12), y + 0.12 + t * (h - 0.24), 0.05], 8)));
      const low = part(0, 0, FRONT, kit.box(2.24, 1.42, 0.07, ash, [0, 0.71, 0]), kit.box(1.5, 0.56, 0.06, grey, [0, 1.02, 0.04]), facing(kit.cyl(0.36, 0.4, 0.1, bolt, [0, 1.02, 0.08], 24)), kit.box(0.5, 0.12, 0.05, iron, [0.72, 0.5, 0.05]), ...bolts(2.24, 1.42, 0));
      const button = facing(kit.cyl(0.29, 0.31, 0.14, kit.mat({ color: EMBER, glow: EMBER, glowPower: 1.2, own: true }), [0, 1.02, 0.16], 24)); low.add(button);
      const free = kit.sign('CONTINUE. NO CHARGE.', { color: '#23212c', font: 'barlow', size: 0.17 }); free.position.set(0, 0.62, 0.045); low.add(free);
      const high = part(0, 1.44, FRONT, kit.box(2.24, 0.22, 0.07, ash, [0, 0.11, 0]), kit.box(2.24, 0.42, 0.07, ash, [0, 1.75, 0]), kit.box(0.24, 1.96, 0.07, ash, [-1, 0.98, 0]), kit.box(0.24, 1.96, 0.07, ash, [1, 0.98, 0]), kit.box(1.8, 1.4, 0.04, kit.mat({ color: '#07080c', rough: 0.3 }), [0, 0.86, -0.02]), ...bolts(2.24, 1.96, 0));
      const { g, map } = paper(kit, W, H), glass = kit.mat({ map, rough: 0.3, glow: '#ffffff', glowPower: 1.1, own: true }), screen = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.32), glass); screen.position.set(0, 0.86, 0.012); high.add(screen);
      const brand = kit.sign('AMALGAMATED AMUSEMENTS', { color: '#2b2834', font: 'barlow', size: 0.18 }); brand.position.set(0, 1.76, 0.045); high.add(brand);
      const left = part(-1.12, 0, 0, kit.box(0.07, 3.4, 1.5, ash, [0, 1.7, 0.13]), kit.box(0.09, 0.09, 1.52, grey, [0, 1.42, 0.13]));
      const right = part(1.12, 0, 0, kit.box(0.07, 3.4, 1.5, ash, [0, 1.7, 0.13]), kit.box(0.09, 0.09, 1.52, grey, [0, 1.42, 0.13]), kit.box(0.26, 0.62, 0.62, grey, [0.14, 2.3, 0.16]), kit.box(0.05, 0.44, 0.5, iron, [0.27, 2.3, 0.16]));
      const tally = paper(kit, 128, 96), count = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.36), kit.mat({ map: tally.map, rough: 0.4, glow: '#ffffff', glowPower: 0.9, own: true })); count.position.set(0.3, 2.3, 0.16); count.rotation.y = Math.PI / 2; right.add(count);
      const hat = part(0, 3.42, 0, kit.box(2.32, 0.1, 1.58, grey, [0, 0.05, 0.13]), kit.cyl(0.18, 0.22, 0.1, iron, [0, 0.15, 0.2]));
      const beacon = kit.cyl(0.13, 0.15, 0.2, kit.mat({ color: '#5a2228', rough: 0.2 }), [0, 0.3, 0.2], 16); hat.add(beacon);

      const view = kit.group(kit.join(old), name, hers, bulb, coin, low, high, left, right, hat);
      view.userData = { hers, bulb, coin, button, beacon, screen: { g, map, glass, text: '' }, tally: { g: tally.g, map: tally.map, n: -1 }, parts: { low, high, left, right, hat }, reach: 6 };
      return view;
    },
    update: view => hall.draw(view),
    dispose: () => hall.forget(),
  };
}

/** Words of the screen: lines of { text, size, color, y }. Painted only when they change. */
function paintScreen(s, lines) {
  const text = JSON.stringify(lines);
  if (text === s.text) return;
  s.text = text;
  const { g } = s;
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const l of lines) { g.font = `400 ${l.size}px VT323`; g.fillStyle = l.color; g.shadowColor = l.color; g.shadowBlur = 14; g.fillText(l.text, W / 2, l.y, W - 24); }
  g.shadowBlur = 0; g.fillStyle = 'rgba(0,0,0,.22)';
  for (let y = 0; y < H; y += 5) g.fillRect(0, y, W, 2);
  s.map.needsUpdate = true;
}
function paintTally(t, n) {
  if (t.n === n) return;
  t.n = n;
  t.g.fillStyle = '#0a0b10'; t.g.fillRect(0, 0, 128, 96);
  t.g.fillStyle = GREEN; t.g.font = '400 76px VT323'; t.g.textAlign = 'center'; t.g.textBaseline = 'middle'; t.g.fillText(String(Math.min(999, n)).padStart(3, '0'), 64, 50);
  t.map.needsUpdate = true;
}

const number = (s, now) => Math.max(0, Math.min(RINGS, Math.ceil((s.until - now) / STEP)));
const drop = t => { const k = Math.max(0, Math.min(1, t)); return k < 0.8 ? (k / 0.8) ** 2 : 1 - Math.sin((k - 0.8) / 0.2 * Math.PI) * 0.06; };

export function createHall(hunt) {
  const { app } = hunt, { audio } = app;
  let awake = false, rings = [], mats = null, hum = null, last = '', shownN = -1, cues = 0, offs = [], dim = null, quiet = false, record = '', beam = -1;
  const asleep = { phase: 'asleep', until: 0, presses: 0, by: '' };
  const state = () => app.store.get('state')?.[STATE.meter] ?? asleep, now = () => app.net.now();
  const [mx, my, mz] = SITE.meter, mid = [mx, my + 1.9, mz + 1], centre = [SITE.hall.x + 0.5, SITE.upY + 1.6, SITE.hall.z + 0.5];
  const inside = () => Math.hypot(app.player.x - centre[0], app.player.z - centre[2]) < SITE.hall.r + 1.5 && Math.abs(app.player.y - SITE.upY) < 5;

  /** How much light the rings give: four lamps that nobody sees, and a red one over the cabinet. */
  function shine(n, extra = null) {
    const c = lightOf(WARM, n > 0 ? 3 + n : 0);
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * Math.PI * 2; app.voxels.emitter(`hunt.ring:${i}`, n > 0 ? [centre[0] + Math.cos(a) * 5, SITE.upY + 2 + n * 0.25, centre[2] + Math.sin(a) * 5] : null, c); }
    app.voxels.emitter('hunt.meter', extra ? [mx, extra.y, mz + 1.9] : null, extra?.rgb);
  }

  function hang(group) {
    const { kit } = app.props, { r } = SITE.hall;
    mats = { on: kit.mat({ color: BULB, glow: BULB, glowPower: 2.1 }), off: kit.mat({ color: DEAD, rough: 0.25 }) };
    rings = Array.from({ length: RINGS }, (_, i) => {
      const y = 1.5 + i * 0.72, places = [], n = 72, rad = i < 9 ? r + 0.1 : r - 0.1;
      for (let j = 0; j < n; j++) {
        const a = (j + (i % 2) / 2) / n * Math.PI * 2, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        if ((z > 6.5 && Math.abs(x) < 3.1 && y < 4.6) || (x > 6.5 && Math.abs(z) < 3.1 && y < 6.6)) continue;      // free above the way in and in front of the shutter
        places.push([x, y, z]);
      }
      const m = new kit.THREE.Mesh(bulbs(kit, places, 0.085), mats.on);
      m.position.set(centre[0], SITE.upY, centre[2]);
      group.add(m); app.engine.lit(m);
      return m;
    });
    offs.push(app.interact.add({
      id: 'hunt.meter', at: [mx, my + 1.27, mz + 1.2], range: REACH, label: 'Continue, no charge',
      enabled: () => { const s = state(); return s.phase === 'count' && s.until - now() <= RINGS * STEP; },
      run: () => app.net.request(NERVE.press, {}).catch(err => app.ui.toast(err.message, { kind: 'warn' })),
    }));
  }

  function silence(on) {
    if (on === quiet) return;
    quiet = on;
    if (on) { const now = audio.music.now(); record = now?.own ? now.id : ''; audio.music.stop(0.15); dim = app.engine.env.override('hunt.quiet', { ambient: 0.05 }, { priority: 20, fade: 0.12 }); } else { dim?.(); dim = null; audio.music.play(record); }      // the record somebody chose for themselves comes back
  }

  /** Once for every number and every change, never per frame. */
  function change(s, n, t) {
    const red = s.phase === 'count' && n <= 3, key = `${s.phase}|${n}|${s.presses}|${awake}`, before = last.split('|')[0], first = last === '';
    if (key === last) return;
    const again = !first && s.presses > Number(last.split('|')[2]);
    last = key;
    const lit = s.phase === 'count' ? n : s.phase === 'wait' || (s.phase === 'asleep' && awake) ? RINGS : 0;
    if (lit !== shownN) { shownN = lit; rings.forEach((m, i) => { m.material = i < lit ? mats.on : mats.off; }); }
    if (s.phase !== 'over') shine(lit, red ? { y: my + 4.7, rgb: [11, 2, 1] } : null);
    if (s.phase === 'count' && !hum) hum = audio.loop(sound('hum'), { at: mid, volume: 0.1 });
    if (s.phase === 'count') {
      const heat = 1 - n / RINGS;
      hum?.set({ volume: 0.25 + heat * 0.75, rate: 1 + heat * 0.9 });
      if (again) audio.play(sound('thanks'), { at: mid });
      else if (!first && n > 0) {
        audio.play(sound('tick'), { at: mid, rate: 1 + heat * 0.6 });
        if (red) audio.play(sound('siren'), { at: mid });
        if (inside() && !hunt.calm()) { app.camera.shake(0.05 + heat * 0.3, 1500); app.input.rumble(heat * 0.5, heat * 0.3, 260); }
      }
    } else { hum?.stop(60); hum = null; }
    if (s.phase === 'quiet' && !first) { audio.play(sound('cut'), { at: mid }); if (inside()) silence(true); }
    if (s.phase === 'over') cues = t > SHOW.rest ? 9 : 0;
    if (before === 'over' && s.phase !== 'over') shine(lit);
    if (s.phase === 'asleep' || s.phase === 'wait') silence(false);
  }

  function cue(t) {
    const steps = [
      [0, () => { audio.play('relay:click', { at: mid }); shine(0, { y: my + 1, rgb: lightOf(WARM, 5) }); }],
      [CASE.from, () => audio.play(sound('case'), { at: mid })],
      [CASE.from + CASE.length, () => { app.fx.burst('dust', [mx, my + 0.1, mz + 2.4], { color: '#8d8799', count: 16 }); if (!hunt.calm() && inside()) app.camera.shake(0.4, 350); }],
      [SHOW.screen, () => { audio.play('switch:flip', { at: mid }); shine(0, { y: my + 2, rgb: lightOf(WARM, 6) }); }],
      [SHOW.laugh, () => { if (app.reg.sounds.has('hunt:laugh')) audio.play('hunt:laugh', { at: mid }); }],
      [SHOW.bulb, () => { audio.play(sound('bulb'), { at: mid }); shine(0, { y: my + 3.2, rgb: lightOf(WARM, 13) }); }],
      [SHOW.coin, () => audio.play(sound('quarter'), { at: mid })],
      [SHOW.rest, () => { app.fx.burst('sparkle', [mx, my + 1.6, mz + 0.9], { color: EMBER }); silence(false); }],
    ];
    if (cues === 9) { shine(0, { y: my + 3.2, rgb: lightOf(WARM, 13) }); silence(false); cues = 10; }
    while (cues < steps.length && t >= steps[cues][0]) steps[cues++][1]();
  }

  function lines(s, n, t) {
    if (s.phase === 'asleep' && !awake) return [];
    if (s.phase === 'asleep') return [{ text: 'AMALGAMATED AMUSEMENTS', size: 46, color: GREEN, y: 150 }, { text: 'METER 0417. READY.', size: 46, color: GREEN, y: 230 }];
    if (s.phase === 'wait') return [{ text: 'ONE MOMENT PLEASE', size: 60, color: GREEN, y: 130 }, { text: `${s.here} OF ${s.of} ARE HERE`, size: 60, color: GREEN, y: 230 }, { text: 'THE OTHERS ARE ON THEIR WAY', size: 36, color: GREEN, y: 320 }];
    if (s.phase !== 'count') return [];
    if (s.until - t > RINGS * STEP) return [{ text: 'THANK YOU', size: 104, color: GREEN, y: 130 }, { text: (s.by || 'PLAYER').toUpperCase(), size: 64, color: PAPER, y: 226 }, { text: 'PLEASE PLAY ON', size: 56, color: GREEN, y: 314 }];
    const c = n <= 3 ? WARN : n <= 6 ? BULB : GREEN;
    return [{ text: 'CONTINUE?', size: 92, color: c, y: 62 }, { text: String(n), size: 262, color: c, y: 226 }, { text: n <= 3 ? 'HURRY! PRESS NOW!' : 'JUST PRESS. IT IS FREE.', size: 46, color: c, y: 360 }];
  }

  return {
    hang,
    /** The rings wait in the dark until somebody has nearly come through the passage. */
    wake(on) { if (on && !awake) { awake = true; audio.play(sound('cut'), { at: mid, rate: 1.9, volume: 0.4 }); } },
    /** Once per frame while the cabinet stands in the world. */
    draw(view) {
      const u = view.userData, s = state(), t = now(), n = s.phase === 'count' ? number(s, t) : 0, since = s.phase === 'over' ? t - s.until : -1, { low, high, left, right, hat } = u.parts;
      change(s, n, since);
      paintScreen(u.screen, lines(s, n, t));
      paintTally(u.tally, s.presses);
      u.screen.glass.glowPower = s.phase === 'quiet' || s.phase === 'over' ? 0 : 1.1;
      const live = s.phase === 'count', calm = hunt.calm() || !hunt.flashes();
      u.button.material.glowPower = !live ? 0 : calm ? 1.6 : 1.3 + Math.sin(t / (n <= 3 ? 110 : 260)) * 0.7;
      const red = live && n <= 3 ? (calm || Math.floor(t / 400) % 2 ? 1 : 0) : -1;
      if (red !== beam) { beam = red; const { kit } = app.props; u.beacon.material = red > 0 ? kit.mat({ color: '#ff3b30', glow: '#ff3b30', glowPower: 2.6 }) : kit.mat({ color: '#5a2228', rough: 0.2 }); }
      if (s.phase === 'over') cue(since);
      // the case comes off piece by piece and stays where it fell
      const at = (delay, length = CASE.length) => (since < 0 ? 0 : drop((since - CASE.from - delay) / length));
      const flat = Math.PI / 2;
      low.rotation.x = at(120) * (flat - 0.02); low.position.y = at(120) * 0.05;
      high.rotation.x = at(330) * (flat - 0.05); high.position.y = 1.44 - at(330) * 1.33; high.position.z = FRONT + at(330) * 0.12;
      left.rotation.z = at(0) * (flat - 0.03); right.rotation.z = -at(60) * (flat - 0.03);
      const h = at(0, 700); hat.rotation.x = -h * 2.2; hat.position.y = 3.42 - h * 3.2; hat.position.z = -h * 0.15; hat.visible = h < 0.98;
      u.hers.visible = since >= SHOW.screen;
      const glow = since >= SHOW.bulb; if (glow !== u.glow) { u.glow = glow; const { kit } = app.props; u.bulb.material = glow ? kit.mat({ color: BULB, glow: BULB, glowPower: 2.8 }) : kit.mat({ color: DEAD, rough: 0.2 }); }
      u.coin.visible = since >= SHOW.coin;
      if (u.coin.visible) {
        const k = Math.min(1, (since - SHOW.coin) / (SHOW.rest - SHOW.coin)), roll = Math.min(1, k * 2.2), rest = 1 - k;
        u.coin.position.set(-0.55 + 0.32 * k, 1.36 - 0.05 * roll * roll, 0.5 + 0.1 * roll);
        u.coin.rotation.set(1.3 + (hunt.calm() ? 0 : Math.sin(k * 40) * 0.2 * rest), 0, 0); u.coin.rotateY(rest * 7);
      }
    },
    forget() {
      for (let i = 0; i < 4; i++) app.voxels.emitter(`hunt.ring:${i}`, null);
      app.voxels.emitter('hunt.meter', null);
      hum?.stop(80); hum = null; silence(false);
      for (const off of offs) off();
      offs = []; rings = []; awake = false; last = ''; shownN = -1; cues = 0; beam = -1;
    },
  };
}
