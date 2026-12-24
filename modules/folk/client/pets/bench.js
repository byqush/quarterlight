// The bench of Wren Tully: how it looks in the street, the panel in which one meets the six machines, and what they and the lost things look like in a bag.
// Owner: W19.3.
import { BENCH_REACH, LOST, NAME_MOST, PETS, kindOf, petItem } from '../../shared/defs/pets.js';
import { BOLT, PET_SLOT, PROP } from '../../shared/ids.js';
import { BUILD, KINDS, MINI, slotOf, stillPose } from './bodies.js';

const NEAR = 16;                               // metres from which the small machines on the bench are drawn
const FOOT = 74;                               // pixels: the words below a machine. pets.css knows it, too
const WIDE = { columns: 6, shelf: 262, metre: 166 }, NARROW = { columns: 3, shelf: 150, metre: 118 }, LOW = { columns: 6, shelf: 126, metre: 80 };   // a phone held sideways is LOW; pixels for a machine on its shelf, and for a metre
const FLAT = 11;                               // degrees: from far away, so that nobody on the shelf is seen from the side

/** What each does while it waits for somebody. t in seconds, on: it has been chosen. */
function idle(kind, pose, t, on, calm) {
  const n = KINDS.indexOf(kind), turn = calm ? 0 : t, wait = Math.sin(turn * 0.35 + n * 1.9);
  pose.t = turn + n * 3;
  pose.gait = turn * (on ? 6 : 4);
  pose.pace = calm ? 0 : on ? 0.55 : Math.max(0, wait) * 0.4;
  pose.sit = on || BUILD[kind].hover ? 0 : wait < -0.4 ? 1 : 0;
  pose.look = calm ? 0 : Math.sin(turn * 0.7 + n) * 0.5;
  pose.joy = on && !calm ? Math.max(0, Math.sin(t * 1.3)) * 0.8 : 0;
}

// ── lost things, each made of a few parts, none larger than a hand ───────────
/** The box of parts of the kernel, with a turn for every part. */
function parts(kit) {
  const turned = (mesh, turn) => { if (turn) mesh.rotation.set(...turn); return mesh; };
  return {
    mat: kit.mat, tube: kit.tube, ball: kit.ball,
    box: (w, d, l, mat, at, turn, opts) => turned(kit.box(w, d, l, mat, at, opts), turn),
    cyl: (top, foot, tall, mat, at, turn) => turned(kit.cyl(top, foot, tall, mat, at), turn),
  };
}
const KEEPSAKES = {
  bulb: (kit, m) => [kit.ball(0.14, kit.mat({ color: '#cfc3a6', rough: 0.15, metal: 0.2 }), [0, 0.3, 0]), kit.cyl(0.06, 0.07, 0.12, m('#8d8a86', 0.35, 0.8), [0, 0.12, 0]), kit.cyl(0.03, 0.05, 0.05, m('#3a3338'), [0, 0.035, 0]), kit.ball(0.03, m('#2a2226'), [0, 0.3, 0.12])],
  weed: (kit, m) => [kit.box(0.34, 0.42, 0.02, m('#efe4c8', 0.95), [0, 0.22, 0]), kit.tube([[0.02, 0.06, 0.02], [-0.02, 0.18, 0.02], [0.01, 0.3, 0.02]], 0.008, m('#6b8a3f')), kit.cyl(0.07, 0.07, 0.02, m('#e8c64a'), [0.01, 0.32, 0.02], [Math.PI / 2, 0, 0]), kit.box(0.1, 0.02, 0.01, m('#7d9a4a'), [-0.05, 0.14, 0.018], [0, 0, 0.6])],
  ticket: (kit, m) => [kit.box(0.44, 0.22, 0.012, m('#d9a06a', 0.9), [0, 0.18, 0], [0.1, 0, 0.12]), kit.box(0.02, 0.2, 0.016, m('#a05a36'), [0.1, 0.19, 0], [0.1, 0, 0.12]), kit.box(0.2, 0.025, 0.018, m('#5a2c20'), [-0.06, 0.2, 0.002], [0.1, 0, 0.12]), kit.box(0.14, 0.018, 0.018, m('#5a2c20'), [-0.08, 0.14, 0.006], [0.1, 0, 0.12])],
  whistle: (kit, m) => [kit.cyl(0.09, 0.09, 0.1, m('#c99a45', 0.3, 0.8), [-0.08, 0.1, 0], [Math.PI / 2, 0, 0]), kit.box(0.26, 0.07, 0.09, m('#c99a45', 0.3, 0.8), [0.08, 0.15, 0]), kit.box(0.05, 0.03, 0.095, m('#2a1c18'), [0.02, 0.175, 0])],
  hand: (kit, m) => [kit.box(0.035, 0.36, 0.02, m('#5b6070', 0.3, 0.8), [0, 0.26, 0], [0, 0, -0.3]), kit.cyl(0.05, 0.05, 0.024, m('#5b6070', 0.3, 0.8), [-0.055, 0.085, 0], [Math.PI / 2, 0, 0]), kit.cyl(0.018, 0.018, 0.03, m('#ffc24d', 0.3, 0.7), [-0.055, 0.085, 0], [Math.PI / 2, 0, 0])],
  drawing: (kit, m) => [kit.box(0.4, 0.34, 0.012, m('#f5ecdd', 0.95), [0, 0.19, 0]), kit.cyl(0.075, 0.075, 0.008, m('#ffd27a'), [0.09, 0.27, 0.008], [Math.PI / 2, 0, 0]), kit.box(0.05, 0.18, 0.008, m('#38a89c'), [-0.1, 0.15, 0.009]), kit.ball(0.03, m('#c68a5c'), [-0.1, 0.27, 0.004]), kit.box(0.13, 0.05, 0.008, m('#e0567a'), [0.07, 0.09, 0.009])],
  ring: (kit, m) => [kit.tube([[0.12, 0.14, 0], [0, 0.26, 0], [-0.12, 0.14, 0], [0, 0.02, 0], [0.12, 0.14, 0]], 0.024, m('#c9804a', 0.3, 0.8)), kit.box(0.09, 0.07, 0.03, m('#e0a06a', 0.3, 0.7), [0, 0.265, 0]), kit.box(0.014, 0.045, 0.034, m('#4a2418'), [0, 0.265, 0])],
  spoon: (kit, m) => [kit.tube([[0.16, 0.04, 0], [0.06, 0.1, 0], [0.05, 0.22, 0], [-0.05, 0.3, 0]], 0.016, m('#a9b0bd', 0.2, 0.9)), kit.cyl(0.075, 0.055, 0.025, m('#a9b0bd', 0.2, 0.9), [-0.11, 0.34, 0], [0.9, 0, 0.7])],
  token: (kit, m) => [kit.cyl(0.17, 0.17, 0.03, m('#ffc24d', 0.3, 0.7), [0, 0.18, 0], [Math.PI / 2 - 0.12, 0, 0]), kit.box(0.15, 0.02, 0.012, m('#7a4a14'), [0, 0.22, 0.016], [-0.12, 0, 0]), kit.box(0.1, 0.02, 0.012, m('#7a4a14'), [0, 0.16, 0.022], [-0.12, 0, 0]), kit.box(0.22, 0.008, 0.012, m('#fff0c0'), [0.01, 0.19, 0.02], [-0.12, 0, 0.7])],
  headline: (kit, m) => [kit.box(0.34, 0.44, 0.02, m('#e9e3d3', 0.95), [0, 0.23, 0]), kit.box(0.28, 0.05, 0.01, m('#241f2a'), [0, 0.39, 0.009]), kit.box(0.2, 0.022, 0.01, m('#241f2a'), [-0.04, 0.335, 0.009]), kit.box(0.28, 0.006, 0.01, m('#8f8779'), [0, 0.3, 0.009])],
  peg: (kit, m) => [kit.cyl(0.018, 0.03, 0.26, m('#3a1d14', 0.4), [0, 0.13, 0]), kit.cyl(0.075, 0.075, 0.035, m('#6b3a28', 0.35), [0, 0.31, 0], [Math.PI / 2, 0, 0]), kit.ball(0.022, m('#efe4c8'), [0, 0.31, 0.024])],
  brush: (kit, m) => [kit.cyl(0.016, 0.022, 0.28, m('#ff7a3d', 0.45), [0, 0.14, 0]), kit.cyl(0.024, 0.018, 0.07, m('#a9b0bd', 0.25, 0.8), [0, 0.31, 0]), ...[-0.01, 0, 0.011].map(x => kit.box(0.004, 0.09, 0.004, m('#241f2a'), [x, 0.385, 0], [0, 0, -x * 12], { bevel: 0 }))],
};

export function createBench(folk, bodies) {
  const { app } = folk, { h, icon } = app.ui, { THREE } = app.engine;

  // ── in the street ───────────────────────────────────────────────────────
  app.props.model(PROP.bench, {
    build(kit) {
      const wood = kit.mat({ color: '#7a4a32', rough: 0.75 }), dark = kit.mat({ color: '#3b2a30', rough: 0.8 }), brass = kit.mat({ color: '#c99a45', rough: 0.35, metal: 0.7 }), felt = kit.mat({ color: '#2f6f69', rough: 0.95 });
      const parts = [kit.box(2.16, 0.07, 0.76, wood, [0, 0.865, 0]), kit.box(2.06, 0.02, 0.62, felt, [0, 0.905, 0.02]), kit.box(1.9, 0.05, 0.56, dark, [0, 0.28, 0])];
      for (const x of [-0.98, 0.98]) for (const z of [-0.29, 0.29]) parts.push(kit.box(0.08, 0.84, 0.08, dark, [x, 0.42, z]));
      for (const x of [-1.03, 1.03]) parts.push(kit.cyl(0.024, 0.03, 1.36, brass, [x, 1.55, -0.32]));
      parts.push(kit.tube([[-1.03, 2.22, -0.32], [1.03, 2.22, -0.32]], 0.02, brass), kit.box(0.42, 0.24, 0.36, kit.mat({ color: '#b3472f', rough: 0.6 }), [-0.6, 0.43, 0]), kit.box(0.16, 0.05, 0.04, brass, [-0.6, 0.57, 0]));
      parts.push(kit.cyl(0.13, 0.13, 0.2, brass, [0.3, 0.41, 0.05]), kit.cyl(0.09, 0.11, 0.3, kit.mat({ color: '#38a89c', rough: 0.5 }), [0.62, 0.46, -0.05]));
      const sign = kit.sign('SMALL MACHINES\nTHE FIRST ONE IS A GIFT', { font: 'barlow', size: 0.24, color: '#ffd27a', back: '#1d1a26', glow: 0.3 });
      const fit = new THREE.Box3().setFromObject(sign), wide = fit.max.x - fit.min.x;
      if (wide > 2) sign.scale.setScalar(2 / wide);
      sign.position.set(0, 1.96, -0.28);
      const root = kit.join(kit.group(...parts, sign)), tray = new THREE.Group();
      root.add(tray);
      root.userData.tray = tray;
      return root;
    },
    update(view, prop, dt, t) {
      const { tray } = view.userData, p = app.player, close = (p.x - prop.x) ** 2 + (p.z - prop.z) ** 2 < NEAR * NEAR;
      if (!tray) return;
      if (close && !tray.children.length) stock(tray);
      tray.visible = close;
      if (close) for (const m of tray.userData.list) { idle(m.b.kind, m.pose, t, false, folk.calm()); m.b.pose(m.pose); }
    },
    use: () => open(),
  });
  /** The six of them, small, on the felt. They are made when somebody comes near for the first time. */
  function stock(tray) {
    tray.userData.list = KINDS.map(kind => {
      const b = bodies.make(kind), [x, y, z] = slotOf(kind);
      b.mesh.position.set(x, y, z);
      b.mesh.rotation.y = Math.PI + (x > 0 ? -0.25 : 0.25);
      b.mesh.scale.setScalar(MINI);
      b.mesh.castShadow = false;
      tray.add(b.mesh);
      app.engine.lit(b.mesh);
      return { b, pose: stillPose() };
    });
  }

  // ── what one owns ───────────────────────────────────────────────────────
  const bag = () => app.store.get('items', []), owned = kind => bag().find(s => s.item === petItem(kind)) ?? null, count = item => bag().reduce((n, s) => n + (s.item === item ? s.qty : 0), 0);
  const following = () => bag().find(s => s.equipped === PET_SLOT && kindOf(s.item)) ?? null;
  const nameOf = s => s.meta?.name ?? PETS[kindOf(s.item)].name;
  const atBench = () => app.props.all(PROP.bench).some(b => Math.hypot(b.x - app.player.x, b.y - app.player.y, b.z - app.player.z) <= BENCH_REACH);

  /** The gift is gone once somebody owns one, or once the server has said so. */
  let given = false, forget = null;
  const free = () => !given && !bag().some(s => kindOf(s.item));

  /** The way to Wren, from anywhere. */
  async function lead() {
    app.ui.closeAll();
    if (!folk.inCity()) { try { await app.travel.home(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); return; } }
    const at = folk.mark('folk-mechanic');
    if (!at) return;
    forget?.();
    forget = app.tryUse('shell')?.marker?.({ id: 'folk.bench', at: [at.x, at.y + 2.3, at.z], label: 'Wren Tully', kind: 'goal' }) ?? null;
    app.ui.toast('Follow the mark to Wren Tully and her bench.', { icon: 'wrench' });
  }

  // ── the panel ───────────────────────────────────────────────────────────
  /** The shelf: one picture of all six, with a button over each. */
  function shelf(host, chosen, choose) {
    const stage = h('div.folk-shelf', { role: 'radiogroup', 'aria-label': 'Small machines' }), buttons = new Map();
    for (const kind of KINDS) {
      const button = h('button.folk-machine', { type: 'button', role: 'radio', onclick: () => choose(kind) }, h('b', null, PETS[kind].title), h('span.item-sub'));
      buttons.set(kind, button);
      stage.append(button);
    }
    host.append(stage);
    let view = null, size = '';
    function build() {
      const width = Math.floor(stage.clientWidth), { columns, shelf: SHELF, metre: METRE } = width < 700 ? NARROW : innerHeight < 480 ? LOW : WIDE;
      if (!width || size === `${width}`) return;
      size = `${width}`;
      view?.stop(); view?.canvas.remove();
      stage.style.setProperty('--shelf', `${SHELF}px`);
      stage.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
      const rows = 6 / columns, height = rows * (SHELF + FOOT), made = [];
      const { canvas, stop } = app.engine.preview({
        width, height,
        build(scene, camera) {
          const cell = width / columns / METRE, tall = height / METRE;
          camera.fov = FLAT;
          camera.position.set(width / METRE / 2, -tall / 2, tall / 2 / Math.tan(FLAT * Math.PI / 360));
          camera.rotation.set(0, 0, 0);
          for (let r = 0; r < rows; r++) {
            const board = new THREE.Mesh(new THREE.BoxGeometry(width / METRE, 0.045, 0.7), app.engine.material({ color: '#6b4030', rough: 0.8 }));
            board.position.set(width / METRE / 2, -(r * (SHELF + FOOT) + SHELF - 9) / METRE - 0.0225, 0);
            scene.add(board); made.push(board);
          }
          const list = KINDS.map((kind, i) => {
            const b = bodies.make(kind), up = BUILD[kind].hover ? (kind === 'kite' ? 0.86 : 0.7) : 0;
            b.mesh.position.set((i % columns + 0.5) * cell, -(Math.floor(i / columns) * (SHELF + FOOT) + SHELF - 9) / METRE + up, 0);
            b.mesh.scale.setScalar(Math.min(1, cell / 0.98) * (kind === 'kite' ? 0.8 : 1));
            scene.add(b.mesh);
            return { b, kind, pose: stillPose(), yaw: Math.PI + 0.5 };
          });
          made.push(...list.map(l => l.b));
          let t = 0;
          return dt => {
            t += dt;
            for (const m of list) {
              const on = m.kind === chosen(), calm = folk.calm();
              idle(m.kind, m.pose, t, on, calm);
              if (on && !calm) m.yaw += dt * 0.7; else m.yaw += (Math.PI + 0.5 - m.yaw) % (Math.PI * 2) * Math.min(1, dt * 4);
              m.b.mesh.rotation.y = m.yaw;
              m.b.pose(m.pose);
            }
          };
        },
      });
      canvas.setAttribute('aria-hidden', 'true');
      stage.prepend(canvas);
      view = { canvas, stop() { stop(); for (const m of made) if (m.dispose) m.dispose(); else { m.geometry.dispose(); m.material.dispose(); } } };
    }
    // The picture is as sharp as the window is large, so a new size is only taken when the window has come to rest.
    let rest = 0;
    const watch = new ResizeObserver(() => { clearTimeout(rest); rest = setTimeout(build, 180); });
    watch.observe(stage);
    build();
    return {
      draw() {
        for (const [kind, button] of buttons) {
          const own = owned(kind), p = PETS[kind];
          button.setAttribute('aria-checked', String(kind === chosen()));
          button.classList.toggle('is-on', kind === chosen());
          button.lastChild.replaceChildren(...(own ? [own.equipped ? `${nameOf(own)}, with you` : `${nameOf(own)}, at home`] : free() ? ['A gift'] : [h('span.coins', null, String(p.coins)), ` or ${p.bolts} bolts`]));
        }
      },
      stop() { clearTimeout(rest); watch.disconnect(); view?.stop(); },
    };
  }

  const panel = app.ui.panel({ id: 'folk.pets', title: 'Small machines', icon: 'wrench', size: 'lg', mount });
  function mount(body, data) {
    let kind = data?.kind ?? kindOf(following()?.item) ?? KINDS[0], busy = false, error = '', name = '', typed = false;
    const words = h('p.folk-bench-words'), detail = h('div.folk-machine-detail');
    body.append(words);
    const row = shelf(body, () => kind, choose);
    body.append(detail);

    function choose(k) {
      if (busy) return;
      if (k !== kind) { kind = k; typed = false; error = ''; }
      app.audio.play(`folk:pet-${k}`);
      draw();
    }
    /** One thing at a time. The sentence of a refusal stays where the hand is. */
    async function act(fn) {
      if (busy) return;
      busy = true; error = ''; draw();
      try { await fn(); } catch (err) { error = err.message; app.audio.play('ui:error'); }
      busy = false;
      if (body.isConnected) draw();
    }
    const wish = () => name.replace(/\s+/g, ' ').trim();

    const adopt = pay => act(async () => {
      const p = PETS[kind], chosen = wish() || p.name;
      let stack;
      try { ({ stack } = await folk.ask('adopt', { kind, pay })); } catch (err) { if (pay === 'gift' && atBench()) given = true; throw err; }
      app.audio.play('folk:pet-new');
      if (chosen !== p.name) {
        // It is here already. A name that is refused only means that it keeps the first one until a better one is found.
        try { await folk.ask('name', { stack, name: chosen }); } catch (err) { throw new Error(`${p.title} is yours and is called ${p.name} for now. ${err.message}`); }
      }
      app.ui.closeAll();
      app.ui.toast(`${chosen} is yours. Walk about together: now and then it smells something that somebody has lost.`, { kind: 'good', icon: 'paw-print', ms: 8000 });
    });
    const rename = own => act(async () => {
      if (!wish()) throw new Error('A name needs at least one letter.');
      const { name: now } = await folk.ask('name', { stack: own.id, name: wish() });
      typed = false;
      app.audio.play(`folk:pet-${kind}`);
      app.ui.toast(`It listens to ${now} from now on.`, { kind: 'good', icon: 'paw-print' });
    });
    const call = own => act(async () => {
      const home = Boolean(own.equipped);
      await folk.ask('call', { stack: home ? '' : own.id });
      if (home) app.ui.toast(`${nameOf(own)} is on its way home.`, { icon: 'house' }); else { app.ui.closeAll(); app.audio.play(`folk:pet-${kind}`); }
    });

    function draw() {
      const p = PETS[kind], own = owned(kind), near = atBench(), gift = free();
      if (!typed) name = own ? nameOf(own) : p.name;
      words.textContent = near ? (gift ? '"Take one. A gift, the first. They pick you anyway." Choose the one that looks at you.' : '"Another? Good hands. The others are not free, bolts will do."')
        : 'Wren Tully builds them on her bench in Overglass. The ones you have can be called and named from here.';
      row.draw();
      const held = document.activeElement?.closest?.('.folk-machine-detail') ? document.activeElement.dataset.key : null;
      const input = h('input', { id: 'folk-pet-name', type: 'text', maxlength: String(NAME_MOST), autocomplete: 'off', spellcheck: 'false', value: name, disabled: busy, 'data-key': 'name', 'aria-describedby': 'folk-pet-error',
        oninput: e => { name = e.target.value; typed = true; }, onkeydown: e => { if (e.key === 'Enter' && own) rename(own); } });
      const key = (id, cls, run, ...more) => h(`button${cls}`, { type: 'button', disabled: busy, 'data-key': id, onclick: run }, ...more);
      const keys = own
        ? [key('name-it', '', () => rename(own), icon('pencil', 18), 'Give it this name'), key('call', own.equipped ? '' : '.primary', () => call(own), icon(own.equipped ? 'house' : 'footprints', 18), own.equipped ? 'Send it home' : 'Come along')]
        : !near ? [key('lead', '.primary', lead, icon('footprints', 18), folk.inCity() ? 'Show me the bench' : 'Go to Overglass')]
          : gift ? [key('gift', '.primary', () => adopt('gift'), icon('gift', 18), 'Take it along, it is a gift')]
            : [key('coins', '.primary', () => adopt('coins'), h('span.coins', null, String(p.coins)), 'Pay in coins'), key('bolts', '', () => adopt('bolts'), icon('bolt', 18), `${p.bolts} brass bolts`)];
      detail.replaceChildren(
        h('div.folk-machine-about', null, h('h3', null, p.title), h('p', null, p.blurb),
          own || gift || !near ? null : h('p.item-sub', null, `You have ${app.store.get('coins', 0)} coins and ${count(BOLT)} brass bolts.`)),
        h('div.folk-machine-do', null,
          own || near ? h('div.field', null, h('label.field-label', { for: 'folk-pet-name' }, own ? 'It listens to' : 'It shall be called'), input) : null,
          h('div.folk-machine-keys', null, ...keys), h('p.field-error', { id: 'folk-pet-error', role: 'alert' }, error)));
      if (held) detail.querySelector(`[data-key="${held}"]`)?.focus();
    }
    draw();
    const offs = [app.store.on('items', () => { if (!busy) draw(); }), app.store.on('coins', () => { if (!busy) draw(); })];
    return () => { for (const off of offs) off(); row.stop(); };
  }
  function open(data) { panel.open(data); }

  app.bus.on('world:leave', () => { forget = null; });
  let far = 0;
  app.engine.onUpdate(dt => {                                                   // the mark has done its work as soon as somebody stands there
    if (!forget || (far += dt) < 0.5) return;
    far = 0;
    if (atBench()) { forget(); forget = null; }
  });

  return {
    open,
    /** Pictures and models for the bag, the show case and the hand. */
    looks() {
      const eco = app.tryUse('economy');
      if (!eco?.look) return;
      for (const kind of KINDS) eco.look(petItem(kind), kit => {
        const { tall, wide, hover } = BUILD[kind], size = 0.46 / Math.max(tall, wide * 2), figure = bodies.figure(kind);
        figure.scale.setScalar(size);
        figure.rotation.y = Math.PI;
        figure.position.y = hover ? tall * size * 0.6 : 0;
        return kit.group(figure);
      });
      for (const l of LOST) eco.look(l.id, kit => kit.join(kit.group(...KEEPSAKES[l.id.slice(10)](parts(kit), (color, rough = 0.6, metal = 0) => kit.mat({ color, rough, metal })))));
    },
  };
}
