// What an avatar is made of. A recipe is plain JSON; anything missing or unknown falls back to a safe value,
// so a recipe from an older version, another server or a hostile client always gives a presentable figure.
import { rng, hash } from '../../shared/rng.js';

const named = o => Object.entries(o).map(([id, title]) => ({ id, title }));

/** Every choice, in the order a wardrobe should show it. */
export const PARTS = {
  kind: named({ human: 'Person', cat: 'Alley cat', robot: 'Robot', astronaut: 'Star diver', golem: 'Block golem', lantern: 'Paper lantern' }),
  build: named({ slim: 'Slim', medium: 'Medium', curvy: 'Curvy', strong: 'Strong', round: 'Round' }),
  eyes: named({ round: 'Round', wide: 'Wide', sleepy: 'Sleepy', happy: 'Happy', sharp: 'Sharp', dot: 'Dots', lash: 'Lashes', spark: 'Sparkling' }),
  brows: named({ none: 'None', soft: 'Soft', thick: 'Thick', raised: 'Raised', stern: 'Stern', thin: 'Thin' }),
  mouth: named({ smile: 'Smile', grin: 'Grin', calm: 'Calm', smirk: 'Smirk', cat: 'Curl', oh: 'Surprised', gap: 'Gap tooth', pout: 'Pout' }),
  marks: named({ none: 'None', blush: 'Blush', freckles: 'Freckles', stripe: 'Paint stripe', stars: 'Star stickers' }),
  beard: named({ none: 'None', stubble: 'Stubble', moustache: 'Moustache', goatee: 'Goatee', full: 'Full beard' }),
  hair: named({
    none: 'None', buzz: 'Buzz cut', crop: 'Textured crop', sweep: 'Side sweep', bob: 'Bob', long: 'Long', ponytail: 'Ponytail', bun: 'Top knot', puffs: 'Puffs',
    afro: 'Afro', spikes: 'Spikes', mohawk: 'Mohawk', curls: 'Curls', braids: 'Braids', locs: 'Locs', quiff: 'Quiff',
  }),
  top: named({ tee: 'T-shirt', stripes: 'Striped tee', long: 'Long sleeve', hoodie: 'Hoodie', sweater: 'Roll-neck', shirt: 'Shirt', tank: 'Tank top', badge: 'Coin tee', baseball: 'Raglan' }),
  bottom: named({ jeans: 'Jeans', cargo: 'Cargo trousers', wide: 'Wide trousers', leggings: 'Leggings', shorts: 'Shorts', skirt: 'Skirt', dungarees: 'Dungarees', joggers: 'Joggers' }),
  shoes: named({ sneakers: 'Sneakers', hightops: 'High-tops', boots: 'Boots', platforms: 'Platforms', loafers: 'Loafers', bare: 'Barefoot' }),
  outer: named({ none: 'None', bomber: 'Bomber', denim: 'Work jacket', coat: 'Long coat', vest: 'Puffer vest', cloak: 'Cloak', poncho: 'Poncho', scarf: 'Scarf' }),
  hat: named({
    none: 'None', cap: 'Cap', beanie: 'Beanie', bucket: 'Bucket hat', top: 'Top hat', wide: 'Wide brim', beret: 'Beret', phones: 'Headphones', crown: 'Paper crown', helmet: 'Flight helmet', hard: 'Hard hat', band: 'Headband',
  }),
  glasses: named({ none: 'None', round: 'Round', square: 'Square', shades: 'Shades', visor: 'Visor', goggles: 'Goggles', patch: 'Eye patch', stars: 'Star frames' }),
  back: named({ none: 'None', pack: 'Backpack', tubes: 'Poster tubes', wings: 'Tin wings', jets: 'Twin jets', guitar: 'Guitar', radio: 'Boom radio', coin: 'Big coin' }),
};
const IDS = Object.fromEntries(Object.entries(PARTS).map(([k, list]) => [k, new Set(list.map(o => o.id))]));

export const SKINS = ['#fbe3d2', '#f6d0b1', '#eab98f', '#dba476', '#c68a5c', '#a86f45', '#8b5636', '#6e412b', '#5e3a29', '#48291f'];
export const DREAM_SKINS = ['#7fc8c0', '#9a8fe0', '#e58aa8', '#86b46a', '#6d9fe0', '#c9c4d6', '#e8a04e'];
export const HAIR_COLORS = ['#17131c', '#2b1d18', '#4a2c1d', '#6f4326', '#94572c', '#b9772f', '#dcae5e', '#efe0bd', '#a33a22', '#9b9aa6'];
export const DREAM_HAIR = ['#38d6c4', '#ff4f7b', '#6aa8ff', '#ff7a3d', '#8f6bd8', '#f2efe6', '#7ac05a'];
export const EYE_COLORS = ['#3b2417', '#6b4423', '#3f6b4a', '#3c6fa8', '#5d6675', '#a8702a', '#38a89a', '#8a5bd0'];

const DEFAULT = {
  v: 1, kind: 'human', build: 'medium', height: 1, skin: '#dba476',
  face: { eyes: 'round', eyeColor: '#3b2417', brows: 'soft', mouth: 'smile', marks: 'none', beard: 'none' },
  hair: { style: 'crop', color: '#2b1d18' },
  top: { style: 'tee', color: '#f5ecdd', color2: '#ff7a3d' }, bottom: { style: 'jeans', color: '#33466b', color2: '#c98b4a' },
  shoes: { style: 'sneakers', color: '#d9483b', color2: '#f5ecdd' }, outer: { style: 'none', color: '#2f4858', color2: '#ffd27a' },
  hat: { style: 'none', color: '#ff7a3d', color2: '#f5ecdd' }, glasses: { style: 'none', color: '#1d1a26', color2: '#38d6c4' },
  back: { style: 'none', color: '#7a4a32', color2: '#ffd27a' },
};
export const HEIGHT = [0.86, 1.12];
const HEX = /^#[0-9a-f]{6}$/i;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const color = (v, fallback) => typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fallback;
const choice = (kind, v, fallback) => typeof v === 'string' && IDS[kind].has(v) ? v : fallback;

const PLACES = ['top', 'bottom', 'shoes', 'neck', 'outer', 'hands', 'back', 'face', 'hat', 'held'], TOKEN = /^[\w:.-]{1,64}$/;
/** What is worn on top of the plain parts: pieces of modules, named by the id of their item. The server alone decides who wears what. */
function wornOf(input) {
  const w = obj(input), out = {};
  for (const place of PLACES) {
    const p = obj(w[place]);
    if (typeof p.id !== 'string' || !TOKEN.test(p.id)) continue;
    out[place] = { id: p.id, c: (Array.isArray(p.c) ? p.c : []).slice(0, 3).filter(c => typeof c === 'string' && HEX.test(c)).map(c => c.toLowerCase()), f: typeof p.f === 'string' && TOKEN.test(p.f) ? p.f : null };
  }
  return out;
}

/** Any value to a complete, valid recipe. */
export function normalizeRecipe(input) {
  const r = obj(input), f = obj(r.face), d = DEFAULT;
  const wear = key => {
    const w = obj(r[key]);
    return { style: choice(key, w.style, d[key].style), color: color(w.color, d[key].color), color2: color(w.color2, d[key].color2) };
  };
  return {
    v: 1, kind: choice('kind', r.kind, d.kind), build: choice('build', r.build, d.build),
    height: Number.isFinite(r.height) ? Math.min(HEIGHT[1], Math.max(HEIGHT[0], r.height)) : d.height,
    skin: color(r.skin, d.skin),
    face: {
      eyes: choice('eyes', f.eyes, d.face.eyes), eyeColor: color(f.eyeColor, d.face.eyeColor), brows: choice('brows', f.brows, d.face.brows),
      mouth: choice('mouth', f.mouth, d.face.mouth), marks: choice('marks', f.marks, d.face.marks), beard: choice('beard', f.beard, d.face.beard),
    },
    hair: { style: choice('hair', obj(r.hair).style, d.hair.style), color: color(obj(r.hair).color, d.hair.color) },
    top: wear('top'), bottom: wear('bottom'), shoes: wear('shoes'), outer: wear('outer'), hat: wear('hat'), glasses: wear('glasses'), back: wear('back'),
    worn: wornOf(r.worn), ...(r.mannequin === true ? { mannequin: true } : null),
  };
}

// Outfits that work together: top, its second colour, bottom, shoes, outer layer, accent.
const OUTFITS = [
  ['#f5ecdd', '#d9483b', '#33466b', '#d9483b', '#2f4858', '#ffd27a'], ['#e8a33d', '#5b2a3c', '#3a2f45', '#f5ecdd', '#5b2a3c', '#38d6c4'],
  ['#2f6f73', '#f2c879', '#2a2838', '#e8663d', '#d8c3a0', '#e8663d'], ['#c94f5d', '#f5ecdd', '#d9c7a8', '#4a2c2a', '#3b4a3f', '#f2c879'],
  ['#1f2a44', '#f0b64a', '#8a6b4f', '#f0ead8', '#b5472f', '#f0b64a'], ['#7a9e7e', '#f5ecdd', '#4b3b52', '#efe3cc', '#6b4a35', '#ff8a5c'],
  ['#efe3cc', '#3f7f8c', '#6e3b3b', '#241f2e', '#3f7f8c', '#ff7a3d'], ['#3a2f55', '#ff8a5c', '#1f1d2b', '#ff8a5c', '#a43f5f', '#ffd27a'],
  ['#e9785a', '#fbe8c8', '#27485a', '#fbe8c8', '#f0d9ae', '#38d6c4'], ['#8fb8c9', '#24344d', '#d8b98c', '#7a4a32', '#24344d', '#e8a33d'],
  ['#262433', '#38d6c4', '#3d3a4f', '#38d6c4', '#55506b', '#ff4f7b'], ['#b9cf8b', '#6a4a3a', '#6a4a3a', '#e6dcc3', '#c96f3b', '#c94f5d'],
  ['#d9a0a6', '#7a2f45', '#404a68', '#f5ecdd', '#7a2f45', '#f2c879'], ['#f2c94c', '#2b2b38', '#2b2b38', '#f2c94c', '#3c6e71', '#f5ecdd'],
];
const TALLIES = {                                                          // how often a style turns up by chance, 1 when not listed
  hair: { none: 0.3, mohawk: 0.5, buzz: 0.7 }, mouth: { oh: 0.3, pout: 0.5, smile: 2.5, grin: 1.5 }, eyes: { dot: 0.5, round: 2.5, wide: 2, happy: 0.7, sleepy: 0.7 },
  outer: { none: 5, cloak: 0.8, poncho: 0.7 }, hat: { none: 9, crown: 0.6, top: 0.5, hard: 0.5, helmet: 0.7 }, glasses: { none: 10, patch: 0.3, stars: 0.5, visor: 0.7 },
  back: { none: 9, wings: 0.7, coin: 0.4, jets: 0.6 }, marks: { none: 6, blush: 2, stripe: 0.4, stars: 0.4 }, beard: { none: 5 }, shoes: { bare: 0.1, sneakers: 2 },
  brows: { none: 0.15, soft: 2 }, bottom: { jeans: 1.6 }, kind: { human: 13 }, build: { medium: 2 }, top: {},
};
function draw(r, kind) {
  const w = TALLIES[kind], list = PARTS[kind];
  let left = r() * list.reduce((s, o) => s + (w[o.id] ?? 1), 0);
  for (const o of list) { left -= w[o.id] ?? 1; if (left <= 0) return o.id; }
  return list[0].id;
}

/** A tasteful stranger. The same seed always gives the same one. */
export function randomRecipe(seed = Math.floor(Math.random() * 4294967296)) {
  const r = rng(hash('avatar', seed)), [top, top2, bottom, shoes, outer, accent] = r.pick(OUTFITS), kind = draw(r, 'kind');
  const skinAt = r.int(0, SKINS.length - 1), dream = r.chance(0.09), skin = dream ? r.pick(DREAM_SKINS) : SKINS[skinAt];
  const natural = skinAt > 5 && r.chance(0.75) ? r.int(0, 2) : r.int(0, HAIR_COLORS.length - 1);
  const wears = { outer: draw(r, 'outer'), hat: draw(r, 'hat'), glasses: draw(r, 'glasses'), back: draw(r, 'back') };
  if (['cloak', 'poncho', 'coat'].includes(wears.outer) && wears.back !== 'none') wears.back = 'none';       // nothing pokes through cloth
  if (['helmet', 'phones'].includes(wears.hat) && wears.glasses === 'goggles') wears.glasses = 'none';
  const fur = { cat: ['#e79a4b', '#5a5566', '#efe0c8', '#2c2833', '#a8743f', '#9aa0ad'], golem: ['#8d8799', '#7b8a7a', '#a08a72', '#5d6078'], robot: ['#e8dfcd', '#d9483b', '#4f8f8b', '#e8a33d', '#6f7a8f'], astronaut: [top], lantern: ['#ffcf8a', '#ff9a6b', '#f7b0b8', '#f5e6b8'] }[kind];
  const wearable = (style, c, c2) => ({ style, color: c, color2: c2 });
  return normalizeRecipe({
    kind, build: draw(r, 'build'), height: Math.round((0.93 + r() * 0.07 + r() * 0.07) * 100) / 100, skin: fur ? r.pick(fur) : skin,
    face: { eyes: draw(r, 'eyes'), eyeColor: kind === 'human' || kind === 'cat' ? r.pick(EYE_COLORS) : r.pick(['#ffd27a', '#38d6c4', '#ff7a3d', '#6aa8ff']), brows: draw(r, 'brows'), mouth: draw(r, 'mouth'), marks: draw(r, 'marks'), beard: kind === 'human' ? draw(r, 'beard') : 'none' },
    hair: { style: kind === 'human' ? draw(r, 'hair') : 'none', color: dream || r.chance(0.14) ? r.pick(DREAM_HAIR) : HAIR_COLORS[natural] },
    top: wearable(draw(r, 'top'), top, top2), bottom: wearable(draw(r, 'bottom'), bottom, accent), shoes: wearable(draw(r, 'shoes'), shoes, shoes === '#f5ecdd' ? accent : '#f5ecdd'),
    outer: wearable(wears.outer, outer, accent), hat: wearable(wears.hat, r.chance(0.5) ? accent : outer, top2),
    glasses: wearable(wears.glasses, r.pick(['#1d1a26', '#5b2a3c', '#e8dfcd', accent]), r.pick(['#38d6c4', '#ff7a3d', '#6aa8ff', '#ffd27a'])), back: wearable(wears.back, r.pick([outer, bottom, '#7a4a32']), accent),
  });
}
