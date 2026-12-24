// The walk over the shaft, and the dark passage after it, as the browser shows them. When a plate is gone is a matter of server time, so everybody falls together. Owner: W13.2.
import { LAMPS, PLATE, PLATES, PLATE_THICK, SHAKE, SITE, STATE, plateAt, plateBox } from '../../shared/defs/nerve.js';
import { lightOf } from '../lib.js';
import { bulbs } from './models.js';
import { sound } from './sounds.js';

const HOME = 900;                          // ms it takes a plate to come down on its chains again
const PULL = 22;                           // m/s², a little less than a person falls
const CHAIN = 26;                          // metres up into the dark
const SHOPS = [['TEAS', '#2f7c78'], ['SHOES MENDED', '#dccdae'], ['TICKETS', '#a03a36'], ['BOATS', '#dccdae'], ['UMBRELLAS', '#28304e'], ['LOST PROPERTY', '#dccdae'], ['PENNY WEIGHT', '#2f7c78'], ['FISH TEA', '#a03a36'], ['OPEN', '#dccdae'], ['MIND YOUR HEAD', '#c08a36']];
const PACE = 5.6;                          // m/s the lamps can follow: whoever walks has light, whoever runs is ahead of it
const AHEAD = 2.2;                         // metres before the feet
const WAITS = 2.4;                         // metres into the dark before the first one dares
const LAG = 4;                             // metres it falls behind at most
const LAMP = '#ffd9a0';

export function createPlates(hunt, group) {
  const { app } = hunt, { kit } = app.props, { colliders } = app.physics, id = i => `hunt.plate:${i}`, bright = kit.mat({ color: '#ffd27a', glow: '#ffd27a', glowPower: 2.2 }), dead = kit.mat({ color: '#3b332c' });
  const chains = kit.group(), iron = kit.mat({ color: '#3a3b46', rough: 0.5, metal: 0.6 });
  const plates = PLATES.map((p, i) => {
    const [word, color] = SHOPS[i], light = color === '#dccdae' || color === '#c08a36', still = kit.group(), y = -PLATE_THICK / 2;
    still.add(kit.box(PLATE, PLATE_THICK, PLATE, kit.mat({ color: '#4a3b34', rough: 0.6, metal: 0.4 }), [0, y, 0], { bevel: 0.03 }), kit.box(PLATE - 0.16, 0.03, PLATE - 0.16, kit.mat({ color: light ? '#8a2c2a' : '#e8dcc2', rough: 0.25 }), [0, -0.012, 0], { bevel: 0.01 }), kit.box(PLATE - 0.3, 0.036, PLATE - 0.3, kit.mat({ color, rough: 0.2 }), [0, -0.012, 0], { bevel: 0.01 }));
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      still.add(kit.cyl(0.05, 0.05, 0.03, iron, [s * 1.28, 0.012, t * 1.28], 8));
      const c = kit.box(0.035, CHAIN, 0.035, iron, [p.x + s * 1.36, SITE.walkY + CHAIN / 2 - 0.1, p.z + t * 1.36], { bevel: 0 });
      c.rotation.y = Math.PI / 4;
      chains.add(c);
    }
    const text = kit.sign(word.replace(' ', '\n'), { color: light ? '#8a2c2a' : '#f0e6d0', font: 'bungee', size: 1 }), [w, h] = text.userData.size;
    text.scale.setScalar(Math.min(2.4 / w, 1.9 / h)); text.rotation.x = -Math.PI / 2; text.position.y = 0.012;
    const lamp = new kit.THREE.Mesh(bulbs(kit, [[1.28, 0.06, -1.05], [-1.28, 0.06, -1.05]], 0.07), bright);
    const body = kit.group(kit.join(still), text, lamp), view = kit.group(body);
    view.position.set(p.x, SITE.walkY, p.z); view.rotation.y = p.turn;
    group.add(view);
    app.engine.lit(view);
    colliders.set(id(i), [plateBox(p)], { kind: 'hunt.plate' });
    return { p, view, body, lamp, what: 0 };
  });
  const hung = kit.join(chains);
  group.add(hung); app.engine.lit(hung);

  function look(q, i, at, now) {
    const what = plateAt(at, now), t = now - at, { body, p } = q;
    if (what !== q.what) {
      q.what = what;
      const where = [p.x, SITE.walkY, p.z];
      if (what === 1) app.audio.play(sound('rattle'), { at: where });
      if (what === 2) { colliders.remove(id(i)); app.audio.play(sound('drop'), { at: where }); app.fx.burst('dust', where, { color: '#8f8177' }); } else colliders.set(id(i), [plateBox(p)], { kind: 'hunt.plate' });
      if (what === 0) { body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); app.audio.play(sound('home'), { at: where }); }
      q.lamp.material = what ? dead : bright;
      body.visible = true;
    }
    if (what === 1) { const k = hunt.calm() ? 0.35 : 1; body.position.set(Math.sin(t * 0.09) * 0.03 * k, Math.abs(Math.sin(t * 0.13)) * 0.05 * k, Math.cos(t * 0.11) * 0.03 * k); body.rotation.z = Math.sin(t * 0.1) * 0.03 * k; }
    if (what === 2) {
      const s = (t - SHAKE.rattle) / 1000, back = SHAKE.rattle + SHAKE.gone - t;
      if (back < HOME) { const k = back / HOME; body.visible = true; body.rotation.set(0, 0, 0); body.position.set(0, 5 * k * k, 0); } else { body.visible = s < 1.1; body.position.set(0, -PULL / 2 * s * s, 0); body.rotation.set(s * 1.3, 0, s * 0.7); }
    }
  }
  return {
    update(now) {
      const shaken = app.store.get('state')?.[STATE.walk];
      for (let i = 0; i < plates.length; i++) look(plates[i], i, shaken?.[i] ?? -1e9, now);
    },
    dispose() { PLATES.forEach((p, i) => colliders.remove(id(i))); },
  };
}

/** Lamps in the floor that come on for whoever walks, one after the other. Nobody decides this but the feet: each browser sees everybody's. */
export function createDark(hunt, group) {
  const { app } = hunt, { kit } = app.props, { dark, upY } = SITE, on = kit.mat({ color: LAMP, glow: LAMP, glowPower: 1.9 }), off = kit.mat({ color: '#26222b', rough: 0.25 }), frames = kit.group();
  const id = i => `hunt.dark:${i}`, light = lightOf(LAMP, 12);
  const lamps = LAMPS.map(z => {
    const m = kit.cyl(0.4, 0.4, 0.05, off, [48.5, upY + 0.012, z], 20), ring = kit.cyl(0.5, 0.52, 0.04, kit.mat({ color: '#b98a45', rough: 0.3, metal: 0.8 }), [48.5, upY + 0.008, z], 20);
    frames.add(ring); group.add(m); app.engine.lit(m);
    return m;
  });
  const joined = kit.join(frames);
  group.add(joined); app.engine.lit(joined);
  app.voxels.emitter('hunt.arch', [48.5, upY + 4.7, 48.1], [5, 4, 2]);     // just enough to read what is written over the arch
  let front = dark.from - WAITS + 0.4, lit = 0;

  return {
    get lit() { return lit; },
    update(dt) {
      if (lit >= LAMPS.length) return;
      let far = Infinity;
      for (const p of app.players.all()) {
        const me = p.me ? app.player : p;
        if (me.x > dark.x0 - 0.5 && me.x < dark.x1 + 1.5 && me.y > upY - 1 && me.y < upY + 4 && me.z < dark.from + 1 && me.z > dark.to - 3) far = Math.min(far, me.z);
      }
      if (far > dark.from - WAITS) return;
      front = Math.max(far, Math.min(front, far + LAG) - PACE * dt);
      while (lit < LAMPS.length && LAMPS[lit] >= front - AHEAD) {
        const at = [48.5, upY + 1.1, LAMPS[lit]];
        lamps[lit].material = on;
        app.voxels.emitter(id(lit), at, light);
        app.audio.play(sound('bulb'), { at, rate: 1 + lit * 0.045 });
        lit++;
      }
    },
    dispose() { LAMPS.forEach((z, i) => app.voxels.emitter(id(i), null)); app.voxels.emitter('hunt.arch', null); },
  };
}
