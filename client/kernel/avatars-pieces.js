// Clothes that modules bring along. A piece is registered once under the id of its item; recipes name it in `worn`:
//   worn: { hat: { id: 'avatars:lamp-cap', c: ['#ff7a3d', '#ffd27a'], f: 'glow' } }      c: up to three colours, f: a finish
// Whoever draws a recipe draws what is worn, so portraits, mirrors, crowds and townsfolk need no extra work.
import { B } from './avatars-rig.js';
import { clamp, mix, ramp, darker, lighter, blend } from './avatars-mesh.js';
import { torsoAt, torsoSkin, armSkin, legSkin, skirtSkin, armAt, legAt, onSkull, onTorso, skullAt, EYE_Y, HEAD_AT, CROWN } from './avatars-body.js';
import { around, crownOf } from './avatars-hair.js';
import { COAT, coatSkin, capeSkin, collar, onShell, shell } from './avatars-gear.js';
import { straps } from './avatars-back.js';

/** Places on the body, in the order they are drawn. `held` is the right hand and is a small mesh of its own. */
export const WORN = ['top', 'bottom', 'shoes', 'neck', 'outer', 'hands', 'back', 'face', 'hat'], HELD = 'held';
/** The part of a plain recipe that a piece takes the place of. */
export const TAKES = { top: 'top', bottom: 'bottom', shoes: 'shoes', outer: 'outer', back: 'back', face: 'glasses', hat: 'hat' };
const BARE = { top: 'tee', bottom: 'jeans', shoes: 'sneakers' };            // what lies under a piece that names no base

const pieces = new Map(), finishes = new Map(), broken = new Set();

/**
 * def: { slot, base, build(m, w, kit), any, covers, top, flare, hides }
 *   base    a style of PARTS for this place that is drawn first, in the colours of the piece ('tee', 'bomber', 'cap'...); 'worn' draws nothing
 *   dye     which two of its colours the base takes, [0, 1] when left out
 *   build   sculpts what is added, with the pen of avatars-mesh.js; w = { c: [three colours], f }
 *   any     true: also fits robots, star divers, golems and lanterns (hat, back, neck and held always do)
 *   covers  hats: 0 the hair stays, 1 only its crown is hidden, 2 no hair at all        top   metres the piece rises above the crown (hat, back)
 *   flare   radians the arms are pushed outward by wide clothes                         hides other parts of a recipe that must go, e.g. ['glasses', 'beard']
 *   sleeves top, outer: { to, puff, second, cuff, trim } as in SLEEVES; trim is the number of a colour        glove  hands: the colour of the hands
 *   hem     outer 'coat': [height, number of a colour], the coat has that colour below that height
 *   shaft   shoes: height below which narrow trousers are tucked in        bulk  outer: how far it stands off the back
 *   closed  outer: true when it covers the whole top, which is then left out
 */
export function definePiece(id, def) {
  if (typeof id !== 'string' || !id) throw new Error('A piece needs the id of its item.');
  if (!WORN.includes(def?.slot) && def?.slot !== HELD) throw new Error(`The piece "${id}" needs a slot: ${[...WORN, HELD].join(', ')}.`);
  if (!def.base && typeof def.build !== 'function') throw new Error(`The piece "${id}" needs a base or a build function.`);
  pieces.set(id, { ...def, id });
  return () => { if (pieces.get(id)?.build === def.build) pieces.delete(id); };
}
export const pieceOf = id => pieces.get(id) ?? null;
export const pieceIds = () => [...pieces.keys()];

/** A finish replaces how a surface shines: { rough, metal, glow }, any of them. Skin is never touched. */
export function defineFinish(id, tone) { finishes.set(id, { ...tone }); }
export const finishOf = id => finishes.get(id) ?? null;

/** What a build function works with. b: the measures of this body, recipe: the whole look. */
const TOOLS = {
  B, clamp, mix, ramp, darker, lighter, blend, torsoAt, torsoSkin, armSkin, legSkin, skirtSkin, armAt, legAt, onSkull, onTorso, skullAt, EYE_Y, HEAD_AT, CROWN,
  around, crownOf, COAT, coatSkin, capeSkin, collar, onShell, shell, straps,
};
const SKULLS = { robot: 0.024, astronaut: 0.016, golem: 0.04, lantern: 0.004 };         // heads with corners need a roomier dome
const TOP_PUFF = { hoodie: 0.026, sweater: 0.022, none: 0 }, CHESTS = { robot: 0.02, astronaut: 0.034, golem: 0.05, lantern: 0.012 };
/**
 * bulk: how far clothes stand off the back. chest(x, y, off): the point on whatever is worn in front there, for things that lie on it;
 * shirt(x, y, off): the same on the top alone, behind(x, y, off): on the skin of the back. sleeve(y): how thick an arm is there with its sleeve.
 * covered: a jacket is worn over the top. loaded: something is carried on the back.
 */
export function kitFor(b, recipe, bulk = 0) {
  const kind = recipe?.kind ?? 'human', style = recipe?.outer.style, plain = CHESTS[kind];
  const at = (x, y, r, o) => (r + o) * (1 - Math.min(1, Math.abs(x) / (torsoAt(b, y)[0] + o)) ** 2.5) ** 0.4, puff = plain ?? (TOP_PUFF[recipe?.top.style] ?? 0.014);
  const chest = (x, y, off = 0) => {
    const jacket = style === 'poncho' ? mix(0.024, 0.075, ramp(1.23, 1.0, y)) : style === 'none' || style === 'scarf' || style === 'cloak' ? 0 : ramp(0.03, 0.07, Math.abs(x)) * (bulk + 0.006);
    return [x, y, -at(x, y, torsoAt(b, y)[1], puff + jacket + off)];
  };
  const shirt = (x, y, off = 0) => [x, y, -at(x, y, torsoAt(b, y)[1], puff + off)], behind = (x, y, off = 0) => [x, y, at(x, y, torsoAt(b, y)[2], off)];
  const sleeve = y => armAt(b, y) + (recipe?.sleeve && y > recipe.sleeve.to - 0.02 ? recipe.sleeve.puff * 1.25 : 0);
  const room = SKULLS[kind] ?? 0;
  return { ...TOOLS, around: (y, off) => around(y, off + room), crownOf: (m, y, off, high, seg) => crownOf(m, y, off + room, high, seg), b, recipe, bulk, chest, shirt, behind, sleeve, covered: !!recipe?.covered, loaded: !!recipe && (recipe.back.style !== 'none' || kind === 'astronaut') };
}

const FITS_ALL = new Set(['hat', 'back', 'neck', HELD]);
export const fits = (kind, piece) => kind === 'human' || kind === 'cat' || FITS_ALL.has(piece.slot) || !!piece.any;

/** Puts the worn pieces into a complete recipe and lists those that have something of their own to add. */
export function dress(r) {
  const list = [];
  for (const slot of WORN) {
    const w = r.worn[slot], piece = w && pieceOf(w.id), part = TAKES[slot];
    if (!piece || piece.slot !== slot) continue;
    const c = [w.c[0] ?? '#8d8799', w.c[1] ?? w.c[0] ?? '#f5ecdd', w.c[2] ?? w.c[1] ?? '#ffd27a'];
    const [p, q] = piece.dye ?? [0, 1];
    if (part) r[part] = { style: fits(r.kind, piece) ? piece.base ?? BARE[slot] ?? 'worn' : BARE[slot] ?? 'none', color: c[p], color2: c[q], ...(piece.shaft ? { shaft: piece.shaft } : null), ...(piece.hem ? { hem: { y: piece.hem[0], color: c[piece.hem[1]] } } : null), ...(piece.closed && fits(r.kind, piece) ? { closed: true } : null) };
    for (const other of piece.hides ?? []) if (other === 'beard') r.face.beard = 'none'; else if (r[other]) r[other] = { ...r[other], style: 'none' };
    if (fits(r.kind, piece)) list.push({ piece, slot, w: { c, f: w.f } });
  }
  return list;
}

/** Runs one build function. A broken piece is named once and left out; its owner stays dressed in the rest. */
export function sew(m, entry, kit) {
  const { piece, w } = entry;
  if (!piece.build) return;
  m.tone = finishOf(w.f);
  m.bone(B.chest);
  try { piece.build(m, w, kit); } catch (err) {
    m.tf = null; m.tfStack.length = 0;
    if (!broken.has(piece.id)) { broken.add(piece.id); console.error(`The piece "${piece.id}" could not be made:`, err); }
  }
  m.tone = null;
}
