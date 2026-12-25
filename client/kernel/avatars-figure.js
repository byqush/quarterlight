// Recipe to figure: picks the parts, lets coats replace sleeves and hats flatten hair, and says how the face is to be painted.
import { Mesh, rgb, blend, darker, lighter } from './avatars-mesh.js';
import { skeleton } from './avatars-rig.js';
import { BUILDS, SLEEVES, head, torso, arms, legs, shoes } from './avatars-body.js';
import { hair, beard, hat, hatCovers } from './avatars-hair.js';
import { outer, glasses, coatSkin, OUTER_SLEEVES } from './avatars-gear.js';
import { back } from './avatars-back.js';
import { catParts, robot, astronaut, golem, lantern, FACE_AT } from './avatars-kinds.js';
import { PARTS, normalizeRecipe } from './avatars-recipe.js';
import { dress, sew, kitFor, finishOf, pieceOf, HELD } from './avatars-pieces.js';

const light = hex => { const c = rgb(hex); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; };
const index = (kind, id) => PARTS[kind].findIndex(o => o.id === id);
const HAIR_TOPS = { bun: 0.1, afro: 0.13, spikes: 0.12, mohawk: 0.16, puffs: 0.06, quiff: 0.07 }, HAT_TOPS = { top: 0.18, beanie: 0.12, crown: 0.08, hard: 0.07, phones: 0.07, wide: 0.05, cap: 0.04, bucket: 0.04, beret: 0.09, helmet: 0.04 };
const WIDE_HEAD = { robot: 1.05, astronaut: 1.2, golem: 1.08, lantern: 1.16 };       // hats and glasses made for a skull, stretched to fit
const DRAPED = ['none', 'cloak', 'poncho', 'scarf'];                          // what fits a body that is not a person's
const BULKY = { robot: 0.016, astronaut: 0.036, golem: 0.03, lantern: 0.012 };   // how far those bodies stand out behind
const THICK = { bomber: 0.026, denim: 0.02, coat: 0.022, vest: 0.026, cloak: 0.03 }, SOFT = { hoodie: 0.03, sweater: 0.026 };      // what stands off the back: a jacket, or else the top

/** How far a top, whatever is sewn onto it and the waistband are pulled in under a jacket that stands open: otherwise their corners look out between those of the jacket. */
const TUCK = { hoodie: 0.022, sweater: 0.022, shirt: 0.019 }, OPEN = new Set(['bomber', 'denim', 'coat', 'vest']);
const tucked = (b, r) => (OPEN.has(r.outer.style) && !r.outer.closed ? { ...b, tuck: TUCK[r.top.style] ?? 0.014 } : b);

export const MAX_TRIANGLES = 2500;
const DETAILS = [1, 0.88, 0.76, 0.66, 0.56, 0.46, 0.36, 0.3, 0.24];
/** Sculpts a recipe. Whoever wears everything at once gets slightly coarser curves, so no figure ever costs more than the budget. */
export function sculpt(input) {
  let figure = null;
  for (let i = 0; i < DETAILS.length; i++) {
    figure = build(normalizeRecipe(input), new Mesh(DETAILS[i]));
    const over = figure.mesh.triangles / MAX_TRIANGLES;
    if (over <= 1) break;
    while (i + 2 < DETAILS.length && DETAILS[i + 2] > DETAILS[i] / over ** 0.5) i++;       // levels that cannot fit are not even tried: every try costs milliseconds
  }
  return figure;
}

/** The mesh, the joints of its skeleton, its height, how far wide clothes push the hanging arms out, and what the face shader needs. */
function build(r, m) {
  if (r.mannequin) undress(r);
  const b = BUILDS[r.build], other = !['human', 'cat'].includes(r.kind), pieces = dress(r), by = Object.fromEntries(pieces.map(p => [p.slot, { ...p.piece, c: p.w.c }]));
  const tone = slot => { m.tone = finishOf(r.worn[slot]?.f); };
  if (other && r.outer.style !== 'worn' && !DRAPED.includes(r.outer.style)) r.outer.style = 'none';
  m.bare = r.skin;
  if (FACE_AT[r.kind][2]) while (light(r.face.eyeColor) < 150) r.face.eyeColor = lighter(r.face.eyeColor, 0.12);              // a face made of light needs light colours
  r.covered = r.outer.style !== 'none' && r.outer.style !== 'scarf';
  if (other) ({ robot, astronaut, golem, lantern })[r.kind](m, r, b);
  else person(m, r, b, by, tone);

  tone('outer');
  outer(m, r.outer, r.kind === 'astronaut' ? { ...b, shoulder: b.shoulder + 0.03 } : b, r.back.style !== 'none');
  const bulk = other ? BULKY[r.kind] : by.outer?.bulk ?? THICK[r.outer.style] ?? SOFT[r.top.style] ?? 0.014;
  tone('back');
  back(m, r.back, b, bulk);
  const k = WIDE_HEAD[r.kind] ?? 1;
  const onHead = (fn, z = 0) => m.place([0, other ? 1.65 * (1 - k) + (r.kind === 'astronaut' ? -0.03 : 0) : 0, z], null, k, fn);
  tone('face');
  if (!other) glasses(m, r.glasses);
  tone('hat');
  onHead(() => hat(m, r.hat));
  m.tone = null;
  if (pieces.length) {
    const kit = kitFor(b, r, bulk), under = other ? b : tucked(b, r), inner = under === b ? kit : kitFor(under, r, bulk);
    for (const p of pieces) { if (p.slot === 'top') sew(m, p, inner); else if (p.slot === 'hat') onHead(() => sew(m, p, kit)); else if (p.slot === 'face') onHead(() => sew(m, p, kit), r.kind === 'astronaut' ? -0.03 : 0); else sew(m, p, kit); }
  }

  if (r.mannequin) for (let i = 3; i < m.mat.length; i += 4) m.mat[i] = 0;                                                  // no face is painted

  const [eyeY, faceScale, screen] = FACE_AT[r.kind], crown = Math.max(by.back?.top ?? 0, r.hat.style !== 'none' ? by.hat?.top ?? HAT_TOPS[r.hat.style] ?? 0.02 : other ? 0.05 : HAIR_TOPS[r.hair.style] ?? 0.03);
  let lash = r.kind === 'lantern' ? '#4a2016' : blend(r.hair.style === 'none' && !other ? darker(r.skin, 0.65) : r.hair.color, '#17131c', 0.35);
  if (light(r.skin) < 95 && light(lash) < light(r.skin)) lash = darker(r.skin, 0.72);                                         // brows stay readable on deep skin
  return {
    recipe: r, mesh: m, pivots: skeleton(b), flare: r.kind === 'lantern' || r.outer.style === 'coat' || (r.bottom.style === 'skirt' && !other) ? 0.1 : Math.max(0, ...pieces.map(p => p.piece.flare ?? 0)), height: (1.8 + crown) * r.height,
    face: {
      eyes: index('eyes', r.face.eyes), brows: index('brows', r.face.brows), mouth: index('mouth', r.face.mouth), marks: index('marks', r.face.marks),
      stubble: r.face.beard === 'none' || r.kind !== 'human' ? 0 : r.face.beard === 'stubble' ? 1 : 0.6, whiskers: r.kind === 'cat' ? 1 : 0,
      eyeY, scale: faceScale, screen, eyeColor: rgb(r.face.eyeColor), browColor: rgb(lash), accent: rgb(r.top.color2),
    },
  };
}

function person(m, r, b, by, tone) {
  const cat = r.kind === 'cat', sleeve = by.top?.sleeves ?? SLEEVES[r.top.style], over = by.outer?.sleeves ?? OUTER_SLEEVES[r.outer.style], covers = by.hat?.covers ?? hatCovers(r.hat.style);
  head(m, { skin: r.skin, features: !cat, haired: r.hair.style !== 'none' });
  if (cat) catParts(m, r.skin);
  hair(m, r.hair, covers);
  if (!cat) beard(m, r.face.beard, r.hair.color);
  tone('top');
  const under = tucked(b, r);
  torso(m, r, under, r.covered || r.bottom.style === 'dungarees');
  const c = over ? r.outer.color : sleeve?.second ? r.top.color2 : r.top.color;
  const trim = over ? typeof over.trim === 'number' ? by.outer.c[over.trim] : (r.outer.style === 'bomber' ? r.outer.color2 : darker(c, 0.2)) : sleeve?.cuff ? (sleeve.cuff > 0 ? darker(c, sleeve.cuff) : blend(c, '#fff6e6', -sleeve.cuff)) : null;
  const flat = sleeve && r.outer.style === 'poncho' ? { puff: 0.003, color: sleeve.to > 1 ? r.outer.color : c } : null;         // nothing may poke through it
  r.sleeve = over ?? (flat ? { to: sleeve.to, puff: flat.puff } : sleeve);                    // pieces for the hands ask how thick it is
  tone(over ? 'outer' : 'top');
  arms(m, b, r.skin, over || sleeve ? { ...(over ?? sleeve), color: c, trim, ...flat } : null, by.hands?.glove === undefined ? null : { color: by.hands.c[by.hands.glove], tone: finishOf(r.worn.hands.f) });
  tone('bottom');
  legs(m, r, under, { long: r.outer.style === 'coat' ? coatSkin : null });
  tone('shoes');
  shoes(m, r, b);
  m.tone = null;
}

/** A dark figure without a face, as in a shop window: only what it wears should be looked at. */
function undress(r) {
  const plain = { style: 'none', color: r.skin, color2: r.skin };
  r.kind = 'human';
  Object.assign(r, { top: { ...plain, style: 'tank' }, bottom: { ...plain, style: 'leggings' }, shoes: { ...plain, style: 'bare' }, outer: { ...plain }, hat: { ...plain }, glasses: { ...plain }, back: { ...plain } });
  r.hair.style = r.face.beard = 'none';
}

/** What somebody carries in the right hand, as a mesh of its own in the frame of that hand: +Y up and -Z ahead. Null when there is nothing. */
export function sculptHeld(worn) {
  const w = worn?.[HELD], piece = w && pieceOf(w.id);
  if (!piece || piece.slot !== HELD) return null;
  const m = new Mesh(1), c = [w.c[0] ?? '#8d8799', w.c[1] ?? w.c[0] ?? '#f5ecdd', w.c[2] ?? w.c[1] ?? '#ffd27a'];
  sew(m, { piece, w: { c, f: w.f } }, kitFor(BUILDS.medium, null));
  return m.triangles ? m : null;
}
