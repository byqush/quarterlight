// QR codes for short texts such as the address of this server: byte mode, error correction M, versions 1 to 6 (up to 106 bytes).
// Used by the launcher in the terminal and by the page. qr(text) -> { size, dark(x, y) } without the quiet zone: leave 4 modules free around it.
// The marks, the format bits, the way through the squares and the masks follow the QR Code generator library of Project Nayuki,
// https://www.nayuki.io/page/qr-code-generator-library, Copyright (c) Project Nayuki, MIT License. The full text is in docs/CREDITS.md.

const VERSIONS = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]];     // data bytes per block, correction bytes per block, blocks

// ── the field with 256 elements ───────────────────────────────────────────
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** The Reed-Solomon bytes that belong to the data. */
export function correction(data, count) {
  let poly = [1];
  for (let i = 0; i < count; i++) {
    const next = new Array(poly.length + 1).fill(0);
    poly.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= times(c, EXP[i]); });
    poly = next;
  }
  const rest = new Uint8Array(count);
  for (const byte of data) {
    const lead = byte ^ rest[0];
    rest.copyWithin(0, 1);
    rest[count - 1] = 0;
    for (let j = 0; j < count; j++) rest[j] ^= times(poly[j + 1], lead);
  }
  return rest;
}

/** Five bits (correction level and mask) with their own check bits. Level M is 00. */
export function formatBits(mask) {
  let rest = mask << 10;
  for (let i = 14; i >= 10; i--) if (rest >> i & 1) rest ^= 0x537 << (i - 10);
  return (mask << 10 | rest) ^ 0x5412;
}

function codewords(bytes, version) {
  const [perBlock, extra, blocks] = VERSIONS[version], room = perBlock * blocks, bits = [];
  const put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push(value >> i & 1); };
  put(4, 4); put(bytes.length, 8);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((v, b) => v << 1 | b, 0));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * perBlock, (i + 1) * perBlock)), checks = parts.map(p => correction(p, extra)), out = [];
  for (let i = 0; i < perBlock; i++) for (const p of parts) out.push(p[i]);
  for (let i = 0; i < extra; i++) for (const c of checks) out.push(c[i]);
  return out;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
  (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
];

/** How hard a picture is to read for a camera: long runs, squares, false corner marks, too much of one colour. */
function penalty(size, at) {
  let sum = 0, dark = 0;
  for (const turned of [false, true]) {
    for (let a = 0; a < size; a++) {
      let run = 0, last = -1, line = '';
      for (let b = 0; b < size; b++) {
        const v = turned ? at(a, b) : at(b, a);
        if (v === last) { run++; if (run === 5) sum += 3; else if (run > 5) sum++; } else { last = v; run = 1; }
        line += v;
        if (!turned) dark += v;
      }
      for (const mark of ['10111010000', '00001011101']) for (let i = line.indexOf(mark); i >= 0; i = line.indexOf(mark, i + 1)) sum += 40;
    }
  }
  for (let y = 1; y < size; y++) for (let x = 1; x < size; x++) { const v = at(x, y); if (v === at(x - 1, y) && v === at(x, y - 1) && v === at(x - 1, y - 1)) sum += 3; }
  return sum + Math.floor(Math.abs(dark / (size * size) - 0.5) * 20) * 10;
}

export function qr(text) {
  const bytes = new TextEncoder().encode(text), version = VERSIONS.findIndex(v => v && bytes.length <= v[0] * v[2] - 2);
  if (version < 0) throw new Error('This text is too long for a QR code.');
  const size = 17 + version * 4, cells = new Uint8Array(size * size), fixed = new Uint8Array(size * size);
  const set = (x, y, v) => { if (x < 0 || y < 0 || x >= size || y >= size) return; cells[y * size + x] = v ? 1 : 0; fixed[y * size + x] = 1; };

  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {            // the three corner marks with their white border
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const r = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, r !== 2 && r !== 4); }
  }
  for (let i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  if (version > 1) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  const format = mask => {
    const bits = formatBits(mask), bit = i => bits >> i & 1;
    for (let i = 0; i < 6; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, 1);
  };
  format(0);

  const words = codewords(bytes, version);
  let n = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;                                              // the column of the dotted line is skipped
    for (let step = 0; step < size; step++) {
      const y = (right + 1 & 2) === 0 ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (fixed[y * size + x]) continue;
        cells[y * size + x] = n < words.length * 8 ? words[n >> 3] >> (7 - (n & 7)) & 1 : 0;
        n++;
      }
    }
  }

  let best = 0, least = Infinity;
  const masked = mask => (x, y) => cells[y * size + x] ^ (!fixed[y * size + x] && MASKS[mask](x, y) ? 1 : 0);
  for (let mask = 0; mask < 8; mask++) { format(mask); const p = penalty(size, masked(mask)); if (p < least) { least = p; best = mask; } }
  format(best);
  const at = masked(best);
  return { size, version, mask: best, dark: (x, y) => x >= 0 && y >= 0 && x < size && y < size && at(x, y) === 1 };
}
