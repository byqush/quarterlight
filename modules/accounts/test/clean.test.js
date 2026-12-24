import test from 'node:test';
import assert from 'node:assert/strict';
import { timed } from '../../../tools/testkit.mjs';
import { clean } from '../server/clean.js';

const r13 = s => s.replace(/[a-z]/gi, c => { const base = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const F = r13('shpx'), S = r13('fuvg'), N = r13('avttre'), G = r13('snttbg');

test('ordinary words pass unchanged, in many languages', () => {
  for (const text of ['Hello there, nice tower!', 'I am from Niger, not Nigeria.', 'Scunthorpe shiitake retardant', 'Mr Matsushita and Yoshitaka', 'a spicy spice', 'You have next. 455 coins @ the market!!',
    'I will pass, hit it with a hammer', 'Привет, как дела?', 'Günaydın, nasılsın?', '小林さん、こんにちは', 'अनिता', 'Größe über alles Mögliche', 'x\ny', 'tyranny of the clock', '👋🏽 hi', 'classic assassin bass', 'Dick van Dyke', 'e = mc2 / f(x)']) {
    assert.deepEqual(clean(text), { text, ok: true, reason: null }, text);
  }
});

test('swearing gets stars, whatever it is dressed up as', () => {
  assert.equal(clean(`oh ${F} no`).text, 'oh f*** no');
  for (const text of [F, F.toUpperCase(), `${F}ing`, F.replace('u', 'uuuu'), [...F].join(' '), [...F].join('.'), F.replace('u', 'ü'), F.replace('c', 'с'), S.replace('i', '1'), S.replace('i', '!'), `${F[0]}\u200b${F.slice(1)}`, `mega${F}`]) {
    const r = clean(text);
    assert.equal(r.ok, true, text); assert.ok(r.text.includes('*'), `${text} -> ${r.text}`);
  }
  assert.equal(clean(`so ${[...S].join(' ')} ha`).text, 'so s * * * ha');
});

test('hate is refused with a sentence', () => {
  for (const text of [N, `you ${N}s`, N.replace('i', '1'), G.toUpperCase(), [...G].join('-'), r13('xvyy lbhefrys'), `go ${r13('xvyy  LBHEFRYS')} now`, r13('xlf')]) {
    const r = clean(text);
    assert.equal(r.ok, false, text); assert.match(r.reason, /^[A-Z].*\.$/);
  }
});

test('names are judged more strictly', () => {
  assert.equal(clean('Copper Fox', { strict: true }).ok, true);
  assert.equal(clean(`Mr ${S}`, { strict: true }).ok, false);
});

test('strange input: empty, huge, towers of accents, floods', () => {
  for (const [input, text] of [['', ''], [null, ''], [undefined, ''], ['   ', ''], [42, '42'], ['a' + '\u0301'.repeat(40), 'á\u0301\u0301'], ['!'.repeat(50), '!'.repeat(9)], ['10000000000000', '10000000000000']]) assert.equal(clean(input).text, text);
});

timed('hostile input is judged as fast as any other', () => {
  const t = performance.now();
  for (const c of ['a ', 'f', 'f.', '1', '!', '\u0301', 'я']) clean(c.repeat(50000));
  assert.ok(performance.now() - t < 400, 'fast even for hostile input');
});

test('what nobody can see hides nothing, and an emoji keeps its colours', () => {
  for (const unseen of ['\uFE0F', '\u{E0101}', '\u{E0061}']) {
    assert.equal(clean([...F].join(unseen)).text, 'f***', JSON.stringify(unseen));
    assert.equal(clean([...N].join(unseen)).ok, false, JSON.stringify(unseen));
  }
  for (const text of ['I \u2764\uFE0F it', '1\uFE0F\u20E3 first', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F} hello']) assert.equal(clean(text).text, text);
});
