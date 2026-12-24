// What moving sounds and looks like: footsteps by surface, landings, splashes, wind, dust, and blocks that hurt.
import { SOUNDS } from '../../shared/voxel.js';

const HURT_EVERY = 0.5;          // seconds between two cries
const LIMIT = 100;               // BlockDef.hurt is counted per second against this
const HEAL = 12;                 // and this much of it heals per second

export function createFeel(app, p) {
  const { body: b, around } = p, at = [0, 0, 0], quiet = {}, push = [0, 0.3, 0], puff = {};
  let walked = 0, wind = null, windAt = 0, stroke = 0, harm = 0, cry = 0, calm = 0, wet = false, slideDust = 0;

  const play = (id, volume, rate = 1) => { quiet.volume = volume; quiet.rate = rate; app.audio?.play(id, quiet); };
  const info = () => app.voxels.world?.info;
  function surface() {
    if (around.level > 0.12) return 'water';
    const table = info(), num = b.cell & 1023;
    return num && table ? SOUNDS[table.sound[num]] ?? 'stone' : 'stone';
  }
  function dust(count, scale) {
    at[0] = b.x; at[1] = b.y + 0.05; at[2] = b.z;
    if (around.level > 0.12) { at[1] = b.y + around.level; app.fx?.burst('splash', at, { count, scale }); return; }
    app.fx?.burst('dust', at, { color: info()?.defs[b.cell & 1023]?.color, count, scale });
  }

  const feel = {
    /** 0..1 through the current pair of steps; the camera nods in time with it. */
    phase: 0,
    /** Speed of the last hard landing, eaten up by the camera. */
    thud: 0,
    jump() { play('move:jump', 0.8); walked = 0; },
    slide() { play(`land:${surface()}`, 0.5, 1.25); dust(8, 0.8); },
    /** Hands on the edge, then the body follows. */
    pull() { play('land:stone', 0.35, 1.5); play('move:jump', 0.45, 0.8); walked = 0; },
    /** Off a wall. x, z: the direction away from it. */
    kick(x, z) {
      play('land:stone', 0.6, 1.3); play('move:jump', 0.7, 1.15);
      at[0] = b.x - x * 0.3; at[1] = b.y + 0.35; at[2] = b.z - z * 0.3;
      push[0] = x; push[2] = z;
      puff.dir = push; puff.count = 9; puff.scale = 0.7;
      app.fx?.burst('dust', at, puff);
    },
    whoosh() { play('move:jump', 0.7, 0.7); },
    splash(speed) {
      const hard = Math.min(1, Math.abs(speed) / 14);
      if (hard < 0.12) return;
      play('move:splash', 0.25 + hard * 0.75, 1.15 - hard * 0.25);
      at[0] = b.x; at[1] = b.y + around.level; at[2] = b.z;
      app.fx?.burst('splash', at, { count: Math.round(8 + hard * 26), scale: 0.7 + hard * 0.7 });
    },
    glide(on) { if (on) play('move:jump', 0.9, 0.6); },

    /** After every fixed step. */
    step(dt) {
      const speed = Math.hypot(b.vx, b.vz), onFoot = p.mode === 'walk' && b.grounded;
      if (b.landed > 3.2) {
        const hard = Math.min(1, (b.landed - 3) / 18);
        play(`land:${surface()}`, 0.3 + hard * 0.7, 1.1 - hard * 0.2);
        if (b.landed > 6) dust(Math.round(5 + hard * 18), 0.7 + hard * 0.7);
        feel.thud = Math.max(feel.thud, b.landed);
        walked = 0;
      }
      if (b.bounced > 3) play('move:jump', 1, 0.8);
      if (onFoot && speed > 0.6) {
        walked += speed * dt;
        const stride = p.crouching ? 1.15 : 1.35 + speed * 0.13;
        if (walked >= stride) {
          walked -= stride;
          play(`step:${surface()}`, p.crouching ? 0.3 : 0.6 + speed * 0.05, 1);
          if (p.sprinting) dust(3, 0.5);
          feel.phase = feel.phase < 0.5 ? 0.5 : 0;
        }
        feel.phase = Math.floor(feel.phase * 2) / 2 + Math.min(0.499, walked / stride / 2);
      } else if (onFoot) walked = Math.min(walked, 0.4);
      if (p.mode === 'slide' && b.grounded && (slideDust += dt) > 0.07) { slideDust = 0; dust(2, 0.6); }

      const under = around.level > 0.5;
      if (p.mode === 'swim') {
        stroke += dt * (speed > 0.8 ? speed / 4.2 : 0);
        if (stroke > 0.95) { stroke = 0; play('move:swim', 0.8); }
      } else if (under && !wet) feel.splash(b.vy);
      wet = under;
      blow(dt);
      suffer(dt);
    },

    /** Quiet and healthy again, in another world or after a fall. */
    reset() { harm = cry = walked = 0; feel.thud = 0; wind?.stop(300); wind = null; },
  };

  /** The rush of air: a glider, or falling fast. */
  function blow(dt) {
    const s = Math.hypot(b.vx, b.vy, b.vz), fast = p.mode === 'glide' ? 0.3 + s / 30 : p.mode === 'air' || p.mode === 'fly' ? Math.max(0, (s - 17) / 30) : p.mode === 'grind' || p.mode === 'hook' ? Math.max(0, (s - 9) / 26) : 0, loud = Math.min(1.1, fast);
    if (loud > 0.02 && !wind) wind = app.audio?.loop('move:glide', { volume: 0 }) ?? null;
    if (!wind) return;
    windAt += (loud - windAt) * Math.min(1, dt * 5);
    if (loud === 0 && windAt < 0.02) { wind.stop(200); wind = null; windAt = 0; return; }
    quiet.volume = windAt; quiet.rate = 0.75 + Math.min(0.6, s / 55);
    wind.set(quiet);
  }

  /** Lava and hot plates. Hurting is felt, and at the end of it one stands at the spawn again. */
  function suffer(dt) {
    if (around.hurt > 0) {
      harm += around.hurt * dt; calm = 0; cry -= dt;
      if (cry <= 0) {
        cry = HURT_EVERY;
        play('fight:hurt', 0.7);
        app.camera?.shake(0.25, 220);
        app.bus.emit('player:hurt', { amount: around.hurt * HURT_EVERY, total: Math.min(LIMIT, harm), block: b.cell & 1023 });
      }
      if (harm >= LIMIT) { harm = 0; p.respawn('hurt'); }
    } else if (harm > 0 && (calm += dt) > 1) harm = Math.max(0, harm - HEAL * dt);
  }

  return feel;
}
