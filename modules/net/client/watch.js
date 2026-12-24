// Looking over somebody's shoulder. Owner: W08.4.
//
// createWatch(c) -> {
//   start({ id, ids, label, onEnd }) -> Promise     id: whom first. ids: the people the arrow keys go through, everybody here without it.
//                                                   label: a word above the name. onEnd(reason): called once when it is over. Rejects with a sentence
//   stop()
//   now() -> { id, ids, label } or null
// }
// The own body stands still meanwhile and the store value 'mode' is 'watch'. The server says whom one may watch, and where it goes on after a door.
import { FLAGS, ORDER } from '../../../shared/constants.js';
import { EXTRA } from '../shared/messages.js';
import { listOf } from './copies.js';

const NEAR = 25;                         // metres up to which the camera flies over; farther away it cuts
const BLEND = 450;
const JUMP = 7;                          // metres in one frame: a teleport, nothing to glide after
const BACK = { walk: 3.1, fly: 4.6, glide: 5.2, seat: 5.4, hook: 4.6, grind: 4 };
const SIDE = 0.62, UP = 0.22, LENS = 0.24;
const REST = 2.4;                        // seconds after the last movement of the mouse before the view swings back behind the person
const TRIES = 6;                         // people the arrow keys ask for before they give up
const LANDING = 200;                     // ms after an arrival in which the server says that it goes on
const PATIENCE = 2.5;                    // seconds somebody may still be falling before the body is held
const NAMES_FOR = 6000;                  // ms the names stay before only the number is left

const ease = (k, dt) => 1 - Math.exp(-k * dt);
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The one who comes after somebody in a list, dir steps further, round and round. Somebody who is not in it counts as standing before the first. */
export function after(list, id, dir) {
  if (!list.length) return null;
  const i = list.indexOf(id);
  return i < 0 ? list[dir > 0 ? 0 : list.length - 1] : list[(((i + dir) % list.length) + list.length) % list.length];
}

export function createWatch(c) {
  const { app } = c, { h, icon } = app.ui, { THREE } = app.engine;
  let now = null;                        // { id, ids, label, onEnd, away: between two worlds, offline }
  let rig = null, calls = 0, stepping = 0, wanted = 0;

  // ── the camera ──────────────────────────────────────────────────────────
  const turn = new THREE.Euler(0, 0, 0, 'YXZ'), sides = [[0, 0], [LENS, 0], [-LENS, 0], [0, LENS], [0, -LENS]], solid = { props: true }, from = [0, 0, 0], way = [0, 0, 0];

  function createRig() {
    const own = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, back: 0, dx: 0, dy: 0, still: REST, cut: true, seen: null, lx: 0, ly: 0, lz: 0, off: null, blend: 0, held: false, waited: 0, aside: null };
    const { player, input } = app;

    function follow(cam, dt) {
      const p = app.players.get(now?.id);
      if (!p) return;                                        // on the way through a door: the picture stays where it is
      const y = p.y + (p.flags & FLAGS.CROUCH ? 1.05 : (p.avatar?.height ?? 1.75) * 0.88), moving = Math.hypot(p.vx, p.vz) > 0.5;
      if (own.seen !== p.id || Math.hypot(p.x - own.lx, p.y - own.ly, p.z - own.lz) > JUMP) {
        // Somebody new close by: over to them in one sweep. Far away, or thrown through the world: a cut.
        if (own.seen === null || Math.hypot(p.x - own.x, y - own.y, p.z - own.z) > NEAR || own.seen === p.id) own.cut = true;
        own.seen = p.id;
      }
      own.lx = p.x; own.ly = p.y; own.lz = p.z;
      const far = Math.hypot(p.x - own.x, y - own.y, p.z - own.z), k = own.cut ? 1 : ease(far > 3 ? 7 : 18, dt);
      own.x += (p.x - own.x) * k; own.z += (p.z - own.z) * k;
      own.y += (y - own.y) * (own.cut ? 1 : ease(far > 3 ? 7 : 12, dt));
      own.yaw = wrap(own.yaw + wrap(p.yaw - own.yaw) * (own.cut ? 1 : ease(6.5, dt)));
      own.pitch += (p.pitch * 0.6 - 0.1 - own.pitch) * (own.cut ? 1 : ease(5, dt));
      own.still += dt;
      if (own.still > REST && moving) { const r = ease(1.6, dt); own.dx -= own.dx * r; own.dy -= own.dy * r; }

      const yaw = own.yaw + own.dx, pitch = clamp(own.pitch + own.dy, -1.25, 1.1), sin = Math.sin(yaw), cos = Math.cos(yaw), level = Math.cos(pitch);
      const back = BACK[p.mode] ?? BACK.walk;
      const x = sin * level * back + cos * SIDE, up = UP - Math.sin(pitch) * back, z = cos * level * back - sin * SIDE, long = Math.hypot(x, up, z);
      way[0] = x / long; way[1] = up / long; way[2] = z / long;
      let free = long;
      for (let i = 0; i < sides.length; i++) {
        const [s, u] = sides[i];
        from[0] = own.x + cos * s * 0.6; from[1] = own.y + u * 0.6; from[2] = own.z - sin * s * 0.6;
        const hit = app.physics.ray(from, way, long + LENS, solid);
        if (hit) free = Math.min(free, Math.max(0.35, hit.t - LENS));
      }
      own.back = own.cut || free < own.back ? free : own.back + (free - own.back) * ease(4, dt);
      own.cut = false;
      cam.position.set(own.x + way[0] * own.back, own.y + way[1] * own.back, own.z + way[2] * own.back);
      cam.quaternion.setFromEuler(turn.set(pitch, yaw, 0));
      cam.fov = app.settings.get('camera.fov');
      stepAside(cam.position);
    }

    /** The own body often stands right behind the person one began to watch: it leaves the picture while it is between the lens and them. */
    function stepAside(eye) {
      const figure = player.avatar?.object ?? null, x = own.x - eye.x, y = own.y - eye.y, z = own.z - eye.z;
      const bx = player.x - eye.x, by = player.y + 1.1 - eye.y, bz = player.z - eye.z, t = clamp((bx * x + by * y + bz * z) / (x * x + y * y + z * z || 1), 0, 1);
      const away = Math.hypot(bx - x * t, (by - y * t) * 0.5, bz - z * t) < (own.aside ? 1.1 : 0.9) && t < 0.95;
      const gone = away ? figure : null;
      if (own.aside && own.aside !== gone) own.aside.visible = true;
      own.aside = gone;
      if (gone) gone.visible = false;                         // every frame: the camera shows the figure when it leaves the head
    }

    /** Mouse, stick and finger turn the camera around that person and not the own head; the own body stands, once it has ground under its feet. */
    function hands(dt) {
      const { look, move } = input;
      if (look.x || look.y) { own.dx = wrap(own.dx - look.x); own.dy = clamp(own.dy - look.y, -1.2, 1.2); own.still = 0; }
      look.x = look.y = move.x = move.z = 0;
      own.waited += dt;
      if (!own.held && (player.grounded || !['walk', 'air', 'glide', 'slide'].includes(player.mode) || own.waited > PATIENCE)) { own.held = true; player.hold('net.watch', true); }
    }

    const target = app.players.get(now.id), at = app.engine.camera.position;
    own.blend = target && Math.hypot(target.x - at.x, target.y - at.y, target.z - at.z) < NEAR ? BLEND : 0;
    own.off = app.camera.push('net.watch', {
      update(cam, dt) {
        try { follow(cam, dt); } catch (err) { app.log.error('The view over the shoulder failed', err); setTimeout(() => finish('Watching stopped by itself. You can start again.')); }
      },
    }, { blend: own.blend, priority: 30 });
    const quiet = app.engine.onUpdate(hands, ORDER.INPUT + 0.5);

    return {
      /** Back into the own body, whatever happened. */
      end() {
        const far = Math.hypot(own.x - player.x, own.y - player.y, own.z - player.z) > NEAR;
        quiet();
        if (own.aside) own.aside.visible = true;
        player.hold('net.watch', false);
        if (!own.blend || !far || app.travel.busy) { own.off(); return; }
        // The flight home would go through half the city: the lamp goes out for a moment instead.
        app.ui.fade(1, 80).then(() => { own.off(); setTimeout(() => { if (!app.travel.busy) app.ui.fade(0, 200); }, BLEND); });
      },
    };
  }

  // ── the bar ─────────────────────────────────────────────────────────────
  let bar = null, drawn = '';
  const part = app.ui.hud({ id: 'net.watching', slot: 'bottom', order: 5, modes: ['watch'], mount(el) { bar = h('div.net-watch-bar', { role: 'status' }); el.append(bar); return () => { bar = null; }; } });
  part.show(false);

  const others = () => {
    const me = c.kit.me(), here = app.players.all().filter(p => p.id !== me && !p.extra?.unwatched);
    if (now?.ids) { const set = new Set(here.map(p => p.id)); return now.ids.filter(id => set.has(id)); }
    return here.sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)).map(p => p.id);
  };

  function draw() {
    if (!now || !bar) return;
    const p = app.players.get(now.id), touch = app.input.device === 'touch', more = others().some(id => id !== now.id);
    const until = p?.extra?.[EXTRA.lost], left = until ? Math.max(0, Math.ceil((until - app.net.now()) / 1000)) : 0;
    const name = p?.name ?? now.name ?? '', state = !p ? 'On the way through a door' : left ? `Connection lost. The place is kept for ${left} s` : '';
    const keys = ['net.watch.back', 'net.watch.next'].map(id => app.input.glyph(id)), text = [now.id, name, p?.color, state, more, touch, keys, app.input.device].join('|');
    if (text === drawn) return;
    drawn = text;
    now.name = name;
    const arrow = (dir, label, name, key) => h('button.net-watch-step', { tabindex: '-1', 'aria-label': label, onclick: () => step(dir) }, touch ? icon(name, 22) : h('kbd', null, key));
    bar.replaceChildren(...[
      more ? arrow(-1, 'The person before', 'chevron-left', keys[0]) : null,
      h('div.net-watch-who', null, h('span.net-watch-word', null, icon('eye', 15), now.label || 'Watching'),
        h('strong', null, h('i.dot', { style: { '--tone': /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : 'var(--ash)' } }), name), state ? h('span.net-watch-state', null, state) : null),
      more ? arrow(1, 'The next person', 'chevron-right', keys[1]) : null,
      h('button.net-watch-end', { tabindex: '-1', onclick: () => stop() }, touch ? null : h('kbd', null, app.input.device === 'pad' ? app.input.glyph('net.watch.end') : 'Esc'), 'Stop'),
    ].filter(Boolean));
  }

  // ── beginning and ending ────────────────────────────────────────────────
  let clockwork = 0;
  function engage() {
    now.away = false;
    app.tryUse('build')?.stop?.();
    app.store.set('mode', 'watch');
    rig?.end();
    rig = createRig();
    drawn = '';
    part.show(true);
    draw();
    clearInterval(clockwork);
    clockwork = setInterval(draw, 250);
  }
  function disengage() {
    clearInterval(clockwork);
    part.show(false);
    rig?.end();
    rig = null;
    if (app.store.get('mode') === 'watch') app.store.set('mode', 'play');
  }
  function finish(reason = null, { tell = true } = {}) {
    if (!now) return;
    const { onEnd } = now;
    now = null;
    wanted = 0;
    disengage();
    if (tell) app.net.send('net.unwatch');
    app.audio.play('ui:close', { volume: 0.5 });
    if (reason) app.ui.toast(reason, { icon: 'eye-off' });
    try { onEnd?.(reason); } catch (err) { app.log.error('The end of watching was not taken well', err); }
  }
  const stop = () => finish();

  function begin(id, { ids = null, label = '', onEnd = null } = {}) {
    if (now) finish(null, { tell: false });
    now = { id, ids: ids ? [...ids] : null, label, onEnd, away: false, offline: false, name: '' };
    engage();
    app.audio.play('ui:open', { volume: 0.5 });
  }

  async function start({ id, ids = null, label = '', onEnd = null } = {}) {
    const call = ++calls, first = id ?? ids?.[0], { player } = app;
    if (!first) throw new Error('There is nobody to watch.');
    if (app.travel.busy) throw new Error('You are on your way. Try again when you have arrived.');
    if (player.mode === 'seat' && !player.seat) throw new Error('You are driving. Get out first, then you can watch.');       // a vehicle nobody steers would go on
    const got = await app.net.request('net.watch', { id: first });
    if (call !== calls) return;                              // somebody else was chosen meanwhile, that answer counts
    const p = app.players.get(got.id);
    if (!p || app.travel.busy) { app.net.send('net.unwatch'); throw new Error('That person is not here any more.'); }
    if (got.id !== first) app.ui.toast(`${app.players.get(first)?.name ?? 'That person'} is watching ${p.name}, so you are too.`, { icon: 'eye' });
    begin(got.id, { ids, label, onEnd });
  }

  function aim(id) {
    now.id = id;
    if (now.away) engage(); else { drawn = ''; draw(); }
  }

  /** The arrow keys. Presses that come while the server is being asked add up. lost: the one before is gone, so without anybody else it is over. */
  async function step(dir, lost = null) {
    if (!now) return;
    wanted += dir;
    if (stepping) return;
    stepping = 1;
    const mine = now;
    try {
      let at = mine.id, tries = 0;
      while (now === mine && wanted) {
        const list = others(), next = after(list, at, wanted);
        const on = Math.sign(wanted);
        wanted = 0;
        if (!next || (next === mine.id && !lost)) break;
        try {
          const got = await app.net.request('net.watch', { id: next });
          if (now !== mine) { app.net.send('net.unwatch'); return; }
          if (app.players.get(got.id)) { lost = null; aim(got.id); at = got.id; app.audio.play('ui:tab', { volume: 0.4 }); }
        } catch (err) {
          if (err.offline || now !== mine) return;
          at = next;
          if (++tries >= TRIES) { if (!lost) app.ui.toast(err.message, { kind: 'warn' }); break; }
          wanted += on;                                      // this one does not want it: on to the one behind
        }
      }
      if (lost && now === mine) finish(lost, { tell: false });
    } finally { stepping = 0; wanted = 0; }
  }

  app.net.on('net.watching', ({ id, reason }) => {
    if (id === null) {
      if (!now) return;
      if (reason && now.ids && !now.away && others().some(x => x !== now.id)) { app.ui.toast(reason, { icon: 'eye' }); step(1, reason); return; }
      finish(reason, { tell: false });
      return;
    }
    if (!app.players.get(id)) { app.net.send('net.unwatch'); if (now) finish(null, { tell: false }); return; }
    if (now) aim(id); else begin(id);
    if (reason) app.ui.toast(reason, { icon: 'eye' });
  });

  // ── doors, lines, and everything that ends it ───────────────────────────
  app.bus.on('world:leave', () => { if (!now) return; now.away = true; disengage(); });
  app.bus.on('world:enter', () => {
    const mine = now;
    if (mine?.away && !mine.offline) setTimeout(() => { if (now === mine && mine.away && !mine.offline) finish(); }, LANDING);       // we went alone
  });
  app.bus.on('net:lost', () => { if (now) now.offline = true; });
  app.bus.on('net:back', async () => {
    const mine = now;
    if (!mine?.offline) return;
    mine.offline = false;
    try {
      const { id } = await app.net.request('net.watch', { id: mine.id });
      if (now !== mine) { app.net.send('net.unwatch'); return; }
      if (app.players.get(id)) aim(id); else finish();
    } catch (err) { if (now !== mine) return; if (err.offline) mine.offline = true; else finish(err.message, { tell: false }); }
  });
  app.bus.on('player:hurt', () => { if (now && !now.away) finish('You were hurt, so you stopped watching.'); });

  // ── keys ────────────────────────────────────────────────────────────────
  const watching = () => now !== null && !now.away, group = 'People';
  app.input.action('net.watch.next', { label: 'Watch the next person', group, keys: ['ArrowRight'], pad: 'RB', when: watching }, { down: () => step(1) });
  app.input.action('net.watch.back', { label: 'Watch the person before', group, keys: ['ArrowLeft'], pad: 'LB', when: watching }, { down: () => step(-1) });
  app.input.action('net.watch.end', { label: 'Stop watching', group, keys: ['Backspace'], pad: 'B', when: watching }, { down: stop });
  // These would use, build or do something at the place where the own body stands, unseen.
  app.input.action('net.watch.still', { label: 'Nothing, while watching', group, keys: ['KeyE', 'KeyF', 'KeyB', 'KeyG', 'KeyQ', 'KeyN'], hidden: true, when: watching }, {});
  const writing = () => document.activeElement?.matches?.('input, textarea, select, [contenteditable]');
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.isComposing || e.repeat || !watching() || app.ui.anyOpen() || writing()) return;
    e.preventDefault();
    e.stopImmediatePropagation();                            // or the menu would open as well
    stop();
  }, { capture: true });

  app.ui.playerMenu({ id: 'net.watch', label: 'Watch', icon: 'eye', order: 25, when: p => !p.me && !p.extra?.unwatched, run: p => start({ id: p.id }) });

  // ── being watched ───────────────────────────────────────────────────────
  let eyes = { count: 0, names: [] }, sign = null, folded = 0;
  const lamp = app.ui.hud({ id: 'net.watched', slot: 'top-right', order: 5, mount(el) { sign = h('div.net-watch-eyes', { role: 'status' }); el.append(sign); return () => { sign = null; }; } });
  lamp.show(false);
  function seen(d) {
    const more = d.count > eyes.count;
    eyes = d;
    clearTimeout(folded);
    lamp.show(d.count > 0);
    if (!d.count) return;
    sign.replaceChildren(icon('eye', 18), h('span.net-watch-names', null, `${listOf(d.names)} ${d.count === 1 ? 'is' : 'are'} watching`), h('b.num', null, String(d.count)));
    if (more) { sign.classList.remove('is-folded'); app.audio.play('relay:click', { volume: 0.3 }); }
    folded = setTimeout(() => sign?.classList.add('is-folded'), NAMES_FOR);
  }
  app.net.on('net.watched', seen);

  // The server keeps the switch, so that it is the same on every device. The setting here follows it, unless it was moved before the server could hear it.
  const KEY = 'net.watchable';
  app.settings.define(KEY, { label: 'Others may watch me', group: 'Privacy', type: 'toggle', default: true, help: 'They see you and what happens around you, until they stop. You always see how many there are. Switched off, everybody who is watching stops at once.' });
  let heard = false, unsaid = null;
  const mine = () => app.players.get(c.kit.me());
  function hear() {
    const me = mine();
    if (!me) return;
    if (unsaid !== null) { const on = unsaid; unsaid = null; send(on); return; }
    heard = true;
    app.settings.set(KEY, !me.extra?.unwatched);
    heard = false;
  }
  function send(on) {
    app.net.request('net.watchable', { on }).catch(err => { hear(); app.ui.toast(`${err.message} Nothing was changed.`, { kind: 'bad' }); });
  }
  app.settings.on(KEY, on => { if (heard) return; if (mine()) send(on); else unsaid = on; });
  app.bus.on('world:enter', () => { hear(); if (!mine()?.extra?.[EXTRA.watched]) seen({ count: 0, names: [] }); });

  return { start, stop, now: () => now && { id: now.id, ids: now.ids, label: now.label } };
}
