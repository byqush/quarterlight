// W11.1: the show case. A cabinet of glass and brass with a small lamp; one thing out of somebody's bag turns in it.
import { CASE } from '../shared/props-show.js';
import { arrange, createShelf } from './bag.js';

const FLOOR = 0.985, ROOM = [0.5, 0.56];         // height of the cushion, and how wide and how tall a thing may be above it
const SPIN = 0.45;                               // radians per second
const PLATE = [0.66, 0.19];                      // the name plate, metres
const SEARCH_FROM = 13;                          // things in the bag from which on a search line is worth its place

export function create(eco) {
  const { app, looks, cards, pictures } = eco, { h, icon } = app.ui, { THREE } = app.engine;

  // ── the cabinet ─────────────────────────────────────────────────────────
  const numberOf = meta => (Number.isInteger(meta?.no) ? (meta.of === 1 ? 'The only one' : `No. ${meta.no} of ${meta.of}`) : null);

  /** Everything that never moves. */
  function cabinet(kit, color) {
    const paint = kit.mat({ color, rough: 0.55 }), dark = kit.mat({ color: '#241a38', rough: 0.6 }), brass = kit.mat({ color: '#c99a45', metal: 0.75, rough: 0.33 });
    const lamp = kit.mat({ color: '#ffe2a8', glow: true, glowPower: 1.5 }), out = kit.group();
    out.add(kit.box(0.86, 0.09, 0.86, dark, [0, 0.045, 0]), kit.box(0.76, 0.8, 0.76, paint, [0, 0.49, 0]), kit.box(0.84, 0.055, 0.84, dark, [0, 0.915, 0]));
    for (const y of [0.105, 0.885]) out.add(kit.box(0.785, 0.022, 0.785, brass, [0, y, 0], { bevel: 0.004 }));
    for (const x of [-1, 1]) for (const z of [-1, 1]) out.add(kit.cyl(0.013, 0.013, 0.72, brass, [x * 0.36, 1.3, z * 0.36], 8));
    out.add(kit.box(0.76, 0.024, 0.76, brass, [0, 0.95, 0], { bevel: 0.004 }), kit.box(0.76, 0.024, 0.76, brass, [0, 1.665, 0], { bevel: 0.004 }), kit.box(0.82, 0.07, 0.82, dark, [0, 1.71, 0]), kit.box(0.56, 0.05, 0.56, dark, [0, 1.765, 0]),
      kit.cyl(0.02, 0.05, 0.05, brass, [0, 1.81, 0], 12), kit.ball(0.026, brass, [0, 1.84, 0]));
    out.add(kit.cyl(0.12, 0.16, 0.03, brass, [0, 1.642, 0], 16), kit.cyl(0.1, 0.1, 0.012, lamp, [0, 1.623, 0], 16));
    out.add(kit.box(PLATE[0] + 0.04, PLATE[1] + 0.04, 0.02, brass, [0, 0.62, 0.385], { bevel: 0.006 }), kit.box(PLATE[0], PLATE[1], 0.02, kit.mat({ color: '#0d1020', rough: 0.5 }), [0, 0.62, 0.392], { bevel: 0 }));
    return kit.join(out);
  }
  function panes(kit) {
    const glass = kit.mat({ color: '#cfe6ff', opacity: 0.11, rough: 0.04, rim: 0.9 }), out = kit.group();
    for (const s of [-1, 1]) out.add(kit.box(0.71, 0.69, 0.006, glass, [0, 1.307, s * 0.36], { bevel: 0 }), kit.box(0.006, 0.69, 0.71, glass, [s * 0.36, 1.307, 0], { bevel: 0 }));
    const pane = kit.join(out);
    pane.traverse(o => { if (o.isMesh) o.renderOrder = 4; });          // after what stands behind it, which may be glass itself
    return pane;
  }
  /** Two lines on the plate, as large as they fit. */
  function plate(kit, show) {
    const out = kit.group(), lines = [[cards.title(show.item), '#ffd27a', 0.094, 0.036], [numberOf(show.meta) ?? `Shown by ${show.name}`, '#f5ecdd', 0.066, -0.05]];
    for (const [text, color, size, y] of lines) {
      const sign = kit.sign(text, { color, size, font: 'barlow' }), k = Math.min(1, (PLATE[0] - 0.02) / sign.userData.size[0]);
      sign.scale.setScalar(k);
      sign.position.set(0, 0.62 + y, 0.404);
      out.add(sign);
    }
    return out;
  }
  function thing(kit, show) {
    const object = looks.build(show.item, show.meta), box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3());
    const wide = 2 * Math.max(Math.hypot(box.max.x, box.max.z), Math.hypot(box.min.x, box.min.z), 0.05), k = Math.min(ROOM[0] * 1.28 / wide, ROOM[1] / Math.max(0.05, size.y), 1.5);
    object.scale.setScalar(k);
    object.position.y = -box.min.y * k;
    return object;
  }

  function fill(view, kit, data, prop) {
    const state = view.userData, angle = state.turn?.rotation.y ?? (prop ? (prop.x * 1.7 + prop.z * 2.3) % 6 : 0.4);
    for (const child of [...view.children]) app.engine.dispose(child);
    const turn = kit.group(kit.join(kit.group(kit.cyl(0.24, 0.26, 0.03, kit.mat({ color: '#7a2446', rough: 0.95 }), [0, -0.013, 0], 24))));
    turn.position.y = FLOOR;
    turn.rotation.y = angle;
    if (data.show) turn.add(thing(kit, data.show));
    view.add(cabinet(kit, data.color), turn, panes(kit));
    if (data.show) view.add(plate(kit, data.show));
    Object.assign(state, { turn, face: faceOf(data), item: data.show?.item ?? null });
  }
  const faceOf = data => JSON.stringify([data.color, data.show ?? null]);

  app.props.model(CASE, {
    build(kit, data, prop) { const view = kit.group(); fill(view, kit, data, prop); return view; },
    data(view, prop) {
      if (faceOf(prop.data) === view.userData.face) return;
      const before = view.userData.item, now = prop.data.show?.item ?? null, at = [prop.x, prop.y + 1.3 * prop.scale, prop.z];
      fill(view, app.props.kit, prop.data, prop);
      app.engine.lit(view);
      if (before === now) return;
      app.audio.play('economy:case', { at });
      if (now) app.fx.burst('sparks', at, { color: '#ffd27a', count: 14, scale: 0.5 });
    },
    update(view, prop, dt) { if (prop.data.show) view.userData.turn.rotation.y += dt * SPIN; },
    use(prop) {
      if (prop.data.show || app.player.can('build')) panel.open({ prop: prop.id });
      else app.ui.toast('An empty case. Whoever builds in this world can put something in it.', { icon: 'gem' });
    },
  });

  app.audio.define('economy:case', { bus: 'sfx', volume: 0.5, seconds: 0.9, near: 2, far: 18, make(ctx, out, at) {      // a glass door closes and rings a little
    for (const [t, f, gain, long] of [[0, 180, 0.5, 0.07], [0.012, 2093, 0.16, 0.5], [0.016, 3322, 0.09, 0.4], [0.02, 5274, 0.05, 0.25]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = f < 500 ? 'triangle' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, at + t); g.gain.linearRampToValueAtTime(gain, at + t + 0.003); g.gain.exponentialRampToValueAtTime(0.0005, at + t + long);
      o.connect(g).connect(out);
      o.start(at + t); o.stop(at + t + long + 0.02);
    }
  } });

  // ── looking closer, and putting something in ────────────────────────────
  function mount(el, { prop: id }) {
    const builds = app.player.can('build'), me = app.store.get('me')?.id, top = h('div.economy-case-top');
    const search = h('input', { type: 'search', placeholder: 'Search your things', 'aria-label': 'Search your things', maxlength: 40, oninput: fillShelf }), find = h('label.search', null, icon('search'), search);
    const shelfEl = h('div.economy-tiles.economy-case-shelf', { role: 'group', 'aria-label': 'Your things' }), nothing = h('div');
    let table = null, face = null, busy = false;
    const shelf = createShelf(eco, shelfEl, put);
    el.replaceChildren(h('div.economy-case', null, top, builds ? h('section.economy-case-bag', null, h('h3', null, 'Put something of yours on show'), h('p.sub', null, 'It stays in your bag. When you sell it or use it up, the case empties by itself.'), find, shelfEl, nothing) : null));

    async function ask(stack) {
      if (busy) return;
      busy = true;
      try {
        const { moved } = await app.net.request('economy.show', { prop: id, ...(stack && { stack }) });
        if (moved) app.ui.toast('There is only one of it, so it moved here from another case.', { icon: 'gem' });
      } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } finally { busy = false; }
    }
    function put(stack) { ask(stack.id); }

    function drawTop() {
      const show = app.props.get(id)?.data.show ?? null, next = JSON.stringify(show);
      if (next === face) return;
      const focus = top.contains(document.activeElement);
      face = next;
      table?.stop();
      table = null;
      if (!show) top.replaceChildren(cards.empty('gem', builds ? 'Nothing in it yet. Choose something below.' : 'Nothing in it any more.'));
      else {
        table = pictures.turntable(show.item, { size: 220, meta: show.meta });
        const extra = cards.defOf(show.item)?.kind === 'artifact' && Number.isInteger(show.meta?.no) ? eco.artifacts?.about?.(show.item, show.meta.no) : null;
        top.replaceChildren(h('div.economy-bag-stage', { data: { rarity: cards.defOf(show.item)?.rarity ?? 'common' } }, table.el),
          h('div.economy-case-words', null, cards.about({ item: show.item, meta: show.meta }), h('p.sub', null, show.by === me ? 'Shown by you.' : `Shown by ${show.name}.`), extra,
            builds || show.by === me ? h('div.row.wrap', null, h('button', { onclick: () => ask(null) }, icon('undo-2', 18), 'Take it out')) : null));
      }
      if (focus) (top.querySelector('button') ?? shelfEl.querySelector('button'))?.focus({ preventScroll: true });
      const mine = app.store.get('items', []).find(s => show?.by === me && s.item === show.item && JSON.stringify(s.meta) === JSON.stringify(show.meta));
      shelf.set(mine?.id ?? null);
    }
    function fillShelf() {
      if (!builds) return;
      const all = app.store.get('items', []), list = arrange(all, cards.defOf, { search: search.value, sort: 'rare' });
      find.hidden = all.length < SEARCH_FROM;
      shelf.update(list);
      shelfEl.hidden = !list.length;
      nothing.hidden = !!list.length;
      if (!list.length) nothing.replaceChildren(cards.empty(all.length ? 'search-x' : 'backpack', all.length ? `Nothing you own fits "${search.value}".` : 'Your bag is empty. The market in Overglass is a good place to start.'));
    }
    drawTop();
    const offs = [app.store.on('items', fillShelf, true), app.bus.on('prop:update', e => { if (e.prop.id === id) drawTop(); }), app.bus.on('prop:remove', e => { if (e.prop.id === id) panel.close(); }), app.bus.on('world:leave', () => panel.close())];
    return () => { for (const off of offs) off(); table?.stop(); };
  }
  const panel = app.ui.panel({ id: 'economy.case', title: 'Show case', icon: 'gem', size: 'md', mount });
  return { open: prop => panel.open({ prop }) };
}
