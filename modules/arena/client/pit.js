// The Pit on the screen: which wave it is, how many machines are left, the take, the way out, what one goes home with. And its three things: lever, plate, shutters. Owner: W15.3.
import { MSG, PROP, STATE, TELL } from '../shared/ids.js';
import { WAVES } from '../shared/foes.js';
import { SHUTTER } from '../shared/defs/pit.js';
import { PIT, PIT_FLOOR } from '../shared/plan.js';

const SEEN = 34;                           // metres from the middle within which somebody who only watches reads along
const WARN_MS = 2200;                      // the lamps over the shutters come on so long before they open
const CARD_MS = 1000;
const REST_MS = 900;                       // after the buttons have moved a click counts for nothing: it was meant for the one that stood there before
const SETTLE = 600;                        // ms after a question of the Ring or the Lot in which no card comes: its keys are the same, and the last press was meant for that question
const SOON_MS = 2500;                      // a card with less time than this left is not shown any more
const NONE = { phase: 'open', wave: 0, until: 0, left: 0, total: 0, people: 0, ready: [], boss: null, best: null, waits: 0 };
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const clamp01 = v => Math.min(1, Math.max(0, v));

export function create(arena) {
  const { app } = arena, { h, icon } = app.ui;
  let state = NONE, take = 0, sure = 0, result = null, out = 0, wasIn = false, kept = false, reads = false, timer = 0, unmark = null;      // sure: the coins for cleared waves. kept: the take came before this page knew that it is down there. reads: the server knows that a panel is open

  const inPit = () => { const me = arena.me(); return !!me.bout && me.kind === 'pit'; };
  const watching = () => arena.inYard() && !arena.me().bout && Math.hypot(app.player.x - PIT.cx, app.player.z - PIT.cz) < SEEN;
  const send = (d, quiet) => app.net.request(MSG.pit, d).catch(err => { if (!quiet) app.ui.toast(err.message, { kind: 'warn', ms: 4000 }); });

  // ── the line at the top ─────────────────────────────────────────────────
  const title = h('strong'), line = h('span.arena-pit-line'), coins = h('b'), purse = h('div.arena-pit-take', { 'aria-label': 'Your take' }, h('i', { 'aria-hidden': 'true' }), coins);
  const bulbs = Array.from({ length: WAVES.most }, (_, i) => h('i', { class: [WAVES.boss[i + 1] ? 'is-boss' : '', WAVES.plate.includes(i + 1) ? 'is-plate' : ''].filter(Boolean).join(' ') }));
  const cap = h('kbd'), skipWord = h('span'), skip = h('button.small.arena-pit-skip', { onclick: () => send({ do: 'skip' }) }, cap, skipWord), more = h('p.arena-pit-more');
  const box = h('div.arena-pit', { role: 'status' }, h('div.arena-pit-row', null, title, h('div.arena-pit-bulbs', { 'aria-hidden': 'true' }, bulbs), purse), h('div.arena-pit-row', null, line, skip), more);
  const hud = app.ui.hud({ id: 'arena.pit', slot: 'top', order: 10, mount(el) { el.append(box); } });
  hud.show(false);
  let on = false;
  const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  function pop(el) { if (!arena.calm()) el.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.3,1)' }); }

  function draw() {
    const mine = inPit(), show = state.phase !== 'open' && (mine || watching());
    if (show !== on) hud.show(on = show);
    if (!show) return;
    const { phase, wave } = state, secs = Math.max(0, Math.ceil((state.until - arena.now()) / 1000)), pause = phase === 'rest' || phase === 'plate', next = wave + 1, waits = Math.max(0, Math.ceil((state.waits - arena.now()) / 1000));
    box.dataset.phase = phase;
    write(title, phase === 'won' ? 'ALL TEN' : pause ? (wave ? `WAVE ${wave} CLEARED` : 'GET READY') : `WAVE ${wave}`);
    write(line, phase === 'won' ? 'Not one machine is left. The lift takes you up.'
      : pause ? `${WAVES.boss[next] === 'magnet' ? 'The Magnet comes' : WAVES.boss[next] === 'press' ? 'The Press comes' : `Wave ${next} comes`} in ${secs}`
        : waits ? `The machines wait, ${Math.floor(waits / 60)}:${String(waits % 60).padStart(2, '0')}` : state.boss && state.left === 1 ? `Only ${state.boss === 'magnet' ? 'the Magnet' : 'the Press'} is left` : `${count(state.left, 'machine')} left`);
    bulbs.forEach((b, i) => { b.dataset.state = i + 1 < next || phase === 'won' ? (i + 1 === wave && phase === 'wave' ? 'now' : 'lit') : ''; });
    purse.hidden = !mine;
    write(coins, String(take + sure));
    const ready = state.ready.includes(arena.me().id), up = arena.me().state === 'up';
    skip.hidden = !(mine && pause && up && secs > 1);
    if (!skip.hidden) {
      const sign = app.input.glyph('arena.skip');
      write(cap, sign); cap.hidden = !sign || app.input.device === 'touch';          // a finger taps the words themselves
      skip.disabled = ready;
      write(skipWord, ready ? `Waiting, ${state.ready.length} of ${state.people} ready` : phase === 'plate' ? 'Stay, next wave now' : 'Next wave now');
    }
    more.hidden = !(mine && phase === 'plate');
    if (!more.hidden) write(more, out ? 'Stay on it. You are about to go up.' : take + sure ? `Stand on the lit plate to leave with all ${count(take + sure, 'coin')}. If you stay and your light goes out, you keep ${Math.floor(take / 2) + sure}.` : 'Stand on the lit plate if you want to leave.');
  }
  // RB on the pad: Y changes the arms, and that is what one does in a pause
  app.input.action('arena.skip', { label: 'The Pit: next wave now', group: 'Fighting', keys: ['KeyR'], pad: 'RB', priority: 15, when: () => on && !skip.hidden && !skip.disabled, touch: { label: 'Next', order: 5 } }, { down: () => send({ do: 'skip' }) });

  // ── what happens ────────────────────────────────────────────────────────
  const middle = [PIT.cx, PIT_FLOOR + 1, PIT.cz];
  function heat() {
    const { music } = app.audio;
    if (!inPit()) return;
    music.intensity(state.phase === 'wave' ? Math.min(1, 0.5 + state.wave * 0.05) : state.phase === 'won' ? 0.3 : 0.38);
  }
  function mark(lit) {
    if (lit && !unmark && inPit()) unmark = app.tryUse('shell')?.marker({ id: 'arena.plate', at: [PIT.cx, PIT_FLOOR + 2.6, PIT.cz], label: 'Way out', kind: 'place' }) ?? null;
    else if (!lit && unmark) { unmark(); unmark = null; }
  }
  function changed(next, quiet) {
    const old = state;
    state = next ?? NONE;
    if (result && !quiet && !inPit()) follow();
    mark(state.phase === 'plate');
    if (state.phase !== 'plate' && out) rise(0);
    if (quiet || (old.phase === state.phase && old.wave === state.wave)) { draw(); return; }
    const near = inPit() || watching();
    if (inPit() && old.phase === 'wave' && state.phase !== 'wave') arena.fight?.still?.();
    if (near && state.phase === 'wave') { app.audio.play('arena:pit-horn', { at: middle }); for (const s of app.props.all(SHUTTER)) app.audio.play('arena:pit-shutter', { at: [s.x, s.y + 1.5, s.z] }); }
    if (near && old.phase === 'wave' && state.phase !== 'open') {
      app.audio.play(state.phase === 'won' ? 'arena:pit-won' : 'arena:pit-clear');
      if (state.phase === 'plate') app.audio.play('arena:pit-plate', { at: middle, when: app.net.now() + 700 });
      if (state.phase === 'won') { for (let i = 0; i < 5; i++) app.fx.burst('confetti', [PIT.cx + Math.sin(i * 1.26) * 7, PIT_FLOOR + 6, PIT.cz + Math.cos(i * 1.26) * 7], { count: 50 }); if (inPit()) app.tryUse('shell')?.big('ALL TEN WAVES', 'The Pit has nothing left to send.', { tone: 'teal' }); }
    }
    heat(); draw(); pop(title);
  }
  app.bus.on('state', ({ key, value }) => { if (key === STATE.pit) changed(value ?? NONE, false); });

  /** The ring on the plate fills while somebody stands on it. */
  function rise(until) {
    out = until;
    arena.signs?.hide?.('arena-plate');
    if (until) { arena.signs?.show?.({ id: 'arena-plate', shape: 'circle', tone: 'gift', x: PIT.cx, y: PIT_FLOOR + 0.04, z: PIT.cz, r: 1.9, yaw: 0, from: arena.now(), until }); app.audio.play('arena:pit-rise'); }
    draw();
  }
  app.net.on(TELL.pit, d => {
    if (d.what === 'take') { take = d.n; sure = d.sure; }
    if (d.what === 'take' && !d.got) { kept = !wasIn; draw(); }
    else if (d.what === 'take') { app.audio.play('arena:pit-coin'); app.fx.label(`+${d.got}`, [app.player.x, app.player.y + (d.got < WAVES.pay ? 2.1 : 2.55), app.player.z], { color: '#ffd27a', size: 0.34 }); draw(); pop(purse); }
    else if (d.what === 'plate') rise(d.until);
    else if (d.what === 'result') { result = d; if (d.how !== 'out' && arena.inYard() && (d.wave || d.broke)) { clearTimeout(timer); timer = setTimeout(show, CARD_MS); } }
  });

  /** Going down and coming up. */
  function moved(is) {
    wasIn = is; reads = false;
    if (is) {
      if (!kept) take = sure = 0;
      kept = false; result = null;
      clearTimeout(timer);
      app.ui.closeAll();
      app.audio.play('arena:pit-lift');
      if (!arena.calm()) app.camera.shake(0.25, 500);
      heat(); mark(state.phase === 'plate');
      app.tryUse('shell')?.hint('arena.pit', 'When the floor lights up, step out of the shape.', { once: true, ms: 9000, still: () => !!arena.me().bout });
    } else { mark(false); if (out) rise(0); if (arena.inYard()) app.audio.music.intensity(0.5); }
    draw();
  }
  let tick = 0;
  app.engine.onUpdate(dt => {
    const is = inPit();
    if (is !== wasIn) moved(is);
    if ((tick += dt) < 0.2) return;
    tick = 0;
    askNext();
    // With a panel open one cannot step aside: the server hears of it, and lets the machines of somebody alone wait. What did not get through is said again.
    if (is && app.ui.anyOpen() !== reads) { reads = app.ui.anyOpen(); app.net.request(MSG.pit, { do: reads ? 'read' : 'look' }).catch(() => { reads = null; }); }
    if (state.phase !== 'open' || on) draw();
  }, 720);
  app.bus.on('world:enter', () => { changed(app.store.get('state')?.[STATE.pit], true); });
  app.bus.on('world:leave', () => { clearTimeout(timer); if (card.isOpen) card.close(); state = NONE; take = sure = out = 0; result = null; unmark = null; wasIn = kept = false; hud.show(on = false); });

  // ── what one goes home with ─────────────────────────────────────────────
  /** What the coins of this visit became, in a sentence. */
  function money(d) {
    if (d.paid === null) return d.take ? `You broke machines worth ${count(d.take, 'coin')}.` : '';
    if (d.capped) return `${count(d.paid, 'coin')} for you. The Pit pays again after midnight.`;
    const waves = d.sure ? `${d.sure} for the ${d.sure > WAVES.pay ? 'waves' : 'wave'} you cleared` : '', whole = d.how === 'walked' || d.how === 'won' || d.how === 'over';
    const part = !d.take ? '' : whole ? 'all of your take' : `half of ${d.plate == null ? `your take of ${d.take}` : `the ${d.plate} you had at the last plate`}`;
    return waves || part ? `${count(d.paid, 'coin')} for you${waves ? ':' : ','} ${[waves, part].filter(Boolean).join(', and ')}.` : '';
  }
  /** The one next thing. */
  function ahead(d) {
    if (d.others) return `${d.others === 1 ? 'Somebody is' : `${d.others} people are`} down there. The lift takes you to them.`;
    if (d.together) return 'All are up again. Go down together?';
    if (d.how === 'won') return 'Bring somebody next time. More people, more machines, and everybody has a take of their own.';
    if (d.late) return d.wave < 10 ? 'Wave 10 is the Press.' : 'The machines are already being put together again.';        // where one may begin stands on the button
    if (!d.wave && d.paid !== null && !d.capped) return `Every wave you clear pays ${WAVES.pay} coins, and those are yours whatever happens next.`;
    if (d.wave < 3) return 'After wave 3 the plate in the middle is lit. Then you may walk out with everything.';
    return 'Wave 5 is the Magnet.';
  }
  // Enter and a gamepad press the button that has the light, wherever it stands now: they mean what they say (detail 0). Friends press at the same moment.
  const again = from => async e => { if (e.detail > 0 && performance.now() < restUntil) return; app.ui.closeAll(); await send(from ? { do: 'down', from } : { do: 'down' }); };
  let body = null, restUntil = 0;
  const card = app.ui.panel({ id: 'arena.pit', title: 'The Pit', icon: 'coins', size: 'sm', bare: true, mount(el) { if (result) { body = el; restUntil = 0; fill(); } return () => { body = null; }; } });
  /** Friends may come up, or go down again, while somebody reads the card: it says what is true now. */
  function follow() {
    const n = state.phase === 'open' ? 0 : state.people, d = result;
    if (n === d.others) return;
    const three = () => !!d.late && !d.others, was = three();         // the button for a later wave comes and goes, and the others move
    d.together = !n; d.others = n;
    if (body) { if (three() !== was) restUntil = performance.now() + REST_MS; fill(); }
  }
  function fill() {
    const d = result, held = body.contains(document.activeElement);
    const pays = money(d), row = (label, value, tone) => h('div', { class: tone ?? '' }, h('span', null, label), h('b', null, value));
    body.replaceChildren(h('div.arena-pit-card', { data: { how: d.how } },
      h('div.arena-pit-head', null, h('span', null, 'CONTINUE?'), h('span', null, '0 COINS, ALWAYS')),
      h('div.arena-pit-body', null,
        h('h2', null, d.how === 'won' ? 'All ten waves' : d.wave ? `${count(d.wave, 'wave')} cleared` : 'No wave cleared yet'),
        d.paid !== null && (d.take || d.sure) ? h('div.arena-pit-pay', null, h('i', { 'aria-hidden': 'true' }), h('b', null, String(d.paid))) : null,
        pays ? h('p', null, pays) : null,
        h('div.arena-pit-facts', null, row('Machines broken by you', String(d.broke)), row(d.record ? 'New best' : 'Your best', d.best ? `wave ${d.best}` : 'none yet', d.record ? 'is-record' : '')),
        h('p.arena-pit-next', null, icon('arrow-right', 20), h('span', null, ahead(d))),
        h('div.arena-pit-buttons', null, h('button.ghost', { onclick: () => app.ui.closeAll() }, 'Stay up'), d.late && !d.others ? h('button', { onclick: again(WAVES.late) }, `From wave ${WAVES.late}`) : null, h('button.primary', { onclick: again(), data: { autofocus: '' } }, d.others ? 'Back down' : d.late ? 'From wave 1' : 'Go down again')))));
    if (held) body.querySelector('.primary').focus();
  }
  function show() {
    if (!result || arena.me().bout || !arena.inYard()) return;
    if (app.ui.root.classList.contains('has-banner') || app.ui.root.classList.contains('cinema') || app.ui.anyOpen()) { timer = setTimeout(show, 300); return; }
    card.open();
  }

  // ── somebody goes down, and you? ────────────────────────────────────────
  let asked = null, waits = null, ringAt = -Infinity;                             // waits: a card that has come while the Ring or the Lot asks something. Both listen to the same key, so the older question comes first
  const unask = () => { const off = asked; asked = waits = null; off?.(); };
  const fighting = () => { const me = arena.me(); return !!me.bout && me.kind !== 'court'; };
  app.net.on(TELL.ask, d => {
    unask();
    if (d.off || fighting() || app.ui.root.querySelector('.arena-pit-card, .arena-out')) return;          // the open card of the Pit says it already, and has the button for it
    if (arena.rings?.asks?.(true)) waits = { by: d.by, until: performance.now() + d.seconds * 1000 }; else offer(d);
  });
  function offer(d) {
    const title = `${d.by} goes down into the Pit`, social = app.tryUse('social');
    if (!social?.ask || d.seconds * 1000 < SOON_MS) { app.ui.toast(`${title}. The red lever takes you there too, at any time.`, { icon: 'swords', ms: 6000 }); return; }
    asked = social.ask({
      id: 'arena.pit.ask', icon: 'swords', tone: 'bulb', title, text: `Go down with ${d.by}?`, yes: 'Go down', no: 'Not now', seconds: d.seconds, urgent: true,
      onYes() { asked = null; return send({ do: 'along' }); }, onNo() { asked = null; return send({ do: 'no' }, true); }, onGone() { asked = null; app.ui.toast(`${d.by} is down in the Pit. The red lever takes you there too, at any time.`, { icon: 'swords' }); },
    });
  }
  /** A fight that has begun takes the question away; one that has waited comes when the other one is answered, or is only told when its time is nearly up. */
  function askNext() {
    if (!asked && !waits) return;
    if (fighting()) { unask(); return; }
    const left = waits ? waits.until - performance.now() : 0;
    if (!waits) return;
    if (arena.rings?.asks?.(true)) ringAt = performance.now();
    if (left >= SOON_MS && performance.now() - ringAt < SETTLE) return;
    const d = { by: waits.by, seconds: left / 1000 };
    waits = null;
    offer(d);
  }
  app.bus.on('world:leave', unask);

  // ── the lift ────────────────────────────────────────────────────────────
  /** For somebody who has beaten the Magnet once, the lever asks first. */
  async function pull(prop) {
    try {
      const answer = await app.props.use(prop.id);
      if (!answer?.choose) return;
      const said = await app.ui.dialog({ title: 'Where do you want to begin?', body: 'You have beaten the Magnet, so you may skip the first five waves. Their coins are skipped as well.', actions: [{ id: '1', label: 'At wave 1' }, { id: String(WAVES.late), label: `At wave ${WAVES.late}`, primary: true }] });
      if (said) await app.props.use(prop.id, { from: Number(said.action) });
    } catch (err) { app.ui.toast(err.message, { kind: 'warn', ms: 4000 }); }
  }

  app.props.model(PROP.lever, {
    use: pull,
    build(kit) {
      const steel = kit.mat({ color: '#3b3e4c', rough: 0.4, metal: 0.6 }), paint = kit.mat({ color: '#c0892f', rough: 0.5, metal: 0.25 }), red = kit.mat({ color: '#d9483b', rough: 0.35 }), dark = kit.mat({ color: '#20222c', rough: 0.6 }), warm = kit.mat({ color: '#ffc873', glow: true, glowPower: 2 });
      const still = kit.group(kit.box(0.9, 0.14, 0.7, dark, [0, 0.07, 0]), kit.box(0.7, 0.8, 0.5, paint, [0, 0.52, 0], { bevel: 0.05 }), kit.box(0.76, 0.08, 0.56, steel, [0, 0.95, 0]), kit.box(0.12, 0.03, 0.44, dark, [0, 1, 0]));
      for (const x of [-0.72, 0.72]) still.add(kit.box(0.1, 2.5, 0.1, steel, [x, 1.25, -0.1]), kit.ball(0.07, warm, [x, 2.58, -0.1]));
      still.add(kit.box(1.62, 0.5, 0.1, dark, [0, 2.2, -0.1]));
      const sign = kit.sign('DOWN', { color: '#ffd27a', size: 0.4, glow: 1.6 }); sign.position.set(0, 2.2, -0.04);
      const arm = kit.join(kit.group(kit.cyl(0.045, 0.055, 0.8, steel, [0, 0.4, 0]), kit.ball(0.14, red, [0, 0.84, 0])));
      arm.position.set(0, 0.96, 0); arm.rotation.x = -0.5;
      const view = kit.group(kit.join(still), sign, arm);
      view.userData = { arm, people: 0, pulled: 9 };
      return view;
    },
    update(view, prop, dt) {
      const u = view.userData;
      if (state.people > u.people) u.pulled = 0;                // somebody has gone down
      u.people = state.people; u.pulled += dt;
      const k = u.pulled < 0.25 ? u.pulled / 0.25 : clamp01(1 - (u.pulled - 0.9) / 1.2);
      u.arm.rotation.x = -0.5 + 1.15 * k;
    },
  });

  // ── the plate: dark steel, until it is the way out ──────────────────────
  const COLUMN = {
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 v; uniform float uK, uTime; void main() { float up = pow(1.0 - v.y, 2.2), line = 0.7 + 0.3 * smoothstep(0.35, 0.5, abs(fract(v.y * 5.0 - uTime * 0.5) - 0.5)); gl_FragColor = vec4(vec3(0.22, 0.84, 0.77) * (0.55 + up), up * line * uK * 0.55); }',
  };
  app.props.model(PROP.plate, {
    build(kit) {
      const { THREE } = kit, steel = kit.mat({ color: '#4a4d58', rough: 0.35, metal: 0.6 }), rim = kit.mat({ color: '#c0892f', rough: 0.5, metal: 0.3 }), lamp = kit.mat({ color: '#38d6c4', glow: true, glowPower: 0.05, own: true }), still = kit.group(kit.box(3.9, 0.05, 3.9, steel, [0, 0.01, 0], { bevel: 0.01 }));
      for (const s of [-1, 1]) still.add(kit.box(4, 0.06, 0.12, rim, [0, 0.015, s * 1.94], { bevel: 0.01 }), kit.box(0.12, 0.06, 4, rim, [s * 1.94, 0.015, 0], { bevel: 0.01 }));
      const lights = new THREE.Group();
      for (const s of [-1, 1]) lights.add(kit.box(3.3, 0.05, 0.09, lamp, [0, 0.03, s * 1.72], { bevel: 0 }), kit.box(0.09, 0.05, 3.3, lamp, [s * 1.72, 0.03, 0], { bevel: 0 }));
      for (const a of [0, 1, 2, 3]) for (const s of [-1, 1]) { const b = kit.box(0.62, 0.05, 0.12, lamp); b.position.set(Math.cos(a * Math.PI / 2) * 0.95 + Math.sin(a * Math.PI / 2) * s * 0.2, 0.03, -Math.sin(a * Math.PI / 2) * 0.95 + Math.cos(a * Math.PI / 2) * s * 0.2); b.rotation.y = a * Math.PI / 2 + s * 0.75; lights.add(b); }      // four arrows that point to the middle
      const column = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.75, 7, 40, 1, true), new THREE.ShaderMaterial({ ...COLUMN, uniforms: { uK: { value: 0 }, uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      column.position.y = 3.5; column.visible = false;
      const view = kit.group(kit.join(still), kit.join(lights), column);
      view.userData = { lamp, column, k: 0, lit: false };
      return view;
    },
    update(view, prop, dt, t) {
      const u = view.userData, lit = state.phase === 'plate' || state.phase === 'won';
      if (lit !== u.lit) { u.lit = lit; app.voxels.emitter('arena.plate', lit ? [prop.x, prop.y + 1, prop.z] : null, [3, 14, 12], { wave: true }); }
      if (u.k === (lit ? 1 : 0)) { if (!lit) return; } else u.k = clamp01(u.k + (lit ? dt : -dt) * 1.6);
      u.lamp.glowPower = 0.05 + u.k * (arena.calm() ? 1.5 : 1.4 + 0.3 * Math.sin(t * 3));
      u.column.visible = u.k > 0.01;
      const { x, z } = app.engine.camera.position, far = Math.hypot(x - prop.x, z - prop.z);                        // whoever stands in the light wants to see out of it
      u.column.material.uniforms.uK.value = u.k * (0.16 + 0.84 * clamp01((far - 4) / 7)); u.column.material.uniforms.uTime.value = arena.calm() ? 0 : t;
    },
    dispose() { app.voxels.emitter('arena.plate', null); },
  });

  // ── the shutters ────────────────────────────────────────────────────────
  app.props.model(SHUTTER, {
    build(kit) {
      const slat = kit.mat({ color: '#6d6c78', rough: 0.45, metal: 0.5 }), gap = kit.mat({ color: '#2a2a34', rough: 0.7 }), steel = kit.mat({ color: '#3b3e4c', rough: 0.4, metal: 0.6 }), lamp = kit.mat({ color: '#ff9d2e', glow: true, glowPower: 0.06, own: true });
      const curtain = kit.group();
      for (let i = 0; i < 10; i++) curtain.add(kit.box(5.96, 0.27, 0.09, slat, [0, 0.15 + i * 0.3, 0], { bevel: 0.03 }));
      curtain.add(kit.box(5.96, 3, 0.04, gap, [0, 1.5, -0.03], { bevel: 0 }), kit.box(5.96, 0.12, 0.16, steel, [0, 0.06, 0.02]));
      const moving = kit.join(curtain), frame = kit.group(kit.box(6.3, 0.34, 0.3, steel, [0, 3.2, 0.14]), kit.box(6.5, 0.14, 0.7, steel, [0, -0.06, 0.3]));
      for (const x of [-3.1, 3.1]) frame.add(kit.box(0.2, 3.1, 0.22, steel, [x, 1.5, 0.1]));
      const lamps = kit.join(kit.group([-2.2, 2.2].map(x => kit.cyl(0.16, 0.16, 0.16, lamp, [x, 3.48, 0.16]))));
      moving.position.z = -0.4;
      const view = kit.group(kit.join(frame), moving, lamps);
      view.userData = { moving, lamp, k: 0, open: false };
      return view;
    },
    update(view, prop, dt, t) {
      const u = view.userData, open = state.phase === 'wave', soon = (state.phase === 'rest' || state.phase === 'plate') && state.until - arena.now() < WARN_MS;
      if (open !== u.open) { u.open = open; const s = Math.sin(prop.yaw), c = Math.cos(prop.yaw); app.voxels.emitter(`arena.shutter.${prop.id}`, open ? [prop.x - s * 2.4, prop.y + 1.5, prop.z - c * 2.4] : null, [15, 5, 3], { wave: true }); }
      const goal = open ? 1 : 0;
      if (u.k !== goal) { u.k = clamp01(u.k + (open ? dt / 0.85 : -dt / 0.6)); u.moving.position.y = u.k * 2.9; }
      const glow = open || soon ? (arena.flashes() && !arena.calm() ? 1.3 + 0.7 * Math.sin(t * 9) : 1.4) : 0.06;
      if (glow !== u.lamp.glowPower) u.lamp.glowPower = glow;
    },
    dispose(view, prop) { app.voxels.emitter(`arena.shutter.${prop.id}`, null); },
  });

  return {
    start() {
      /** After the light went out the card of fight/out.js stands there; these are the words of the Pit on it. */
      arena.fight?.next?.('pit', () => {
        const d = result;
        if (!d) return { text: 'The lift stands ready, and so do the machines.', label: 'Go down again', run: () => app.net.request(MSG.pit, { do: 'down' }) };
        const told = [d.wave ? `${count(d.wave, 'wave')} cleared${d.record ? ', your best so far' : ''}.` : '', money(d), ahead(d)].filter(Boolean).join(' ');
        const late = d.late && !d.others ? { label: `From wave ${WAVES.late}`, run: () => app.net.request(MSG.pit, { do: 'down', from: WAVES.late }) } : null;
        return { text: told, label: d.others ? 'Back down' : late ? 'From wave 1' : 'Go down again', run: () => app.net.request(MSG.pit, { do: 'down' }), other: late };
      });
    },
  };
}
