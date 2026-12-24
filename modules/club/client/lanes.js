// The table with four lanes in the browser. Owner: W17.4.
// One session at a time: E sits down, then choosing, playing and the result follow each other, and whatever ends it (Escape, Leave, a lost line, a
// removed table, another world) goes through end(), which gives back the camera, the feet, the figure and the music.
import { LEAD_MS, chart, songOf } from '../shared/chart.js';
import { MSG, PROP, STATE } from '../shared/ids.js';
import { TABLE, turnOf } from '../shared/defs/lanes.js';
import { pointOf } from './lib.js';
import { LINE } from './lanes/bed.js';
import { createRun } from './lanes/run.js';
import { LANES, byTouch, createScreen } from './lanes/screen.js';
import { createTracks, trackOf } from './lanes/songs.js';
import { buildHeadphones, createTables } from './lanes/table.js';
import { LIMITS, OFFSET, mountTiming, pressedAt } from './lanes/timing.js';
import { defineVoices, sound } from './lanes/voice.js';

const KEYS = [['KeyD', 'ArrowLeft'], ['KeyF', 'ArrowDown'], ['KeyJ', 'ArrowUp'], ['KeyK', 'ArrowRight']], PADS = ['Left', 'Right', 'X', 'B'];
const ORDER_LATE = 900;                // after the camera, see ORDER in shared/constants.js
const LINE_MS = 1200;                  // a line may be gone for this long before the session is given up
const FAR = 5;                         // metres: somebody or something has carried the player away
const CHOICE = 'club.lanes.choice';    // what was played last, kept in this browser

export function create(club) {
  const { app } = club, { THREE } = app.engine;
  let me = null;                       // the session: { id, prop, side, phase, song, level, mine, top, ready, run, player, off: [], ... }

  app.reg.tracks.addAll(createTracks());
  defineVoices(app);
  const tables = createTables(club, () => (me?.run ? me.runKey : null));
  const screen = createScreen(club, { pick, ready, timing: () => timing.open(), leave: () => end('left'), again: ready, other: backToChoice, press, release });

  // ── the setting and its page ────────────────────────────────────────────
  app.settings.define(OFFSET, {
    label: 'Timing of the lanes', group: 'Sound', type: 'range', ...LIMITS, step: 1, unit: 'ms', default: 0,
    help: 'How late you hear and press. Wireless headphones need more. Measure it instead of guessing.',
    sample(el) { el.removeAttribute('aria-hidden'); el.append(app.ui.h('button', { onclick: () => timing.open() }, 'Tap along and measure')); },
  });
  const timing = app.ui.panel({
    id: 'club.timing', title: 'Timing', icon: 'timer', size: 'sm',
    mount(el) {
      borrow();
      if (me) preview(null);
      const off = mountTiming(club, el, { done: () => timing.close() });
      return () => { off(); if (me?.phase === 'choose') preview(me.song); else if (!me) giveMusicBack(); };
    },
  });

  // ── keys ────────────────────────────────────────────────────────────────
  let actions = [];
  /** K belongs to the wardrobe otherwise, so these come first while a song runs. */
  function bind() {
    if (actions.length) return;
    actions = LANES.map((id, i) => app.input.action(id, { label: `Lanes: ${['first', 'second', 'third', 'fourth'][i]} lane`, group: 'Playing', keys: KEYS[i], pad: PADS[i], allowInUi: true, priority: 40, when: () => me?.phase === 'play' && !timing.isOpen },
      { down: e => press(i, e), up: e => release(i, e) }));
  }
  function press(lane, e) { if (!me?.run) return; screen.during.down(lane, true); me.run.press(lane, pressedAt(app, e)); }
  function release(lane, e) { if (!me?.run) return; screen.during.down(lane, false); me.run.release(lane, pressedAt(app, e)); }

  // ── the camera over the table ───────────────────────────────────────────
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), spot = new THREE.Vector3(), size = new THREE.Vector2();
  /** Where the eye is and what it looks at, in measures of a side: x right, y up, z towards the player. */
  const POSES = { play: { eye: [0.56, 2.06, 1.12], aim: [0.56, 0.94, 0.02], fov: 48 }, choose: { eye: [-1.75, 2.1, 2.55], aim: [-0.42, 1.3, 0.1], fov: 50 } };
  function cameraFor(s) {
    const turn = turnOf(s.side), world = (v, to) => to.set(...pointOf(s.prop, [v[0] * turn, v[1], v[2] * turn])), choice = { ...POSES.choose, eye: [...POSES.choose.eye] };
    // A table may stand in a small room: the eye stays on this side of the wall.
    world(choice.eye, eye); world(choice.aim, aim);
    const way = eye.sub(aim), long = way.length(), wall = app.physics.ray(aim.toArray(), way.divideScalar(long).toArray(), long + 0.4, { props: false });
    if (wall) { const part = Math.max(0.3, (wall.t - 0.4) / long); choice.eye = choice.eye.map((v, i) => choice.aim[i] + (v - choice.aim[i]) * part); }
    const now = { eye: [...choice.eye], aim: [...choice.aim], fov: choice.fov }, there = new THREE.PerspectiveCamera(), goal = [0, 0, 0];
    let shown = '';
    /** Where the four buttons are going to be in the window. Asked of the place the eye flies to, so the words above the lanes stand right from the first moment. */
    function settle(to, aspect) {
      const { innerWidth: w, innerHeight: hgt } = window, key = s.phase === 'play' ? `${w}|${hgt}|${aspect}` : '';
      if (key === shown) return;
      shown = key;
      if (!key) return;
      there.fov = to.fov; there.aspect = aspect; there.updateProjectionMatrix();
      there.position.copy(world(goal, spot)); there.lookAt(world(to.aim, spot)); there.updateMatrixWorld();
      const { x: bx, w: bw, d: bd } = TABLE.bed, z = (0.5 - LINE) * bd, at = x => { world([x, TABLE.top + 0.015, z], spot).project(there); return [(spot.x + 1) / 2 * w, (1 - spot.y) / 2 * hgt]; };
      screen.place([0, 1, 2, 3].map(i => { const x = bx + (i - 1.5) * bw / 4, [px, py] = at(x); return [px, py, Math.abs(at(x + 0.08)[0] - px)]; }));
    }
    return {
      update(cam, dt) {
        const to = s.phase === 'play' ? POSES.play : choice, k = club.calm() ? 1 : 1 - Math.exp(-dt * 5), tall = cam.aspect < 1 ? 1 / cam.aspect : 1;
        for (let i = 0; i < 3; i++) {
          goal[i] = to.aim[i] + (to.eye[i] - to.aim[i]) * (1 + (tall - 1) * 0.55);
          now.eye[i] += (goal[i] - now.eye[i]) * k; now.aim[i] += (to.aim[i] - now.aim[i]) * k;
        }
        now.fov += (to.fov - now.fov) * k;
        world(now.eye, eye); world(now.aim, aim);
        cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(aim);
        if (cam.fov !== now.fov || cam._lanesAspect !== cam.aspect) { cam.fov = now.fov; cam._lanesAspect = cam.aspect; cam.updateProjectionMatrix(); }
        settle(to, cam.aspect);
      },
    };
  }

  // ── the record somebody has chosen only for themselves ──────────────────
  // Songs and ticks need the loudspeaker for a while. What was on before comes back afterwards, but never goes along into another world.
  let borrowed = false, own = '';
  function borrow() {
    if (borrowed) return;
    const now = app.audio.music.now();
    borrowed = true;
    own = now.own ? now.id : '';
  }
  function giveMusicBack() {
    if (!borrowed) return;
    const record = own;
    borrowed = false; own = '';
    app.audio.music.play(record);
  }

  // ── hearing a song before playing it ────────────────────────────────────
  let trial = null;                    // { song, notes, startAt, next, stops: [] }
  function preview(id) {
    if (trial) { for (const stop of trial.stops) stop(); trial = null; }
    if (!id) return;
    const song = songOf(id), bar = song.beats * song.beatMs, startAt = app.net.now() + 350 - song.hook * bar, { notes } = chart(id, 'steady');
    trial = { song, notes, startAt, next: notes.findIndex(n => n.ms >= song.hook * bar - 1), stops: [] };
    app.audio.music.play(trackOf(id), { startedAt: startAt, fade: 250 });
  }
  function hum(now) {
    const { song, notes, startAt, stops } = trial;
    while (trial.next < notes.length && startAt + notes[trial.next].ms < now + 500) {
      const n = notes[trial.next++];
      if (stops.length > 8) stops.shift();
      stops.push(sound(app, song, n, startAt + n.ms, 0.55));
    }
    if (now > startAt + song.ms) preview(song.id);
  }

  // ── sitting down and getting up ─────────────────────────────────────────
  const quiet = () => !app.audio.ready || !app.audio.volume('master') || !app.audio.volume('music');
  const last = () => { try { const c = JSON.parse(localStorage.getItem(CHOICE)); if (songOf(c?.song) && ['easy', 'steady', 'fierce'].includes(c.level)) return c; } catch { /* nothing kept */ } return { song: 'first-coin', level: 'easy' }; };
  const remember = () => { try { localStorage.setItem(CHOICE, JSON.stringify({ song: me.song, level: me.level })); } catch { /* private window */ } };

  /** The own figure would stand between the eye and the lanes. The camera of the platform shows it whenever somebody else holds the picture, so it is hidden in every frame. */
  let hidden = false;
  function figure(on) { if (on && !hidden) return; hidden = !on; app.player.avatar?.visible(on); }

  let asking = false;
  async function sit(prop) {
    if (me || asking) return;
    asking = true;
    const left = app.bus.on('world:leave', () => { asking = false; });
    try {
      const answer = await app.net.request(MSG.open, { id: prop.id, ...last() });
      if (!asking || !app.props.get(prop.id)) { app.net.request(MSG.leave, { id: prop.id }).catch(() => {}); return; }
      begin(prop, answer);
    } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } finally { asking = false; left(); }
  }

  function begin(prop, a) {
    borrow();
    const s = me = { id: prop.id, prop: { x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw, scale: prop.scale }, side: a.side, phase: 'choose', song: a.song, level: a.players[a.side].level, mine: a.mine, top: a.top, ready: false, rival: null, run: null, runKey: null, lostAt: 0, result: null, stoodAt: performance.now(), held: false, off: [] };
    const turn = turnOf(s.side), [x, y, z] = pointOf(s.prop, [TABLE.stand[0] * turn, 0, TABLE.stand[2] * turn]);
    app.player.teleport(x, y, z, s.prop.yaw + (s.side ? Math.PI : 0));
    app.ui.root.classList.add('cinema');
    s.off.push(
      app.camera.push('club.lanes', cameraFor(s), { blend: club.calm() ? 0 : 500, priority: 40 }),
      () => { figure(true); app.player.hold('club.lanes', false); app.ui.root.classList.remove('cinema'); },
    );
    app.audio.play('relay:click', { volume: 0.5 });
    choosing(tables.stateOf(s.id) ?? a);
  }

  /** why: 'left' tells the server, anything else only says a sentence. */
  function end(why, words) {
    const s = me;
    if (!s) return;
    me = null;
    s.run?.end();
    preview(null);
    screen.close();
    if (timing.isOpen) timing.close();
    for (const off of s.off) off();
    giveMusicBack();
    if (why === 'left') app.net.request(MSG.leave, { id: s.id }).catch(() => {});
    if (words) app.ui.toast(words, { kind: 'warn' });
  }

  // ── choosing ────────────────────────────────────────────────────────────
  function draw() {
    if (me?.phase !== 'choose') return;
    me.quiet = quiet();
    screen.choose({ song: me.song, level: me.level, mine: me.mine, top: me.top, ready: me.ready, rival: me.rival, quiet: me.quiet });
  }
  function choosing(state) {
    me.phase = 'choose';
    follow(state);
    if (!timing.isOpen) preview(me.song);
    draw();
  }
  function backToChoice() { if (me?.phase === 'result') choosing(tables.stateOf(me.id) ?? { players: [] }); }

  let asked = 0;
  async function pick(song, level) {
    const s = me, mine = ++asked;
    if (!s || (song === s.song && level === s.level)) return;
    const other = song !== s.song;
    s.song = song; s.level = level; s.ready = false;
    app.audio.play('ui:tab');
    remember(); draw();
    if (other) preview(song);
    try {
      const a = await app.net.request(MSG.open, { id: s.id, song, level });
      if (me === s && mine === asked) { s.top = a.top; s.mine = a.mine; draw(); }
    } catch (err) { if (me === s) app.ui.toast(err.message, { kind: 'warn' }); }
  }
  async function ready() {
    const s = me;
    if (!s || s.ready || s.phase === 'play') return;
    s.ready = true;
    if (s.phase === 'result') choosing(tables.stateOf(s.id) ?? { players: [] });
    s.ready = true;
    remember(); draw();
    try { await app.net.request(MSG.ready, { id: s.id }); } catch (err) { if (me === s) { s.ready = false; draw(); app.ui.toast(err.message, { kind: 'warn' }); } }
  }

  /** The server said something new about this table. */
  function follow(state) {
    const s = me, mine = state.players[s.side], rival = state.players[1 - s.side] ?? null;
    if (s.phase === 'choose' && rival && !s.rival) app.audio.play('ui:notice');
    s.rival = rival;
    if (mine && s.phase !== 'play') s.ready = mine.ready;
    if (s.phase === 'choose' && state.song && state.song !== s.song) {         // the other one chose something else
      s.song = state.song;
      if (!timing.isOpen) preview(s.song);
      const mark = ++asked;
      app.net.request(MSG.open, { id: s.id, song: s.song, level: s.level }).then(a => { if (me === s && mark === asked) { s.top = a.top; s.mine = a.mine; draw(); } }, () => {});
    }
    if (s.phase === 'play') screen.during.rival(rival);
  }

  // ── playing ─────────────────────────────────────────────────────────────
  function start(state) {
    const s = me;
    if (timing.isOpen) timing.close();
    preview(null);
    bind();
    s.phase = 'play'; s.song = state.song; s.level = state.players[s.side].level; s.result = null;
    const shift = Number(app.settings.get(OFFSET)) || 0;
    s.runKey = { id: s.id, side: s.side, run: state.run, shift };
    s.startAt = state.startAt;
    s.run = createRun(club, { id: s.id, song: s.song, level: s.level, run: state.run, startAt: state.startAt, shift, get bed() { return tables.get(s.id)?.beds[s.side] ?? NO_BED; } }, {
      hit(lane, g, off) { screen.during.hit(g, off); app.input.rumble(0, 0.3, 40, { inUi: true }); },
      miss() { screen.during.hit({ id: 'miss' }, 0); app.input.rumble(0.3, 0, 90, { inUi: true }); },
      score: r => screen.during.score(r),
      held() {},
    });
    app.audio.music.play(trackOf(s.song), { startedAt: s.startAt, fade: 200 });
    screen.play({ song: s.song, level: s.level, rival: s.rival });
    screen.during.rival(s.rival);
  }
  function stopRun() { me.run?.end(); me.run = null; me.runKey = null; }

  /** The three seconds before the first beat. */
  function countDown(now) {
    const left = me.startAt - now;
    if (left > LEAD_MS - 900) screen.during.count(byTouch(app) ? 'Thumbs on the lanes' : app.input.device === 'pad' ? 'Thumbs ready' : 'Fingers on the keys');
    else screen.during.count(left > 0 ? Math.ceil(left / 1000) : '');
  }

  app.net.on(MSG.result, r => {
    const s = me;
    if (!s || r.id !== s.id) return;
    stopRun();
    s.phase = 'result'; s.ready = false; s.mine = { ...s.mine, ...(r.best ? { [`${r.song}|${r.level}`]: r.score } : null) }; s.top = r.top;
    app.audio.music.stop(600);
    app.audio.play(r.part >= 0.72 ? 'ui:confirm' : 'ui:notice');
    screen.result(r, s.rival?.color ?? s.rivalColor);
  });

  // ── every frame and every change ────────────────────────────────────────
  app.engine.onUpdate(() => {
    if (trial) hum(app.net.now());
    if (me?.phase === 'choose' && quiet() !== me.quiet) draw();
    const s = me;
    if (!s) return;
    // The feet are held once they stand: held in the air, the figure would keep falling on the spot. While the Float has no weight that takes a few tries.
    if (!app.player.grounded && s.held && performance.now() - s.stoodAt > 1500) { s.held = false; s.stoodAt = performance.now(); app.player.hold('club.lanes', false); }
    else if (!s.held && (app.player.grounded || performance.now() - s.stoodAt > 250)) { s.held = true; app.player.hold('club.lanes', true); }
    figure(s.phase !== 'play');
    if (s.run) { const now = app.net.now(); s.run.tick(now); countDown(now); screen.during.progress(s.run.progress(now)); }
    if (s.lostAt && performance.now() - s.lostAt > LINE_MS) { end('lost', 'The connection was lost, so the song stopped.'); return; }
    const p = app.player;
    if (Math.abs(p.x - s.prop.x) + Math.abs(p.z - s.prop.z) > FAR * Math.max(1, s.prop.scale || 1) * 1.4) end('left', 'You are too far from the table now.');
  }, ORDER_LATE);
  app.bus.on('net:lost', () => { if (me) me.lostAt = performance.now(); });
  app.bus.on('net:back', () => { if (me) me.lostAt = 0; else setTimeout(giveBack, 600); });
  app.bus.on('world:enter', () => giveBack());
  const seatedIn = state => { const my = app.store.get('me')?.id; return !!state?.players?.some(p => p?.id === my && !p.gone); };
  /** The server keeps a place through a short trouble with the line. When the session ended here meanwhile, the place is given back. */
  function giveBack() {
    for (const [key, state] of Object.entries(app.store.get('state') ?? {})) {
      if (key.startsWith(PREFIX) && !me && !asking && seatedIn(state)) app.net.request(MSG.leave, { id: key.slice(PREFIX.length) }).catch(() => {});
    }
  }
  app.bus.on('world:leave', () => { own = ''; end('world'); for (const u of [...wearing.keys()]) takeOff(u); });
  app.bus.on('respawn', () => end('left'));
  app.bus.on('prop:remove', ({ prop }) => { if (prop.id === me?.id) end('gone', 'Somebody has taken the table away.'); });

  const PREFIX = STATE.lanes('');
  app.bus.on('state', ({ key, value }) => {
    if (!key.startsWith(PREFIX)) return;
    const id = key.slice(PREFIX.length), state = value ?? null;
    tables.changed(id, state);
    dress(id, state);
    const seated = seatedIn(state);
    if (!me || me.id !== id) { if (seated && !asking) app.net.request(MSG.leave, { id }).catch(() => {}); return; }        // after a reload: nobody sits there any more
    if (!seated) {                                                             // the news that the table itself is gone comes a moment later
      end('over');
      setTimeout(() => app.ui.toast(app.props.get(id) ? 'Your place at the table is free again.' : 'Somebody has taken the table away.', { kind: 'warn' }), 250);
      return;
    }
    if (state.players[1 - me.side]) me.rivalColor = state.players[1 - me.side].color;
    follow(state);
    if (state.phase === 'play' && me.runKey?.run !== state.run) start(state); else if (me.phase === 'choose') draw();
  });

  // ── headphones on whoever plays ─────────────────────────────────────────
  const wearing = new Map();           // user id -> { table, mesh }
  function takeOff(user) { const w = wearing.get(user); if (!w) return; w.mesh.removeFromParent(); wearing.delete(user); }
  function dress(id, state) {
    const there = new Map((state?.players ?? []).map((p, side) => [p && !p.gone ? p.id : '', side]).filter(([u]) => u));
    for (const [user, w] of [...wearing]) if (w.table === id && !there.has(user)) takeOff(user);
    for (const [user, side] of there) {
      const head = wearing.has(user) ? null : app.players.get(user)?.avatar?.anchor('head');
      if (!head) continue;
      const mesh = buildHeadphones(app.props.kit, side ? '#ff4f7b' : '#38d6c4');
      mesh.position.y = -0.13;
      head.add(mesh);
      wearing.set(user, { table: id, mesh });
    }
  }
  app.bus.on('player:leave', ({ player }) => takeOff(player.id));

  return {
    start() {
      bind();
      app.props.model(PROP.lanes, { ...tables.model, use: prop => sit(prop) });
    },
  };
}
const NO_BED = { press() {}, state() {}, flash() {} };
