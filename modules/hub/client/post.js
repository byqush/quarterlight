// The fingerpost on the terrace: the boards, the panel "Where to?", and the mark that leads there.
import { WAYS } from '../shared/defs/post.js';

const IRON = '#23252f', ENAMEL = '#15122a', BRASS = '#b98a45';
const W = 1.5, H = 0.3, TIP = 0.2, TOP = 2.84, EACH = 0.335;       // metres
const THERE = 9, MOST_MS = 300000, LOOK_MS = 400;                   // metres and ms: when the mark goes away
const LAMP = [15, 11, 6];

/** A board that ends in a point, `less` metres smaller all around. */
function arrow(p, s, less) {
  const shape = new p.THREE.Shape(), back = -s * (W / 2 - less), end = s * (W / 2 - less * 1.5), neck = end - s * TIP, h = H / 2 - less;
  shape.moveTo(back, -h);
  for (const [x, y] of [[neck, -h], [end, 0], [neck, h], [back, h], [back, -h]]) shape.lineTo(x, y);
  return new p.THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false });
}
/** Dark enamel in an edge of light: the edge and the letters say which place it is, the board stays calm before the skyline. */
function board(p, { name, side, color }, y) {
  const s = side === 'left' ? -1 : 1, at = s * 0.16;
  p.add(arrow(p, s, 0), color, { glow: 0.7 }, [at, y, 0.07]);
  p.add(arrow(p, s, 0.028), ENAMEL, 'gloss', [at, y, 0.085]);
  p.box(0.12, 0.2, 0.1, IRON, [0, y, 0.05], { finish: 'gloss' });
  p.words(name.toUpperCase(), W - TIP - 0.2, H - 0.14, [at - s * TIP / 2, y, 0.13], { color, glow: 0.45, limit: 40 });
}

function model(p) {
  p.cyl(0.16, 0.2, 0.14, IRON, [0, 0.07, 0], { finish: 'gloss', seg: 12 });
  p.cyl(0.05, 0.06, 3, IRON, [0, 1.55, 0], { finish: 'gloss', seg: 10 });
  for (const y of [0.17, 0.52, 3.03]) p.cyl(0.085, 0.085, 0.05, BRASS, [0, y, 0], { finish: 'gloss', seg: 10 });
  p.ball(0.11, '#ffd9a0', [0, 3.17, 0], { finish: { glow: 2 }, detail: [10, 8] });
  WAYS.forEach((way, i) => board(p, way, TOP - i * EACH));
  return p;
}

export function create(hub) {
  const { app } = hub, { ui } = app, { h, icon } = ui, batch = app.use('core.batch'), lamp = prop => `hub.post:${prop.id}`;
  app.props.model('hub:fingerpost', {
    build(kit, data, prop) {
      if (!prop) return model(batch.parts(kit)).build();
      app.voxels.emitter(lamp(prop), [prop.x + Math.sin(prop.yaw) * 0.7, prop.y + 2.8, prop.z + Math.cos(prop.yaw) * 0.7], LAMP);
      return batch.put(prop, () => model(batch.parts(kit)), 'fingerpost');
    },
    dispose(view, prop) { if (prop) { batch.drop(prop.id); app.voxels.emitter(lamp(prop), null); } },
    use() { panel.open(); },
  });

  // ── the way ─────────────────────────────────────────────────────────────
  let off = null, timer = 0, to = null;
  function clear() { off?.(); off = to = null; clearInterval(timer); }
  const pointOf = way => { const m = app.store.get('world')?.marks?.[way.mark]?.[way.n ?? 0]; return m ? [m.x, m.y + way.up, m.z] : null; };
  /** Hangs the mark over a place and says how to get there; words: for somebody who does not stand at the post, `instead` as for a toast. */
  function lead(way, words = null, instead = null) {
    ui.closeAll();
    clear();
    const at = pointOf(way), shell = app.tryUse('shell'), until = performance.now() + MOST_MS;
    if (!at || !shell?.marker) { ui.toast(words ? `You find it in ${way.name}.` : `Take the stairs to the ${way.side} of the coin.`); return; }
    off = shell.marker({ id: 'hub.post', at, label: way.name, kind: 'goal' });
    to = way;
    ui.toast(words ?? `Take the stairs to the ${way.side} of the coin, then follow the mark.`, instead ? { instead } : {});
    app.audio.play('ui:confirm');
    timer = setInterval(() => { if (performance.now() > until || Math.hypot(app.player.x - at[0], app.player.z - at[2]) < THERE) clear(); }, LOOK_MS);
  }
  app.bus.on('world:leave', clear);
  hub.lead = lead;                                                      // a door under the name of a game leads there too (life/knock.js) ...
  hub.ledTo = () => to?.id ?? null;                                     // ... unless somebody is on a way they have chosen themselves

  const panel = ui.panel({
    id: 'hub.post', title: 'Where to?', icon: 'signpost', size: 'md', when: hub.inCity,
    mount(el) {
      const far = way => { const at = pointOf(way); return at ? `${Math.round(Math.hypot(at[0] - app.player.x, at[2] - app.player.z) / 5) * 5} m` : ''; };
      el.append(h('div.list.hub-post', null, ...WAYS.map(way => h('button.item', { style: { '--way': way.color }, onclick: () => lead(way) },
        h('span.hub-post-arm', { 'aria-hidden': 'true' }, icon(way.side === 'left' ? 'arrow-left' : 'arrow-right', 20)),
        h('span.item-main', null, h('span.item-title', null, way.name), h('br'), h('span.item-sub', null, way.line)), h('span.item-sub.num', null, far(way))))));
    },
  });
  return {};
}
