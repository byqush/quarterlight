// The body of the Magnet: a horseshoe of more than four metres that tore itself off its crane, with a coil between its poles that is the only lit thing on it. Owner: W15.5.
//   build(kit) -> { group, core: [x, y, z], times(act) -> [ms], pose(act, now, calm) }     as in press.js
import { PULL, isOpen } from '../../shared/bosses.js';
import { strip } from './press.js';

const { sin, cos, min, max, PI } = Math;
const ease = k => { const t = min(1, max(0, k)); return t * t * (3 - 2 * t); };
const RINGS = 3;

export function build(kit) {
  const { THREE } = kit;
  const enamel = kit.mat({ color: '#a096a8', rough: 0.4, metal: 0.12 }), dark = kit.mat({ color: '#2b2d38', rough: 0.5, metal: 0.5 }), pale = kit.mat({ color: '#dcd4c8', rough: 0.3, metal: 0.2 }), copper = kit.mat({ color: '#a4532c', rough: 0.35, metal: 0.6 });
  const heart = kit.mat({ color: '#ff7a3d', glow: '#ff7a3d', glowPower: 1, own: true });

  // the horseshoe: two poles down, an arch above
  const s = new THREE.Shape();
  s.moveTo(-1.7, 0.9); s.lineTo(-1.7, 2.5); s.absarc(0, 2.5, 1.7, PI, 0, true); s.lineTo(1.7, 0.9); s.lineTo(0.72, 0.9); s.lineTo(0.72, 2.5); s.absarc(0, 2.5, 0.72, 0, PI, false); s.lineTo(-0.72, 0.9); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.94, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 14 });
  geo.translate(0, 0, -0.47);
  const iron = kit.group(new THREE.Mesh(geo, enamel));
  for (const x of [-1.21, 1.21]) {
    iron.add(kit.box(1.16, 0.8, 1.2, pale, [x, 0.5, 0], { bevel: 0.08 }), kit.box(1.22, 0.16, 1.26, dark, [x, 0.98, 0], { bevel: 0.03 }), kit.box(1.2, 0.2, 1.22, dark, [x, 2.42, 0], { bevel: 0.03 }));
    for (const z of [-0.63, 0.63]) for (const y of [1.25, 2.1]) for (const d of [-0.3, 0.3]) iron.add(kit.ball(0.06, pale, [x + d, y, z]));
  }
  iron.add(kit.box(1.3, 0.42, 1.24, dark, [0, 4.16, 0], { bevel: 0.08 }), kit.cyl(0.5, 0.62, 0.3, enamel, [0, 4.48, 0], 16));
  // the coil: copper round an iron core, held by both poles
  for (let i = -3; i <= 3; i++) { const w = kit.cyl(0.52, 0.52, 0.13, copper, [i * 0.2, 2.35, 0], 18); w.rotation.z = PI / 2; iron.add(w); }
  const body = kit.join(iron);
  for (const f of [1, -1]) for (const x of [-1.21, 1.21]) body.add(strip(kit, 0.98, 0.3, [x, 1.68, f * 0.548], f > 0 ? 0 : PI));

  // the lit part, and the two lids that leave only a line of it
  const lens = kit.group(kit.ball(0.6, heart, [0, 0, 0]));
  lens.position.y = 2.35;
  const lids = [1, -1].map(side => {
    const lid = kit.join(kit.group(kit.box(1.36, 0.56, 1.36, dark, [0, side * 0.36, 0], { bevel: 0.1 }), kit.box(1.4, 0.1, 1.42, pale, [0, side * 0.11, 0], { bevel: 0.02 })));
    lid.position.y = 2.35;
    return lid;
  });

  // the chain it tore off the crane
  const links = kit.group();
  for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 6, 12), dark); l.scale.y = 1.35; l.position.set(sin(i * 0.8) * 0.1, i * 0.33 + 0.2, 0); l.rotation.y = i % 2 ? PI / 2 : 0; links.add(l); }
  const chain = kit.join(links);
  chain.position.y = 4.6;
  const shell = kit.group(body, lens, ...lids, chain);

  // what it has picked up flies round it
  const colors = ['#7a4630', '#8a2f2a', '#2c6b68', '#a89878', '#34363f'], hoard = [0, 1].map(k => {
    const g = kit.group();
    for (let i = 0; i < 7; i++) {
      const a = (i + k * 0.5) / 7 * PI * 2, b = kit.box(0.34 + (i * 37 % 5) * 0.09, 0.24 + (i * 53 % 4) * 0.08, 0.3 + (i * 29 % 5) * 0.07, kit.mat({ color: colors[(i + k * 2) % 5], rough: 0.6, metal: 0.3 }), [sin(a) * 2.5, (i * 61 % 7) * 0.13, cos(a) * 2.5], { bevel: 0.03 });
      b.rotation.set(i, i * 2.1, i * 0.7);
      g.add(b);
    }
    const j = kit.join(g);
    j.position.y = 1.1 + k * 1.5;
    return j;
  });
  // rings that run inwards while it draws
  const field = Array.from({ length: RINGS }, () => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 5, 56), new THREE.MeshBasicMaterial({ color: '#ff7a3d', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.x = PI / 2; m.visible = false; return m; });

  const group = kit.group(shell, ...hoard, ...field);
  shell.traverse(o => { if (o.isMesh) o.castShadow = true; });
  for (const h of hoard) h.traverse(o => { if (o.isMesh) o.castShadow = true; });

  const list = [];
  function times(act) {
    list.length = 0;
    if (act?.n === 'pull') list.push(act.at + PULL.sign + PULL.ms); else if (act?.n === 'drop') list.push(act.until - 180); else if (act?.n === 'charge') list.push(act.until - 620); else if (act?.n === 'flip') list.push(act.at + 1000, act.at + 1950);
    return list;
  }
  let laid = 0, held = 1;                  // 0 upright, 1 lying; how much scrap it carries
  function pose(act, now, calm, dt) {
    const n = act?.n, t = act ? now - act.at : 0, left = act ? act.until - now : 0, open = isOpen(act), whole = act ? act.until - act.at : 1;
    let gap = 0.12, bright = 1.8 + sin(now / 380) * 0.25, spin = 1, wide = 1, lean = 0, shake = 0, high = calm ? 0 : sin(now / 640) * 0.14, want = 1, pull = 0, sway = calm ? 0 : sin(now / 900) * 0.06;
    if (open) { gap = min(ease(t / 260), ease(left / 260)); bright = left < 900 ? 1.6 + sin(now / 60) * 0.7 : 3 + sin(now / 130) * 0.5; want = 0; high = 0; sway = 0; }
    else if (n === 'gather') { const k = min(1, t / whole); wide = 1 + (1 - ease(k)) * 2.6; spin = 4; bright = 1.4 + k * 1.6; }
    else if (n === 'throw') { want = max(0.15, left / whole); spin = 5; bright = 2.4; }
    else if (n === 'pull') { pull = t > PULL.sign && left > 260 ? 1 : 0; bright = 1.5 + min(1, t / 900) * 1.8; spin = 3; high += min(1, t / 900) * 0.5; if (pull) shake = 0.04; }
    else if (n === 'drop') { high = left > 280 ? ease(t / 500) * 2.6 : max(0, (left - 180) / 100) * 2.6; bright = 2.6; }
    else if (n === 'charge') { lean = left > 620 ? -0.32 * ease(t / 700) : 0.4 * min(1, left / 400); bright = 2.8; }
    else if (n === 'flip') { spin = 8; bright = 2.2 + sin(t / 50); shake = 0.05; }
    else if (n === 'turn') { shake = 0.08; bright = 3.2; spin = 7; wide = 1 + sin(min(1, t / whole) * PI) * 0.9; }
    else if (n === 'fall') { shake = t < 800 ? 0.1 : 0; bright = max(0, 4 - t / 350) * (sin(now / 40) > -0.4 ? 1 : 0.2); gap = 1; want = 0; high = 0; sway = 0; }
    const lying = open || n === 'fall' ? 1 : 0, k = 1 - Math.exp(-(lying ? 14 : 5) * dt);
    laid += (lying - laid) * k; held += (want - held) * (1 - Math.exp(-7 * dt));
    if (calm) shake = 0;
    const away = n === 'enter' ? 40 * (1 - min(1, t / whole) ** 3) : 0, gone = n === 'fall' ? ease((t - 2100) / 1000) * 4 : 0;
    group.position.y = away - gone;
    shell.position.set(shake * sin(now / 17), high - laid * 0.12, laid * -1.5 + shake * sin(now / 13));
    shell.rotation.set(laid * 0.85 + lean, n === 'flip' ? ease((t - 700) / 500) * PI : 0, sway * (1 - laid));
    chain.rotation.set(laid * 0.9 + (calm ? 0 : sin(now / 500) * 0.14), 0, calm ? 0.1 : sin(now / 410) * 0.18);
    lids[0].position.y = 2.35 + gap * 0.62; lids[1].position.y = 2.35 - gap * 0.62;
    heart.glowPower = bright;
    for (let i = 0; i < 2; i++) { const h = hoard[i]; h.visible = held > 0.08; h.rotation.y += dt * spin * (i ? -0.8 : 1); h.scale.set(wide * held, max(0.2, held), wide * held); h.position.y = 1.1 + i * 1.5 + high; }
    for (let i = 0; i < RINGS; i++) {
      const m = field[i];
      m.visible = pull > 0;
      if (!pull) continue;
      const p = calm ? (i + 0.5) / RINGS : (t / 800 + i / RINGS) % 1, r = PULL.r * (1 - p) + 1.6;
      m.scale.set(r, r, 8); m.position.y = 0.35 + p * 1.6 - 1.3 + 0.4; m.material.opacity = sin(p * PI) * 0.75;
    }
  }
  return { group, core: [0, 2.35, 0], times, pose };
}
