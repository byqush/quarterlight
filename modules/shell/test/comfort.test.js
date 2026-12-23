// Captions, colours and the on-screen keyboard: the parts that can be judged without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_LINES, SOUND_WORDS, bearing, createLines, readingTime, reachOf, side, wordsFor } from '../client/comfort/captions.js';
import { EYES, correction } from '../client/comfort/colours.js';
import { LAYERS, edit, neighbour, rowsOf, secret, upper, writable } from '../client/comfort/keyboard.js';
import { doubles } from '../../../client/kernel/ui-settings.js';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

// ── captions ──────────────────────────────────────────────────────────────
const sound = (text, at = null) => ({ key: `sound|${text}`, kind: 'sound', who: '', text, at, ms: 2000 });
const speech = text => ({ key: `speech|Ida|${text}`, kind: 'speech', who: 'Ida', text, ms: 4000 });

test('a repeated caption is one line that counts, stays longer and points to the latest place', () => {
  const lines = createLines();
  lines.add(sound('A door opens', [1, 0, 0]), 0);
  const line = lines.add(sound('A door opens', [5, 0, 0]), 1500);
  assert.equal(lines.list.length, 1);
  assert.equal(line.count, 2);
  assert.deepEqual(line.at, [5, 0, 0]);
  assert.equal(lines.expire(3000), false);
  assert.equal(lines.expire(3500), true);
  assert.equal(lines.list.length, 0);
});

test('there are never more than three lines, and speech outlives sounds', () => {
  const lines = createLines();
  lines.add(sound('one'), 0); lines.add(speech('a'), 1); lines.add(sound('two'), 2); lines.add(speech('b'), 3);
  assert.equal(lines.list.length, MAX_LINES);
  assert.deepEqual(lines.list.map(l => l.text), ['a', 'two', 'b']);
  lines.add(speech('c'), 4);
  assert.deepEqual(lines.list.map(l => l.text), ['a', 'b', 'c']);
  assert.equal(lines.add(sound('three'), 5), null, 'a sound does not push speech away');
  lines.add(speech('d'), 6);
  assert.deepEqual(lines.list.map(l => l.text), ['b', 'c', 'd']);
});

/** The world matrix of a camera that stands at a place and is turned by yaw and pitch, as three.js writes it (order YXZ). */
function cameraAt(x, y, z, yaw, pitch = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(pitch), b = Math.sin(pitch);
  return [c, 0, -s, 0, s * b, a, c * b, 0, s * a, -b, c * a, 0, x, y, z, 1];
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('the arrow points to where a sound comes from, whichever way the player looks', () => {
  const north = cameraAt(10, 2, 10, 0);
  near(bearing(north, 10, 2, 0), 0);
  near(bearing(north, 20, 2, 10), Math.PI / 2);
  near(bearing(north, 0, 2, 10), -Math.PI / 2);
  near(Math.abs(bearing(north, 10, 2, 20)), Math.PI);
  near(bearing(cameraAt(10, 2, 10, Math.PI / 2), 10, 2, 0), Math.PI / 2);          // turned left: what was ahead is on the right
  near(bearing(cameraAt(10, 2, 10, 0, -1.3), 20, 2, 0), Math.PI / 4);               // looking at one's feet changes nothing
  assert.deepEqual([0, 1.6, -1.6, 3].map(side), ['ahead', 'to the right', 'to the left', 'behind you']);
});

test('sounds get words from themselves first, then from the table, and small noises get none', () => {
  assert.equal(wordsFor('door:open', {}, true), 'A door opens');
  assert.equal(wordsFor('race:start', { caption: 'Engines roar' }, false), 'Engines roar');
  assert.equal(wordsFor('door:open', { caption: '' }, true), '', 'an empty caption keeps a sound silent');
  assert.equal(wordsFor('coin:one', {}, false), '');
  assert.equal(wordsFor('coin:one', {}, true), 'A coin clinks');
  for (const id of ['step:stone', 'ui:click', 'ui:hover', 'constructor']) assert.equal(wordsFor(id, {}, true), '');
  for (const w of Object.values(SOUND_WORDS)) assert.match(typeof w === 'string' ? w : w.text, /^[A-Z][^.]*$/);
  assert.ok(reachOf({ far: 10 }) < 10 && reachOf({ far: 500 }) <= 40);
  assert.ok(readingTime('Hm.') >= 2500 && readingTime('x'.repeat(900)) <= 12000);
});

// ── colours ───────────────────────────────────────────────────────────────
const TOKENS = ['teal', 'rose', 'ember', 'bulb', 'sky'];
const linear = hex => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const luminance = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const contrast = (a, b) => { const x = luminance(linear(a)), y = luminance(linear(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const through = (m, c) => [0, 1, 2].map(r => Math.min(1, Math.max(0, m[r * 3] * c[0] + m[r * 3 + 1] * c[1] + m[r * 3 + 2] * c[2])));
function lab(c) {
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.9505), y = f(luminance(c)), z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const distance = (a, b) => { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

const css = read('../client/style/comfort.css'), tokens = read('../../../client/style/tokens.css');
const colour = (text, name) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(text)?.[1];
const INK = colour(tokens, 'ink');
const palette = kind => { const block = new RegExp(`\\[data-colours=${kind}\\]\\s*\\{([^}]*)\\}`).exec(css)[1]; return Object.fromEntries(TOKENS.map(t => [t, colour(block, t)])); };
const EYES_OF = { redgreen: ['protan', 'deutan'], blueyellow: ['tritan'] };

for (const kind of Object.keys(EYES_OF)) {
  test(`palette ${kind}: every colour can be read on --ink, and no two look alike`, () => {
    const p = palette(kind);
    for (const t of TOKENS) assert.ok(contrast(p[t], INK) >= 4.5, `${t} ${p[t]} has only ${contrast(p[t], INK).toFixed(2)}:1`);
    for (const eye of EYES_OF[kind]) {
      const seen = TOKENS.map(t => through(EYES[eye], linear(p[t])));
      for (let i = 0; i < seen.length; i++) for (let k = i + 1; k < seen.length; k++) assert.ok(distance(seen[i], seen[k]) > 30, `${TOKENS[i]} and ${TOKENS[k]} look alike to a ${eye} eye`);
    }
    const [friend, danger, goal] = ['teal', 'rose', 'ember'].map(t => lab(linear(p[t]))[0]);
    assert.ok(friend - goal > 8 && goal - danger > 8, `friend ${friend}, goal ${goal}, danger ${danger} are too close in lightness`);
  });

  test(`the picture for ${kind}: grey stays grey, and colours that were mixed up move apart`, () => {
    const m = correction(kind), pairs = { redgreen: [['#c83c32', '#5a7d28'], ['#e07a3c', '#8fa03c']], blueyellow: [['#5a78c8', '#5a9a70'], ['#d8b850', '#e0a0b0']] }[kind];
    for (const r of [0, 3, 6]) near(m[r] + m[r + 1] + m[r + 2], 1);
    for (const eye of EYES_OF[kind]) for (const [a, b] of pairs) {
      const before = distance(through(EYES[eye], linear(a)), through(EYES[eye], linear(b))), after = distance(through(EYES[eye], through(m, linear(a))), through(EYES[eye], through(m, linear(b))));
      assert.ok(after > before * 1.3, `${a} and ${b}: ${before.toFixed(1)} became ${after.toFixed(1)}`);
    }
  });
}

// ── the keyboard ──────────────────────────────────────────────────────────
const at = (text, start = text.length, end = start) => ({ text, start, end });

test('writing: insert, replace what is marked, delete and move, up to the limit', () => {
  assert.deepEqual(edit(at('Overglas'), 'insert', { ch: 's' }), at('Overglass'));
  assert.deepEqual(edit(at('ac', 1), 'insert', { ch: 'b' }), at('abc', 2));
  assert.deepEqual(edit(at('one two', 0, 3), 'insert', { ch: 'X' }), at('X two', 1));
  assert.equal(edit(at('full'), 'insert', { ch: '!', max: 4 }), null);
  assert.deepEqual(edit(at('full', 0, 4), 'insert', { ch: '!', max: 4 }), at('!'), 'replacing makes room');
  assert.deepEqual(edit(at('abc', 2), 'delete'), at('ac', 1));
  assert.deepEqual(edit(at('abc', 0, 2), 'delete'), at('c', 0));
  assert.equal(edit(at('abc', 0), 'delete'), null);
  assert.deepEqual(edit(at('a\u{1F3B2}'), 'delete'), at('a'), 'a letter of two units goes as one');
  assert.deepEqual(edit(at('a\u{1F3B2}'), 'left'), at('a\u{1F3B2}', 1));
  assert.deepEqual(edit(at('abc', 1, 3), 'left'), at('abc', 1));
  assert.deepEqual(edit(at('abc', 1, 3), 'right'), at('abc', 3));
  assert.equal(edit(at('abc'), 'right'), null);
});

test('large letters keep the length of the text', () => {
  assert.equal(upper('q'), 'Q');
  assert.equal(upper('ğ'), 'Ğ');
  assert.equal(upper('ß'), 'ß');
  assert.equal(upper('7'), '7');
});

test('the board: rows of equal width, every letter and digit, and ways around it', () => {
  for (let layer = 0; layer < LAYERS.length; layer++) for (const lines of [false, true]) for (const row of rowsOf(layer, { lines })) assert.equal(row.reduce((n, k) => n + k.span, 0), 10, JSON.stringify(row.map(k => k.id)));
  for (const row of rowsOf(0, { digits: true })) assert.equal(row.reduce((n, k) => n + k.span, 0), 10);
  const all = rowsOf(0).flat().map(k => k.id);
  for (const id of ['a', 'z', '0', '9', 'space', 'delete', 'shift', 'done']) assert.ok(all.includes(id), id);
  assert.equal(new Set(LAYERS.flat().flatMap(r => Array.from(r))).size, LAYERS.flat().flatMap(r => Array.from(r)).length, 'no sign is there twice');
  const rows = rowsOf(0);
  assert.deepEqual(neighbour(rows, [1, 9], 1, 0), [1, 0]);
  assert.deepEqual(neighbour(rows, [0, 0], -1, 0), [0, 9]);
  assert.deepEqual(neighbour(rows, [3, 4], 0, 1), [4, 2], 'below B lies the space bar');
  assert.deepEqual(neighbour(rows, [4, 4], 0, 1), [0, 8], 'and below Done the board starts again');
});

test('only text can be written in, and a password is never shown', () => {
  assert.ok(writable({ localName: 'input', type: 'text' }) && writable({ localName: 'textarea' }));
  assert.ok(!writable({ localName: 'input', type: 'range' }) && !writable({ localName: 'input', type: 'text', readOnly: true }) && !writable(null));
  assert.ok(secret({ type: 'password' }) && secret({ type: 'text', autocomplete: 'new-password' }) && !secret({ type: 'text', autocomplete: 'off' }));
});

// ── keys used twice ───────────────────────────────────────────────────────
test('a key used twice is reported when the player did it, not when it came that way', () => {
  const action = (id, keys, pad = null, defaults = keys) => ({ id, label: id.toUpperCase(), keys, defaults, pad, hidden: false });
  const list = [action('use', ['KeyE'], 'X'), action('reload', ['KeyR'], 'X'), action('jump', ['KeyE'], 'A', ['Space'])];
  assert.deepEqual(doubles(list, list[0], {}), []);
  assert.deepEqual(doubles(list, list[0], { jump: { keys: ['KeyE'] } }), [{ label: 'JUMP', on: 'E' }]);
  assert.deepEqual(doubles(list, list[2], { jump: { keys: ['KeyE'] } }), [{ label: 'USE', on: 'E' }]);
  assert.deepEqual(doubles(list, list[1], { reload: { pad: 'X' } }), [{ label: 'USE', on: 'X' }]);
});
