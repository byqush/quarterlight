// The rack where arms are chosen, its panel, and the practice dummies. Owner: W15.2.
//
//   rack.picture(id, w, h) -> canvas      a picture of an arm, drawn once from its model
//   rack.kick(id, dx, dz, force)          a dummy rocks away from a blow, now
import { ARMS, DUMMY, FIRST, MELEE_IDS, SHIELD_IDS, SHOT_IDS } from '../../shared/arms.js';
import { MSG, PROP, TELL } from '../../shared/ids.js';
import { KINDS } from '../../shared/shapes.js';

const ROWS = [['melee', 'To strike with', MELEE_IDS], ['shot', 'To throw with', SHOT_IDS], ['shield', 'To hold up', SHIELD_IDS]];
const sec = ms => `${Number((ms / 1000).toFixed(2))} s`;

/** What an arm does, as [words, number] taken from the numbers the server counts with. */
export function facts(id) {
  const a = ARMS[id];
  if (a.kind === 'shield') return [['holds back', `${Math.round(a.keeps * 100)} %`], ['to turn a blow back', `first ${sec(a.parry)}`], ['walking speed', `${Math.round(a.slow * 100)} %`]];
  const { light: l, heavy: h } = a, out = [['light', l.amount]];
  if (l.combo) out.push(['third', Math.round(l.amount * l.combo.times)]);
  out.push(['heavy', h.count ? `${h.count} × ${h.amount}` : h.amount], a.kind === 'shot' ? KINDS[l.shot].splash ? ['burst', `${KINDS[l.shot].splash} m`] : ['flies', `${KINDS[l.shot].speed} m/s`] : ['reach', `${l.reach} m`]);
  return [...out, ['pause', sec(l.wait)]];
}

export function createRack(arena, models) {
  const { app } = arena, { THREE } = app.engine, { h } = app.ui;

  // ── pictures ────────────────────────────────────────────────────────────
  // Drawn one time each at the largest size anybody asks for, then copied: a picture that stands still needs no renderer.
  const plates = new Map(), PX = [260, 170];
  const TURN = { lever: [0.25, -0.5, -0.85], board: [0.1, -0.35, -0.5], plunger: [0.25, 1.15, 0], slinger: [0.35, 0.75, 0], bulb: [0.25, -0.4, -0.6], lid: [0.1, 1.05, 0.12], bumper: [0.1, 1.05, 0.12] };
  function plate(id) {
    let p = plates.get(id);
    if (p) return p;
    plates.set(id, p = { canvas: h('canvas'), done: false, wait: [] });
    let model = null, frames = 0;
    const view = app.engine.preview({
      width: PX[0], height: PX[1], canvas: p.canvas,
      build(scene, camera) {
        model = models.make(id); model.heat(0.35);
        const hang = new THREE.Group(), box = new THREE.Box3(), mid = new THREE.Vector3(), size = new THREE.Vector3();
        hang.add(model.object); hang.rotation.set(...TURN[id]); hang.updateMatrixWorld(true);
        box.setFromObject(hang, true); box.getCenter(mid); box.getSize(size);
        const far = Math.max(size.y, size.x * PX[1] / PX[0]) * 0.56 / Math.tan(camera.fov * Math.PI / 360) + size.z / 2;
        scene.add(hang);
        camera.position.set(mid.x, mid.y, mid.z + far); camera.lookAt(mid);
        return () => { if (++frames === 1) setTimeout(() => { p.done = true; view.stop(); model.free(); for (const fn of p.wait.splice(0)) fn(); }); };
      },
    });
    return p;
  }
  function picture(id, w, hi) {
    const c = h('canvas.arena-arm-picture', { width: w * 2, height: hi * 2, 'aria-hidden': 'true' }), p = plate(id);
    const draw = () => { const k = Math.min(c.width / p.canvas.width, c.height / p.canvas.height), dw = p.canvas.width * k, dh = p.canvas.height * k; c.getContext('2d').drawImage(p.canvas, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh); };
    if (p.done) draw(); else p.wait.push(draw);
    return c;
  }

  // ── the panel ───────────────────────────────────────────────────────────
  let kit = { ...FIRST };
  const panel = app.ui.panel({
    id: 'arena.rack', title: 'The rack', icon: 'swords', size: 'lg',
    mount(el) {
      const say = h('p.arena-arm-say', { role: 'status' }), dummies = app.props.all(PROP.dummy).length > 0;
      const tell = () => { say.textContent = dummies ? `${ARMS[kit.melee].title}, ${ARMS[kit.shot].title.toLowerCase()}, ${ARMS[kit.shield].title.toLowerCase()}. Try them on a dummy.` : `You carry ${ARMS[kit.melee].title.toLowerCase()}, ${ARMS[kit.shot].title.toLowerCase()} and ${ARMS[kit.shield].title.toLowerCase()}.`; };
      let turn = 0;
      async function choose(row, id, cards) {
        if (kit[row] === id) return;
        const before = kit, mine = ++turn;
        const mark = () => { for (const [k, card] of cards) { card.setAttribute('aria-checked', String(k === kit[row])); card.classList.toggle('is-on', k === kit[row]); card.tabIndex = k === kit[row] ? 0 : -1; } };
        kit = { ...kit, [row]: id };
        mark(); tell();
        app.audio.play('arena:arm-take');
        try { const a = await app.net.request(MSG.arms, kit); if (mine === turn) kit = a.arms; } catch (err) {
          if (mine === turn) kit = before;
          mark(); tell();
          app.ui.toast(err.message, { kind: 'warn' });
        }
      }
      const rows = ROWS.map(([row, title, ids]) => {
        const cards = new Map();
        for (const id of ids) {
          const on = kit[row] === id;
          cards.set(id, h('button.card.arena-arm-card', { role: 'radio', 'aria-checked': String(on), class: on ? 'is-on' : '', tabindex: on ? 0 : -1, 'aria-label': `${ARMS[id].title}. ${ARMS[id].blurb}`, onclick: () => choose(row, id, cards) },
            picture(id, 130, 85), h('div.arena-arm-words', null, h('span.card-title', null, ARMS[id].title), h('span.card-meta', null, ARMS[id].blurb),
              h('dl.arena-arm-facts', null, facts(id).map(([word, n]) => h('div', null, h('dd', null, String(n)), h('dt', null, word)))))));
        }
        const group = h('div.cards.arena-arm-row', { role: 'radiogroup', 'aria-label': title, onkeydown: e => {
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!step) return;
          e.preventDefault(); e.stopPropagation();
          const next = ids[(ids.indexOf(kit[row]) + step + ids.length) % ids.length];
          choose(row, next, cards); cards.get(next).focus();
        } }, [...cards.values()]);
        return h('section', null, h('h3', null, title), group);
      });
      tell();
      el.append(h('p.arena-arm-intro', null, 'They cost nothing and nobody has better ones. A person has 100 health.'), ...rows,
        h('div.foot.arena-arm-foot', null, say, h('button.primary', { onclick: () => { app.ui.closeAll(); } }, dummies ? 'Try them' : 'Done')));
    },
  });

  // ── the rack itself ─────────────────────────────────────────────────────
  app.props.model(PROP.rack, {
    build(k) {
      const wood = k.mat({ color: '#5a3b28', rough: 0.85 }), dark = k.mat({ color: '#33231c', rough: 0.9 }), steel = k.mat({ color: '#7d8590', rough: 0.4, metal: 0.7 }), lamp = k.mat({ color: '#ffd9a0', glow: true, glowPower: 1.8 }), felt = k.mat({ color: '#1f4a47', rough: 0.95 });
      const g = k.group(k.box(3.2, 0.14, 0.7, dark, [0, 0.07, 0]), k.box(3.1, 0.3, 0.5, wood, [0, 0.29, -0.02]), k.box(3.0, 1.7, 0.07, felt, [0, 1.28, -0.22]), k.box(3.2, 0.12, 0.42, wood, [0, 2.18, -0.1]));
      for (const x of [-1.53, 0, 1.53]) g.add(k.box(0.13, 2.1, 0.16, wood, [x, 1.08, -0.2]));
      g.add(k.box(2.9, 0.035, 0.05, lamp, [0, 2.1, 0.06]));
      for (const x of [-1.2, -0.75, -0.3, 0.35, 0.8, 1.15]) g.add(k.box(0.05, 0.05, 0.2, steel, [x, 1.72, -0.12]));
      const out = k.group(k.join(g)), hang = (id, x, y, z, rx, ry, rz) => { const m = models.make(id); m.object.position.set(x, y, z); m.object.rotation.set(rx, ry, rz); out.add(m.object); };
      hang('board', -1.12, 0.92, -0.06, 0, 0, 0.04);
      hang('lever', -0.52, 1.0, -0.05, 0, 0, 0.12);
      hang('plunger', -0.22, 1.72, -0.04, -Math.PI / 2, 0, 0);
      hang('slinger', 0.42, 1.78, 0.0, 0.1, Math.PI / 2, 0);
      hang('bulb', 0.85, 1.55, 0.0, 0, 0, -0.1);
      hang('lid', 0.42, 0.98, -0.02, 0, -Math.PI / 2, 0);
      hang('bumper', 1.12, 0.98, -0.02, 0, -Math.PI / 2, 0);
      const s = k.sign('ARMS', { size: 0.2, color: '#ffd27a', glow: 0.9 });
      s.position.set(0, 2.36, 0.02);
      out.add(s);
      return out;
    },
    async use(prop) {
      const { arms } = await app.props.use(prop.id);
      kit = { ...FIRST, ...arms };
      panel.open();
    },
  });

  // ── the dummy ───────────────────────────────────────────────────────────
  // It stands on a spring. What it does (falls, reels, strikes) is written in its entity and follows the clock of the server; how it rocks is ours alone.
  const rock = new Map();                                     // entity id -> { x, z, vx, vz, sum, since, last, prop }
  const rocker = id => { let r = rock.get(id); if (!r) rock.set(id, r = { x: 0, z: 0, vx: 0, vz: 0, last: 0, sum: 0, since: 0, until: 0, dirty: true }); return r; };
  function kick(id, dx, dz, force) {
    if (app.ents.get(id)?.type !== DUMMY.ent) return;
    const r = rocker(id), l = Math.hypot(dx, dz) || 1;
    r.vx += dx / l * force; r.vz += dz / l * force;
  }
  app.net.on(TELL.hurt, d => {
    const e = app.ents.get(d.to);
    if (e?.type !== DUMMY.ent) return;
    const r = rocker(d.to), now = performance.now();
    if (!(d.by === arena.me().id && arena.arms?.felt?.(d.to)) && d.from) kick(d.to, d.at[0] - d.from[0], d.at[2] - d.from[2], 2 + Math.min(5, d.n / 12));
    if (now > r.until) { r.sum = 0; r.since = now; }
    r.last = d.n; r.sum += d.n; r.until = now + 2600; r.dirty = true;
    app.audio.play('arena:arm-spring', { at: [e.x, e.y + 0.6, e.z] });
  });
  app.bus.on('world:leave', () => rock.clear());

  function paint(face, r, now) {
    const { g, tex } = face, live = r && now < r.until, long = live ? Math.max(1, (now - r.since) / 1000) : 1;
    g.fillStyle = '#0c1512'; g.fillRect(0, 0, 192, 112);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = live ? '#ffd27a' : '#2f6d62'; g.font = '400 84px VT323'; g.fillText(live ? String(r.last) : '--', 96, 44);
    g.fillStyle = '#6fc9b7'; g.font = '400 30px VT323'; g.fillText(live ? `${Math.round(r.sum / long)} per second` : 'hit me', 96, 92);
    tex.needsUpdate = true;
  }

  app.props.model(PROP.dummy, {
    build(k, data) {
      const strikes = data?.hits === 'strikes', cloth = k.mat({ color: '#6b6f7c', rough: 0.95 }), seam = k.mat({ color: '#474a57', rough: 0.95 }), sack = k.mat({ color: '#b79a6c', rough: 1 }), ink = k.mat({ color: '#1c1d26', rough: 0.7 }), steel = k.mat({ color: '#8a929d', rough: 0.35, metal: 0.8 }), rust = k.mat({ color: '#7a4630', rough: 0.8 }), brass = k.mat({ color: '#d2a04a', rough: 0.3, metal: 0.9 });
      const view = k.group(k.join(k.group(k.cyl(0.36, 0.42, 0.14, rust, [0, 0.07, 0]), k.cyl(0.2, 0.3, 0.08, ink, [0, 0.18, 0])))), swing = k.group(), turns = [];
      for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2 * 5; turns.push([Math.cos(a) * 0.12, i / 60 * 0.42, Math.sin(a) * 0.12]); }
      swing.position.y = 0.2;
      const body = k.group(k.tube(turns, 0.022, steel), k.cyl(0.16, 0.16, 0.04, steel, [0, 0.43, 0]),
        k.lathe([[0, 0.45], [0.2, 0.46], [0.25, 0.56], [0.23, 0.76], [0.28, 1.02], [0.24, 1.14], [0.09, 1.2], [0, 1.2]], cloth),       // a grey uniform, stuffed
        k.box(0.03, 0.62, 0.02, seam, [0, 0.8, 0.262], { bevel: 0.004 }), k.box(0.53, 0.07, 0.5, seam, [0, 0.62, 0], { bevel: 0.02 }), k.box(0.09, 0.07, 0.03, brass, [0, 0.62, 0.255], { bevel: 0.008 }),
        k.cyl(0.06, 0.08, 0.08, sack, [0, 1.22, 0]), k.ball(0.17, sack, [0, 1.38, 0]), k.cyl(0.19, 0.19, 0.03, seam, [0, 1.46, 0]), k.cyl(0.15, 0.17, 0.1, seam, [0, 1.52, 0]), k.box(0.2, 0.02, 0.12, ink, [0, 1.455, 0.17], { bevel: 0.006 }));
      for (const x of [-0.06, 0.06]) for (const a of [-0.8, 0.8]) { const m = k.box(0.075, 0.016, 0.012, ink, [x, 1.385, 0.162], { bevel: 0.002 }); m.rotation.z = a; body.add(m); }
      if (!strikes) for (const s of [-1, 1]) { const m = k.cyl(0.07, 0.06, 0.34, cloth, [s * 0.31, 0.93, 0]); m.rotation.z = s * 0.35; body.add(m, k.ball(0.075, sack, [s * 0.37, 0.76, 0])); }
      swing.add(k.join(body));
      let arm = null;
      if (strikes) {                                          // one arm: a pole with a padded end
        arm = k.group(k.join(k.group(k.ball(0.1, cloth, [0, 0, 0]), k.tube([[0, 0, 0], [0, 0, 1.15]], 0.032, steel), k.ball(0.15, k.mat({ color: '#a8322c', rough: 0.6 }), [0, 0, 1.2]), k.cyl(0.075, 0.075, 0.1, sack, [0, 0, 0.98]))));
        arm.position.set(0.3, 1.02, 0); swing.add(arm);
      }
      const canvas = document.createElement('canvas'), tex = new k.THREE.CanvasTexture(canvas);
      canvas.width = 192; canvas.height = 112;
      tex.colorSpace = k.THREE.SRGBColorSpace;
      const face = { g: canvas.getContext('2d'), tex };
      const dial = new k.THREE.Mesh(new k.THREE.PlaneGeometry(0.36, 0.21), k.mat({ own: true, map: tex, rough: 0.3, glow: '#ffffff', glowPower: 0.55 }));
      dial.position.set(0, 0.95, 0.285); dial.rotation.x = -0.08;
      swing.add(k.join(k.group(k.box(0.41, 0.26, 0.05, ink, [0, 0.95, 0.255], { bevel: 0.012 }))), dial);
      view.add(swing);
      view.userData = { swing, arm, face, ent: null, look: 0, yaw: 0, shown: '', wasFall: false };
      paint(face, null, 0);
      return view;
    },
    dispose(view) { view.userData.face.tex.dispose(); },
    update(view, prop, dt) {
      const u = view.userData, now = performance.now(), time = arena.now();
      if (!u.ent || u.ent.gone || now > u.look) { u.look = now + 700; u.ent = app.ents.all(DUMMY.ent).find(e => e.state.prop === prop.id) ?? null; }
      const act = u.ent?.state.act ?? null, r = u.ent ? rocker(u.ent.id) : null, step = Math.min(dt, 0.05);
      let lean = 0, yaw = 0, pull = 0.15;
      if (act) {
        const k = Math.min(1, Math.max(0, (time - act.at) / Math.max(1, act.until - act.at)));
        if (act.n === 'fall') {
          lean = k < 0.12 ? (k / 0.12) ** 2 : k < 0.16 ? 1 - Math.sin((k - 0.12) / 0.04 * Math.PI) * 0.06 : k < 0.78 ? 1 : 1 - ((k - 0.78) / 0.22) ** 2 * (3 - 2 * (k - 0.78) / 0.22);
          if (!u.fell && k < 0.5) { u.fell = true; app.audio.play('arena:arm-fall', { at: [prop.x, prop.y + 0.4, prop.z] }); }
        } else if (act.n === 'strike' && time < act.until + 350) {
          // draws back as long as its sign fills, then the pole comes down
          yaw = act.yaw + Math.PI - prop.yaw; const over = time - act.until;
          pull = over < 0 ? 0.15 + 1.75 * Math.min(1, k * 1.25) : 1.9 - 2.5 * Math.min(1, over / 80) + (over > 160 ? 0.75 * Math.min(1, (over - 160) / 190) : 0);
        } else if (act.n === 'reel' && k < 1 && r) { lean = 0.32 * Math.sin(k * Math.PI); yaw = u.yaw + dt * 9 * (1 - k); }
      }
      if (!act || act.n !== 'fall') u.fell = false;
      if (act?.n === 'reel') u.yaw = yaw; else { const d = Math.atan2(Math.sin(yaw - u.yaw), Math.cos(yaw - u.yaw)); u.yaw += d * (1 - Math.exp(-9 * dt)); }
      if (u.arm) u.arm.rotation.set(-pull, 0, 0);
      let x = 0, z = 0;
      if (r) {
        r.vx += (-r.x * 95 - r.vx * 4.2) * step; r.vz += (-r.z * 95 - r.vz * 4.2) * step; r.x += r.vx * step; r.z += r.vz * step;
        const l = Math.hypot(r.x, r.z); if (l > 0.55) { r.x *= 0.55 / l; r.z *= 0.55 / l; }
        x = r.x; z = r.z;
      }
      // from the world into the space of the prop; falling goes backwards
      const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), sway = arena.calm() ? 0.4 : 1, lx = (x * c - z * s) * sway, lz = (x * s + z * c) * sway;
      u.swing.rotation.set(lz - lean * 1.42, u.yaw, -lx, 'XZY');
      const live = r && now < r.until, key = live ? `${r.last}|${Math.floor((now - r.since) / 250)}` : '';
      if (key !== u.shown || r?.dirty) { u.shown = key; if (r) r.dirty = false; paint(u.face, live ? r : null, now); }
    },
  });

  return { picture, kick, open: () => panel.open() };
}
