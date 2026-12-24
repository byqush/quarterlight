// Things for two: finding somebody to do them with, the question, the answer, and both figures in one move.
import { ORDER } from '../../../../shared/constants.js';
import { ASK } from '../../shared/emotes.js';

const SIDE = 3.1;                    // metres between the two and the eye that watches them
const FACES = 48;

/** started(user, rec) is told for both people when a duo begins, see index.js. */
export function createDuo(app, parts, { defs, started }) {
  const { h, icon } = app.ui;
  const meId = () => app.store.get('me')?.id;
  const bodyOf = p => {                              // the size of a figure, as avatars.create works it out
    const r = p?.recipe, name = r?.kind || r?.mannequin ? null : r?.from ?? p?.name;
    return app.avatars.normalize(name ? app.avatars.random(name) : r).height;
  };

  // ── who ─────────────────────────────────────────────────────────────────
  /** The person meant when nobody is named: close, and rather in front than behind. */
  function partner() {
    const { player } = app, me = meId();
    let best = null, least = Infinity;
    for (const p of app.players.all()) {
      if (p.id === me || p.distance > ASK.reach) continue;
      const dx = p.x - player.x, dz = p.z - player.z, far = Math.hypot(dx, dz) || 1, ahead = (-Math.sin(player.yaw) * dx - Math.cos(player.yaw) * dz) / far, cost = p.distance * (1.7 - ahead);
      if (cost < least) { least = cost; best = p; }
    }
    return best;
  }

  // ── the card at the bottom: a question for me, or the one I am waiting for ──
  let card = null, waiting = null, asked = null, tick = 0;
  const hud = app.ui.hud({ id: 'avatars.ask', slot: 'bottom', order: 0, modes: ['play', 'build'], mount(el) { card = h('div.avatars-emotes-ask', { role: 'status' }); el.append(card); } });
  hud.show(false);

  function picture(p, name) {
    const el = h('div.avatars-emotes-face', { 'aria-hidden': 'true' }, name.slice(0, 1).toUpperCase());
    if (p?.color) el.style.setProperty('--tone', p.color);
    parts.portraits?.portrait(p?.recipe ?? null, FACES * 2, { name }).then(url => { if (url) el.replaceChildren(h('img', { src: url, alt: '', width: FACES, height: FACES })); }, () => {});
    return el;
  }
  function fill(q, name, person, text, ...buttons) {
    const bar = h('i.avatars-emotes-time');
    bar.style.animationDuration = `${Math.max(300, q.until - app.net.now())}ms`;
    card.replaceChildren(picture(person, name), h('div.avatars-emotes-words', null, h('strong', null, name), h('span', null, text)), h('div.avatars-emotes-buttons', null, buttons), bar);
    hud.show(true);
  }
  const key = id => { const g = app.input.device === 'touch' ? '' : app.input.glyph(id); return g ? h('kbd', null, g) : null; };
  function clear() { waiting = asked = null; app.store.set('avatars.asked', false); hud.show(false); card.replaceChildren(); }
  const open = q => q && app.net.now() < q.until + 1500;

  app.input.action('avatars.yes', { label: 'Say yes to a question', group: 'People', keys: ['KeyY'], pad: 'Right', when: () => !!asked }, { down: () => answer(true) });
  app.input.action('avatars.no', { label: 'Say no to a question', group: 'People', keys: ['KeyN'], pad: 'Left', when: () => !!asked }, { down: () => answer(false) });

  async function answer(yes) {
    const q = asked;
    if (!q) return;
    clear();
    if (yes) app.audio.play('avatars:pick');
    try { await app.net.request('avatars.answer', { ask: q.ask, yes }); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
  }
  /** Asks somebody. Without a name it is whoever stands closest. */
  async function ask(id, p = partner()) {
    const def = defs.get(id);
    if (!p) { app.ui.toast('That one takes two. Stand next to somebody first.', { kind: 'info' }); return; }
    if (asked?.from === p.id && asked.id === id) { answer(true); return; }
    try {
      const q = await app.net.request('avatars.ask', { to: p.id, id });
      if (q.yes) return;                                                    // they had asked for the same: it has begun
      waiting = q;
      fill(q, q.name, p, `${def.title}? Waiting for an answer.`, h('button.small.ghost', { onclick: () => { clear(); app.net.request('avatars.unask').catch(() => {}); } }, 'Never mind'));
    } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
  }

  app.net.on('avatars.asked', q => {
    const def = defs.get(q.id);
    if (!def) return;
    asked = q; waiting = null;
    app.store.set('avatars.asked', true);                                  // other questions wait for their keys
    fill(q, q.name, app.players.get(q.from), def.ask, h('button.small.primary', { onclick: () => answer(true) }, 'Yes', key('avatars.yes')), h('button.small', { onclick: () => answer(false) }, 'No', key('avatars.no')));
    app.audio.play('avatars:ask');
  });
  app.net.on('avatars.told', t => {
    if (t.ask !== asked?.ask && t.ask !== waiting?.ask) return;
    clear();
    if (!t.yes && t.text) app.ui.toast(t.text, { kind: 'info' });
  });
  for (const evt of ['world:leave', 'net:lost']) app.bus.on(evt, clear);
  app.engine.onUpdate(dt => {                                               // a lost message must not leave a question standing forever
    if ((tick += dt) < 0.5) return;
    tick = 0;
    if ((asked && !open(asked)) || (waiting && !open(waiting))) clear();
  }, ORDER.UI);

  for (const [i, def] of [...defs.values()].filter(d => d.two).entries()) {
    app.ui.playerMenu({ id: `avatars.${def.id.slice(8)}`, label: def.title, icon: def.icon, group: 'greet', order: 20 + i, when: p => p.id !== meId() && p.distance <= ASK.reach && app.store.get('mode') === 'play', run: p => ask(def.id, p) });
  }

  // ── both together ───────────────────────────────────────────────────────
  /** Lets one person take a part in it. other may be null when he is out of sight. */
  function join(user, other, { id, at, role, face }) {
    const p = app.players.get(user);
    if (!p) return;
    p.avatar.play(id, { startedAt: at, role, face, mate: bodyOf(app.players.get(other) ?? p) });
    started(user, { id, at, face, other });
  }
  app.net.on('avatars.duo', d => {
    join(d.a, d.b, { id: d.id, at: d.at, role: 0, face: d.face?.[0] });
    join(d.b, d.a, { id: d.id, at: d.at, role: 1, face: d.face?.[1] });
    if (d.a === meId() || d.b === meId()) { clear(); watch(d); }
  });

  // From behind one's own back a handshake is hard to see: over the shoulder the eye steps aside until it is over. Turning the view walks it around them.
  let leave = null;
  function watch(d) {
    unwatch();
    if (app.camera.mode !== 'third') return;
    const a = app.players.get(d.a), b = app.players.get(d.b), { THREE } = app.engine;
    if (!a || !b) return;
    const centre = new THREE.Vector3(), eye = app.engine.camera.position, { player } = app, from = [0, 0, 0], way = [0, 0, 0];
    const axis = d.face[0], mx = player.x - Math.sin(player.yaw) * 0.5, mz = player.z - Math.cos(player.yaw) * 0.5, yaw0 = player.yaw;
    const sides = [axis + Math.PI / 2, axis - Math.PI / 2], off = s => Math.hypot(mx + Math.sin(s) * SIDE - eye.x, mz + Math.cos(s) * SIDE - eye.z);
    const base = off(sides[0]) < off(sides[1]) ? sides[0] : sides[1];
    let far = SIDE;
    leave = app.camera.push('avatars.duo', { update(cam, dt) {
      const angle = base + (player.yaw - yaw0);
      centre.set(mx, player.y + 1.05, mz);
      from[0] = mx; from[1] = player.y + 1.35; from[2] = mz;
      way[0] = Math.sin(angle) * 0.985; way[1] = 0.17; way[2] = Math.cos(angle) * 0.985;
      const free = Math.max(1.3, Math.min(SIDE, (app.physics.ray(from, way, SIDE + 0.4)?.t ?? SIDE + 0.4) - 0.3));
      far = free < far ? free : far + (free - far) * (1 - Math.exp(-4 * dt));
      cam.position.set(from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far);
      cam.lookAt(centre);
      cam.fov = 52;
    } }, { blend: 550, priority: 20 });
  }
  function unwatch() { leave?.(); leave = null; }

  return { ask, partner, join, unwatch };
}
