// W11.2: the counter for any world: a small cart with an awning, the name its owner gave it, and what is for sale on it.
// The goods come with the state of the room, so everybody sees a change at once. The panel is in shops.js.
import { COUNTER, counterKey } from '../shared/props-shops.js';
import { dyed } from './looks.js';
import { nameBoard } from './models/stand.js';

const PREFIX = counterKey('');
const SEEN = 90, READ = 30;                      // metres
const TOP = 0.95, STEP = 1.2;                    // the board in front and the step behind it
const BUST = new Set(['hat', 'face', 'neck']);
const ROW = 4;                                   // things side by side; eight offers are the most there can be

export function createCounter(eco, { press, labels, till, lamp, good }) {
  const { app, cards } = eco;
  const put = (object, at, yaw = 0) => { object.position.set(...at); object.rotation.y = yaw; return object; };
  const goodsOf = prop => (prop ? app.store.get('state')?.[counterKey(prop.id)] ?? [] : []);

  function cart(kit, { name, color }) {
    const paint = kit.mat({ color, rough: 0.7 }), wood = kit.mat({ color: '#7a4a32' }), brass = kit.mat({ color: '#b98a45', metal: 0.75, rough: 0.33 }), paper = kit.mat({ color: '#f5ecdd' }), out = kit.group();
    out.add(kit.box(2.2, 0.86, 0.62, paint, [0, 0.45, -0.03]), kit.box(2.36, 0.07, 0.82, wood, [0, 0.915, -0.02]), kit.box(2.38, 0.035, 0.03, brass, [0, 0.905, 0.4]), kit.box(2.16, 0.25, 0.32, wood, [0, 1.075, -0.24]), kit.box(2.2, 0.06, 0.66, kit.mat({ color: '#241a38' }), [0, 0.03, -0.03]));
    for (let i = 0; i <= 3; i++) out.add(kit.box(0.06, 0.82, 0.04, wood, [-1.06 + i * 0.7067, 0.46, 0.29]));
    for (const x of [-1.16, 1.16]) out.add(kit.box(0.07, 2.4, 0.07, wood, [x, 1.2, -0.38]), put(kit.box(0.05, 0.05, 0.9, wood), [x, 2.32, 0.05]));
    const strips = 9, w = 2.46 / strips;                                     // the awning, falling to the front
    for (let i = 0; i < strips; i++) {
      const strip = put(kit.box(w, 0.035, 1.12, i % 2 ? paper : paint, undefined, { bevel: 0 }), [(i - (strips - 1) / 2) * w, 2.5, 0.06]);
      strip.rotation.x = 0.2;
      out.add(strip, kit.box(w * 0.98, 0.13, 0.025, i % 2 ? paper : paint, [(i - (strips - 1) / 2) * w, 2.33, 0.61], { bevel: 0.008 }));
    }
    const board = nameBoard(kit, name.toUpperCase(), { width: 1.9 });
    board.scale.setScalar(0.62);
    out.add(put(board, [0, 1.98, 0.57]), lamp(kit, 0, 0.12, color, { top: 2.46, y: 1.94 }), put(till(kit), [0.99, TOP, 0.12], -0.2));
    return out;
  }

  /** Clothes are worn by a doll, as the avatars draw them; null for everything they do not draw. */
  function doll(g, [x, y, z], tall) {
    const def = cards.defOf(g.item), piece = def?.data?.colors && !eco.looks.has(g.item) ? app.avatars.pieceOf?.(g.item) : null;
    if (!piece) return null;
    const figure = app.avatars.create({ mannequin: true, skin: '#cdb9a5', worn: { [piece.slot]: { id: g.item, ...dyed(def, g.meta) } } });
    const bust = BUST.has(piece.slot), size = bust ? 0.95 : tall;                    // a hat on a whole doll would be too small to see: then the doll is larger and stands in the cart up to its chest
    figure.object.scale.multiplyScalar(size / Math.max(1, figure.height));
    put(figure.object, [x, y - (bust ? size - tall * 0.95 : 0), Math.max(z, bust ? -0.2 : z)], Math.PI);      // people look the other way than things do
    return figure;
  }

  /** Four in front, the others on the step between them, so that no tag is hidden. */
  function wares(kit, list, tags, figures) {
    const out = kit.group(), show = (g, at, tall, yaw) => { const figure = doll(g, at, tall * 1.3); if (figure) figures.push(figure); else out.add(good(kit, g.item, at, tall, { yaw, meta: g.meta })); };
    const front = list.slice(0, ROW), back = list.slice(ROW, ROW * 2);
    const gap = 1.72 / ROW, left = n => -0.14 - (n - 1) / 2 * gap;
    const tag = (g, at, w, h, lean) => tags.push({ kind: 'price', name: `${g.qty > 1 ? `${g.qty} × ` : ''}${cards.title(g.item)}`, price: g.price, w, h, at, lean });
    front.forEach((g, i) => { const x = left(front.length) + i * gap; show(g, [x, TOP, 0.1], back.length ? 0.29 : 0.34, (i % 2 ? 1 : -1) * 0.12); tag(g, [x, 0.72, 0.335], 0.4, 0.26, 0); });
    back.forEach((g, i) => { const x = left(ROW) + (i + 0.5 + (back.length === 1 ? 1 : 0)) * gap; show(g, [x, STEP, -0.3], 0.34, (i % 2 ? -1 : 1) * 0.12); tag(g, [x, STEP + 0.02, -0.07], 0.34, 0.18, 0.2); });
    if (!list.length) tags.push({ kind: 'note', lines: ['BACK SOON', 'Nothing for sale right now.'], w: 0.92, h: 0.32, at: [-0.15, TOP + 0.17, 0.2], lean: 0.25 });
    return out;
  }

  function lay(view, kit, list) {
    const u = view.userData, tags = [], figures = [];
    for (const f of u.figures) { f.object.removeFromParent(); f.dispose(); }
    for (const o of [u.wares, u.tags]) if (o) app.engine.dispose(o);
    const things = wares(kit, list, tags, figures);
    u.wares = things.children.length ? press(kit, things) : null;
    u.figures = figures;
    for (const f of figures) view.add(f.object);
    u.tags = labels(app, tags);
    for (const o of [u.wares, u.tags]) if (o) view.add(o);
    u.ids = list.map(g => g.id);
    u.calm = false;
  }

  app.props.model(COUNTER, {
    build(kit, data, prop) {
      const view = kit.group(), stand = press(kit, cart(kit, data));
      view.add(stand);
      view.userData = { stand, wares: null, tags: null, figures: [], ids: [], calm: false };
      lay(view, kit, goodsOf(prop));
      return view;
    },
    data(view, prop) {
      const { kit } = app.props, stand = press(kit, cart(kit, prop.data));
      app.engine.dispose(view.userData.stand);
      view.add(stand);
      view.userData.stand = stand;
      view.userData.calm = false;
      app.engine.lit(view);
    },
    update(view, prop) {
      const u = view.userData, at = app.engine.camera.position, d = Math.hypot(at.x - prop.x, at.y - prop.y, at.z - prop.z) / (prop.scale || 1);
      if (!u.calm) {
        u.calm = true;
        for (const part of [u.wares, u.tags, ...u.figures.map(f => f.object)]) part?.traverse(o => { if (o.isMesh) o.castShadow = false; });
      }
      u.stand.visible = d < SEEN;
      if (u.wares) u.wares.visible = d < SEEN * 0.6;
      for (const f of u.figures) f.object.visible = d < READ;
      if (u.tags) u.tags.visible = d < READ;
    },
    dispose(view) { for (const f of view.userData.figures) f.dispose(); },
  });

  app.bus.on('state', ({ key, value }) => {
    if (!key.startsWith(PREFIX)) return;
    const prop = app.props.get(key.slice(PREFIX.length)), view = prop && app.props.view(prop.id);
    if (!view?.userData.stand) return;           // not built yet: build() reads the state itself
    const before = view.userData.ids, list = value ?? [];
    lay(view, app.props.kit, list);
    app.engine.lit(view);
    const fresh = list.some(g => !before.includes(g.id)), at = [prop.x, prop.y + 1.2 * prop.scale, prop.z];
    app.audio.play(fresh ? 'economy:wrap' : 'economy:till', { at });
    if (!fresh) app.fx.burst('sparks', at, { color: '#ffd27a', count: 10, scale: 0.5 });
  });
}
