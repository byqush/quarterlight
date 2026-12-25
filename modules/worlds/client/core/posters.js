// Fourteen posters, one for every open world of the house (shared/house.js). A miniature from outside shows a wall or a roof of them, so their picture is painted:
// what one sees there from the best place, and somebody in it.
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
  // Ida's coin in the evening, the city around it, and somebody at the railing who has just arrived.
  overglass(g, b) {
    b.rect(b.down(0, 0, 200, '#2a1c4a', '#7a3a5e', '#e0704a', '#ffb06a'), 0, 0, W, 205);
    for (let i = 0; i < 26; i++) b.oval('#fff4d8', dice(i + 3) * W, dice(i + 44) * 70, 0.5 + dice(i + 80));
    for (const [x, y, r] of [[92, 34, 52], [170, 22, 40], [392, 30, 60], [330, 48, 34]]) b.oval('rgba(255,140,90,0.28)', x, y, r, r * 0.2);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 13; i++) {
      const x = i * 40 - 16 + row * 14, h = (row ? 34 : 62) + dice(i * 3 + row * 50) * (row ? 40 : 56);
      b.rect(row ? '#2a1838' : '#4a2548', x, 206 - h, 36, h);
      for (let k = 0; k < 9; k++) if (dice(i * 9 + k + row * 200) > 0.45) b.rect(dice(k + i) > 0.25 ? '#ffc86a' : '#ff8a5a', x + 6 + (k % 3) * 10, 214 - h + Math.floor(k / 3) * 13, 5, 7);
    }
    b.rect('#1d1230', 0, 196, W, 74); b.oval('#5b2f4a', 240, 206, 210, 20); b.oval('#e8804a', 240, 206, 120, 9);
    b.glow('#ffb04a', 240, 116, 170, 0.6);
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; b.oval('#c98a2b', 240 + Math.cos(a) * 88, 116 + Math.sin(a) * 88, 5.5); }
    b.oval('#e8b04a', 240, 116, 88); b.oval('#5d3a22', 240, 116, 78);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; b.oval('#fff0c0', 240 + Math.cos(a) * 68, 116 + Math.sin(a) * 68, 3.4); }
    g.fillStyle = '#d9a94a'; g.beginPath(); g.arc(240, 92, 28, Math.PI, 0); g.fill();
    b.rect('#d9a94a', 212, 97, 26, 26); b.rect('#d9a94a', 242, 97, 26, 26); b.rect('#d9a94a', 212, 128, 26, 28); b.rect('#fff3cf', 242, 128, 26, 28); b.rect('#d9a94a', 206, 161, 68, 6);
    b.glow('#ffe6a0', 255, 142, 44, 0.8);
    b.rect('#120c20', 0, 214, W, 6); b.rect('#120c20', 0, 248, W, 5);
    for (let x = 4; x < W; x += 12) b.rect('#120c20', x, 218, 3, 32);
    b.rect('#8a4a4a', 0, 252, W, 18);
    b.person(128, 266, 84);
  },
  // Down the red carpet: chandeliers above, a row of lit screens on either side.
  tuppenny(g, b) {
    b.rect('#1a0a12', 0, 0, W, H);
    const cx = 240, cy = 112, at = (x, y, k) => [cx + x * k, cy + y * k];
    for (let i = 0; i < 9; i++) { const k = 0.72 ** i, n = 0.72 ** (i + 1); b.poly(i % 2 ? '#5a3a1c' : '#3a1220', ...at(-250, -190, k), ...at(250, -190, k), ...at(250, -190, n), ...at(-250, -190, n)); }
    for (const s of [-1, 1]) {
      b.poly('#7a1826', ...at(s * 290, -190, 1), ...at(s * 250, -190, 0.06), ...at(s * 250, 170, 0.06), ...at(s * 290, 170, 1));
      b.poly('#a5682c', ...at(s * 290, -60, 1), ...at(s * 250, -60, 0.06), ...at(s * 250, -10, 0.06), ...at(s * 290, -14, 1));
      b.poly(s < 0 ? '#ff4f7b' : '#38d6c4', ...at(s * 290, -14, 1), ...at(s * 250, -10, 0.06), ...at(s * 250, -4, 0.06), ...at(s * 290, -3, 1));
      b.glow(s < 0 ? '#ff4f7b' : '#38d6c4', cx + s * 170, cy + 4, 120, 0.4);
    }
    b.poly('#c9a878', ...at(-290, 170, 1), ...at(290, 170, 1), ...at(290, 170, 0.06), ...at(-290, 170, 0.06));
    b.poly('#a81e28', ...at(-150, 170, 1), ...at(150, 170, 1), ...at(150, 170, 0.06), ...at(-150, 170, 0.06));
    for (let i = 0; i < 46; i++) { const k = 0.2 + dice(i + 20) ** 1.6 * 0.8, [x, y] = at((dice(i + 70) - 0.5) * 270, 170, k); b.rect(i % 2 ? '#ffc24d' : '#e8704a', x, y, 7 * k, 3 * k); }
    b.rect('#ffd98a', cx - 25, cy - 20, 50, 26); b.rect('#17070d', cx - 22, cy - 17, 44, 20); b.rect('#ffd98a', cx - 15, cy - 9, 30, 4);
    for (let i = 5; i >= 0; i--) for (const s of [-1, 1]) {
      const k = 0.2 + (5 - i) ** 1.35 * 0.075, [x, y] = at(s * 215, 170, k), w = 78 * k, h = 178 * k;
      b.rect(['#1f6b5c', '#8c2f2a', '#3a3a8c'][i % 3], x - w / 2, y - h, w, h); b.rect('#ffd27a', x - w / 2, y - h, w, h * 0.13);
      b.rect(['#7fe8dc', '#ffb0c4', '#ffe08a'][(i + (s > 0)) % 3], x - w * 0.38, y - h * 0.8, w * 0.76, h * 0.29);
      b.rect('#17070d', x - w / 2, y - h * 0.46, w, h * 0.08); b.oval('#ff6b3d', x - w * 0.18, y - h * 0.47, w * 0.09); b.oval('#ffc24d', x + w * 0.14, y - h * 0.44, w * 0.06);
      b.glow(['#7fe8dc', '#ffb0c4', '#ffe08a'][(i + (s > 0)) % 3], x, y - h * 0.65, w * 1.2, 0.4);
    }
    for (const k of [0.24, 0.46, 0.92]) {
      const [x, y] = at(0, -96, k);
      b.line('#c98a2b', 2.4 * k, x, y - 90 * k, x, y); b.oval('#c98a2b', x, y, 74 * k, 13 * k); b.oval('#5a3a1c', x, y - 2 * k, 62 * k, 8 * k);
      for (let i = 0; i < 9; i++) b.oval('#fff0c0', x + (i - 4) * 17 * k, y + (5 + 7 * Math.cos((i - 4) / 4 * 1.4)) * k, 4.6 * k, 6.5 * k);
      b.glow('#ffc97a', x, y, 130 * k, 0.6);
    }
    b.person(212, 262, 92);
  },
  // Head down in the loop, and the road goes on.
  chutes(g, b) {
    b.rect(b.down(0, 0, 230, '#1d1440', '#6a2f62', '#e0604a', '#ffb066'), 0, 0, W, H);
    for (let i = 0; i < 30; i++) b.oval('#fff4d8', dice(i + 11) * W, dice(i + 31) * 90, 0.5 + dice(i + 61));
    for (let i = 0; i < 12; i++) { const x = i * 44 - 20, h = 26 + dice(i + 17) * 44; b.rect('#3a1c44', x, 206 - h, 40, h + 20); for (let k = 0; k < 6; k++) if (dice(i * 7 + k) > 0.5) b.rect('#ffc86a', x + 6 + (k % 3) * 11, 213 - h + Math.floor(k / 3) * 12, 5, 6); }
    b.rect('#241433', 0, 204, W, 66);
    for (const x of [128, 240, 352]) { b.line('#2a1638', 7, x, 210, x, 60); b.line('#2a1638', 3, x, 180, x + (240 - x) * 0.5 + 20, 90); }
    const road = (color, width, draw) => { g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'butt'; g.beginPath(); draw(); g.stroke(); };
    const away = () => { g.moveTo(262, 212); g.bezierCurveTo(350, 214, 392, 188, 494, 120); }, loop = () => g.ellipse(240, 118, 104, 96, 0, 0, TAU), come = () => { g.moveTo(-20, 262); g.bezierCurveTo(80, 250, 150, 218, 262, 214); };
    for (const draw of [away, loop, come]) { road('#ffc24d', 40, draw); road('#38d6c4', 34, draw); road('#33224c', 28, draw); }
    g.save(); g.setLineDash([12, 16]); for (const draw of [away, loop, come]) road('#ffe6b0', 3, draw); g.restore();
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; b.oval('#ffe3a0', 240 + Math.cos(a) * 126, 118 + Math.sin(a) * 118, 2.6); }
    const cart = (x, y, turn, s, color, shirt) => {
      g.save(); g.translate(x, y); g.rotate(turn); g.scale(s, s);
      b.rect(shirt, -9, -39, 18, 20); b.oval('#2b1a1c', 0, -47, 9); b.rect('#ffd27a', -10, -49, 20, 3);
      g.fillStyle = color; g.beginPath(); g.moveTo(-34, -25); g.lineTo(36, -25); g.quadraticCurveTo(34, -4, 18, -4); g.lineTo(-20, -4); g.quadraticCurveTo(-32, -4, -34, -25); g.fill();
      b.rect('#fff3e0', -37, -28, 76, 5); b.oval('#17121c', -18, -4, 8); b.oval('#17121c', 18, -4, 8); b.oval('#ffc24d', -18, -4, 3); b.oval('#ffc24d', 18, -4, 3); b.oval('#fff3cf', 36, -17, 4);
      g.restore();
    };
    for (let i = 0; i < 7; i++) { const a = -1.05 + i * 0.09, r = 62 + i % 3 * 9; b.line('rgba(255,240,210,0.6)', 2, 240 + Math.cos(a) * r, 118 + Math.sin(a) * r, 240 + Math.cos(a + 0.3) * r, 118 + Math.sin(a + 0.3) * r); }
    cart(206, 41, Math.PI + 0.33 * -1, 1.05, '#f1e8dc', '#1f7a5c');
    cart(76, 236, -0.16, 1.35, '#ff5a3d', '#6a5bd0');
    b.glow('#ffb066', 240, 118, 190, 0.22);
  },
  // From the edge of the Pit: light on the floor, three machines, and one who is already down there.
  breakers(g, b) {
    b.rect(b.down(0, 0, 130, '#1c1238', '#5a1f3e', '#c4502e'), 0, 0, W, 140);
    for (let i = 0; i < 14; i++) { const x = i * 36 - 10, h = 18 + dice(i + 21) * 34; b.rect(['#2a1426', '#381a2a', '#22101f'][i % 3], x, 92 - h, 34, h + 20); }
    for (const [x, s] of [[58, 1], [422, -1]]) { b.rect('#17101f', x - 3, 12, 6, 92); b.rect('#17101f', x - 24, 6, 48, 15); for (let i = 0; i < 3; i++) b.oval('#fff3cf', x - 15 + i * 15, 13, 5); b.poly('rgba(255,240,200,0.13)', x - 20, 16, x + 20, 16, x + s * 260, 250, x + s * 70, 250); }
    b.oval('#3a2230', 240, 150, 262, 74); b.oval('#17101a', 240, 154, 246, 66); b.rect('#17101a', -6, 154, 492, 64); b.oval('#17101a', 240, 218, 246, 62);
    for (let i = 0; i < 36; i++) { const a = Math.PI + (i + 0.1) / 36 * Math.PI, z = a + Math.PI / 58, p = (t, r) => [240 + Math.cos(t) * 254 * r, 151 + Math.sin(t) * 70 * r]; b.poly(i % 2 ? '#ff8a2a' : '#1a1118', ...p(a, 1.03), ...p(z + 0.03, 1.03), ...p(z + 0.06, 0.94), ...p(a + 0.03, 0.94)); }
    for (const [x, y] of [[74, 158], [150, 126], [330, 126], [406, 158]]) { b.rect('#ff9a3a', x - 4, y - 12, 8, 26); b.glow('#ff9a3a', x, y, 40, 0.6); }
    b.oval('#4a3a48', 240, 222, 206, 48); b.oval('#5a4654', 240, 221, 196, 43); g.strokeStyle = '#ffc24d'; g.lineWidth = 4; g.beginPath(); g.ellipse(240, 221, 150, 31, 0, 0, TAU); g.stroke();
    b.glow('#ffe0b0', 240, 214, 170, 0.45);
    const machine = (x, y, s, body, eye) => {
      b.oval('rgba(20,8,16,0.5)', x, y, 24 * s, 6 * s);
      b.rect('#17101a', x - 14 * s, y - 14 * s, 9 * s, 14 * s); b.rect('#17101a', x + 5 * s, y - 14 * s, 9 * s, 14 * s);
      g.fillStyle = body; g.beginPath(); g.roundRect(x - 19 * s, y - 66 * s, 38 * s, 54 * s, [15 * s, 15 * s, 3 * s, 3 * s]); g.fill();
      b.rect(body, x - 31 * s, y - 46 * s, 10 * s, 27 * s); b.rect(body, x + 21 * s, y - 54 * s, 10 * s, 27 * s);
      b.oval('#17101a', x, y - 47 * s, 12 * s); b.oval(eye, x, y - 47 * s, 8 * s); b.rect('#17101a', x - 9 * s, y - 27 * s, 18 * s, 5 * s); b.glow(eye, x, y - 47 * s, 34 * s, 0.7);
    };
    machine(150, 216, 0.95, '#8d8799', '#ff4f5a'); machine(338, 214, 0.95, '#8d8799', '#ff4f5a'); machine(246, 204, 1.2, '#a8a2b4', '#ff4f5a');
    for (let i = 0; i < 8; i++) { const a = -2.6 + i * 0.3; b.line('#ffe3a0', 3, 200 + Math.cos(a) * 12, 178 + Math.sin(a) * 12, 200 + Math.cos(a) * (20 + dice(i) * 14), 178 + Math.sin(a) * (20 + dice(i) * 14)); }
    b.line('#ff5a3d', 6, 199, 224, 206, 182); b.oval('#ffd27a', 206, 180, 7);
    b.person(186, 262, 78);
  },
  // On the drop: the ring over the floor, and nobody's feet on it.
  float(g, b) {
    b.rect(b.down(0, 0, H, '#0b0d2a', '#1d1440', '#4a1f4e'), 0, 0, W, H);
    for (let i = 0; i < 80; i++) b.oval('#e8e4ff', dice(i + 5) * W, dice(i + 105) * 170, 0.5 + dice(i + 205) * 1.1);
    g.strokeStyle = 'rgba(255,120,150,0.3)'; g.lineWidth = 1.5;
    for (const rx of [40, 120, 200, 280]) { g.beginPath(); g.ellipse(240, 190, rx, 220, 0, Math.PI, 0); g.stroke(); }
    for (const y of [40, 96, 150]) { g.beginPath(); g.ellipse(240, y - 60, 330, 70, 0, 0.2, Math.PI - 0.2); g.stroke(); }
    b.poly('rgba(56,214,196,0.2)', 150, 64, 178, 70, 120, 236, 20, 226); b.poly('rgba(255,79,123,0.22)', 330, 64, 302, 70, 360, 236, 462, 226); b.poly('rgba(255,210,122,0.16)', 226, 76, 254, 76, 300, 240, 180, 240);
    b.oval('#38d6c4', 240, 232, 226, 44); b.oval('#141030', 240, 231, 214, 39);
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 18; i++) {
      const c = dice(i + ring * 31 + 7); if (c < 0.5) continue;
      const a = i / 18 * TAU, z = a + TAU / 18 * 0.84, r = 0.34 + ring * 0.22, p = (t, k) => [240 + Math.cos(t) * 208 * k, 231 + Math.sin(t) * 37 * k];
      b.poly(['#ff4f7b', '#38d6c4', '#ffc24d', '#6a5bd0'][Math.floor(c * 97) % 4], ...p(a, r), ...p(z, r), ...p(z, r + 0.18), ...p(a, r + 0.18));
    }
    b.rect('#2a2340', 199, 160, 82, 44); b.rect('#ffc24d', 206, 193, 26, 6); b.rect('#ff6b3d', 238, 193, 12, 6);
    for (const x of [220, 260]) { b.oval('#d8d4e4', x, 176, 13); b.oval('#2a2340', x, 176, 4); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; b.line('#2a2340', 2.4, x, 176, x + Math.cos(a) * 11, 176 + Math.sin(a) * 11); } }
    const ring = (from, to) => { g.strokeStyle = '#2b2446'; g.lineWidth = 19; g.beginPath(); g.ellipse(240, 62, 150, 32, 0, from, to); g.stroke(); g.strokeStyle = '#6a5f92'; g.lineWidth = 2; for (const d of [-9, 9]) { g.beginPath(); g.ellipse(240, 62 + d, 150, 32, 0, from, to); g.stroke(); } for (let i = 0; i < 24; i++) { const a = from + (i + 0.5) / 24 * (to - from); b.oval('#ffd98a', 240 + Math.cos(a) * 150, 62 + Math.sin(a) * 32, 4); } };
    ring(Math.PI, TAU);
    for (const [x, y, s, turn, shirt] of [[118, 176, 62, -0.5, '#ff6b3d'], [352, 168, 66, 0.7, '#38a89a'], [292, 108, 44, 2.6, '#d9a94a'], [186, 112, 44, -2.2, '#a5325a']]) {
      b.oval('rgba(5,3,20,0.4)', x, 238 + (s - 50) * 0.3, s * 0.24, 4);
      g.save(); g.translate(x, y); g.rotate(turn); b.person(0, s * 0.45, s, shirt);
      b.line(shirt, s * 0.1, -s * 0.15, -s * 0.17, -s * 0.42, -s * 0.36); b.line(shirt, s * 0.1, s * 0.15, -s * 0.17, s * 0.42, -s * 0.34); g.restore();
    }
    ring(0, Math.PI);
    b.glow('#ffd98a', 240, 70, 190, 0.35); b.glow('#38d6c4', 240, 232, 220, 0.3);
  },
  // The bench under its lamp, and four doorways that lead into evenings.
  'repair-shop'(g, b) {
    b.rect('#2a1730', 0, 0, W, 60); for (let i = 0; i < 6; i++) b.poly(i % 2 ? '#7a4524' : '#5a321e', 10 + i * 84, 0, 62 + i * 84, 0, 134 + i * 40, 58, 110 + i * 40, 58);
    b.rect('#4a2a4e', 0, 46, W, 44); b.rect('#a5682c', 0, 86, W, 92); for (let i = 0; i < 12; i++) b.rect('#8a5222', i * 42 + 12, 86, 2, 92);
    b.rect(b.down(0, 176, 94, '#b5651f', '#d9822c', '#8a4a1c'), 0, 176, W, 94);
    for (let i = -7; i <= 7; i++) b.line('rgba(70,30,14,0.4)', 1.6, 240 + i * 30, 176, 240 + i * 78, H);
    for (const [x, sign, light, frame] of [[52, '#fff0cf', '#f4d9b4', '#5a2c2a'], [148, '#bff4ec', '#38d6c4', '#1f5a52'], [332, '#ffc4d4', '#ff4f7b', '#6a1c3a'], [428, '#d4e4ff', '#6aa8ff', '#2a3a72']]) {
      b.rect(frame, x - 36, 74, 72, 106); b.rect(b.down(0, 98, 82, light, '#fff4e0'), x - 25, 98, 50, 82);
      b.rect('#c98a2b', x - 41, 66, 82, 27); b.rect(sign, x - 37, 70, 74, 19); b.rect('#3a2030', x - 25, 77, 50, 5);
      for (let i = 0; i < 9; i++) { b.oval('#fff0c0', x - 38 + i * 9.5, 67, 1.9); b.oval('#fff0c0', x - 38 + i * 9.5, 92, 1.9); }
      b.poly('rgba(255,240,215,0.28)', x - 25, 180, x + 25, 180, x + 25 + (240 - x) * 0.34 + 14, 226, x - 25 + (240 - x) * 0.34 - 14, 226); b.glow(light, x, 138, 76, 0.55);
    }
    // what stands behind them: a pier, a street, a machine, a van
    b.rect('#3b6a8c', 27, 142, 50, 14); b.rect('#5a3a2c', 27, 156, 50, 5); for (const x of [34, 50, 66]) b.rect('#5a3a2c', x, 160, 4, 20);
    b.poly('#1f5a52', 125, 180, 125, 122, 138, 112, 138, 180); b.poly('#1f5a52', 171, 180, 171, 118, 158, 128, 158, 180); b.oval('#ffe6a0', 148, 130, 5);
    b.rect('#6a1c3a', 318, 122, 28, 58); b.rect('#fff0cf', 322, 130, 20, 15); b.rect('#ffc24d', 324, 151, 6, 4);
    b.rect('#2a3a72', 407, 138, 42, 30); b.rect('#d4e4ff', 434, 143, 11, 11); b.oval('#17121c', 416, 169, 6); b.oval('#17121c', 441, 169, 6);
    b.line('#17121c', 2, 240, 0, 240, 92); b.poly('#1f7a5c', 230, 90, 250, 90, 268, 110, 212, 110); b.oval('#fff3cf', 240, 111, 10, 5); b.poly('rgba(255,220,150,0.24)', 214, 111, 266, 111, 340, 186, 140, 186);
    b.rect('#e0a04a', 142, 184, 196, 11); b.rect('#7a4524', 142, 195, 196, 5); for (const x of [150, 320]) b.rect('#7a4524', x, 200, 10, 40);
    b.rect('#3a3a4c', 172, 164, 40, 20); b.rect('#7fe8dc', 177, 168, 18, 11); b.oval('#ff6b3d', 203, 174, 3); b.rect('#c23a28', 266, 174, 34, 10); b.rect('#17121c', 278, 169, 10, 5); b.line('#d8d4e4', 3, 226, 183, 250, 178);
    b.glow('#ffcf80', 240, 150, 150, 0.6);
    b.person(240, 268, 88);
  },
  // Out of the gate and up: a gap in the stairs, and somebody over it.
  'proving-stairs'(g, b) {
    b.rect(b.down(0, 0, H, '#241a4a', '#8a3a5a', '#ff9a66'), 0, 0, W, H);
    for (let i = 0; i < 24; i++) b.oval('#fff4d8', dice(i + 9) * W, dice(i + 59) * 80, 0.5 + dice(i + 79));
    for (let i = 0; i < 9; i++) { const x = 150 + i * 40, h = 24 + dice(i + 5) * 40; b.rect('#5a2a50', x, 236 - h, 36, h + 40); }
    g.strokeStyle = '#1d1430'; g.lineWidth = 5; for (const x of [296, 380, 464]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } g.lineWidth = 3; for (const y of [38, 120, 202]) { g.beginPath(); g.moveTo(290, y); g.lineTo(W, y); g.stroke(); } b.line('#1d1430', 2, 296, 120, 380, 38); b.line('#1d1430', 2, 380, 120, 464, 38);
    b.rect('#7a2a24', 0, 0, 158, H); for (let r = 0; r < 18; r++) for (let c = 0; c < 7; c++) if (dice(r * 7 + c) > 0.4) b.rect(dice(r + c * 9) > 0.5 ? '#8f3a2c' : '#692220', c * 26 - (r % 2) * 13, r * 15, 23, 12);
    const step = (i, more = 0) => [150 + i * 23, 222 - i * 15.5 - more];
    for (let i = 0; i < 14; i++) { if (i === 6 || i === 7) continue; const [x, y] = step(i); b.rect('#5a3a44', x, y, 24, 24 + Math.max(0, 40 - i * 4)); b.rect('#f0c890', x, y, 24, 5); }
    b.rect('#ffd98a', 456, 0, 24, 14);
    b.rect('#4a2a34', 0, 226, 190, 44); b.rect('#e0a878', 0, 226, 190, 5);
    b.rect('#2a1830', 38, 112, 94, 116); b.rect(b.down(0, 118, 108, '#ffcf8a', '#ff8a5a'), 50, 118, 70, 108); for (let i = 0; i < 5; i++) b.rect('#8a3a3a', 50 + i * 6, 212 - i * 15, 70 - i * 6, 15);
    b.rect('#c98a2b', 22, 70, 126, 46); b.rect('#fff0cf', 28, 76, 114, 34); for (let i = 0; i < 5; i++) b.rect('#c23a28', 46 + i * 16, 98 - i * 5, 16, 6 + i * 5);
    for (let i = 0; i < 13; i++) { b.oval('#fff0c0', 25 + i * 10, 73, 2.4); b.oval('#fff0c0', 25 + i * 10, 113, 2.4); } b.glow('#ffcf80', 85, 96, 110, 0.5);
    b.oval('#2a1830', 222, 48, 29); b.oval('#fff0cf', 222, 48, 24); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.line('#2a1830', 2, 222 + Math.cos(a) * 19, 48 + Math.sin(a) * 19, 222 + Math.cos(a) * 23, 48 + Math.sin(a) * 23); } b.line('#c23a28', 3.4, 222, 48, 236, 36); b.line('#2a1830', 3, 222, 48, 214, 42);
    b.poly('rgba(56,214,196,0.35)', 290, 214, 330, 214, 336, 108, 284, 108); for (let i = 0; i < 4; i++) b.line('#bff4ec', 2.4, 298 + i * 8, 200 - i * 14, 298 + i * 8, 176 - i * 14);
    g.save(); g.translate(306, 96); g.rotate(0.26); b.rect('#2a1f33', -5, 8, 22, 8); b.rect('#2a1f33', -24, 6, 20, 8); b.rect('#1f7a5c', -12, -20, 24, 28); b.line('#1f7a5c', 7, 8, -14, 28, -26); b.line('#1f7a5c', 7, -8, -14, -26, -4); b.oval('#2b1a1c', 2, -30, 11.5); g.restore();
  },
  // Behind you the lamps are awake, before you they still sleep. At the end stands the clock.
  'first-light'(g, b) {
    b.rect(b.down(0, 0, 200, '#070a20', '#101a44', '#27356a'), 0, 0, W, H);
    for (let i = 0; i < 60; i++) b.oval('#dfe6ff', dice(i + 13) * W, dice(i + 113) * 120, 0.5 + dice(i + 213));
    b.rect('#1b2654', 218, 44, 44, 130); b.poly('#1b2654', 212, 46, 268, 46, 240, 12); b.oval('#0d1536', 240, 72, 17); b.oval('#7f90c8', 240, 72, 13); b.line('#0d1536', 2.6, 240, 72, 240, 62); b.line('#0d1536', 2.6, 240, 72, 247, 76);
    const cx = 240, cy = 158, at = (x, y, k) => [cx + x * k, cy + y * k];
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const k = 0.1 + (i / 6) ** 1.7 * 1.02, n = i === 5 ? 1.3 : 0.1 + ((i + 1) / 6) ** 1.7 * 1.02, top = -170 - dice(i + s * 9 + 20) * 80, warm = i > 2;
      b.poly((warm ? ['#8a3f3c', '#a5603a', '#7a3a50'] : ['#1a2450', '#222e62', '#161e46'])[(i + (s > 0)) % 3], ...at(s * 200, top, k), ...at(s * 200, top, n), ...at(s * 200, 108, n), ...at(s * 200, 108, k));
      for (let r = 0; r < 3; r++) for (const t of [0.28, 0.66]) { const m = k + (n - k) * t, z = m + (n - k) * 0.18, y = -130 + r * 62; b.poly(warm ? '#ffd98a' : '#0d1536', ...at(s * 200, y, m), ...at(s * 200, y, z), ...at(s * 200, y + 34, z), ...at(s * 200, y + 34, m)); }
    }
    b.poly('#26305c', ...at(-200, 108, 0.1), ...at(200, 108, 0.1), ...at(200, 108, 1.3), ...at(-200, 108, 1.3)); b.poly('#a86a44', ...at(-200, 108, 0.4), ...at(200, 108, 0.4), ...at(200, 108, 1.3), ...at(-200, 108, 1.3));
    for (let i = 0; i < 80; i++) { const k = 0.16 + dice(i + 300) ** 1.3 * 0.9, [x, y] = at((dice(i + 400) - 0.5) * 360, 108, k); b.rect(k > 0.4 ? (i % 2 ? '#c98a55' : '#8a5238') : '#34407a', x, y, 20 * k, 4.5 * k); }
    for (const k of [0.17, 0.25, 0.36, 0.55, 0.88]) for (const s of [-1, 1]) {
      const lit = k > 0.3, [x, y] = at(s * 150, 108, k), h = 176 * k;
      b.rect('#0b0f26', x - 3.4 * k, y - h, 6.8 * k, h); b.poly('#0b0f26', x - 17 * k, y - h, x + 17 * k, y - h, x, y - h - 17 * k);
      b.poly(lit ? '#fff0c0' : '#3a4880', x - 14 * k, y - h, x + 14 * k, y - h, x + 9 * k, y - h + 30 * k, x - 9 * k, y - h + 30 * k);
      if (lit) { b.glow('#ffb54a', x, y - h + 14 * k, 118 * k, 0.85); b.glow('#ffb54a', x, y, 70 * k, 0.35); }
    }
    b.person(240, 264, 86);
    for (const [x, y] of [[196, 196], [286, 206], [276, 164]]) { b.glow('#ffd27a', x, y, 28, 1); b.oval('#fff3cf', x, y, 5.5); }
  },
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
  const paint = card.system && Object.hasOwn(POSTERS, card.slug) ? POSTERS[card.slug] : null;
  return paint && ((g, w, h) => { g.save(); g.scale(w / W, h / H); paint(g, brush(g)); g.restore(); });
}
