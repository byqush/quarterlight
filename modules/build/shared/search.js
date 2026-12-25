// Finds a block or a thing by what somebody would call it: its name, its tags, its colour, what it does. One wrong letter is forgiven.
//
//   const index = createIndex([{ kind: 'block', def }, ...]);
//   find(index, 'dark red brick')  ->  [{ kind, id, def, score, shape }]   best first; shape: the word "stairs" was in the question
import { SHAPE_NAMES } from '../../../shared/cells.js';

const TITLE = 10, TAG = 6, CATEGORY = 5, COLOR = 4, SECOND = 1.5, TRAIT = 3;     // how much a word counts, by where it stands
const EXACT = 1, START = 0.8, INSIDE = 0.4, TYPO = 0.25, TYPO_START = 0.18;      // and by how well it fits
const FEW = 8;                         // with more good answers than this nobody needs the ones that only sound alike
const TWO_COLORS = new Set(['stripes', 'awning', 'checker', 'carpet', 'tile', 'terrazzo']);      // patterns whose second colour one sees at once

const SHAPES = new Map([...SHAPE_NAMES.map((name, i) => [name, i]), ['stair', 2], ['step', 2], ['steps', 2], ['ramp', 3], ['half', 1], ['pillar', 4], ['column', 4], ['pole', 4]]);
const FILLER = new Set(['a', 'an', 'the', 'of', 'with', 'and', 'for', 'in', 'block', 'blocks', 'thing', 'things', 'colour', 'color', 'coloured', 'colored']);
/** What people say, and what it is called here. */
const ALSO = {
  gray: ['grey'], silver: ['grey', 'metal'], cyan: ['teal'], turquoise: ['teal'], aqua: ['teal', 'water'], mint: ['teal', 'green'], violet: ['purple'], lilac: ['purple'], magenta: ['pink'], fuchsia: ['pink'],
  crimson: ['red'], scarlet: ['red'], maroon: ['red'], navy: ['blue'], azure: ['blue'], lime: ['green'], olive: ['green'], cream: ['beige'], tan: ['beige', 'brown'], ivory: ['white'], golden: ['gold', 'yellow'], amber: ['orange'],
  timber: ['wood'], lumber: ['wood'], wooden: ['wood'], rock: ['stone'], cement: ['concrete'], bush: ['hedge'], foliage: ['leaves'], tree: ['log', 'leaves'], soil: ['earth'], dirt: ['earth'], road: ['asphalt'], pavement: ['paving'],
  light: ['lamp', 'glow'], lantern: ['lamp'], bulb: ['lamp', 'bulbs'], led: ['neon'], shiny: ['glow', 'metal'], glowing: ['glow'], sofa: ['seat'], couch: ['seat'], stool: ['seat', 'chair'], sit: ['seat'], poster: ['sign'], billboard: ['sign'],
  gate: ['door'], gateway: ['door'], teleport: ['door', 'portal'], rug: ['carpet'], fabric: ['cloth'], textile: ['cloth'], fluid: ['water', 'liquids'], transparent: ['clear', 'glass'], bouncy: ['bounce'], slippery: ['slippery', 'ice'],
  ladder: ['climb'], button: ['press'], switch: ['lever', 'press'], elevator: ['lift'], plant: ['nature', 'leaves'], screen: ['monitor', 'screen'], tv: ['television', 'screen'],
};

const plain = text => String(text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const wordsOf = text => plain(text).match(/[a-z0-9]+/g) ?? [];
/** "lamps" and "lamp" are the same question. */
const single = word => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);

// ── colours ───────────────────────────────────────────────────────────────
/** What people call a colour, best word first: '#b5452f' -> ['red', 'brown']. Between two names it has both. */
export function colorWords(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '');
  if (!m) return [];
  const [r, g, b] = m.slice(1).map(v => parseInt(v, 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min, l = (max + min) / 2, out = [];
  let hue = 0;
  if (c > 0) hue = 60 * (max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4);
  if (l < 0.2) out.push('black');
  if (c < 0.1) { if (l > 0.82) out.push('white'); else if (l >= 0.13) out.push('grey'); }
  if (c >= 0.06 && l >= 0.05) {
    const strong = c > 0.42, warm = hue < 75 || hue >= 345;
    if (warm && l > 0.62 && c < 0.42) out.push('beige', ...(l > 0.8 ? ['white'] : []));
    else if (hue >= 12 && hue < 62 && l < 0.56 && !(strong && l > 0.45)) out.push('brown');
    if (c >= 0.1) {
      if (hue < 14 || hue >= 346) out.push(l > 0.66 ? 'pink' : 'red');
      if (hue >= 10 && hue < 42 && strong) out.push('orange');
      if (hue >= 36 && hue < 68 && l > 0.38 && c > 0.3) out.push('yellow', 'gold');
      if (hue >= 64 && hue < 168 || (hue >= 50 && hue < 64 && l < 0.5)) out.push('green');
      if (hue >= 158 && hue < 200) out.push('teal');
      if (hue >= 194 && hue < 256) out.push('blue');
      if (hue >= 246 && (hue < 312 || (hue < 338 && l < 0.4))) out.push('purple');
      if (hue >= 300 && hue < 350 && l > 0.35) out.push('pink');
      if (hue >= 330 && hue < 350 && l <= 0.62) out.push('red');
    }
  }
  if (l < 0.3) out.push('dark'); else if (l > 0.74) out.push('pale');
  return [...new Set(out)];
}

// ── the index ─────────────────────────────────────────────────────────────
/** Words for what something does, so that "climb", "glow" or "wall" find it although no title says so. */
function traits(kind, d) {
  const out = [];
  if (d.glow > 0 || d.light) out.push('glow', 'lamp');
  if (kind === 'prop') { if (d.mount === 'wall') out.push('wall', 'hang'); if (d.seats) out.push('seat'); return out; }
  if (d.opacity < 1) out.push('clear');
  if (d.climb) out.push('climb');
  if (d.bounce) out.push('bounce');
  if (d.slip) out.push('slippery');
  if (d.push) out.push('moving');
  if (d.sound) out.push(d.sound);
  return out;
}

/** entries: [{ kind: 'block' | 'prop', def }]. Hidden definitions are left out here, so no search can ever show them. */
export function createIndex(entries) {
  const vocab = new Map(), list = [];
  for (const { kind, def } of entries) {
    if (!def || def.hidden) continue;
    const words = new Map(), title = wordsOf(def.title);
    const add = (all, weight) => { for (const raw of all) { const w = single(raw); if (!(words.get(w) >= weight)) words.set(w, weight); if (!vocab.has(w)) vocab.set(w, vocab.size); } };
    add(title, TITLE);
    add((def.tags ?? []).flatMap(wordsOf), TAG);
    add(wordsOf(def.category), CATEGORY);
    add(colorWords(def.color ?? def.data?.color), COLOR);
    if (TWO_COLORS.has(def.pattern)) add(colorWords(def.color2).filter(w => w !== 'dark' && w !== 'pale'), SECOND);
    add(traits(kind, def), TRAIT);
    list.push({ kind, id: def.id, def, title: title.map(single).join(' '), words: [...words] });
  }
  return { list, vocab };
}

// ── asking ────────────────────────────────────────────────────────────────
/** Steps between two words: a letter too many, missing, wrong, or two swapped. Stops counting above max. */
export function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
      if (!same && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 1);
      row.push(v);
      if (v < least) least = v;
    }
    if (least > max) return max + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

function fit(token, word) {
  if (word === token) return EXACT;
  if (word.startsWith(token)) return START;
  if (token.length >= 4 && word.includes(token)) return INSIDE;
  return 0;
}
function near(token, word) {
  if (token.length < 3 || (token.length === 3 && token[0] !== word[0])) return 0;
  const max = token.length >= 8 ? 2 : 1;
  if (distance(token, word, max) <= max) return TYPO;
  if (token.length < 4 || word.length <= token.length) return 0;                         // still being typed: compare with the beginning
  for (const n of [token.length, token.length + 1, token.length - 1]) if (distance(token, word.slice(0, n), 1) <= 1) return TYPO_START;
  return 0;
}

/** Which words of the vocabulary answer this token, and how well. */
function answers(vocab, token, loose) {
  const asked = [...new Set([token, single(token)])], others = (ALSO[token] ?? ALSO[single(token)] ?? []).map(single), out = new Map();
  for (const word of vocab.keys()) {
    let best = 0;
    for (const t of asked) best = Math.max(best, fit(t, word));
    if (best < START) for (const t of others) if (word === t) best = Math.max(best, START * 0.9);
    if (!best && loose) for (const t of asked) best = Math.max(best, near(t, word));
    if (best) out.set(word, best);
  }
  return out;
}

function run({ list, vocab }, tokens, loose) {
  const found = tokens.map(t => answers(vocab, t, loose)), asked = tokens.map(single).join(' '), out = [];
  if (found.some(f => !f.size)) return out;
  for (const e of list) {
    let score = 0;
    for (const f of found) {
      let best = 0;
      for (const [word, weight] of e.words) { const q = f.get(word); if (q && q * weight > best) best = q * weight; }
      if (!best) { score = 0; break; }
      score += best;
    }
    if (!score) continue;
    if (e.title === asked) score += 20; else if (e.title.startsWith(asked)) score += 6;
    out.push({ kind: e.kind, id: e.id, def: e.def, score, shape: null });
  }
  return out;
}

const byScore = (a, b) => b.score - a.score;        // sorting is stable: what is equally good stays in the order of the library

/** Does something carry every one of these words in its name? Then nobody meant a word that sounds like it. */
const isNamed = (def, tokens) => { const words = new Set(wordsOf(def.title).map(single)); return tokens.every(t => words.has(single(t))); };
/** The same for a whole question, small words left aside: the shelf turns to the side on which such a thing lies. */
export function isCalled(def, question) {
  const all = wordsOf(question), telling = all.filter(t => !FILLER.has(t)), tokens = telling.length ? telling : all;
  return tokens.length > 0 && isNamed(def, tokens);
}

/** Few answers are filled up with those that sound alike; they always come last. A planter is a planter, though, and no plaster. */
function search(index, tokens) {
  const good = run(index, tokens, false).sort(byScore);
  if (good.length > FEW || good.some(r => isNamed(r.def, tokens)) || (good.length && tokens.every(t => ALSO[t]))) return good;
  const have = new Set(good.map(r => `${r.kind} ${r.id}`));
  return [...good, ...run(index, tokens, true).filter(r => !have.has(`${r.kind} ${r.id}`)).sort(byScore)];
}

/** Everything that answers a question, best first. An empty question is answered with everything, in the order of the library. */
export function find(index, question) {
  let tokens = wordsOf(question).slice(0, 8);
  const whole = tokens.map(single).join(' ');
  const telling = tokens.filter(t => !FILLER.has(t));
  if (telling.length) tokens = telling;
  if (!tokens.length) return index.list.map(e => ({ kind: e.kind, id: e.id, def: e.def, score: 0, shape: null }));
  const word = tokens.find(t => SHAPES.has(t));
  if (!word) {
    const all = search(index, tokens), i = all.length ? all.findIndex(r => wordsOf(r.def.title).map(single).join(' ') === whole) : -1;
    if (i > 0) all.unshift(...all.splice(i, 1));                                         // the full name, also with a small word that is not asked for
    return all;
  }
  // "brick stairs": what is called so comes first, then every brick, to be taken as stairs.
  let named = run(index, tokens, false).sort(byScore);
  if (!named.length) named = run(index, tokens, true).sort(byScore);                     // "presure plate" is a name with a slip in it
  const rest = tokens.filter(t => t !== word), have = new Set(named.map(r => `${r.kind} ${r.id}`));
  const others = rest.length ? search(index, rest) : index.list.map(e => ({ kind: e.kind, id: e.id, def: e.def, score: 0, shape: null }));
  return [...named, ...others.filter(r => r.kind === 'block' && !have.has(`${r.kind} ${r.id}`)).map(r => ({ ...r, shape: SHAPES.get(word) }))];
}
