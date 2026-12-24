// The High Board: 24 x 10 metres of dark enamel under the terrace. Ida has the top line, nine people have the rest. One picture, one frame, one row of bulbs:
// three draw calls, however full it is. Owner: W13.1.
import { PROP, QUARTERS } from '../../shared/ids.js';
import { BOARD, PLACES } from '../../shared/defs/journal.js';

const SIZE = [24, 10], PX = 2048 / SIZE[0], W = 2048, H = Math.round(SIZE[1] * PX);       // metres, pixels to a metre, pixels
const TOP = 0.27;                                    // part of the height that belongs to Ida
const COLS = 3, ROWS = PLACES / COLS, EDGE = 44;
const ROLL_MS = 900, FRAME_MS = 80, SEEN = 120;      // a new line rolls in; the picture is painted again so often meanwhile; not when nobody is near
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PAINT = { back: '#0d1020', plate: '#141830', line: '#2b2f4c', paper: '#f5ecdd', dim: '#8d8799', bulb: '#ffd27a', off: '#262a44' };
const SIGN = "'Bungee', 'Arial Black', sans-serif", SMALL = "'Barlow', 'Segoe UI', sans-serif", SCREEN = "'VT323', monospace";

export function createBoard(hunt) {
  const { app } = hunt, { THREE } = app.engine;

  // ── the picture ─────────────────────────────────────────────────────────
  function panes(g, x, y, size, got) {                                    // the window of the coin, a pane as large as half of it
    const gap = size * 0.1, one = (size - gap) / 2;
    QUARTERS.forEach((q, i) => {
      g.fillStyle = got.includes(q.id) ? q.color : PAINT.off;
      g.fillRect(x + (i % 2) * (one + gap), y + (i > 1 ? one + gap : 0), one, one);
    });
  }
  function fitted(g, text, width) {
    if (g.measureText(text).width <= width) return text;
    let t = text;
    while (t.length > 1 && g.measureText(`${t}…`).width > width) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  }
  /** What the three letters look like at a moment of the roll: one after the other they come to rest. */
  function rolled(text, k, seed) {
    return k >= 1 ? text : [...text].map((c, i) => (k > (i + 1) / (text.length + 0.4) ? c : LETTERS[(seed + i * 7 + Math.floor(k * 11) * 5) % 26])).join('');
  }

  function paint(g, rows, since) {
    const top = H * TOP, cw = (W - EDGE * 2) / COLS, rh = (H - top - 26) / ROWS;
    g.fillStyle = PAINT.back; g.fillRect(0, 0, W, H);
    g.fillStyle = PAINT.plate; g.fillRect(0, 0, W, top);
    g.fillStyle = PAINT.bulb; g.fillRect(0, top - 5, W, 5);
    g.textBaseline = 'middle'; g.textAlign = 'left';

    g.fillStyle = PAINT.bulb; g.font = `150px ${SIGN}`;
    const mid = top / 2 + 4;
    g.fillText('1', EDGE + 8, mid);
    g.fillStyle = PAINT.paper; g.fillText('IDA', EDGE + 190, mid);
    panes(g, EDGE + 600, mid - 74, 142, QUARTERS.map(q => q.id));
    g.textAlign = 'right';
    g.fillStyle = PAINT.bulb; g.font = `62px ${SIGN}`; g.fillText('THE HIGH BOARD', W - EDGE, mid - 32);
    g.fillStyle = PAINT.dim; g.font = `600 46px ${SMALL}`; g.fillText('Four panes make a window', W - EDGE, mid + 38);
    g.textAlign = 'left';

    for (let i = 0; i < PLACES; i++) {
      const col = Math.floor(i / ROWS), x = EDGE + col * cw, y = top + 10 + (i % ROWS) * rh, my = y + rh / 2, r = rows[i];
      if (i % ROWS) { g.fillStyle = PAINT.line; g.fillRect(x, y, cw - 46, 2); }
      if (col && !(i % ROWS)) { g.fillStyle = PAINT.line; g.fillRect(x - 36, y + 22, 2, rh * ROWS - 34); }
      g.fillStyle = r ? PAINT.bulb : PAINT.dim; g.font = `100px ${SCREEN}`;
      g.fillText(String(i + 2), x + (i + 2 > 9 ? -18 : 6), my);
      if (!r) {
        g.fillStyle = PAINT.off;
        for (let d = 0; d < 3; d++) { g.beginPath(); g.arc(x + 122 + d * 88, my, 11, 0, 7); g.fill(); }
        continue;
      }
      g.fillStyle = PAINT.paper; g.font = `104px ${SIGN}`;
      const name = !!r.name && r.name.toUpperCase() !== r.initials;
      g.fillText(rolled(r.initials, since(i), i * 3), x + 74, my - (name ? 16 : -4));
      if (name) { g.fillStyle = PAINT.dim; g.font = `600 34px ${SMALL}`; g.fillText(fitted(g, r.name, 320), x + 78, my + 58); }
      panes(g, x + cw - 46 - 134, my - 67, 134, r.quarters);
      if (r.finale) { g.strokeStyle = PAINT.bulb; g.lineWidth = 6; g.strokeRect(x + cw - 46 - 145, my - 78, 156, 156); }
    }
    if (!rows.length) {                                                   // the one message of an empty board, across the empty lines
      const y = top + (H - top) / 2;
      g.fillStyle = PAINT.back; g.fillRect(W * 0.12, y - 92, W * 0.76, 184);
      g.strokeStyle = PAINT.bulb; g.lineWidth = 5; g.strokeRect(W * 0.12, y - 92, W * 0.76, 184);
      g.fillStyle = PAINT.bulb; g.font = `76px ${SIGN}`; g.textAlign = 'center';
      g.fillText("NOBODY YET. YOU'VE GOT NEXT.", W / 2, y + 4, W * 0.72);
    }
  }

  // ── the thing ───────────────────────────────────────────────────────────
  const rowsNow = () => app.store.get('state')?.[BOARD] ?? [];
  const same = (a, b) => !!a && !!b && a.initials === b.initials && a.name === b.name;

  app.props.model(PROP.board, {
    build(kit, data, prop) {
      const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(SIZE[0] - 0.5, SIZE[1] - 0.5), kit.mat({ own: true, map, rough: 0.45, glow: '#ffffff', glowPower: 0.85 }));
      face.position.set(0, SIZE[1] / 2, 0.13);
      const trim = kit.mat({ color: '#a2762b', rough: 0.4, metal: 0.7 }), [w, t] = SIZE, bar = 0.3;
      const frame = kit.join(kit.group(kit.box(w, bar, 0.26, trim, [0, bar / 2, 0.13]), kit.box(w, bar, 0.26, trim, [0, t - bar / 2, 0.13]),
        kit.box(bar, t, 0.26, trim, [-w / 2 + bar / 2, t / 2, 0.13]), kit.box(bar, t, 0.26, trim, [w / 2 - bar / 2, t / 2, 0.13])));
      const count = 36, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), kit.mat({ color: PAINT.bulb, glow: true, glowPower: 1.5 }), count * 2), m = new THREE.Matrix4();
      for (let i = 0; i < count; i++) for (const j of [0, 1]) bulbs.setMatrixAt(i * 2 + j, m.setPosition(-w / 2 + 0.35 + i * (w - 0.7) / (count - 1), j ? t - bar / 2 : bar / 2, 0.27));
      const all = kit.group(face, frame, bulbs), view = kit.group(all);
      view.traverse(o => { o.castShadow = false; });
      const rows = prop ? rowsNow() : [];
      view.userData.board = { all, g, map, rows, start: rows.map(() => 0), until: 0, painted: 0 };
      paint(g, rows, () => 1);
      return view;
    },
    update(view, prop) {
      const b = view.userData.board, now = performance.now(), rows = rowsNow(), eye = app.engine.camera.position;
      // It hangs on a wall: whoever is behind it, up on the terrace, never sees it and does not pay for it.
      b.all.visible = (eye.x - prop.x) * Math.sin(prop.yaw) + (eye.z - prop.z) * Math.cos(prop.yaw) > 0;
      if (rows !== b.rows) {
        const { x, y, z } = app.engine.camera.position, roll = hunt.flashes() && !hunt.calm() && Math.hypot(x - prop.x, y - prop.y, z - prop.z) < SEEN;
        b.start = rows.map((r, i) => (same(r, b.rows[i]) ? 0 : now));
        b.rows = rows;
        b.until = now + (roll ? ROLL_MS + FRAME_MS : 0);
        b.roll = roll;
        b.painted = 0;
      }
      if (b.painted > b.until || (b.painted && now - b.painted < FRAME_MS)) return;      // still: it costs nothing
      b.painted = b.roll && now <= b.until ? now : Infinity;
      paint(b.g, rows, i => (b.painted === Infinity || !b.start[i] ? 1 : Math.min(1, (now - b.start[i]) / ROLL_MS)));
      b.map.needsUpdate = true;
    },
    dispose(view) { view.userData.board.map.dispose(); },
  });
}
