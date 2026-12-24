// clean(text): the one gate for every text other people can read. Swearing gets stars, hate is not sent.
// It sees through the usual tricks: letters of other alphabets that look the same, digits for letters, stretched and spaced-out words.
// It does not judge opinions, and it is no replacement for people who look after each other: blocking and reports are.
import { REFUSED, REFUSED_PHRASES, MASKED, HARMLESS } from './words.js';

const HIDDEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0E\uFEFF\uFFA0\uFFF9-\uFFFB]/g;
// The rest of what nobody can see. An emoji may keep the sign that makes it colourful, and a flag the letters it is made of.
const UNSEEN = /(?<=[\p{L}\p{M}\p{Nd}])\uFE0F(?!\u20E3)|(?<![\u{1F3F4}\u{E0020}-\u{E007F}])[\u{E0000}-\u{E007F}]|[\u{E0080}-\u{E0FFF}]/gu;
const PILE = /(\p{M}{2})\p{M}+/gu;                      // a tower of accents over one letter
const FLOOD = /(\P{Nd})\1{9,}/gu;                       // the same sign more than nine times
const LONGEST = 4000;

const LOOKS = new Map(Object.entries({
  а: 'a', в: 'b', с: 'c', ԁ: 'd', е: 'e', ё: 'e', һ: 'h', і: 'i', ї: 'i', ј: 'j', к: 'k', ӏ: 'l', м: 'm', н: 'h', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x', ѵ: 'v', ԝ: 'w',
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ı: 'i', ł: 'l', ø: 'o', đ: 'd', ħ: 'h', ß: 'ss', æ: 'ae', œ: 'oe',
}));
const DIGITS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };
const SIGNS = { '@': 'a', $: 's', '!': 'i', '|': 'i', '€': 'e', '+': 't' };

// ── words into patterns ───────────────────────────────────────────────────
const ENDING = '(?:s|es|d|ed|er|ers|r|in|ing|y)?';
/** Every letter may be stretched; double letters have to be at least double, or a country would become an insult. */
const stretch = word => word.replace(/(.)\1*/g, run => (run.length > 1 ? `${run[0]}{${run.length},}` : `${run}+`));
function patternOf(list) {
  const inside = list.filter(w => w[0] === '*').map(w => stretch(w.slice(1))), plain = list.filter(w => w[0] !== '*');
  const whole = plain.map(w => (w.length > 3 ? `${stretch(w)}${ENDING}` : stretch(w)));             // short words with an ending would hit surnames
  return { anywhere: new RegExp(`(?:${inside.join('|')})`), whole: new RegExp(`^(?:${[...inside.map(w => w + ENDING), ...whole].join('|')})$`) };
}
const BAD = patternOf(REFUSED), RUDE = patternOf(MASKED), FINE = new RegExp(HARMLESS.join('|'), 'g');
const PHRASES = new RegExp(` (?:${REFUSED_PHRASES.map(p => p.split(' ').map(stretch).join(' ')).join('|')}) `);

// ── reading ───────────────────────────────────────────────────────────────
/** The words of a text in plain small letters, each with the place it came from: [{ s, from, to, gap }], gap = what stood before it. */
function wordsOf(chars) {
  const plain = chars.map(c => {
    const small = c.toLowerCase(), base = small.normalize('NFKD').replace(/\p{M}/gu, '');
    return /^[a-z]+$/.test(base) ? base : LOOKS.get(base) ?? LOOKS.get(small) ?? '';
  });
  const letter = i => plain[i] !== undefined && plain[i] !== '';
  // Digits and signs are letters only when they stand among letters: "sh1p" yes, "455" no, "hi!" no.
  const signs = chars.map((c, i) => {
    if (letter(i)) return plain[i];
    if (c in DIGITS && (letter(i - 1) || letter(i + 1))) return DIGITS[c];
    if (c in SIGNS && letter(i + 1)) return SIGNS[c];
    return '';
  });
  const words = [];
  let word = null, gap = '';
  signs.forEach((s, i) => {
    if (!s) { if (word) { words.push(word); word = null; gap = ''; } if (!/\p{M}/u.test(chars[i])) gap += chars[i]; return; }
    word ??= { s: '', from: i, to: i, gap };
    word.s += s;
    word.to = i;
  });
  if (word) words.push(word);
  return words;
}

/** Words somebody took apart: "f u n" and "f.u.n", but not two ordinary words with a dash between them unless they form exactly one. */
function rejoined(words) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    let j = i, s = words[i].s, single = s.length === 1;
    while (j + 1 < words.length && words[j + 1].gap.length <= 3) {
      const next = words[j + 1], close = next.gap.length === 1 && next.gap !== ' ' && next.gap !== '\n';
      if (!(single && next.s.length === 1) && !close) break;
      single &&= next.s.length === 1;
      s += next.s;
      j++;
      if (s.length > 3) out.push({ s, from: words[i].from, to: words[j].to });
      if (s.length > 24) break;
    }
  }
  return out;
}

const isIn = (pattern, word, joined) => pattern.whole.test(word) || (!joined && pattern.anywhere.test(word.replace(FINE, m => ' '.repeat(m.length))));

/**
 * { text, ok, reason }. text is what may be shown. ok false: do not send it, and show reason to the writer.
 * opts.strict: for names and other lasting labels, where swearing is refused instead of masked.
 */
export function clean(input, { strict = false } = {}) {
  const text = String(input ?? '').slice(0, LONGEST).normalize('NFC').replace(HIDDEN, '').replace(UNSEEN, '').replace(PILE, '$1').replace(FLOOD, (run, c) => c.repeat(9)).trim();
  const chars = [...text], words = wordsOf(chars), joined = rejoined(words);
  const no = reason => ({ text, ok: false, reason });
  const found = pattern => [...words.filter(w => isIn(pattern, w.s, false)), ...joined.filter(w => isIn(pattern, w.s, true))];

  if (found(BAD).length || PHRASES.test(` ${words.map(w => w.s).join(' ')} `)) return no(strict ? 'That name hurts people. Please choose another one.' : 'Those words hurt people, so nothing was sent. Say it another way.');
  const rude = found(RUDE);
  if (!rude.length) return { text, ok: true, reason: null };
  if (strict) return no('That word does not belong in a name. Please choose another one.');
  for (const { from, to } of rude) for (let i = from + 1; i <= to; i++) if (/[\p{L}\p{M}\p{Nd}$@!|+€]/u.test(chars[i])) chars[i] = '*';
  return { text: chars.join(''), ok: true, reason: null };
}
