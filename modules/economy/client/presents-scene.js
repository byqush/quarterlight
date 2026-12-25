// What everybody around sees of a present: the parcel in an outstretched hand, the few seconds in which it is unwrapped above the hands of the other one,
// and what can be let off afterwards. All of it is a function of the age, as in toys.js, so everybody sees the same at
// the same time. Only the side a thing shows, and on an upright phone the side of the head it hangs on, follow whoever is watching.
import { HELD_OUT, GIVE, PARCEL, storyOf, tuneOf } from '../shared/presents.js';
import { bird, wrapping } from './models/presents.js';
import { soundsOf } from './synth.js';

const FLY = 0.8, RIBBON = 1.0, OPEN = 1.7, OUT = 2.05, HOME = 5.5;      // seconds: it has arrived, the ribbon goes, the paper goes, the thing is there, it goes to its new owner
const SMALL = 1, LARGE = 1.45, NOTE = 0.5;                                // size of the parcel and of what comes out of it; seconds between two notes of the box
const TAU = Math.PI * 2;

const between = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Arrives a little too far and comes back. */
const spring = k => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);

function defineSounds(audio) {
  const sound = soundsOf(audio), def = (name, d, fn) => sound(`present-${name}`, d, fn);
  def('ribbon', { volume: 0.4, seconds: 0.5, near: 2.5, far: 22 }, k => { k.noise({ f: 1800, to: 5200, q: 0.8, gain: 0.35, a: 0.1, d: 0.22 }); k.tone({ f: 740, to: 988, gain: 0.08, d: 0.16, type: 'triangle' }); });
  def('paper', { volume: 0.5, seconds: 0.9, near: 2.5, far: 24 }, k => k.grains(34, 0, 0.6, (t, r) => k.noise({ f: 1900 + r * 4200, q: 1.6, gain: 0.12 + r * 0.22, a: 0.002, d: 0.02 + r * 0.05, t })));
  def('unwrapped', { volume: 0.5, seconds: 2.4, near: 3, far: 34, priority: 1 }, k => [659.3, 830.6, 987.8, 1318.5].forEach((f, i) => { k.tone({ f, gain: 0.24, a: 0.004, d: 1.1, t: i * 0.11 }); k.tone({ f: f * 2.01, gain: 0.07, a: 0.002, d: 0.6, t: i * 0.11 }); }));
  def('box-note', { volume: 0.5, seconds: 1.3, near: 2, far: 20 }, k => { k.tone({ f: 784, gain: 0.34, a: 0.002, d: 0.95 }); k.tone({ f: 784 * 2.76, gain: 0.08, a: 0.001, d: 0.3 }); k.tone({ f: 784 * 5.4, gain: 0.03, a: 0.001, d: 0.1 }); });
  def('flutter', { volume: 0.3, seconds: 0.5, near: 2, far: 18 }, k => k.grains(9, 0, 0.4, (t, r) => k.noise({ f: 900 + r * 900, q: 1, gain: 0.3, a: 0.01, d: 0.03, t })));
}

export function createScene(eco) {
  const { app, looks, cards } = eco, { engine, fx, audio, players } = app, { THREE, scene, camera } = engine, { kit } = app.props, { toy, cue, carry } = eco.toys;
  defineSounds(audio);

  // ── held out ────────────────────────────────────────────────────────────
  const held = new Map();                        // user id -> the parcel in that hand
  engine.onUpdate(() => {
    for (const p of players.all()) if (p.extra?.[HELD_OUT] && !held.has(p.id)) {
      const model = looks.build(PARCEL);
      model.scale.setScalar(SMALL);
      model.position.set(0, 0.02, 0);
      held.set(p.id, carry(p.id, kit.group(model), 'R'));
    }
    for (const [id, hand] of held) if (players.get(id)?.extra?.[HELD_OUT]) hand.step(); else { hand.end(); held.delete(id); }
  });
  app.bus.on('world:leave', () => { for (const hand of held.values()) hand.end(); held.clear(); });

  // ── the unwrapping ──────────────────────────────────────────────────────
  const front = new THREE.Vector3(), here = new THREE.Vector3();
  /** True when I look out of this figure's own eyes and cannot see its hands. */
  const ownEyes = p => !!p?.me && !!p.avatar && !p.avatar.object.visible;
  /** Where the thing hangs: above the hands of whoever gets it, or in front of the eyes. Nobody there any more: where it began. */
  function above(u, p, lean, out) {
    if (ownEyes(p)) { camera.getWorldDirection(front); return out.copy(camera.position).addScaledVector(front, 1.35).add({ x: 0, y: -0.3, z: 0 }); }
    const { x, y, z, yaw } = p ?? u;
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    if (lean) {                                                                                // a phone held upright: on the side of the head where the picture has room
      front.setFromMatrixColumn(camera.matrixWorld, 0);
      return out.set(x + dx * 0.4 + front.x * lean * 0.5, y + 1.85, z + dz * 0.4 + front.z * lean * 0.5);
    }
    return out.set(x + dx * 0.4 + dz * 0.5, y + 1.6, z + dz * 0.4 - dx * 0.5);                 // above the left hand: beside the head it is seen from behind as well, and no name tag covers it
  }
  /** 0 on a wide screen. On an upright one 1 or -1: towards the middle of the picture, where the name of the thing is not cut off. */
  function leanOf(u, p) {
    if (camera.aspect >= 1) return 0;
    const { x, y, z } = p ?? u;
    return here.set(x, y + 1.5, z).project(camera).x > 0 ? -1 : 1;
  }

  toy('present', u => {
    const { from, thing, meta, at } = u.data, def = cards.defOf(thing), { paper, ribbon } = wrapping(kit), box = kit.group(kit.join(paper), kit.join(ribbon)), all = kit.group(box), prize = looks.build(thing, meta), color = def?.color ?? '#ffd27a';
    const quiet = app.ui.root.classList.contains('calm');            // reduced motion: it comes straight over, opens where it hangs and stands still
    let lean = null;
    const [wrap, bow] = box.children, spot = [0, 0, 0], start = new THREE.Vector3(at[0], at[1] + 1.15, at[2]);
    box.scale.setScalar(SMALL);
    all.name = 'economy-present';
    prize.visible = false;
    all.add(prize);
    engine.lit(all);
    scene.add(all);
    const glad = (id, move) => cue(OUT + 0.5, () => { const p = players.get(id); if (p?.avatar && Math.hypot(p.vx ?? 0, p.vz ?? 0) < 0.3) p.avatar.play(move); });
    const cues = [
      cue(RIBBON, () => audio.play('economy:present-ribbon', { at: spot })),
      cue(OPEN, () => audio.play('economy:present-paper', { at: spot })),
      cue(OPEN + 0.12, () => fx.burst('confetti', spot, { count: 26, scale: 0.5, dir: [0, 1, 0] })),
      cue(OUT, () => { audio.play('economy:present-unwrapped', { at: spot }); fx.burst('sparks', spot, { color: '#ffd27a', count: 16, scale: 0.45 }); }),
      cue(OUT + 0.35, () => fx.label(storyOf(def, null).title ?? 'A present', [spot[0], spot[1] + 1.1, spot[2]], { color: '#ffd27a', ms: 2800, rise: 0.12, size: 0.24 })),
      glad(u.by, 'cheer'), glad(from, 'clap'),
    ];
    return {
      step(age) {
        const p = players.get(u.by), near = ownEyes(p) ? 0.7 : 1, fly = between(0, FLY, age);
        lean ??= leanOf(u, p);
        above(u, p, lean, here);
        all.position.lerpVectors(start, here, fly);
        if (!quiet) all.position.y += Math.sin(fly * Math.PI) * 0.35;
        all.position.toArray(spot);
        all.scale.setScalar(near);
        all.rotation.y = (p?.yaw ?? u.yaw) + Math.PI + fly * 0.5;
        for (const c of cues) c(age);
        // first the ribbon falls off, then the paper flattens and is gone
        const loose = between(RIBBON, RIBBON + 0.55, age), flat = between(OPEN, OPEN + 0.4, age);
        bow.visible = loose < 1;
        bow.position.y = -loose * 0.5;
        bow.rotation.z = quiet ? 0 : loose * 0.7;
        bow.scale.setScalar(1 - loose * 0.6);
        wrap.visible = flat < 1;
        wrap.scale.set(1 + flat * 0.9, 1 - flat * 0.97, 1 + flat * 0.9);
        const born = Math.min(1, Math.max(0, (age - OUT) / 0.5)), gone = between(HOME, GIVE.scene / 1000 - 0.15, age);
        prize.visible = age > OUT && gone < 1;
        prize.position.y = 0.06 + between(OUT, OUT + 0.9, age) * 0.16 + (quiet ? 0 : Math.sin(age * 2.2) * 0.02 - gone * 0.75);
        prize.scale.setScalar(Math.max(0.001, (quiet ? born : spring(born)) * (1 - gone) * LARGE));
        // one turn while it comes out, then it shows its front to whoever is watching: a postcard and a badge have a blank back
        prize.rotation.y = Math.atan2(camera.position.x - all.position.x, camera.position.z - all.position.z) - all.rotation.y + (quiet ? 0 : between(OUT, OUT + 0.9, age) * TAU + Math.sin((age - OUT) * 1.7) * 0.4);
      },
      end() { all.removeFromParent(); engine.dispose(all); },
    };
  });

  // ── what can be let off ─────────────────────────────────────────────────
  toy('confetti-fist', u => {
    const { at, dir } = u.data, pop = cue(0, () => {
      audio.play('economy:present-paper', { at });
      for (const color of ['#ff4f7b', '#ffd27a']) fx.burst('confetti', at, { dir, count: 60, scale: 1, color });
      players.get(u.by)?.avatar?.play('cheer');
    });
    return { step: pop, end() {} };
  });

  toy('paper-bird', u => {
    const out = bird(kit, 0.02, 0.45), [, wings] = out.children, { dir, seed } = u.data, left = seed % 2 ? 1 : -1, side = [-dir[1] * left, dir[0] * left], r = 3.4, long = u.ms / 1000, start = cue(0, () => audio.play('economy:present-flutter', { at: [u.x, u.y + 1.4, u.z] }));
    // A round that begins and ends at the hand. at the angle a the bird is r away from the middle, and the middle lies in front.
    const where = (a, to) => to.set(u.x + dir[0] * r * (1 - Math.cos(a)) + side[0] * r * Math.sin(a), u.y + 1.45 + Math.sin(a / 2) * 1.5 + Math.sin(a * 3) * 0.12, u.z + dir[1] * r * (1 - Math.cos(a)) + side[1] * r * Math.sin(a));
    const ahead = new THREE.Vector3();
    engine.lit(out);
    scene.add(out);
    return {
      step(age) {
        start(age);
        const k = Math.min(1, age / (long - 0.4)), a = TAU * (k + Math.sin(k * TAU) * 0.03);
        where(a, out.position);
        out.lookAt(where(a + 0.06, ahead));
        out.rotateZ(-0.45 * left * Math.sin(k * Math.PI));
        const beat = Math.sin(age * 13) * (0.35 + 0.65 * Math.max(0, Math.cos(age * 1.7)));                 // a few beats, then it glides
        wings.scale.y = 1 + beat * 5;
        wings.position.y = 0.12 * (1 - wings.scale.y);
        out.scale.setScalar(Math.min(1, age * 5, Math.max(0.001, (long - age) * 4)) * 1.7);
      },
      end() { out.removeFromParent(); engine.dispose(out); },
    };
  });

  toy('music-box', u => {
    const model = looks.build(u.item), hand = carry(u.by, kit.group(model), 'L'), at = [u.x, u.y + 1.2, u.z];
    model.scale.setScalar(0.6);
    model.position.y = -0.02;
    const notes = tuneOf(u.data.name).map((n, i) => cue(0.35 + i * NOTE, () => {
      const p = players.get(u.by);
      if (p) { at[0] = p.x; at[1] = p.y + 1.2; at[2] = p.z; }
      audio.play('economy:present-box-note', { at, rate: 2 ** (n / 12) });
      fx.burst('sparks', at, { color: '#ffd27a', count: 3, scale: 0.25 });
    }));
    return { step(age) { hand.step(); for (const n of notes) n(age); }, end() { hand.end(); } };
  });
}
