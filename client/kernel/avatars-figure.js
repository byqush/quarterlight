// Recipe to figure: picks the parts, lets coats replace sleeves and hats flatten hair, and says how the face is to be painted.
import { Mesh, rgb, blend, darker, lighter } from './avatars-mesh.js';
import { skeleton } from './avatars-rig.js';
import { BUILDS, SLEEVES, head, torso, arms, legs, shoes } from './avatars-body.js';
import { hair, beard, hat, hatCovers } from './avatars-hair.js';
import { outer, glasses, OUTER_SLEEVES } from './avatars-gear.js';
import { back } from './avatars-back.js';
import { catParts, robot, astronaut, golem, lantern, FACE_AT } from './avatars-kinds.js';
import { PARTS, normalizeRecipe } from './avatars-recipe.js';

const light = hex => { const c = rgb(hex); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; };
const index = (kind, id) => PARTS[kind].findIndex(o => o.id === id);
const HAIR_TOPS = { bun: 0.1, afro: 0.13, spikes: 0.12, mohawk: 0.16, puffs: 0.06, quiff: 0.07 }, HAT_TOPS = { top: 0.18, beanie: 0.12, crown: 0.08, hard: 0.07, phones: 0.07, wide: 0.05, cap: 0.04, bucket: 0.04, beret: 0.09, helmet: 0.04 };
const WIDE_HEAD = { robot: 1.05, astronaut: 1.2, golem: 1.08, lantern: 1.16 };       // hats and glasses made for a skull, stretched to fit
const DRAPED = ['none', 'cloak', 'poncho', 'scarf'];                          // what fits a body that is not a person's
const BULKY = { robot: 0.016, astronaut: 0.036, golem: 0.03, lantern: 0.012 };   // how far those bodies stand out behind
const THICK = { bomber: 0.026, denim: 0.02, coat: 0.022, vest: 0.026, none: 0.01 };

export const MAX_TRIANGLES = 2500;
/** Sculpts a recipe. Whoever wears everything at once gets slightly coarser curves, so no figure ever costs more than the budget. */
export function sculpt(input) {
  let figure = null;
  for (const detail of [1, 0.88, 0.76, 0.66, 0.56, 0.46, 0.36]) {
    figure = build(normalizeRecipe(input), new Mesh(detail));
    if (figure.mesh.triangles <= MAX_TRIANGLES) break;
  }
  return figure;
}

/** The mesh, the joints of its skeleton, its height, how far wide clothes push the hanging arms out, and what the face shader needs. */
function build(r, m) {
  const b = BUILDS[r.build], other = !['human', 'cat'].includes(r.kind);
  if (other && !DRAPED.includes(r.outer.style)) r.outer.style = 'none';
  if (FACE_AT[r.kind][2]) while (light(r.face.eyeColor) < 150) r.face.eyeColor = lighter(r.face.eyeColor, 0.12);              // a face made of light needs light colours
  r.covered = r.outer.style !== 'none' && r.outer.style !== 'scarf';
  if (other) ({ robot, astronaut, golem, lantern })[r.kind](m, r, b);
  else person(m, r, b);

  outer(m, r.outer, r.kind === 'astronaut' ? { ...b, shoulder: b.shoulder + 0.03 } : b);
  back(m, r.back, b, other ? BULKY[r.kind] : THICK[r.outer.style] ?? 0.02);
  const k = WIDE_HEAD[r.kind] ?? 1;
  if (!other) glasses(m, r.glasses);
  m.place([0, other ? 1.65 * (1 - k) + (r.kind === 'astronaut' ? -0.03 : 0) : 0, 0], null, k, () => hat(m, r.hat));

  const [eyeY, faceScale, screen] = FACE_AT[r.kind], crown = r.hat.style !== 'none' ? HAT_TOPS[r.hat.style] ?? 0.02 : other ? 0.05 : HAIR_TOPS[r.hair.style] ?? 0.03;
  let lash = r.kind === 'lantern' ? '#4a2016' : blend(r.hair.style === 'none' && !other ? darker(r.skin, 0.65) : r.hair.color, '#17131c', 0.35);
  if (light(r.skin) < 95 && light(lash) < light(r.skin)) lash = darker(r.skin, 0.72);                                         // brows stay readable on deep skin
  return {
    recipe: r, mesh: m, pivots: skeleton(b), flare: r.kind === 'lantern' || r.outer.style === 'coat' || (r.bottom.style === 'skirt' && !other) ? 0.1 : 0, height: (1.8 + crown) * r.height,
    face: {
      eyes: index('eyes', r.face.eyes), brows: index('brows', r.face.brows), mouth: index('mouth', r.face.mouth), marks: index('marks', r.face.marks),
      stubble: r.face.beard === 'none' || r.kind !== 'human' ? 0 : r.face.beard === 'stubble' ? 1 : 0.6, whiskers: r.kind === 'cat' ? 1 : 0,
      eyeY, scale: faceScale, screen, eyeColor: rgb(r.face.eyeColor), browColor: rgb(lash), accent: rgb(r.top.color2),
    },
  };
}

function person(m, r, b) {
  const cat = r.kind === 'cat', sleeve = SLEEVES[r.top.style], over = OUTER_SLEEVES[r.outer.style], covers = hatCovers(r.hat.style);
  head(m, { skin: r.skin, features: !cat, haired: r.hair.style !== 'none' });
  if (cat) catParts(m, r.skin);
  hair(m, r.hair, covers);
  if (!cat) beard(m, r.face.beard, r.hair.color);
  torso(m, r, b, r.covered || r.bottom.style === 'dungarees');
  const c = over ? r.outer.color : sleeve?.second ? r.top.color2 : r.top.color;
  const trim = over ? (r.outer.style === 'bomber' ? r.outer.color2 : darker(c, 0.2)) : sleeve?.cuff ? (sleeve.cuff > 0 ? darker(c, sleeve.cuff) : blend(c, '#fff6e6', -sleeve.cuff)) : null;
  const flat = sleeve && r.outer.style === 'poncho' ? { puff: 0.003, color: sleeve.to > 1 ? r.outer.color : c } : null;         // nothing may poke through it
  arms(m, b, r.skin, over || sleeve ? { ...(over ?? sleeve), color: c, trim, ...flat } : null);
  legs(m, r, b);
  shoes(m, r, b);
}
