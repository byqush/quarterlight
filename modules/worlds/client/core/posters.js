// Six posters for the six worlds of the house. Five of them are rooms: a miniature from outside would show a wall, so their picture is painted.
// posterOf(card) -> paint(g, w, h) or null. Everything is drawn on a sheet of 480 by 270.

const W = 480, H = 270, TAU = Math.PI * 2;
/** Always the same dice, so a poster looks the same tomorrow. */
const dice = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

function brush(g) {
  const b = {
    rect(color, x, y, w, h) { g.fillStyle = color; g.fillRect(x, y, w, h); },
    down(x, y, h, ...colors) { const f = g.createLinearGradient(x, y, x, y + h); colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c)); return f; },
    poly(color, ...p) { g.fillStyle = color; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); },
    oval(color, x, y, rx, ry = rx) { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); },
    glow(color, x, y, r, power = 1) {
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, color); f.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = power; g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
    },
    line(color, width, ...p) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); },
    /** Somebody seen from behind; x is the middle, y the ground, s the height. */
    person(x, y, s, shirt = '#1f7a5c', legs = '#2a1f33') {
      b.rect(legs, x - s * 0.13, y - s * 0.36, s * 0.11, s * 0.36); b.rect(legs, x + s * 0.02, y - s * 0.36, s * 0.11, s * 0.36);
      b.rect(shirt, x - s * 0.18, y - s * 0.68, s * 0.36, s * 0.36);
      b.oval('#2b1a1c', x, y - s * 0.83, s * 0.17);
    },
  };
  return b;
}

const POSTERS = {
  // The rows, the screen, the moon in it, and a street that goes on behind the picture.
  'picture-house'(g, b) {
    b.rect('#17070d', 0, 0, W, H);
    for (let i = 0; i < 24; i++) b.rect(i % 2 ? '#6d1420' : '#8c1c28', i * 20, 0, 20, 214);
    b.rect('#c98a2b', 88, 20, 304, 178); b.rect('#17070d', 98, 30, 284, 158);
    for (let i = 0; i < 24; i++) { b.oval('#ffd98a', 94 + i * 12.7, 25, 2.2); b.oval('#ffd98a', 94 + i * 12.7, 193, 2.2); }
    b.rect(b.down(0, 34, 150, '#23262c', '#6d727a', '#b9bdc2'), 102, 34, 276, 150);
    b.oval('#f4f2ea', 292, 72, 24); b.oval('#d6d4cc', 284, 66, 5); b.oval('#d6d4cc', 299, 79, 6); b.oval('#d6d4cc', 300, 62, 3);
    b.poly('#3b3f46', 102, 50, 168, 82, 168, 150, 102, 184); b.poly('#2e3138', 378, 60, 322, 92, 322, 150, 378, 184);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { if (dice(r * 3 + c) > 0.3) b.rect('#e9e7de', 112 + c * 18, 80 + r * 24 + c * 4, 8, 11 - c); if (dice(r * 3 + c + 40) > 0.4) b.rect('#e9e7de', 330 + c * 15, 104 + r * 20 - c * 5, 7, 10); }
    b.poly('#8b8f96', 168, 150, 322, 150, 378, 184, 102, 184); b.poly('#d7d9dc', 236, 150, 254, 150, 268, 184, 222, 184);
    b.person(245, 172, 40, '#565a61', '#2b2e34');
    b.glow('#aab4c8', 240, 110, 210, 0.32);
    for (let row = 0; row < 3; row++) for (let i = -1; i < 13; i++) { const s = 34 + row * 7, x = 240 + (i - 5.8) * (s + 5) + (row % 2) * 12, y = 202 + row * 22; g.fillStyle = ['#4a0f1a', '#380b15', '#22070e'][row]; g.beginPath(); g.roundRect(x, y, s, 60, 9); g.fill(); }
  },
  // Morning on the left, night on the right, and one hand across all of it.
  'round-the-clock'(g, b) {
    const sky = g.createLinearGradient(0, 0, W, 0);
    ['#f6b98a', '#8cc4ec', '#4f8fd0', '#e0704a', '#3a2358', '#0c1030'].forEach((c, i) => sky.addColorStop(i / 5, c));
    b.rect(sky, 0, 0, W, H);
    for (let i = 0; i < 40; i++) b.oval('#fff4d8', 360 + dice(i) * 120, dice(i + 50) * 120, 0.5 + dice(i + 90) * 1.1);
    b.oval('#fff0c0', 92, 66, 17); b.glow('#ffcf80', 92, 66, 70, 0.7); b.oval('#f2ecd8', 412, 58, 13); b.oval('#1b1a40', 418, 54, 12);
    for (let i = 0; i < 9; i++) { const x = i * 58 - 14, h = 34 + dice(i + 7) * 42; b.rect(['#c4533a', '#d99a3c', '#7e3b46'][i % 3], x, 150 - h, 52, h + 20); for (let k = 0; k < 6; k++) b.rect(i > 4 ? '#ffd98a' : '#4b3a4a', x + 8 + (k % 3) * 14, 158 - h + (k > 2 ? 18 : 0), 7, 10); }
    b.oval('#2a2348', 240, 218, 236, 74); b.oval('#d99a3c', 240, 214, 232, 71); b.oval('#efe0d0', 240, 212, 222, 67); b.oval('#2c2a58', 240, 210, 98, 28);
    for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, k = i % 5 ? 0.95 : 0.87; b.line('#2a2348', i % 5 ? 1.2 : 3.4, 240 + Math.cos(a) * 214 * k, 212 + Math.sin(a) * 64 * k, 240 + Math.cos(a) * 214, 212 + Math.sin(a) * 64); }
    for (let i = 0; i < 18; i++) b.oval('#ffd98a', 240 + (dice(i + 200) - 0.5) * 170, 210 + (dice(i + 230) - 0.5) * 38, 1);
    b.poly('#ff6b3d', 232, 210, 248, 214, 372, 243, 366, 249, 236, 218); b.oval('#ff6b3d', 240, 212, 10, 5);
    b.person(330, 238, 54);
  },
  // A room, a table, on it the room, on it a table.
  'model-room'(g, b) {
    const room = (x, y, s, deep) => {
      const at = (px, py) => [x + px * s, y + py * s], p = (color, ...q) => b.poly(color, ...q.reduce((o, v, i) => (i % 2 ? o : [...o, ...at(v, q[i + 1])]), []));
      p('#1f4a3f', -1, -0.56, 1, -0.56, 0.62, -0.36, -0.62, -0.36);
      p('#3b2430', -0.62, -0.36, 0.62, -0.36, 0.62, 0.06, -0.62, 0.06);
      p('#5a2f2c', -1, -0.56, -0.62, -0.36, -0.62, 0.06, -1, 0.56); p('#6b382f', 1, -0.56, 0.62, -0.36, 0.62, 0.06, 1, 0.56);
      p('#c07238', -0.62, 0.06, 0.62, 0.06, 1, 0.56, -1, 0.56);
      p('#e0a03c', -0.45, 0.1, 0.45, 0.1, 0.72, 0.52, -0.72, 0.52); p('#a5325a', -0.41, 0.12, 0.41, 0.12, 0.65, 0.49, -0.65, 0.49);
      for (const side of [-1, 1]) { p('#efd9a8', side * 0.55, -0.32, side * 0.47, -0.32, side * 0.47, 0.03, side * 0.55, 0.03); p('#d8bd86', side * 0.92, -0.46, side * 0.76, -0.4, side * 0.76, 0.22, side * 0.92, 0.38); }
      p('#4c2a22', -0.36, 0.1, 0.36, 0.1, 0.42, 0.2, -0.42, 0.2); p('#33191a', -0.42, 0.2, 0.42, 0.2, 0.42, 0.24, -0.42, 0.24);
      for (const side of [-1, 1]) p('#33191a', side * 0.4, 0.24, side * 0.34, 0.24, side * 0.34, 0.42, side * 0.4, 0.42);
      b.glow('#ffc97a', x, y - 0.2 * s, s * 0.7, 0.4);
      if (deep) { const [ix, iy] = at(0, -0.03); b.rect('#17101f', ix - 0.31 * s, iy - 0.18 * s, 0.62 * s, 0.355 * s); room(ix, iy, s * 0.3, deep - 1); }
    };
    room(240, 128, 262, 3);
    b.person(150, 262, 108);
  },
  // White, and one line of flowers where somebody went.
  'desire-lines'(g, b) {
    b.rect(b.down(0, 0, 150, '#a9b6d6', '#e6dbe2', '#fbe9dc'), 0, 0, W, 160);
    g.fillStyle = '#efe6e4'; g.beginPath(); g.moveTo(0, 138); g.bezierCurveTo(90, 104, 180, 122, 260, 128); g.bezierCurveTo(330, 100, 420, 104, W, 132); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    b.rect('#7b4a52', 357, 74, 6, 40); b.oval('#e88ba0', 346, 70, 23, 13); b.oval('#f2a0b0', 372, 66, 25, 15); b.oval('#f7b5c0', 358, 56, 21, 12);
    g.fillStyle = '#fbf7f4'; g.beginPath(); g.moveTo(0, 170); g.bezierCurveTo(120, 140, 300, 172, W, 146); g.lineTo(W, H); g.lineTo(0, H); g.fill();
    const way = t => [70 + t * 262 + Math.sin(t * 5.4) * 74 * (1 - t * 0.6), 276 - t * 150 + Math.sin(t * 3) * 6];
    for (let i = 0; i < 420; i++) {
      const t = 0.98 - i / 420 * 0.98, [x, y] = way(t), s = 1 - t * 0.78, across = (dice(i) - 0.5) * 46 * s, up = (dice(i + 500) - 0.5) * 13 * s;
      b.line('#5f9a5a', 1.6 * s, x + across, y + up, x + across, y + up - 9 * s);
      b.oval(['#ff6b3d', '#ffc24d', '#e0486e', '#6a5bd0', '#2fb5a0'][Math.floor(dice(i + 900) * 5)], x + across, y + up - 10 * s, 3.5 * s);
    }
    const [x, y] = way(0.8);
    b.poly('rgba(110,120,170,0.28)', x - 5, y, x + 6, y, x - 40, y + 14, x - 52, y + 13);
    b.person(x, y + 2, 38);
  },
  // Wet glass, lights that run, one seat still free.
  'night-bus'(g, b) {
    b.rect(b.down(0, 0, H, '#0b0d2a', '#2a1c4a', '#6a2f52'), 0, 0, W, H);
    for (let i = 0; i < 11; i++) { const x = i * 48 - 14, h = 60 + dice(i + 3) * 88; b.rect(i % 2 ? '#14122e' : '#1b1638', x, 190 - h, 46, h); for (let k = 0; k < 15; k++) if (dice(i * 20 + k) > 0.45) b.rect(dice(i + k) > 0.3 ? '#ffc86a' : '#7fd8d0', x + 7 + (k % 3) * 13, 198 - h + Math.floor(k / 3) * 17, 7, 9); }
    for (const [x, y, r, c] of [[96, 146, 44, '#ff8a4a'], [212, 120, 34, '#2fd0c0'], [330, 150, 52, '#ff4f7a'], [408, 112, 30, '#ffc24d'], [264, 166, 30, '#ffc24d']]) { b.glow(c, x, y, r, 0.75); b.oval('rgba(255,240,210,0.5)', x, y, r * 0.16); }
    for (let i = 0; i < 90; i++) { const x = dice(i + 60) * W, y = dice(i + 160) * 190, l = 7 + dice(i + 260) * 20; b.line('rgba(200,220,255,0.38)', 1, x, y, x - l * 0.7, y + l * 0.55); }
    b.rect('#f0cf86', 0, 0, W, 26); b.rect('#17121c', 0, 26, W, 9); b.rect('#17121c', 0, 184, W, 9); b.rect('#c23a28', 0, 193, W, 77); b.rect('#f1e2c4', 0, 200, W, 5);
    for (const x of [-6, 230, 466]) { b.rect('#17121c', x, 26, 20, 166); b.rect('#f1e2c4', x + 6, 26, 8, 166); }
    for (const x of [70, 150, 316, 396]) { b.rect('#c23a28', x, 20, 5, 26); g.strokeStyle = '#f7ecd4'; g.lineWidth = 4; g.strokeRect(x - 6.5, 46, 18, 17); }
    for (const [x, c] of [[36, '#5a2c2a'], [142, '#5a2c2a'], [282, '#5a2c2a'], [388, '#5a2c2a']]) { g.fillStyle = c; g.beginPath(); g.roundRect(x, 158, 74, 130, 12); g.fill(); g.fillStyle = '#1f7a62'; g.beginPath(); g.roundRect(x + 7, 166, 60, 120, 8); g.fill(); b.oval('#d99a3c', x + 37, 178, 3); }
    b.rect('#e0684a', 157, 134, 44, 30); b.oval('#2b1a1c', 179, 122, 19);
    b.glow('#ffd98a', 240, 0, 260, 0.22);
  },
  // Looking up the well: every gallery smaller, every one lighter, somebody halfway between two of them.
  'light-library'(g, b) {
    b.rect('#2a0f12', 0, 0, W, H);
    const books = ['#8c2f2a', '#c9783a', '#2f6b58', '#d9a94a', '#4a3a78', '#7a2440'];
    for (let ring = 0; ring < 7; ring++) {
      const k = 0.74 ** ring, cx = 240, cy = 150 - (1 - k) * 62, rx = 330 * k, ry = 210 * k, n = 72;
      b.oval(['#5a2a1c', '#643020', '#6e3a26', '#7a462e', '#8a5638', '#a06a46', '#c08a5c'][ring], cx, cy, rx, ry);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, out = 0.965, inn = 0.83 + dice(i + ring * 90) * 0.05, a2 = a + TAU / n * 0.82, at = (t, r) => [cx + Math.cos(t) * rx * r, cy + Math.sin(t) * ry * r];
        b.poly(books[Math.floor(dice(i * 3 + ring * 31) * 6)], ...at(a, out), ...at(a2, out), ...at(a2, inn), ...at(a, inn));
      }
      b.oval('#3a1a14', cx, cy, rx * 0.8, ry * 0.8);
      for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, x = cx + Math.cos(a) * rx * 0.785, y = cy + Math.sin(a) * ry * 0.785; b.glow('#ffb54a', x, y, 34 * k, 0.6); b.oval('#ffe3a0', x, y, 5.5 * k, 4.5 * k); }
    }
    b.oval('#fff3d0', 240, 97, 32, 20); b.glow('#ffe6b0', 240, 97, 150, 0.9);
    g.save(); g.translate(282, 190); g.rotate(0.24); b.person(0, 34, 72); b.rect('#1f7a5c', -25, -22, 9, 28); b.rect('#1f7a5c', 15, -38, 9, 30); g.restore();
    for (let i = 0; i < 7; i++) { const x = 130 + dice(i + 700) * 220, y = 70 + dice(i + 720) * 130, s = 5 + dice(i + 740) * 6; b.poly('#f7ecd4', x - s, y - s * 0.5, x, y, x + s, y - s * 0.6, x + s, y + s * 0.3, x, y + s * 0.9, x - s, y + s * 0.4); }
  },
};

export function posterOf(card) {
  const paint = card.stage && Object.hasOwn(POSTERS, card.slug) ? POSTERS[card.slug] : null;
  return paint && ((g, w, h) => { g.save(); g.scale(w / W, h / H); paint(g, brush(g)); g.restore(); });
}
