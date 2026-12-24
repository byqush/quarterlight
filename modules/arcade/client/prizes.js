// The prize counter and the prizes: what can be won stands there as it is, with its price in tickets beside it. Owner: W16.4.
// The shop itself is the economy's: E asks the server, which opens it (server/prizes.js).
import { PROP, TICKET } from '../shared/ids.js';
import { PRIZES } from '../shared/defs/prizes.js';
import { points } from './lib.js';
import { CLOTHES } from './scores/clothes.js';
import { KEEPSAKES, keepsake } from './scores/keepsakes.js';
import { INK, plates, print } from './scores/plates.js';

const SEEN = 34;                       // metres from which the figures and the price tags are drawn
const TOP = 1.1;                       // the counter
const SKIN = '#cdb9a5';
/** What stands on the counter, from left to right, and what the three figures behind it wear. */
const SHELF = [['squeaker', -1.72], ['last-saucer', -0.81], ['second-cup', -0.42], ['moth-lamp', 0.42], ['tram-bottle', 0.81], ['small-hall', 1.68]];
const FIGURES = [{ x: -1.2, turn: 0.16, wears: ['paper-crown', 'rosette'] }, { x: 0, turn: 0, wears: ['house-crown'], up: -0.17 }, { x: 1.24, turn: 2.5, wears: ['headset', 'backpack-cabinet'] }];
const HANGS = ['goldfish', [0.6, 2.13, 0.02]];

const prize = name => PRIZES.find(p => p.id === `arcade:${name}`);

export function create({ app }) {
  const { THREE } = app.engine;

  // ── print ───────────────────────────────────────────────────────────────
  /** A ticket in the colours of the house; its two ends are bitten. */
  function stub(g, x, y, h, color) {
    const w = h * 1.7;
    g.fillStyle = color; g.fillRect(x, y - h / 2, w, h);
    g.fillStyle = INK.paper;
    for (const bx of [x, x + w]) { g.beginPath(); g.arc(bx, y, h * 0.2, 0, Math.PI * 2); g.fill(); }
    g.fillRect(x + w * 0.3, y - h * 0.09, w * 0.4, h * 0.18);
    return w;
  }
  function price(g, tickets, right, y, size) {
    const words = points(tickets);
    print(g, words, right, y, size, INK.dark, { align: 'right' });
    stub(g, right - g.measureText(words).width - size * 1.3, y - size * 0.02, size * 0.56, INK.rose);
  }
  const folded = words => { const all = words.split(' '); if (words.length < 14) return [words]; let at = 1; while (at < all.length - 1 && all.slice(0, at + 1).join(' ').length <= words.length / 2 + 1) at++; return [all.slice(0, at).join(' '), all.slice(at).join(' ')]; };
  const tag = item => (g, w, h) => {
    g.fillStyle = INK.paper; g.fillRect(0, 0, w, h);
    g.fillStyle = INK.rose; g.fillRect(0, 0, w, h * 0.05);
    const rows = folded(item.title), size = h * 0.235;
    rows.forEach((r, i) => print(g, r, w / 2, h * (rows.length > 1 ? 0.19 : 0.29) + i * size, size, INK.dark, { align: 'center', wide: w * 0.94 }));
    const big = h * 0.38, words = points(item.data.tickets);
    g.font = `700 ${big}px "Barlow Condensed"`;
    price(g, item.data.tickets, w / 2 + (g.measureText(words).width + big * 1.3) / 2, h * 0.79, big);
  };
  const list = items => (g, w, h) => {
    g.fillStyle = INK.paper; g.fillRect(0, 0, w, h);
    g.fillStyle = INK.rose; g.fillRect(0, 0, w, h * 0.05);
    items.forEach((item, i) => {
      const y = h * (items.length > 1 ? 0.3 + i * 0.44 : 0.52), size = h * 0.27;
      g.font = `700 ${size}px "Barlow Condensed"`;
      print(g, item.title, w * 0.04, y, size, INK.dark, { wide: w * 0.9 - g.measureText(points(item.data.tickets)).width - size * 1.5 });
      price(g, item.data.tickets, w * 0.96, y, size * 1.1);
    });
  };
  const head = (g, w, h) => {
    g.fillStyle = '#3a1024'; g.fillRect(0, 0, w, h);
    g.strokeStyle = INK.brass; g.lineWidth = h * 0.05; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
    print(g, 'PRIZES', w * 0.33, h * 0.54, h * 0.66, INK.bulb, { font: 'Bungee', weight: 400, align: 'center' });
    print(g, 'FOR TICKETS', w * 0.94, h * 0.34, h * 0.32, INK.paper, { align: 'right' });
    print(g, 'COINS STAY IN YOUR POCKET', w * 0.94, h * 0.69, h * 0.21, INK.dim, { align: 'right' });
  };
  const label = (g, w, h) => {
    g.fillStyle = INK.paper; g.fillRect(0, 0, w, h);
    print(g, 'NOTHING HERE IS USEFUL.', w / 2, h * 0.36, h * 0.46, INK.dark, { font: 'VT323', weight: 400, align: 'center', wide: w * 0.94 });
    print(g, 'I CHECKED. IDA', w / 2, h * 0.74, h * 0.38, '#6d5f55', { font: 'VT323', weight: 400, align: 'center' });
  };

  // ── the counter ─────────────────────────────────────────────────────────
  function furniture(kit) {
    const velvet = kit.mat({ color: '#6b2040', rough: 0.85 }), dark = kit.mat({ color: '#2a1424', rough: 0.7 }), wood = kit.mat({ color: '#5a3426', rough: 0.7 }), brass = kit.mat({ color: '#b98a45', metal: 0.75, rough: 0.33 });
    const lamp = kit.mat({ color: '#ffd98f', glow: true, glowPower: 1.3 }), out = kit.group();
    out.add(kit.box(3.9, 0.12, 0.62, dark, [0, 0.06, 0.16]), kit.box(3.86, 0.9, 0.58, velvet, [0, 0.57, 0.16]), kit.box(4, 0.07, 0.8, wood, [0, TOP - 0.035, 0.12]), kit.box(4.02, 0.03, 0.03, brass, [0, TOP - 0.045, 0.525]), kit.box(3.9, 0.03, 0.02, brass, [0, 0.14, 0.462]));
    for (let i = 0; i <= 26; i++) out.add(kit.box(0.05, 0.84, 0.03, velvet, [-1.82 + i * 0.14, 0.57, 0.455], { bevel: 0.012 }));           // buttoned folds
    for (const x of [-1.93, -0.66, 0.66, 1.93]) out.add(kit.box(0.1, 1, 0.07, wood, [x, 0.55, 0.46]), kit.box(0.06, 0.05, 0.02, brass, [x, 0.98, 0.5]));
    out.add(kit.box(3.96, 1.9, 0.05, kit.mat({ color: '#351a33', rough: 0.85 }), [0, 1.6, -0.66]), kit.box(3.9, 0.5, 0.42, dark, [0, 0.25, -0.44]));            // the wall behind, and the step the figures stand on
    for (const x of [-1.96, 1.96]) out.add(kit.box(0.09, 2.55, 0.1, wood, [x, 1.28, -0.62]), kit.box(0.09, 0.09, 0.62, wood, [x, 2.52, -0.34]));
    for (let i = 0; i < 7; i++) out.add(kit.box(0.02, 1.32, 0.012, brass, [-1.5 + i * 0.5, 1.78, -0.63], { bevel: 0 }));
    out.add(kit.box(4.02, 0.07, 0.72, wood, [0, 2.585, -0.33]), kit.box(3.94, 0.03, 0.03, brass, [0, 2.6, 0.03]));
    for (let i = 0; i <= 18; i++) out.add(kit.ball(0.024, lamp, [-1.89 + i * 0.21, 2.55, 0.055]));
    for (const x of [-1.2, 0, 1.2]) out.add(kit.cyl(0.1, 0.13, 0.035, brass, [x, 2.535, -0.24], 14), kit.cyl(0.095, 0.095, 0.014, lamp, [x, 2.512, -0.24], 14));
    const [, [hx, hy, hz]] = HANGS;                                                     // the hook the goldfish hangs from
    out.add(kit.tube([[hx, 2.56, hz - 0.12], [hx, hy + 0.1, hz - 0.05], [hx, hy + 0.02, hz + 0.02], [hx, hy + 0.05, hz + 0.05]], 0.008, brass));
    out.add(kit.cyl(0.05, 0.075, 0.045, brass, [0.17, TOP + 0.03, 0.4], 14), kit.ball(0.014, brass, [0.17, TOP + 0.066, 0.4]), kit.cyl(0.08, 0.08, 0.012, dark, [0.17, TOP + 0.006, 0.4], 14));      // a bell nobody minds
    return out;
  }
  /** A thing on the counter, no higher and no wider than its place. */
  function good(kit, name, x) {
    const object = keepsake(kit, name), box = new THREE.Box3().setFromObject(object), size = box.getSize(new THREE.Vector3()), k = Math.min(0.36 / size.y, 0.36 / Math.max(size.x, size.z)), holder = kit.group(object);
    object.position.y = -box.min.y;
    holder.position.set(x, TOP, 0.12); holder.scale.setScalar(k); holder.rotation.y = x * -0.12;
    return holder;
  }
  function dressed(names) {
    const worn = Object.fromEntries(names.map(prize).map(p => [p.slot, { id: p.id, c: p.data.colors, f: null }])), figure = app.avatars.create({ mannequin: true, skin: SKIN, worn });
    figure.motion({ mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 });
    figure.update(0.25);
    return figure;
  }

  function build(kit) {
    const view = kit.group(), stuff = furniture(kit), figures = [], tags = [{ w: 1.9, h: 0.26, at: [0, 2.395, 0.045], paint: head }, { w: 1.12, h: 0.24, at: [0, 0.54, 0.478], paint: label }];
    for (const [name, x] of SHELF) { stuff.add(good(kit, name, x)); tags.push({ w: 0.35, h: 0.23, at: [x, 0.94, 0.54], lean: 0.08, paint: tag(prize(name)) }); }
    for (const { x, turn, wears, up = 0 } of FIGURES) {
      try {
        const figure = dressed(wears);
        figure.object.position.set(x, 0.32 + up, -0.32); figure.object.rotation.y = Math.PI + turn;
        figures.push(figure); view.add(figure.object);
      } catch (err) { app.log.error('a figure of the prize counter could not be dressed', err); }
      tags.push({ w: 0.62, h: wears.length > 1 ? 0.2 : 0.14, at: [x, TOP + (wears.length > 1 ? 0.1 : 0.07), 0.3], lean: 0.3, paint: list(wears.map(prize)) });
    }
    try {
      const figure = dressed([HANGS[0]]), held = figure.anchor('handR')?.children[0];
      figures.push(figure);
      if (held) { held.visible = true; held.position.set(...HANGS[1]); held.rotation.set(0, 0.25, 0); held.scale.setScalar(1.15); view.add(held); }
      tags.push({ w: 0.34, h: 0.19, at: [HANGS[1][0], 1.53, 0.06], paint: tag(prize(HANGS[0])) });
    } catch (err) { app.log.error('the goldfish of the prize counter could not be hung up', err); }
    const body = kit.join(stuff), cards = plates(app, tags);
    body.traverse(o => { if (o.isMesh && o.material.transparent) { o.renderOrder = 4; o.castShadow = false; } });
    view.add(body, cards);
    view.userData = { figures, cards, near: true };
    return view;
  }

  return {
    api: { prizes: PRIZES },
    start() {
      for (const [id, def] of Object.entries(CLOTHES)) app.avatars.piece(id, def);
      const economy = app.tryUse('economy');
      for (const name of KEEPSAKES) economy?.look?.(name === 'ticket' ? TICKET : `arcade:${name}`, kit => kit.join(keepsake(kit, name)));
      app.props.model(PROP.counter, {
        build,
        update(view, prop) {
          const u = view.userData, at = app.engine.camera.position, near = Math.hypot(at.x - prop.x, at.z - prop.z) < SEEN;
          if (near === u.near) return;
          u.near = near; u.cards.visible = near;
          for (const f of u.figures) f.object.visible = near;
        },
        dispose(view) { for (const f of view.userData.figures) f.dispose(); },
      });
    },
  };
}
