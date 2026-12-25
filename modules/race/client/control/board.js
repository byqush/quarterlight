// The start sign, the table of the best times beside it, and the same table as a page. Both show what the room says and nothing else: an empty table says that it is empty. Owner: W14.4.
import { MSG, PROP, STATE } from '../../shared/ids.js';
import { clock, medalOf } from '../../shared/track.js';
import { LINES, MEDALS, MEDAL_NAMES } from '../../shared/defs/control.js';
import { TITLES } from '../../shared/defs/tracks.js';
import { DRIVERS } from '../../shared/defs/drivers.js';
import { medalIcon } from './result.js';

const PX = 170;                              // canvas pixels per metre
const INK = '#0b0d1a', PAPER = '#f5ecdd', DIM = '#c6bdb6', EMBER = '#ff7a3d', BULB = '#ffd27a', PHOSPHOR = '#8ff5df', IRON = '#2b2740', TEAL = '#38d6c4';
const METAL = { gold: '#ffc24d', silver: '#cfd4e2', bronze: '#d08a55' };
const SIGN = 'Bungee', TIGHT = '"Barlow Condensed"', SCREEN = 'VT323';
const SCREEN_AT = { sign: [3.86, 2.06, 2.24], table: [2.3, 2.14, 1.62] };      // width, height, middle
const LINES_SHOWN = 5;
const RESTS = 1500;                          // ms the sign takes no press after a race has put somebody before it: the one too many was meant for the way out
const FACES = ['600 38px "Barlow Condensed"', '700 38px "Barlow Condensed"', '400 38px Bungee', '400 38px VT323'];

export function createBoards(race) {
  const { app } = race, { ui } = app, { h } = ui;
  let fonts = 0;                             // goes up when the letters have arrived, and everything is painted once more
  Promise.all(FACES.map(f => document.fonts.load(f, 'A0'))).then(() => { fonts++; }, () => {});
  const stateOf = key => app.store.get('state')?.[key] ?? null;
  let awake = 0;
  app.bus.on('race:run', ({ run, why }) => { if (!run && why) awake = performance.now() + RESTS; });

  // ── painting ────────────────────────────────────────────────────────────
  function text(g, s, x, y, { font = TIGHT, px = 40, color = PAPER, align = 'left', wide = Infinity, weight = font === TIGHT ? 700 : 400 } = {}) {
    let size = px;
    g.font = `${weight} ${size}px ${font}`;
    const w = g.measureText(s).width;
    if (w > wide) g.font = `${weight} ${size = Math.max(12, px * wide / w)}px ${font}`;
    g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
    g.fillText(s, x, y);
  }
  /** The road from above, so that one sees from the other side of the yard what one gets into. */
  function drawRoad(g, track, x, y, w, hh) {
    const r = track?.ribbon;
    if (!r) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < r.count; i++) { x0 = Math.min(x0, r.px[i]); x1 = Math.max(x1, r.px[i]); z0 = Math.min(z0, r.pz[i]); z1 = Math.max(z1, r.pz[i]); }
    const k = Math.min(w / (x1 - x0), hh / (z1 - z0)), ox = x + (w - (x1 - x0) * k) / 2, oz = y + (hh - (z1 - z0) * k) / 2;
    const at = i => [ox + (r.px[i] - x0) * k, oz + (r.pz[i] - z0) * k];
    g.lineJoin = g.lineCap = 'round';
    for (const [width, color] of [[17, 'rgba(255, 122, 61, 0.22)'], [8, EMBER], [2.5, '#ffd9bd']]) {
      g.beginPath();
      for (let i = 0; i < r.count; i += 2) { const [px, pz] = at(i); if (i) g.lineTo(px, pz); else g.moveTo(px, pz); }
      if (r.closed) g.closePath();
      g.lineWidth = width; g.strokeStyle = color; g.stroke();
    }
    const gate = track.gates[0], gx = ox + (gate.x - x0) * k, gz = oz + (gate.z - z0) * k;
    g.fillStyle = BULB; g.beginPath(); g.arc(gx, gz, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(gx, gz, 5, 0, Math.PI * 2); g.fill();
  }

  /** What the sign says about this moment: [words, colour]. It counts people, not the drivers of the house. */
  function news(id) {
    let best = null;
    for (const r of race.races()) if (r.track === id && r.phase !== 'done' && (!best || best.phase === 'run')) best = r;
    if (!best) return ["YOU'VE GOT NEXT", BULB];
    if (best.phase === 'run') { const n = best.racers.filter(r => !r.ms && !r.out && !r.house).length; return [`${n} OUT THERE. YOU'VE GOT NEXT`, PHOSPHOR]; }
    const s = Math.max(0, Math.ceil((best.goAt - race.now()) / 1000));
    return [best.phase === 'open' ? `${best.racers.filter(r => !r.house).length} ON THE GRID. GO IN ${s}` : `GO IN ${s}`, TEAL];
  }
  function paintSign(g, w, hh, id, [words, color], top) {
    const track = race.track(id), wide = w * 0.47;
    g.fillStyle = INK; g.fillRect(0, 0, w, hh);
    drawRoad(g, track, 30, 30, w * 0.41, hh * 0.68);
    const x = w * 0.5;
    if (track) text(g, track.closed && track.laps > 1 ? `${track.laps} LAPS` : `${Math.round(track.length).toLocaleString('en')} M`, x, hh * 0.17, { font: SIGN, px: 58, wide });
    text(g, LINES[id] ?? '', x, hh * 0.33, { px: 42, color: DIM, wide, weight: 600 });
    if (top) { text(g, 'BEST TIME', x, hh * 0.49, { px: 27, color: BULB }); text(g, `${top.initials || top.name} ${clock(top.ms)}`, x, hh * 0.62, { font: SCREEN, px: 66, color: PHOSPHOR, wide }); }
    else text(g, 'NO TIME YET', x, hh * 0.56, { font: SCREEN, px: 58, color: PHOSPHOR, wide });
    g.fillStyle = color; g.fillRect(0, hh * 0.79, w, hh * 0.21);
    text(g, words, w / 2, hh * 0.9, { font: SIGN, px: 44, color: INK, align: 'center', wide: w * 0.94 });
  }
  function paintTable(g, w, hh, id, top) {
    g.fillStyle = '#071512'; g.fillRect(0, 0, w, hh);
    if (!top?.length) {
      text(g, 'NOBODY YET', w / 2, hh * 0.4, { font: SCREEN, px: 72, color: PHOSPHOR, align: 'center' });
      text(g, "YOU'VE GOT NEXT", w / 2, hh * 0.58, { font: SCREEN, px: 54, color: BULB, align: 'center' });
      return;
    }
    const row = hh / (LINES_SHOWN + 0.4), track = race.track(id);
    for (let i = 0; i < LINES_SHOWN; i++) {
      const y = row * (i + 0.7), r = top[i], medal = r && track ? medalOf(track, r.ms) : '';
      text(g, String(i + 1), 18, y, { font: SCREEN, px: 58, color: r ? BULB : '#2c5a52' });
      if (!r) { text(g, '- - -', 66, y, { font: SCREEN, px: 50, color: '#2c5a52' }); continue; }
      text(g, r.initials || r.name.slice(0, 3).toUpperCase(), 58, y, { font: SCREEN, px: 62, color: PHOSPHOR, wide: 92 });
      if (medal) { g.fillStyle = METAL[medal]; g.beginPath(); g.arc(170, y, 9, 0, Math.PI * 2); g.fill(); }
      text(g, clock(r.ms), w - 16, y, { font: SCREEN, px: 60, color: PAPER, align: 'right' });
    }
  }

  // ── models ──────────────────────────────────────────────────────────────
  function screen(kit, [w, hh, y], z) {
    const { THREE } = kit, canvas = document.createElement('canvas');
    canvas.width = Math.round(w * PX); canvas.height = Math.round(hh * PX);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), kit.mat({ map, rough: 0.35, glow: '#ffffff', glowPower: 0.8, own: true }));
    face.position.set(0, y, z);
    return { face, map, canvas, g: canvas.getContext('2d') };
  }
  function title(kit, words, wide, size, y, z) {
    const s = kit.sign(words, { color: PAPER, size, glow: 0 }), [w] = s.userData.size;
    s.scale.setScalar(Math.min(1, wide / w));
    s.position.set(0, y, z);
    return s;
  }
  const bulbs = (kit, body, w, y, z, n) => { const lamp = kit.mat({ color: '#ffe2a6', glow: true, glowPower: 1.7 }); for (let i = 0; i < n; i++) body.add(kit.ball(0.05, lamp, [(i / (n - 1) - 0.5) * w, y, z])); };
  /** The back: planks from the hoardings of the yard and two struts. From the grid and the road one sees nothing else of it. wide, high, y: of the screen it covers. */
  function backside(kit, body, wide, high, y, z) {
    const wood = [kit.mat({ color: '#a8713f', rough: 0.9 }), kit.mat({ color: '#8a5830', rough: 0.9 })], n = Math.round(high / 0.36), step = high / n;
    for (let i = 0; i < n; i++) body.add(kit.box(wide - (i * 7 % 3) * 0.05, step - 0.035, 0.05, wood[i % 2], [(i * 5 % 3 - 1) * 0.02, y - high / 2 + (i + 0.5) * step, z]));
    for (const x of [-0.3, 0.3]) body.add(kit.box(0.13, high + 0.1, 0.07, wood[1], [x * wide, y, z - 0.055]));
  }
  const nameOf = id => (race.track(id)?.title ?? TITLES[id] ?? 'RACE').toUpperCase();
  /** Paints when what it shows has changed, and looks for that four times a second. */
  function refresh(view, prop, t, read, paint) {
    const u = view.userData;
    if (t - u.seen < 0.25 && u.key) return;
    u.seen = t;
    const now = read(prop.data.track), key = JSON.stringify([fonts, now]);
    if (key === u.key) return;
    u.key = key;
    paint(u.g, u.canvas.width, u.canvas.height, prop.data.track, ...now);
    u.map.needsUpdate = true;
  }
  const readSign = id => [news(id), stateOf(STATE.top(id))?.[0] ?? null], readTable = id => [stateOf(STATE.top(id))];

  app.props.model(PROP.board, {
    build(kit, data) {
      const iron = kit.mat({ color: IRON, rough: 0.4 }), brass = kit.mat({ color: '#a27a3f', rough: 0.35, metal: 0.8 }), body = kit.group(), [w, hh, y] = SCREEN_AT.sign, s = screen(kit, SCREEN_AT.sign, 0.075);
      for (const x of [-2.08, 2.08]) body.add(kit.box(0.2, 4.1, 0.24, iron, [x, 2.05, -0.05]), kit.box(0.5, 0.14, 0.7, brass, [x, 0.07, -0.05]));
      body.add(kit.box(w + 0.18, hh + 0.18, 0.16, iron, [0, y, -0.02]), kit.box(4.6, 0.86, 0.44, kit.mat({ color: '#c4501f', rough: 0.3 }), [0, 3.74, 0]), kit.box(4.66, 0.07, 0.5, brass, [0, 3.3, 0]), kit.box(4.66, 0.07, 0.5, brass, [0, 4.18, 0]));
      backside(kit, body, w + 0.1, hh + 0.1, y, -0.13);
      bulbs(kit, body, 4.3, 3.36, 0.27, 17); bulbs(kit, body, 4.3, 4.12, 0.27, 17);
      // The button everybody wants to press.
      body.add(kit.box(0.62, 0.92, 0.42, iron, [0, 0.46, 0.42]), kit.box(0.7, 0.08, 0.5, brass, [0, 0.95, 0.42]), kit.cyl(0.21, 0.24, 0.07, brass, [0, 1.02, 0.42], 20), kit.cyl(0.15, 0.17, 0.1, kit.mat({ color: '#ff4f7b', glow: true, glowPower: 1.1 }), [0, 1.09, 0.42], 20));
      const back = title(kit, nameOf(data.track), 4.2, 0.72, 3.74, -0.232); back.rotation.y = Math.PI;          // people in the yard see the sign from behind
      const view = kit.group(kit.join(body), title(kit, nameOf(data.track), 4.2, 0.72, 3.74, 0.232), back, s.face);
      view.userData = { ...s, key: '', seen: -1, reach: 14 };
      paintSign(s.g, s.canvas.width, s.canvas.height, data.track, ["YOU'VE GOT NEXT", BULB], null);
      return view;
    },
    update: (view, prop, dt, t) => refresh(view, prop, t, readSign, paintSign),
    use: prop => (performance.now() < awake ? null : app.props.use(prop.id)),
    dispose(view) { view.userData.map.dispose(); },
  });

  app.props.model(PROP.records, {
    build(kit, data) {
      const iron = kit.mat({ color: IRON, rough: 0.4 }), brass = kit.mat({ color: '#a27a3f', rough: 0.35, metal: 0.8 }), body = kit.group(), [w, hh, y] = SCREEN_AT.table, s = screen(kit, SCREEN_AT.table, 0.085);
      for (const x of [-1.24, 1.24]) body.add(kit.box(0.12, 3.1, 0.2, iron, [x, 1.55, 0]), kit.box(0.3, 0.1, 0.5, brass, [x, 0.05, 0]));
      body.add(kit.box(w + 0.2, hh + 0.14, 0.14, iron, [0, y, 0]), kit.box(2.6, 0.42, 0.26, kit.mat({ color: '#17786d', rough: 0.3 }), [0, 2.93, 0]), kit.box(2.6, 0.05, 0.3, brass, [0, 3.16, 0]), kit.box(2.6, 0.05, 0.3, brass, [0, 0.46, 0]));
      backside(kit, body, w + 0.1, hh + 0.05, y, -0.1);
      const view = kit.group(kit.join(body), title(kit, 'BEST TIMES', 2.4, 0.44, 2.93, 0.142), s.face);
      view.userData = { ...s, key: '', seen: -1, reach: 9 };
      paintTable(s.g, s.canvas.width, s.canvas.height, data.track, null);
      return view;
    },
    update: (view, prop, dt, t) => refresh(view, prop, t, readTable, paintTable),
    use(prop) { ui.closeAll(); page.open(prop.data.track); },
    dispose(view) { view.userData.map.dispose(); },
  });

  // ── the page ────────────────────────────────────────────────────────────
  const page = ui.panel({
    id: 'race.times', title: 'Best times', icon: 'timer', size: 'md',
    mount(root, first) {
      let on = true, asked = '';
      const tracks = [...race.layout().tracks.values()], tabs = h('div.tabs', { role: 'tablist' }), body = h('div.race-times'), buttons = new Map();
      for (const { id, title: name } of tracks) { const b = h('button', { type: 'button', role: 'tab', onclick: () => show(id) }, name); buttons.set(id, b); tabs.append(b); }
      if (tracks.length > 1) root.append(tabs);
      root.append(body);
      async function show(id) {
        asked = id;
        for (const [key, b] of buttons) b.setAttribute('aria-selected', String(key === id));
        let next;
        try { next = table(id, await app.net.request(MSG.board, { track: id })); } catch (err) { next = [h('p.race-times-empty', null, err.message)]; }
        if (on && asked === id) body.replaceChildren(...next);
      }
      const start = buttons.has(first) ? first : tracks[0]?.id;
      if (start) show(start); else body.append(h('p.race-times-empty', null, 'There is no track in this world yet.'));
      return () => { on = false; };
    },
  });
  function table(id, { medals, won = [], mine, old = 0, top, beaten = [] }) {
    const me = app.store.get('me'), medal = ms => (medals ? medalOf({ medals }, ms) : '');
    const row = r => h('li', { class: mine && r.rank === mine.rank ? 'is-me' : '' }, h('span.race-times-n', null, String(r.rank)), h('b', null, r.initials), h('span.race-times-name', null, r.name), medals ? medalIcon(h, medal(r.ms)) : h('span'), h('span.race-times-t', null, clock(r.ms)));
    const rows = top.map(row);
    if (mine && !top.some(r => r.rank === mine.rank)) rows.push(h('li.race-times-gap', { 'aria-hidden': 'true' }), row({ ...mine, name: me?.name ?? 'You', initials: me?.initials ?? '' }));
    return [
      medals ? h('ul.race-times-medals', { 'aria-label': 'Medals' }, MEDALS.map(m => h('li', { class: won.includes(m) || mine && mine.ms <= medals[m] ? 'is-won' : '' }, medalIcon(h, m), h('span', null, MEDAL_NAMES[m]), h('b', null, clock(medals[m]))))) : null,
      rows.length ? h('ol.race-times-rows', null, rows) : h('p.race-times-empty', null, 'Nobody has finished on this road yet. YOU\u2019VE GOT NEXT.'),
      old ? h('p', null, `This road has been laid anew. Your ${clock(old)} was driven on the old one, so it is off the table. Medals stay yours.`) : null,
      race.track(id)?.house ? h('section.race-times-crew', null, h('h3', null, 'Drivers of the house'), h('p', null, 'Come in ahead of one of them once, with a medal, and the horn of that cart is yours.'),
        h('ul', null, DRIVERS.map(d => { const has = beaten.includes(d.id); return h('li', { class: has ? 'is-won' : '' }, h('i', { style: { background: d.color }, 'aria-hidden': 'true' }), h('b', null, d.name), h('span', null, d.trade), h('em', null, has ? `Beaten. You have ${d.hoot}.` : 'Not yours yet')); }))) : null,
    ].filter(Boolean);
  }
  return { records: id => page.open(id) };
}
