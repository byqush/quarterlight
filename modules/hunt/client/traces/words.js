// How a sentence is spoken: in phrases that can be read in one look, each with its syllables, its pauses, and its melody. Pure functions, so they have tests. Owner: W13.5.

const LONGEST = 76;                    // characters of a phrase, about one line of captions
const SYLLABLE = 0.148, WORD = 0.045;  // seconds
const PAUSE = { ',': 0.16, ':': 0.2, ';': 0.2, '.': 0.3, '?': 0.32, '!': 0.3 };
const SILENCE = 0.8;                   // of a "..." that stands by itself
const HURRY = 1.25;                    // times her usual pace, at most

/** Groups of vowels, with a silent e at the end left out. At least one. */
export function vowelsOf(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, ''), groups = w.replace(/(?<=[a-z]{2}[^aeiouyl])e$/, '').match(/[aeiouy]+/g);
  return groups?.map(g => g[0]) ?? ['a'];
}

/** { list: [{ at, long, vowel, tone, loud, sharp }], seconds }: when each syllable begins, how high and how loud it is. The same text always sounds the same. */
export function syllablesOf(text) {
  const words = text.split(/\s+/).filter(w => /[a-z0-9]/i.test(w)), list = [];
  let t = 0.02;
  words.forEach((word, n) => {
    const vowels = vowelsOf(word), stop = word.match(/[,.:;?!]+$/)?.[0]?.[0] ?? '', along = words.length < 2 ? 0 : n / (words.length - 1);
    vowels.forEach((vowel, i) => {
      const heavy = i === 0 && word.length > 3, last = i === vowels.length - 1, long = SYLLABLE * (heavy ? 1.18 : 0.94) * (last && stop ? 1.35 : 1);
      // The melody sinks through a sentence, a question lifts its end, and a heavy syllable stands out.
      const tone = 1.1 - along * 0.16 + (heavy ? 0.07 : 0) + (last && stop === '?' ? 0.22 : 0) + ((word.length * 7 + i * 5 + n) % 5 - 2) * 0.014;
      list.push({ at: t, long, vowel, tone, loud: heavy ? 0.95 : 0.7, sharp: i === 0 && /^[stkcpfxz]/i.test(word) });
      t += long;
    });
    t += stop ? PAUSE[stop] : WORD;
  });
  return { list, seconds: t };
}

/** [{ text, wait }]: what is shown and spoken in one go, and how many seconds of silence come before it. "..." is silence; it stays readable at the end of a phrase. */
export function phrasesOf(text) {
  const out = [];
  let wait = 0;
  for (const part of text.split(/(?<=[.?!])\s+/)) {
    if (!/[a-z0-9]/i.test(part)) { if (out.length) wait += SILENCE; continue; }
    const last = out.at(-1);
    if (last && !wait && last.text.length + part.length < LONGEST) { last.text += ` ${part}`; continue; }
    if (part.length <= LONGEST * 1.35) { out.push({ text: part, wait }); wait = 0; continue; }
    for (const piece of cut(part)) { out.push({ text: piece, wait }); wait = 0; }
  }
  return out;
}
/** A long sentence is cut at a comma near its middle, otherwise between two words. */
function cut(s) {
  if (s.length <= LONGEST * 1.35) return [s];
  const spots = [...s.matchAll(/, | /g)].map(m => ({ i: m.index + m[0].length, cost: Math.abs(m.index - s.length / 2) + (m[0].length > 1 ? 0 : 25) })).sort((a, b) => a.cost - b.cost);
  if (!spots.length) return [s];
  return [...cut(s.slice(0, spots[0].i).trim()), ...cut(s.slice(spots[0].i).trim())];
}

/**
 * The whole plan: { lines: [{ text, at, seconds }], seconds, speed }, all in seconds. most: what the caller has planned for it; she hurries a little when that is
 * tight, never so much that nobody could read along.
 */
export function planOf(text, most = Infinity) {
  let t = 0.45;
  const lines = phrasesOf(text).map(p => { t += p.wait; const line = { text: p.text, at: t, seconds: syllablesOf(p.text).seconds }; t += line.seconds + 0.1; return line; });
  const speed = Math.min(HURRY, Math.max(1, t / most));
  for (const l of lines) { l.at /= speed; l.seconds /= speed; }
  return { lines, seconds: t / speed, speed };
}
