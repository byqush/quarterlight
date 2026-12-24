// The tray beside the bell of the office, and the letter out of it, held up so that one can read it. Which letter it is, the server decides (server/raid/tray.js).
// Nothing here leans: Sterling Grist would not have it any other way. The lamp over the tray burns for whoever has not read everything that lies in it. Owner: L19.
import { PROP } from '../../shared/ids.js';
import { every } from '../lib.js';

const ENAMEL = '#8d8799', DEEP = '#4b4656', DARK = '#2b2736', PALE = '#dddbe4', LAMP = '#dfe6f5', OFF = '#3b3745';           // the greys of raid/meter.js
const PAPER = '#eceaf0', INK = '#20243a', LINE = '#a7a3b3';
const TITLE = 'Chief Continuity Officer, Amalgamated Amusements';
const AWAY = 3.8, LONGEST_MS = 90000, FADE_MS = 200;                                                    // metres from the tray, and how long somebody may read
const W = 288, H = 400;                       // of the painted sheet in the tray
const TILT = 0.44;                            // radians it leans towards the reader

/** His signature in single strokes, letter by letter, on a line at 0. It is drawn leaning by LEAN degrees, every letter by the same. */
const LEAN = 10, NAME = [
  'M47 -68C44 -80 35 -86 26 -86C14 -86 6 -78 6 -66C6 -42 50 -52 50 -23C50 -8 40 0 27 0C14 0 5 -6 1 -18',
  'M68 -68L68 -10C68 -3 71 0 75 0C79 0 83 -4 86 -9M59 -41L80 -41',
  'M86 -9C90 -15 96 -18 102 -20C110 -22 114 -26 113 -32C112 -38 107 -41 103 -41C95 -41 90 -32 90 -20C90 -8 96 0 105 0C111 0 115 -4 118 -9',
  'M118 -9C122 -18 125 -30 126 -41L126 0M126 -24C129 -35 136 -42 145 -39',
  'M153 -86L153 -10C153 -3 156 0 160 0C164 0 167 -4 169 -9',
  'M169 -9C173 -18 175 -30 176 -41L176 -10C176 -3 179 0 182 0C186 0 189 -4 191 -9M177 -60L177 -59.5',
  'M191 -9C195 -18 197 -30 198 -41L198 0M198 -22C201 -34 207 -41 214 -41C221 -41 223 -36 223 -28L223 -10C223 -3 226 0 229 0C232 0 235 -4 237 -9',
  'M237 -9C240 -14 241 -18 242 -22M270 -35C266 -40 261 -41 257 -41C247 -41 242 -31 242 -20C242 -8 248 0 256 0C263 0 269 -6 270 -14M270 -41L270 16C270 30 262 36 253 36C246 36 241 33 238 27',
  'M359 -68C355 -80 346 -86 336 -86C319 -86 310 -66 310 -42C310 -16 319 0 336 0C350 0 360 -11 361 -34L342 -34',
  'M370 -9C374 -18 377 -30 378 -41L378 0M378 -24C381 -35 388 -42 397 -39',
  'M399 -9C403 -18 405 -30 406 -41L406 -10C406 -3 409 0 412 0C416 0 419 -4 421 -9M407 -60L407 -59.5',
  'M421 -9C422 -10 423 -11 424 -12M446 -34C443 -40 439 -41 435 -41C429 -41 425 -37 425 -31C425 -18 448 -24 447 -10C446 -2 439 0 435 0C429 0 425 -2 422 -8',
  'M462 -68L462 -10C462 -3 465 0 469 0C473 0 477 -4 480 -9M453 -41L474 -41',
].join('');

export function createLetter(folk) {
  const { app } = folk, { THREE } = app.engine, { h } = app.ui;
  let open = null, asking = false, read = null;          // open: { el, prop, from }. read: the news of the tray when its last letter was read

  // ── the sheet ───────────────────────────────────────────────────────────
  function close() {
    if (!open) return;
    const { el } = open;
    open = null;
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), FADE_MS);
  }
  function show(prop, { to, text, n, of }) {
    close();
    const el = h('div.folk-letter', { role: 'status', onclick: close },                                 // a finger on the paper; a mouse goes through it (raid.css)
      h('div.folk-letter-head', null, h('b', null, 'Amalgamated Amusements'), h('span', null, `Letter ${n} of ${of}`)),
      h('p', null, to), ...text.split('\n\n').map(part => h('p', null, part)),
      h('svg', { viewBox: '-1 -92 500 134', role: 'img', 'aria-label': 'Sterling Grist' }, h('path', { d: NAME, transform: `skewX(-${LEAN})` })),
      h('small', null, TITLE));
    app.ui.root.append(el);
    app.audio.play('folk:paper');
    open = { el, prop, from: performance.now() };
    if (n === of) read = prop.data.news;
  }
  const watch = every(250, () => {
    const { prop, from } = open, { player } = app;
    if (Math.hypot(player.x - prop.x, player.y - prop.y, player.z - prop.z) > AWAY || app.ui.anyOpen() || performance.now() - from > LONGEST_MS) close();
  });
  app.engine.onUpdate(dt => { if (open) watch(dt); });
  // While one reads, the same key puts it back, wherever one looks: nobody rings the bell by accident.
  app.interact.add({ id: 'folk:letter', priority: 6, range: 3, at: () => (open ? app.player.eye() : null), label: 'Put it back', run: close });
  app.bus.on('world:leave', close);

  // ── the tray ────────────────────────────────────────────────────────────
  /** The sheet as it lies there: a head, straight lines nobody can read from above, and the signature. */
  function painted() {
    const canvas = document.createElement('canvas'), map = new THREE.CanvasTexture(canvas);
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    g.fillStyle = INK; g.font = '700 16px Barlow, sans-serif'; g.textBaseline = 'middle';
    g.fillText('AMALGAMATED AMUSEMENTS', 30, 38);
    g.fillRect(30, 54, W - 60, 2);
    g.fillStyle = LINE;
    g.fillRect(30, 86, 92, 7);
    for (let i = 0; i < 9; i++) if (i !== 5) g.fillRect(30, 114 + i * 19, i === 4 ? 138 : i === 8 ? 176 : W - 60, 7);
    g.fillRect(30, 356, 170, 5);
    g.setTransform(0.36, 0, 0.36 * Math.tan(-LEAN * Math.PI / 180), 0.36, 32, 336);
    g.strokeStyle = INK; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
    g.stroke(new Path2D(NAME));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    return map;
  }

  app.props.model(PROP.tray, {
    build(kit, data) {
      const m = color => kit.mat({ color, rough: 0.34 }), deep = m(DEEP), dark = m(DARK), enamel = m(ENAMEL), y = data.stand ? 1 : 0;         // one finish, so one draw call
      const leaning = kit.group(
        kit.box(0.5, 0.025, 0.62, enamel, [0, 0, 0]), kit.box(0.025, 0.07, 0.62, deep, [-0.26, 0.02, 0]), kit.box(0.025, 0.07, 0.62, deep, [0.26, 0.02, 0]), kit.box(0.545, 0.07, 0.025, deep, [0, 0.02, 0.31]),
        ...[0.021, 0.034, 0.047].map(up => kit.box(0.4, 0.011, 0.555, m(PALE), [0, up, 0.01], { bevel: 0 })),                                   // sheets, one exactly on the other
      );
      const map = painted(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.555), kit.mat({ own: true, map, rough: 0.8 })), at = [0, y + 0.18, 0.13];
      leaning.position.set(...at); leaning.rotation.x = TILT;
      sheet.rotation.x = TILT - Math.PI / 2;
      sheet.position.set(0, at[1] + Math.cos(TILT) * 0.054 - Math.sin(TILT) * 0.01, at[2] + Math.sin(TILT) * 0.054 + Math.cos(TILT) * 0.01);
      const body = kit.join(kit.group(
        leaning, kit.box(0.44, 0.03, 0.5, dark, [0, y + 0.015, 0.1]), kit.box(0.36, 0.2, 0.05, dark, [0, y + 0.12, -0.06]), kit.box(0.05, 0.36, 0.04, dark, [0, y + 0.19, -0.2]), kit.cyl(0.012, 0.012, 0.08, dark, [0, y + 0.6, -0.18], 8),
        ...(data.stand ? [kit.cyl(0.26, 0.32, 0.06, dark, [0, 0.03, 0]), kit.cyl(0.06, 0.06, 0.92, dark, [0, 0.5, 0]), kit.box(0.7, 0.05, 0.6, dark, [0, 0.975, 0.05])] : []),
      ));
      const card = kit.sign('PLEASE READ', { color: '#f5ecdd', back: DEEP, size: 0.2, font: 'barlow' }), on = kit.mat({ color: LAMP, glow: LAMP, glowPower: 1.6 }), off = kit.mat({ color: OFF, rough: 0.34 }), lamp = kit.ball(0.034, off, [0, y + 0.65, -0.18]);
      card.position.set(0, y + 0.46, -0.16);
      sheet.castShadow = lamp.castShadow = false;
      const view = kit.group(body, sheet, card, lamp);
      view.userData = { near: [sheet, card, lamp], body, lamp, on, off, map };
      return view;
    },
    /** Only the lamp depends on the news, and update looks at it. */
    data() {},
    /** Like the bell it stands in a room at the back of a house: from the street it costs nothing. */
    update(view, prop) {
      const u = view.userData, d = Math.hypot(app.player.x - prop.x, app.player.z - prop.z), mat = read === prop.data.news ? u.off : u.on;
      u.body.visible = d < 26;
      for (const part of u.near) part.visible = d < 13;
      if (u.lamp.material !== mat) u.lamp.material = mat;
    },
    async use(prop) {
      if (asking) return;                                                  // a second press before the first letter is there must not take out the next one
      asking = true;
      try { const letter = await app.props.use(prop.id); if (app.props.get(prop.id)) show(prop, letter); } finally { asking = false; }
    },
    dispose(view) { view.userData.map.dispose(); },
  });

  return { close };
}
