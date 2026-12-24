// Eight record sleeves, drawn. Square, 480 by 480; the crate shows the middle of them (3:2, on a phone a mere strip), so what matters stays around y 240.
const S = 480, TAU = Math.PI * 2;
const INK = '#0d1020', DUSK = '#241a38', EMBER = '#ff7a3d', BULB = '#ffd27a', ROSE = '#ff4f7b', TEAL = '#38d6c4', SKY = '#6aa8ff', PAPER = '#f5ecdd';

function fill(g, color, x, y, w, h) { g.fillStyle = color; g.fillRect(x, y, w, h); }
function disc(g, color, x, y, r) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function shape(g, color, points) { g.fillStyle = color; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
function line(g, color, width, points) { g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
function fade(g, stops) { const f = g.createLinearGradient(0, 0, 0, S); stops.forEach(([at, c]) => f.addColorStop(at, c)); return f; }
function turned(g, x, y, angle, draw) { g.save(); g.translate(x, y); g.rotate(angle); draw(); g.restore(); }

/** The sun stands half behind the roofs, somebody has already lit the lamps. */
function dusk(g) {
  fill(g, fade(g, [[0, '#3a2350'], [0.42, '#a8434f'], [0.66, EMBER]]), 0, 0, S, S);
  disc(g, 'rgba(255, 210, 122, 0.2)', 240, 268, 158); disc(g, BULB, 240, 268, 112);
  const far = [[0, 292, 70], [70, 262, 58], [128, 300, 52], [180, 276, 40], [220, 306, 70], [290, 252, 54], [344, 288, 66], [410, 266, 70]];
  for (const [x, y, w] of far) fill(g, '#7c3047', x, y, w, S - y);
  const near = [[0, 330, 96], [96, 300, 64], [160, 344, 84], [244, 318, 60], [304, 350, 74], [378, 296, 102]];
  near.forEach(([x, y, w], i) => {
    fill(g, INK, x, y, w, S - y);
    for (let r = 0; r < 6; r++) for (let c = 0; c < Math.floor(w / 20); c++) if ((r * 7 + c * 5 + i * 3) % 4 < 2) fill(g, BULB, x + 9 + c * 20, y + 14 + r * 24, 8, 12);
  });
  line(g, INK, 5, [[128, 300], [128, 250]]); line(g, INK, 5, [[112, 262], [144, 262]]); fill(g, INK, 412, 262, 34, 40); shape(g, INK, [[406, 262], [429, 240], [452, 262]]);
}

/** A lamp over the table, and what grows in its light. */
function build(g) {
  fill(g, '#e9a94a', 0, 0, S, S);
  shape(g, '#ffe3a3', [[190, 150], [290, 150], [440, 372], [40, 372]]);
  line(g, INK, 7, [[240, 0], [240, 92]]); shape(g, INK, [[214, 90], [266, 90], [322, 158], [158, 158]]); fill(g, PAPER, 186, 158, 108, 10);
  const blocks = [[104, 312, TEAL], [164, 312, DUSK], [224, 312, EMBER], [284, 312, PAPER], [164, 252, EMBER], [224, 252, TEAL], [224, 192, ROSE]];
  for (const [x, y, c] of blocks) { fill(g, c, x, y, 56, 56); fill(g, 'rgba(255, 255, 255, 0.28)', x, y, 56, 8); fill(g, 'rgba(13, 16, 32, 0.22)', x + 46, y + 8, 10, 48); }
  turned(g, 366, 226, 0.22, () => { fill(g, '#fff3cf', -28, -28, 56, 56); g.strokeStyle = INK; g.lineWidth = 4; g.setLineDash([9, 7]); g.strokeRect(-28, -28, 56, 56); g.setLineDash([]); });
  fill(g, INK, 0, 370, S, 14); fill(g, '#6b3f27', 0, 384, S, 96);
}

/** Labels on strings. She never threw one away. */
function memory(g) {
  fill(g, '#1c2748', 0, 0, S, S); disc(g, 'rgba(106, 168, 255, 0.2)', 250, 235, 190);
  const tags = [['HUMS', 92, 150, -0.2, PAPER], ['NOT YET', 300, 118, 0.12, PAPER], ['LEFT ONE', 372, 250, 0.26, PAPER], ['WARM', 108, 318, 0.16, PAPER], ['MINE', 232, 232, -0.07, SKY], ['ASK FIRST', 300, 352, -0.12, PAPER]];
  for (const [text, x, y, angle, color] of tags) {
    turned(g, x, y, angle, () => {
      const big = color === SKY, w = big ? 190 : 154, h = big ? 88 : 66;
      line(g, 'rgba(245, 236, 221, 0.6)', 3, [[-w / 2 + 12, 0], [-w / 2 - 30, -46], [-w / 2 - 22, -120]]);
      g.globalAlpha = big ? 1 : 0.8;
      shape(g, color, [[-w / 2 - 14, 0], [-w / 2 + 10, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2 + 10, h / 2]]);
      disc(g, '#1c2748', -w / 2 + 12, 0, 7);
      g.fillStyle = INK; g.font = `${big ? 72 : 46}px VT323, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 10, 2, w - 44);
      g.globalAlpha = 1;
    });
  }
}

/** Every door stands open, and behind it stands another. */
function wander(g) {
  fill(g, '#12403c', 0, 0, S, S);
  const doors = [[86, 24, 308, 0.9, TEAL], [130, 78, 226, 0, '#17786d'], [160, 124, 160, 0, PAPER], [184, 164, 108, 0, EMBER], [204, 200, 66, 0, INK], [216, 226, 40, 0, BULB]];
  shape(g, '#1f635b', [[0, 480], [86, 400], [394, 400], [480, 480]]);
  for (const [x, y, w, , color] of doors) { const foot = 400 - (308 - w) * 0.16; g.fillStyle = color; g.beginPath(); g.moveTo(x, foot); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, foot); g.closePath(); g.fill(); }
  shape(g, 'rgba(255, 210, 122, 0.55)', [[216, 357], [256, 357], [312, 400], [330, 480], [150, 480], [166, 400]]);
  disc(g, INK, 352, 262, 9);
  line(g, INK, 9, [[236, 340], [236, 318]]); disc(g, INK, 236, 306, 8); line(g, INK, 6, [[236, 338], [229, 357]]); line(g, INK, 6, [[236, 338], [243, 357]]);
}

/** The top line of every score table. */
const LETTERS = { I: ['###', '.#.', '.#.', '.#.', '###'], D: ['##.', '#.#', '#.#', '#.#', '##.'], A: ['.#.', '#.#', '###', '#.#', '#.#'] };
function arcade(g) {
  fill(g, ROSE, 0, 0, S, S);
  for (let i = 0; i < 9; i++) shape(g, i % 2 ? '#e23c68' : ROSE, [[240, 240], [240 + 480 * Math.cos(i * TAU / 9), 240 + 480 * Math.sin(i * TAU / 9)], [240 + 480 * Math.cos((i + 1) * TAU / 9), 240 + 480 * Math.sin((i + 1) * TAU / 9)]]);
  fill(g, '#96233f', 40, 150, 412, 190); fill(g, INK, 30, 140, 412, 190);
  for (let i = 0; i < 14; i++) for (const y of [152, 318]) disc(g, i % 2 ? BULB : '#a2762b', 46 + i * 29.2, y, 5);
  [...'IDA'].forEach((letter, n) => LETTERS[letter].forEach((row, y) => [...row].forEach((p, x) => { if (p === '#') fill(g, n === 2 ? TEAL : BULB, 78 + n * 118 + x * 28, 172 + y * 23, 26, 21); })));
  fill(g, PAPER, 314, 296, 82, 7);
}

/** The inside of a chute at full speed. */
function race(g) {
  fill(g, EMBER, 0, 0, S, S);
  const c = [300, 214], rings = 9;
  for (let i = 0; i < rings; i++) {
    const k = 1 - i / rings, r = 390 * k * k + 18, x = c[0] - 90 * k * k, y = c[1] + 46 * k * k;
    g.fillStyle = [INK, '#d9552a', '#2c1626', EMBER][i % 4]; g.beginPath(); g.ellipse(x, y, r, r * 0.86, -0.25, 0, TAU); g.fill();
  }
  disc(g, BULB, c[0], c[1], 17);
  for (const [a, from, to, w] of [[2.55, 60, 330, 9], [2.8, 110, 420, 5], [0.35, 50, 220, 7], [-0.7, 60, 240, 6], [1.5, 70, 280, 8], [-2.4, 60, 300, 6], [3.5, 80, 360, 7]]) {
    shape(g, PAPER, [[c[0] + Math.cos(a) * from, c[1] + Math.sin(a) * from], [c[0] + Math.cos(a - 0.012) * to - w * Math.sin(a), c[1] + Math.sin(a - 0.012) * to + w * Math.cos(a)], [c[0] + Math.cos(a + 0.012) * to + w * Math.sin(a), c[1] + Math.sin(a + 0.012) * to - w * Math.cos(a)]]);
  }
}

/** The moment the ball goes through the wall. */
function arena(g) {
  fill(g, '#1a1226', 0, 0, S, S);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; shape(g, i % 2 ? '#3a1730' : '#2a1428', [[286, 236], [286 + 520 * Math.cos(a), 236 + 520 * Math.sin(a)], [286 + 520 * Math.cos(a + TAU / 16), 236 + 520 * Math.sin(a + TAU / 16)]]); }
  for (let r = 0; r < 12; r++) for (let c = 0; c < 5; c++) { const x = 330 + c * 62 - (r % 2) * 31, y = r * 40, d = Math.hypot(x - 290, y - 226); if (d > 128) fill(g, (r + c) % 3 ? '#8d8799' : '#6b6579', x, y, 58, 36); }
  for (const [x, y, a, s] of [[372, 180, 0.6, 1], [404, 262, -0.4, 0.9], [350, 318, 1.1, 0.8], [330, 118, -0.8, 0.8], [440, 212, 0.2, 0.7], [392, 336, 0.3, 0.6]]) turned(g, x, y, a, () => fill(g, PAPER, -24 * s, -14 * s, 48 * s, 28 * s));
  for (let i = 0; i < 6; i++) { g.strokeStyle = PAPER; g.lineWidth = 7; g.beginPath(); g.ellipse(44 + i * 20, -4 + i * 27, 9, 17, -0.62, 0, TAU); g.stroke(); }
  disc(g, '#96233f', 224, 250, 112); disc(g, ROSE, 218, 242, 108); g.strokeStyle = '#ff9db4'; g.lineWidth = 10; g.beginPath(); g.arc(218, 242, 86, 3.5, 4.5); g.stroke();
  fill(g, INK, 142, 236, 152, 14); disc(g, INK, 158, 243, 11); disc(g, INK, 278, 243, 11);
}

/** Nobody weighs anything. */
function float(g) {
  fill(g, '#0a1424', 0, 0, S, S);
  for (let i = 0; i < 60; i++) disc(g, i % 5 ? 'rgba(245, 236, 221, 0.55)' : BULB, (i * 197) % S, (i * 131 + (i * i) % 37) % S, 1 + (i % 3));
  disc(g, '#12403c', 240, 240, 174); disc(g, '#0f2f36', 240, 226, 152);
  g.fillStyle = TEAL; g.beginPath(); g.ellipse(240, 362, 118, 24, 0, 0, TAU); g.fill(); shape(g, 'rgba(56, 214, 196, 0.2)', [[122, 362], [358, 362], [306, 92], [174, 92]]);
  g.strokeStyle = TEAL; g.lineWidth = 6; g.beginPath(); g.arc(240, 240, 176, 0, TAU); g.stroke();
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; disc(g, i < 15 ? BULB : '#a2762b', 240 + Math.cos(a) * 104, 122 + Math.sin(a) * 20, 6); }
  const person = (x, y, angle, color, k) => turned(g, x, y, angle, () => {
    g.scale(k, k); disc(g, color, 0, -50, 17); line(g, color, 27, [[0, -20], [0, 18]]);
    line(g, color, 11, [[-4, -24], [-42, -48], [-60, -76]]); line(g, color, 11, [[4, -24], [44, -34], [66, -14]]); line(g, color, 13, [[-5, 24], [-28, 56], [-20, 92]]); line(g, color, 13, [[6, 24], [32, 50], [62, 58]]);
  });
  person(190, 244, -0.5, PAPER, 0.88); person(306, 214, 0.75, ROSE, 0.74); person(262, 318, 1.7, EMBER, 0.46);
}

const ART = { 'music:dusk': dusk, 'music:build': build, 'music:memory': memory, 'music:wander': wander, 'music:arcade': arcade, 'music:race': race, 'music:arena': arena, 'club:float': float };
const drawn = new Map();

/** The front of a sleeve as a canvas. Drawn once; the same canvas comes back every time. */
export function sleeve(track) {
  let c = drawn.get(track.id);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  fill(g, track.color, 0, 0, S, S);
  ART[track.id]?.(g);
  // Cardboard that has been in a crate for years: the record has pressed its shape into it.
  g.strokeStyle = 'rgba(245, 236, 221, 0.09)'; g.lineWidth = 5; g.beginPath(); g.arc(240, 240, 214, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(13, 16, 32, 0.14)'; g.lineWidth = 3; g.beginPath(); g.arc(240, 240, 208, 0, TAU); g.stroke();
  drawn.set(track.id, c);
  return c;
}

/** Breaks a title into at most `most` lines that are about equally long. */
function lines(title, most) {
  const words = title.toUpperCase().split(' '), wide = Math.max(12, Math.ceil(title.length / most)), out = [''];
  for (const w of words) { const now = out.at(-1); if (now && `${now} ${w}`.length > wide && out.length < most) out.push(w); else out[out.length - 1] = now ? `${now} ${w}` : w; }
  return out;
}

/** Sleeve on the left, record on the right, as one picture of 1024 by 512 for the prop. */
export function printed(track) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 512;
  g.drawImage(sleeve(track), 0, 0, S, S, 0, 0, 512, 512);
  fill(g, INK, 0, 396, 512, 116); fill(g, track.color, 0, 390, 512, 8);
  const rows = lines(track.title, 2);
  g.fillStyle = PAPER; g.textAlign = 'center'; g.textBaseline = 'middle';
  rows.forEach((row, i) => { g.font = `${rows.length > 1 ? 40 : 52}px Bungee, sans-serif`; g.fillText(row, 256, 457 + (i - (rows.length - 1) / 2) * 46, 484); });

  g.translate(768, 256);
  fill(g, '#0b0b10', -256, -256, 512, 512);
  for (let r = 246; r > 100; r -= 5) { g.strokeStyle = r % 35 < 5 ? '#07070a' : r % 10 ? '#1d1d26' : '#15151c'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  // Light on the grooves: painted on, so one can see it turn.
  for (const a of [0.4, 0.4 + Math.PI]) { const f = g.createConicGradient(a - 0.45, 0, 0); f.addColorStop(0, 'rgba(245, 236, 221, 0)'); f.addColorStop(0.07, 'rgba(245, 236, 221, 0.3)'); f.addColorStop(0.14, 'rgba(245, 236, 221, 0)'); f.addColorStop(1, 'rgba(245, 236, 221, 0)'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 248, 0, TAU); g.fill(); }
  disc(g, track.color, 0, 0, 94); g.strokeStyle = 'rgba(13, 16, 32, 0.45)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 80, 0, TAU); g.stroke();
  g.fillStyle = INK; g.font = '34px Bungee, sans-serif'; g.fillText('33', 0, -46); fill(g, INK, -46, 30, 92, 8); fill(g, INK, -30, 46, 60, 6);
  disc(g, PAPER, 0, 0, 7);
  return c;
}
