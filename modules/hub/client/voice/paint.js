// Writing for lamps: small canvases, one dot per lamp. Letters of the screens are cut hard at the edge, because half a lamp looks like a broken one.

const FACE = { sign: 'Bungee', plain: '700 {}px Barlow', screen: 'VT323' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PAPER = '#f5ecdd', BULB = '#ffd27a', DIM = '#8f7f86';

export const fontOf = (face, px) => (face === 'plain' ? FACE.plain.replace('{}', px) : `400 ${px}px ${FACE[face]}`);
export const fontsReady = () => Promise.race([
  Promise.all(['400 32px Bungee', '700 32px Barlow', '400 32px VT323'].map(f => document.fonts.load(f, 'A0'))).catch(() => {}), new Promise(done => { setTimeout(done, 4000); }),
]);

/** Breaks a text into lines of at most `wide` dots; null when a single word is wider than that. */
function wrap(pen, text, wide) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (pen.measureText(next).width <= wide) { line = next; continue; }
    if (!line || pen.measureText(word).width > wide) return null;
    lines.push(line);
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest size at which a text fits into a box: { px, face, lines, step }. The last size is taken in any case and cut off. */
function fit(pen, text, { faces, sizes, w, h, most = 9, lead = 1 }) {
  for (const px of sizes) for (const face of faces) {
    pen.font = fontOf(face, px);
    const lines = wrap(pen, text, w), step = Math.round(px * lead);
    if (lines && lines.length <= most && lines.length * step <= h) return { px, face, lines, step };
  }
  const px = sizes.at(-1), face = faces.at(-1), step = Math.round(px * lead), rows = Math.max(1, Math.floor(h / step));
  pen.font = fontOf(face, px);
  const lines = [];
  let line = '';
  for (const ch of text) { if (pen.measureText(line + ch).width > w) { lines.push(line.trim()); line = ''; } line += ch; }
  return { px, face, lines: [...lines, line.trim()].slice(0, rows), step };
}

const scratch = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
let desk = null;
const SMALL = 20;                        // px: at this size, and at twice of it, one dot of the letters is exactly one lamp
/** Text whose dots are either on or off. y is the middle of the line. */
function crisp(pen, text, x, y, color, px, align = 'left') {
  const font = fontOf('screen', px);
  desk ??= scratch(256, 64);
  pen.font = desk.font = font;
  const w = Math.min(256, Math.ceil(pen.measureText(text).width) + 4), left = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  desk.clearRect(0, 0, 256, 64);
  desk.fillStyle = color; desk.textBaseline = 'alphabetic'; desk.textAlign = 'left';
  desk.fillText(text, 2, 32 + Math.round(px * 0.3));
  const dots = desk.getImageData(0, 0, w, 64), d = dots.data, [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] > 105; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = on ? 255 : 0; }
  desk.putImageData(dots, 0, 0);
  pen.drawImage(desk.canvas, 0, 0, w, 64, left, Math.round(y) - 32, w, 64);
}

/** 83456 -> 1:23.4, 12345 -> 12,345 */
export function scoreText(score, format) {
  if (format === 'time') { const t = Math.floor(score / 100), s = Math.floor(t / 10); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${t % 10}`; }
  return String(Math.round(score)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
/** The day belongs to the time: a line may be older than an evening. */
export function whenText(at) { const d = new Date(at); return `${DAYS[d.getDay()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }

// ── the great sign ────────────────────────────────────────────────────────
/** words: { text, sub, tone }. The text as large as it gets, the small line above it. */
export function paintSign(pen, w, h, { text, sub, big }) {
  pen.fillStyle = '#05060c'; pen.fillRect(0, 0, w, h);
  pen.textAlign = 'center'; pen.textBaseline = 'middle';
  const top = sub ? 18 : 2, room = h - top - 3, said = text.toUpperCase();
  const set = fit(pen, said, { faces: ['sign', 'plain'], sizes: big ? [52, 46, 40, 34, 30, 26, 22, 18] : [34, 30, 26, 23, 20, 18, 16, 14], w: w - 8, h: room, most: big ? 1 : 3, lead: big ? 0.94 : 1.02 });
  if (sub) {
    pen.font = fontOf('sign', 15);
    pen.fillStyle = big ? '#ff7a96' : '#ff9a62';
    pen.fillText(sub.toUpperCase(), w / 2, 10, w - 10);
  }
  pen.font = fontOf(set.face, set.px);
  pen.fillStyle = big ? '#ffdc94' : '#ffe9c4';
  set.lines.forEach((line, i) => pen.fillText(line, w / 2, top + room / 2 + (i - (set.lines.length - 1) / 2) * set.step + set.px * 0.05));
}

// ── the screens ───────────────────────────────────────────────────────────
function head(pen, x, y, w, color, title, more = '') {
  pen.fillStyle = color; pen.fillRect(x, y, w, 17);
  crisp(pen, title.toUpperCase(), x + 4, y + 9, '#0d1020', SMALL);
  if (more) crisp(pen, more, x + w - 4, y + 9, '#0d1020', SMALL, 'right');
}
function body(pen, x, y, w, h, text, color, sizes = [40, 30, SMALL]) {
  const set = fit(pen, text, { faces: ['screen'], sizes, w: w - 10, h, lead: 0.84 }), mid = y + h / 2;
  set.lines.forEach((line, i) => crisp(pen, line, x + 5, mid + (i - (set.lines.length - 1) / 2) * set.step, color, set.px));
}

const PAGES = {
  news(pen, x, y, w, h, color, n, { news }) {
    const item = news.length ? news[n % news.length] : null;
    head(pen, x, y, w, color, 'News', item ? whenText(item.at) : '');
    body(pen, x, y + 18, w, h - 19, item?.text ?? 'No news yet. You\'ve got next.', PAPER);
  },
  scores(pen, x, y, w, h, color, n, { scores }) {
    const table = scores.length ? scores[n % scores.length] : null;
    if (!table) {
      head(pen, x, y, w, color, 'High scores');
      body(pen, x, y + 18, w, h - 19, 'The table is empty. Be the first.', PAPER);
      return;
    }
    const words = table.title.includes(': ') && table.title.length > 22 ? table.title.split(': ').at(-1) : table.title;
    head(pen, x, y, w, color, [...words].slice(0, 19).join(''));
    table.rows.slice(0, 4).forEach(([who, score], i) => {
      const at = y + 29 + i * 20, font = 30, tone = i ? PAPER : BULB;
      crisp(pen, String(i + 1), x + 6, at, DIM, SMALL);
      crisp(pen, who, x + 24, at, tone, font);
      crisp(pen, scoreText(score, table.format), x + w - 5, at, tone, font, 'right');
    });
  },
  worlds(pen, x, y, w, h, color, n, { worlds, pictures }) {
    const world = worlds.length ? worlds[n % worlds.length] : null;
    if (!world) {
      head(pen, x, y, w, color, 'Worlds');
      body(pen, x, y + 18, w, h - 19, 'No world is lit yet. The first one could be yours.', PAPER);
      return;
    }
    const picture = pictures.get(world.id)?.image;
    if (!picture) {
      head(pen, x, y, w, color, 'Lit right now');
      body(pen, x, y + 18, w, h - (world.by ? 37 : 19), world.name, PAPER);
      if (world.by) crisp(pen, `by ${world.by}`, x + 5, y + h - 10, color, SMALL);
      return;
    }
    const k = Math.max(w / picture.width, h / picture.height), pw = w / k, ph = h / k;
    pen.drawImage(picture, (picture.width - pw) / 2, (picture.height - ph) / 2, pw, ph, x, y, w, h);
    pen.fillStyle = '#0a0c18'; pen.fillRect(x, y + h - (world.by ? 37 : 22), w, world.by ? 37 : 22);
    pen.fillStyle = color; pen.fillRect(x, y + h - (world.by ? 38 : 23), w, 1);
    const set = fit(pen, world.name, { faces: ['screen'], sizes: [30, SMALL], w: w - 8, h: 30, most: 1 });
    crisp(pen, set.lines[0], x + 4, y + h - (world.by ? 26 : 11), PAPER, set.px);
    if (world.by) crisp(pen, `by ${world.by}`, x + 4, y + h - 9, color, SMALL);
  },
};

/** One screen in its part of the canvas. */
export function paintScreen(pen, x, y, w, h, { show, color, n }, data) {
  pen.save();
  pen.beginPath(); pen.rect(x, y, w, h); pen.clip();
  pen.fillStyle = '#070914'; pen.fillRect(x, y, w, h);
  (PAGES[show] ?? PAGES.news)(pen, x, y, w, h, color, n, data);
  pen.restore();
}

// ── the tape ──────────────────────────────────────────────────────────────
/** Prints all lines one behind the other into rows of `row` dots. -> { total, starts } in dots. */
export function paintTape(pen, w, h, row, lines) {
  pen.fillStyle = '#000'; pen.fillRect(0, 0, w, h);
  pen.font = fontOf('screen', 32); pen.textBaseline = 'middle'; pen.textAlign = 'left'; pen.fillStyle = '#fff';
  const most = w * Math.floor(h / row), starts = [];
  let at = 0;
  const put = (text, x) => { for (let r = Math.floor(x / w); r * w < x + pen.measureText(text).width; r++) { pen.save(); pen.beginPath(); pen.rect(0, r * row, w, row); pen.clip(); pen.fillText(text, x - r * w, r * row + row / 2 + 1); pen.restore(); } };
  for (const text of lines) {
    const long = Math.ceil(pen.measureText(text).width) + 64;
    if (at + long > most) break;
    starts.push(at);
    put(text, at);
    const x = (at + long - 32) % w, r = Math.floor((at + long - 32) / w);          // a round stop between two lines
    pen.beginPath(); pen.arc(x, r * row + row / 2, 5, 0, Math.PI * 2); pen.fill();
    at += long;
  }
  return { total: Math.max(at, 1), starts };
}
