// Craft and the Unfinished World in the browser: colour behind the coin, the eye that follows it, and what to do next. The server decides everything
// (server/craft.js), here it is only shown. Owner: W13.4.
import { NOTES, STATE, THING } from '../shared/defs/craft.js';
import { SLUG } from '../shared/ids.js';
import { createCoin, endOf, poseAt } from './craft/coin.js';
import { createFall } from './craft/fall.js';
import { createPaint } from './craft/paint.js';
import { SOUND, defineSounds } from './craft/sounds.js';
import { registerThings } from './craft/things.js';

const ALL_AT_HOME = 140, FLOOD = 26;       // cells of the way that the colour runs on over the whole table once the coin is in, and how many a second
const LINGER = { lost: 3.4, home: 9 };     // seconds the eye stays where the coin ended
const LOOK_DOWN = -0.34;                   // the run lies below whoever arrives
const OBJECTIVE = { id: 'hunt.craft', priority: 11 }, MARK = 'hunt.craft.mark';
const MISSING = 'Building is switched off on this server, so the missing pieces cannot be built here.';
const LINE = 'I left that bit for you. I was not sure anybody would come.';
const NTH = ['', 'first', 'second', 'third'];

export function create(hunt) {
  const { app } = hunt, { audio, bus, net, props, voxels } = app;
  const stage = {
    front: 0, home: false, runAt: -Infinity, next: 1,       // next: the gap to be built now
    /** Has the coin come over this gap already? */
    passed(n) { const g = plan?.gaps[n - 1]; return !!g && stage.front >= (plan.lamps.find(l => l[4] > g.s)?.[4] ?? Infinity); },
    /** Seconds since it got home, negative while it has not. */
    homeFor: () => (stage.home ? (net.now() - homeAt) / 1000 : -1),
  };
  const coin = createCoin(app), paint = createPaint(app), pose = { x: 0, y: 0, z: 0, dx: 0, dz: 0, way: 0, s: 0, lean: 0, phase: '', i: 0 };
  let here = false, plan = null, run = null, end = null, painted = false, looked = 0, homeAt = -Infinity, edge = 0;
  let tone = -1, humming = null, sounded = true, told = true, built = false, goal = '', eye = null, resting = -1, unpin = null, arrived = false;
  const fall = createFall();
  let spot = null, far = false, fallen = false;       // where the coin was lost and whether that is a long way off; whether they have been told how to get up again

  // ── what the things ask for ─────────────────────────────────────────────
  const act = {
    async pull(prop) {
      if (eye) { unwatch(); return; }          // the key that let the coin go gives the eyes back as well
      await props.use(prop.id); watch();
    },
    lampLit(prop, at) { if (here && !hunt.calm()) app.fx.burst('sparkle', at, { color: '#ffd27a', scale: 0.8 }); },
    startBuilding() {
      const build = app.tryUse('build');
      if (!build) { app.ui.toast(MISSING, { kind: 'warn' }); return; }
      if (!build.take('core:plank-oak')) return;                          // why not has been said
      app.tryUse('shell')?.hint('hunt.craft.build', 'Any solid block will do. You cannot break anything.', { keys: ['build.toggle'], once: false });
    },
    async sweep(prop) {
      const { all, friends, others } = await props.use(prop.id, { ask: true });      // an empty frame says so here: nobody is asked about nothing
      const own = plan?.owner === app.store.get('me')?.id, one = all === 1;         // in their own copy the broom takes the blocks of friends, too
      const what = own ? (one ? 'the one block' : `all ${all} blocks`) : one ? 'your one block' : `your ${all} blocks`;
      const more = friends ? ' The blocks of your friends go, too.' : others ? ' The blocks of others stay.' : '';
      if (!await app.ui.confirm(`Take away ${what} at the ${NTH[prop.data.gap]} gap?${more}`, { yes: one ? 'Take it away' : 'Take them away', no: one ? 'Keep it' : 'Keep them', danger: true })) return;
      const { taken } = await props.use(prop.id);
      app.ui.toast(taken === 1 ? 'One block is gone. You can build again.' : `${taken} blocks are gone. You can build again.`);
      built = false; aimAt();                                             // there is nothing to try out any more
    },
  };
  defineSounds(app);
  registerThings(hunt, stage, act);

  // ── the eye that goes along ─────────────────────────────────────────────
  function watch() {
    if (hunt.calm() || eye) return;
    const { THREE } = app.engine, to = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3(), from = { x: app.player.x, z: app.player.z };
    let first = true, dx = 0, dz = 0;
    const off = app.camera.push('hunt.craft', { update(cam, dt) {
      const home = run?.end === 'home' && pose.phase !== 'roll' && pose.phase !== 'wait';
      const k = first ? 1 : 1 - Math.exp(-dt * (home ? 1.5 : 2.6));
      if (home) { to.set(47.5, 17, 58.8); aim.set(47.5, 19.6, 44); } else {
        // A coin that falls is watched from the edge: nobody jumps after it.
        const lost = pose.phase === 'end', last = lost ? run.path.at(-1) : null, x = lost ? last[0] + 0.5 : coin.at.x, y = lost ? last[1] + 0.6 : coin.at.y, z = lost ? last[2] + 0.5 : coin.at.z;
        if (pose.dx || pose.dz) { dx = pose.dx; dz = pose.dz; }
        // From behind and from the side of the valley: straight from behind a coin is only a stroke.
        const back = lost ? 7 : 5;
        to.set(x - dx * back + (dz ? dz * 4.2 : 0), y + 3.8, z - dz * back - (dx ? 4.2 : 0)); aim.set(x + dx * 1.5, lost ? y + 0.4 : y, z + dz * 1.5);
        for (let i = 0; i < 8 && voxels.get(Math.floor(to.x), Math.floor(to.y - 0.6), Math.floor(to.z)); i++) to.y++;
      }
      cam.position.lerp(to, k); look.lerp(aim, first ? 1 : 1 - Math.exp(-dt * 5));
      cam.lookAt(look);
      first = false;
    } }, { blend: 700, priority: 10 });
    eye = { off, from };
    app.ui.root.classList.add('hunt-craft-watching');
    app.tryUse('shell')?.hint('hunt.craft.eye', 'You are following the coin. Take a step to get your own view back.', { ms: 4500, still: () => !!eye });
  }
  function unwatch() {
    if (!eye) return;
    eye.off(); eye = null;
    app.ui.root.classList.remove('hunt-craft-watching');
    strip();
  }

  /** Whoever comes for the first time sees where the coin is to go, and flies back along the way to the lever. */
  function opening() {
    app.player.pitch = LOOK_DOWN;
    if (hunt.calm() || !run?.fresh) return;
    const { x, y, z } = app.player;
    app.camera.path([
      { at: [44, 19, 60], look: [47.5, 18.5, 43], t: 0 }, { at: [43.5, 23, 65], look: [47.5, 18, 43], t: 1400 }, { at: [58, 28, 82], look: [50, 16, 62], t: 3100 },
      { at: [76, 35, 106], look: [66, 23, 86], t: 4700 }, { at: [x + 3, y + 5, z + 5], look: [x + 3, y - 9, z - 22], t: 6400 },
    ]).catch(() => {});
  }

  // ── news from the server ────────────────────────────────────────────────
  function know(key, value) {
    if (key === STATE.way) { plan = value; painted = false; if (value) coin.lay(value.way); return; }
    if (key !== STATE.run) return;
    const old = run;
    run = value;
    if (!run) return;
    if (run.path) {
      end = endOf(run, voxels.world);
      const over = net.now() - run.startAt - run.path.at(-1)[3] * 1000;
      if (old?.run !== run.run) {
        const fresh = over < 0;
        spot = null; strip(); coin.jump();
        built = false; sounded = !fresh; told = !fresh; resting = -1; pose.i = 0;
        tone = run.path[0][4];
        if (fresh) {
          stage.runAt = run.startAt - 900;
          const lever = props.all(THING.lever).find(p => p.data.gap === 0);
          if (lever) audio.play(SOUND.lever, { at: [lever.x, lever.y + 1, lever.z] });
        }
      }
    }
    if (run.home && !stage.home) homeAt = old && !old.home ? run.startAt + run.path.at(-1)[3] * 1000 + 700 : -Infinity;
    stage.home = !!run.home;
    if (run.say !== old?.say) strip();                 // the server says it when the run is over, the coin may lie there already, and takes it back when somebody has built
    aimAt();
    if (arrived) { arrived = false; opening(); }
  }

  /** The place where it went wrong, on the compass and through walls. Why is said on the strip of tape there: a mark has room for three words. */
  function pin(at) {
    unpin?.();
    unpin = at ? app.tryUse('shell')?.marker({ id: MARK, at, label: run.why === 'shut' || run.why === 'round' ? 'It stops here' : 'It falls here', kind: 'goal', range: 200 }) ?? null : null;
  }

  /** One line says what to do now. */
  function aimAt() {
    const shell = app.tryUse('shell');
    if (!here || !shell || !plan || !run) return;
    const rolling = run.path && !told, gap = plan.gaps.find(g => !stage.passed(g.n) && g.s >= (plan.lamps[run.lamp ?? 0]?.[4] ?? 0)) ?? null;
    stage.next = gap?.n ?? 0;
    const next = stage.home ? 'home' : rolling ? 'watch' : !run.run && !built ? 'pull' : built ? 'again' : `build${gap?.n ?? ''}`;
    const why = next.startsWith('build') ? run.say ?? '' : '', now = `${next} ${why}`;      // what was wrong stands in the line as well: her strip hangs where one has to build
    if (now === goal) return;
    goal = now;
    if (next === 'home') { shell.objective(null, { ...OBJECTIVE }); return; }
    if (next === 'watch') { shell.objective('Watch where it stops.', { ...OBJECTIVE, sound: null }); return; }
    if (next === 'pull' || next === 'again') {
      const levers = props.all(THING.lever), p = levers.find(l => next === 'again' && gap && l.data.gap === gap.n) ?? levers.find(l => l.data.gap === 0);
      shell.objective(next === 'pull' ? 'Pull the lever and watch how far the coin gets.' : 'Pull the lever again when you think it holds.', { ...OBJECTIVE, at: p ? [p.x, p.y + 1.6, p.z] : null, label: 'Lever', keys: ['interact.use'] });
      return;
    }
    if (!app.tryUse('build')) { shell.objective(MISSING, { ...OBJECTIVE }); return; }
    if (!gap) { shell.objective(null, { ...OBJECTIVE }); return; }
    const at = [(gap.min[0] + gap.max[0] + 1) / 2, gap.max[1] + 1.6, (gap.min[2] + gap.max[2] + 1) / 2];
    shell.objective(why ? `${why} Build inside the lit frame.` : 'Build the missing piece inside the lit frame.', { ...OBJECTIVE, at, label: 'The gap', keys: ['build.toggle'], step: [gap.n, 3] });
  }

  // ── every frame ─────────────────────────────────────────────────────────
  function hum(on, at) {
    if (on && !humming) humming = audio.loop(SOUND.roll, { at });
    else if (!on && humming) { humming.stop(); humming = null; } else if (on) humming.set({ at });
  }
  /** It waits at its lamp, on the rails. */
  function rest() {
    const lamp = plan.lamps[run?.lamp ?? 0] ?? plan.lamps[0], i = plan.way.findIndex(c => c[3] === lamp[4]), c = plan.way[i], n = plan.way[i + 1];
    if (resting !== lamp[0]) { coin.jump(); if (resting >= 0 || run?.path) app.fx.burst('sparkle', [c[0] + 0.5, c[1] + 0.6, c[2] + 0.5], { color: '#ffd27a' }); resting = lamp[0]; }
    Object.assign(pose, { x: c[0], y: c[1], z: c[2], dx: n[0] - c[0], dz: n[2] - c[2], way: 0, lean: 0, phase: 'rest', i: 0 });
  }
  function ended() {
    const at = [coin.at.x, coin.at.y, coin.at.z];
    if (run.end === 'home') {
      audio.play('coin:insert', { at });
      audio.play(SOUND.home, { at: [47.5, 20, 45] });
      return;
    }
    audio.play(run.why === 'shut' || run.why === 'round' ? SOUND.stop : SOUND.fall, { at });
    if (!hunt.calm()) app.fx.burst('dust', at, { count: 10, scale: 0.7, color: '#d9c4a0' });
    spot = [run.at[0] + 0.5, run.path.at(-1)[1] + 1.7, run.at[2] + 0.5];
    // The strip of tape is enough for whoever sees it from nearby.
    far = !eye && Math.hypot(app.player.x - spot[0], app.player.z - spot[2]) > 14;
    strip();
  }
  /** Her strip and the mark hang exactly where the block is to go, so they make room for as long as somebody has building in hand. The line above says it, too. */
  function strip() {
    const at = spot && (eye || !app.tryUse('build')?.active) ? spot : null;
    coin.mark(at && run?.say, at);
    pin(at && far ? [at[0], at[1] + 0.9, at[2]] : null);
  }
  bus.on('build:mode', () => { if (here) strip(); });

  /** Whoever came for the riddle does not know yet that people can fly here. Said where it is needed: at the bottom, after the first fall. */
  function minded() {
    const { player } = app;
    if (!fall.landed(player) || fallen) return;
    fallen = true;
    const floor = player.y + 2, text = !player.can('fly') ? 'The rungs on the wall lead back up.' : app.input.device === 'touch' ? 'Tap Jump twice, quickly, and you fly. Jump takes you up, Down takes you down.'
      : '[[fly]] and you fly. [[jump]] takes you up, [[crouch]] takes you down.';
    app.tryUse('shell')?.hint('hunt.craft.fall', text, { once: false, ms: 9000, still: () => here && app.player.y < floor });
  }

  function update(dt, time) {
    if (!here || !plan) return;
    minded();
    if (!painted && (looked += dt) > 0.3) { looked = 0; paint.build(plan.line); painted = voxels.ready; if (run?.path) end = endOf(run, voxels.world); }
    const t = run?.path ? (net.now() - run.startAt) / 1000 : Infinity, last = run?.path?.at(-1)[3] ?? 0;
    let rolling = false;
    if (run?.path && t < last + 12 && !(stage.home && t > last + 3)) {
      poseAt(run, end, t, pose);
      rolling = t >= 0 && t < last;
      if (pose.phase === 'over') rest();
    } else if (stage.home) pose.phase = 'gone'; else rest();
    coin.show(pose, dt);
    coin.face(app.engine.camera);
    hum(rolling, [coin.at.x, coin.at.y, coin.at.z]);

    if (rolling) {
      for (const l of plan.lamps) if (l[4] > tone && l[4] <= pose.s) { tone = l[4]; audio.play(SOUND.lamp, { at: [l[1], l[2] + 2.7, l[3]], rate: 2 ** (NOTES[l[0]] / 12) }); }
    }
    const old = stage.front;
    stage.front = Math.max(run?.front ?? 0, rolling || (run?.path && t >= last) ? pose.phase === 'rest' ? 0 : pose.s : 0);
    if (stage.home) stage.front = Math.max(stage.front, plan.way.at(-1)[3] + Math.min(ALL_AT_HOME, Math.max(0, stage.homeFor()) * FLOOD));
    edge += ((rolling && stage.front > old) || (stage.home && stage.homeFor() < 5) ? 1 - edge : -edge) * Math.min(1, dt * 4);
    paint.set(stage.front, edge);

    if (!sounded && t >= last + (end?.lands ?? 0)) { sounded = true; ended(); }
    if (!told && t >= last + 1.2) { told = true; aimAt(); if (run.end === 'home') setTimeout(() => { if (here && stage.home) hunt.say(LINE); }, 2600); }
    if (eye) {
      const { player } = app, moved = Math.hypot(player.x - eye.from.x, player.z - eye.from.z) > 0.6 || app.input.move.x || app.input.move.z;
      if (moved || (t > last + LINGER[run?.end === 'home' ? 'home' : 'lost'])) unwatch();
    }
  }

  // ── coming and going ────────────────────────────────────────────────────
  function leave() {
    here = false; spot = null;
    unwatch(); hum(false); pin(null); coin.end(); paint.end();
    fall.reset(); fallen = false;
    plan = run = end = null; painted = false; goal = ''; built = false; sounded = told = true; resting = -1;
    stage.front = 0; stage.home = false; stage.runAt = homeAt = -Infinity;
  }
  bus.on('state', ({ key, value }) => { if (key === STATE.way || key === STATE.run) know(key, value); });
  bus.on('world:leave', leave);
  bus.on('world:enter', () => { here = hunt.inWorld(SLUG.unfinished); goal = ''; arrived = here; });
  voxels.onEdit(e => {
    if (!here || !e.mine || !plan) return;
    let more = false;
    for (let i = 0; i < e.cells.length && !more; i += 4) more = e.cells[i + 3] !== 0 && plan.gaps.some(g => [0, 1, 2].every(k => e.cells[i + k] >= g.min[k] && e.cells[i + k] <= g.max[k]));
    if (!more) return;
    built = true;
    if (told) { spot = null; strip(); }                // that sentence was about how it used to be
    aimAt();
  });
  app.engine.onUpdate(update);
  return {};
}
