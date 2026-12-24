// What several parts lean on: the QR code, the files between launcher and server, the announcement. Owner: the lead.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { server, sleep } from '../../../tools/testkit.mjs';
import { deskOf, launcherOf, takeWish, writeJson } from '../server/files.js';
import { MSG } from '../shared/ids.js';
import { correction, formatBits, qr } from '../shared/qr.js';
import { bytes, span } from '../shared/words.js';

/** Reads a code the way a telephone does, written from the standard and not from qr.js: format, mask, zigzag, blocks, bytes. */
function read({ size, dark }) {
  const version = (size - 17) / 4, bit = (x, y) => (dark(x, y) ? 1 : 0);
  let format = 0;
  for (const [x, y] of [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]]) format = format << 1 | bit(x, y);
  let second = 0;
  for (let i = 0; i < 7; i++) second = second << 1 | bit(8, size - 1 - i);
  for (let i = 0; i < 8; i++) second = second << 1 | bit(size - 8 + i, 8);
  assert.equal(format, second, 'both copies of the format agree');
  assert.equal(bit(8, size - 8), 1, 'the module that is always dark');
  const plain = format ^ 0b101010000010010, mask = plain >> 10 & 7;
  assert.equal(plain >> 13, 0, 'level M');
  const flip = [(i, j) => (i + j) % 2, i => i % 2, (i, j) => j % 3, (i, j) => (i + j) % 3, (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2,
    (i, j) => (i * j) % 2 + (i * j) % 3, (i, j) => ((i * j) % 2 + (i * j) % 3) % 2, (i, j) => ((i + j) % 2 + (i * j) % 3) % 2][mask];
  const reserved = (x, y) => (x < 9 && y < 9) || (x > size - 9 && y < 9) || (x < 9 && y > size - 9) || x === 6 || y === 6
    || (version > 1 && Math.abs(x - (size - 7)) < 3 && Math.abs(y - (size - 7)) < 3);
  const bits = [];
  for (let col = size - 1, up = true; col > 0; col -= 2, up = !up) {
    if (col === 6) col--;
    for (let n = 0; n < size; n++) {
      const y = up ? size - 1 - n : n;
      for (const x of [col, col - 1]) if (!reserved(x, y)) bits.push(bit(x, y) ^ (flip(y, x) === 0 ? 1 : 0));
    }
  }
  const all = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const [data, extra, blocks] = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]][version];
  const joined = [];
  for (let b = 0; b < blocks; b++) {
    const own = Array.from({ length: data }, (_, i) => all[i * blocks + b]), check = Array.from({ length: extra }, (_, i) => all[data * blocks + i * blocks + b]);
    assert.deepEqual([...correction(own, extra)], check, 'the correction bytes fit');
    joined.push(...own);
  }
  const text = joined.map(b => b.toString(2).padStart(8, '0')).join('');
  assert.equal(text.slice(0, 4), '0100', 'byte mode');
  const count = parseInt(text.slice(4, 12), 2);
  return Buffer.from(Array.from({ length: count }, (_, i) => parseInt(text.slice(12 + i * 8, 20 + i * 8), 2))).toString('utf8');
}

test('a QR code says what was written into it, at every size', () => {
  // The worked example of the standard's literature: HELLO WORLD at 1-M.
  assert.deepEqual([...correction([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10)], [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.equal(formatBits(0).toString(2), '101010000010010');
  for (const text of ['hi', 'http://10.0.0.7:2525/', 'http://192.168.178.123:2525/', `http://192.168.178.123:2525/?${'x'.repeat(28)}`, 'ü'.repeat(40), 'y'.repeat(106)]) assert.equal(read(qr(text)), text);
  assert.throws(() => qr('z'.repeat(107)), /too long/);
});

test('words for sizes and times', () => {
  assert.equal(bytes(1536), '1.5 kB');
  assert.equal(bytes(48 * 1024 * 1024), '48 MB');
  assert.equal(span(42), '42 s');
  assert.equal(span(7300), '2 h');
});

let s, ann, bob;
before(async () => {
  s = await server({ only: ['ops'] });
  [ann, bob] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' })];
  await ann.enter('overglass'); await bob.enter('overglass');
});
after(() => s?.stop());

test('a wish is announced to everybody, can be taken back, and reaches the launcher once', async () => {
  const { createClosing } = await import('../server/closing.js'), closing = createClosing(s.kernel), by = { name: 'Ann' };
  assert.throws(() => closing.ask({ do: 'restart' }, { by, why: 'New lamps.', seconds: 0 }), /START\.bat/);
  writeJson(deskOf(s.dataDir).launcher, { v: 1, pid: process.pid, at: Date.now(), started: Date.now(), open: false, port: s.port, crashes: [] });
  assert.equal(launcherOf(s.dataDir).port, s.port);

  const heard = bob.next(MSG.closing);
  closing.ask({ do: 'restart' }, { by, why: 'New lamps.', seconds: 60 });
  assert.equal((await heard).why, 'New lamps.');
  assert.throws(() => closing.ask({ do: 'restart' }, { by, why: 'Again.', seconds: 0 }), /announced already/);
  const back = bob.next(MSG.closing);
  closing.stay();
  assert.equal((await back).at, null);
  assert.equal(takeWish(s.dataDir), null);

  closing.ask({ do: 'network', open: true }, { by, why: 'New lamps.', seconds: 0 });
  await sleep(60);
  const wish = takeWish(s.dataDir);
  assert.equal(wish.do, 'network');
  assert.equal(wish.open, true);
  assert.equal(takeWish(s.dataDir), null, 'it is taken only once');
  closing.stay();

  const shut = bob.next(MSG.closing, d => d.why === 'Doors close.');
  closing.ask({ do: 'network', open: false }, { by, why: 'Doors close.', seconds: 60 });
  assert.equal((await shut).shut, true, 'whoever plays from another device hears that the doors close');
  closing.stay();
});

test('a wish that makes no sense is dropped', () => {
  const { wish } = deskOf(s.dataDir);
  for (const bad of [{ do: 'format' }, { do: 'restore', file: '../../quarterlight.db' }, { do: 'restore' }, { do: 'network' }]) {
    writeJson(wish, bad);
    assert.equal(takeWish(s.dataDir), null);
    assert.equal(fs.existsSync(path.join(wish)), false);
  }
});
