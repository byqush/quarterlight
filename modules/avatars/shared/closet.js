// What browser and server must agree on about looks and clothes. A look is one JSON value, user.avatar:
//   { v, kind, build, height, skin, face, hair, top, bottom, shoes, outer, hat, glasses, back,       the plain parts, free for everybody
//     worn: { <slot>: { id: '<item id>', c: ['#rrggbb', ...], f: '<finish>' | null } } }               what is worn from the closet, written by the server
// People who never chose a look have null, or { from: '<name>', worn }: their body is then drawn from that name. So `look?.kind` tells whether one was chosen.

/** Places for owned things. The ids are the `slot` of the items and the keys of `worn`. */
export const SLOTS = [
  { id: 'hat', title: 'Head', icon: 'hard-hat' }, { id: 'face', title: 'Face', icon: 'glasses' }, { id: 'neck', title: 'Neck', icon: 'ribbon' },
  { id: 'top', title: 'Top', icon: 'shirt' }, { id: 'outer', title: 'Outer layer', icon: 'layers' }, { id: 'hands', title: 'Hands', icon: 'hand' },
  { id: 'bottom', title: 'Legs', icon: 'ruler' }, { id: 'shoes', title: 'Feet', icon: 'footprints' }, { id: 'back', title: 'Back', icon: 'backpack' },
  { id: 'held', title: 'In the hand', icon: 'wand-sparkles' },
];
const SLOT_IDS = new Set(SLOTS.map(s => s.id));
/** Is this item definition something our closet dresses people in? */
export const isWorn = def => !!def && SLOT_IDS.has(def.slot) && (def.kind === 'wearable' || def.slot === 'held') && Array.isArray(def.data?.colors);

const HEX = /^#[0-9a-f]{6}$/i, WORD = /^[a-z0-9-]{1,24}$/;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const word = v => (typeof v === 'string' && WORD.test(v) ? v : undefined);
const hex = v => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : undefined);

/** The `worn` entry of one owned thing: its dyes where it has some, otherwise the colours it was made in. */
export function wornEntry(def, meta) {
  const dye = Array.isArray(meta?.dye) ? meta.dye : [];
  return { id: def.id, c: def.data.colors.slice(0, 3).map((c, i) => hex(dye[i]) ?? c), f: word(meta?.finish) ?? null };
}

/** Keeps the plain parts of a look and drops everything unknown, `worn` included. Whether a style exists is up to the drawing code, which has a fallback. */
export function cleanLook(input) {
  const r = obj(input), kind = word(r.kind);
  if (!kind) return null;
  const f = obj(r.face), wear = key => { const w = obj(r[key]); return { style: word(w.style), color: hex(w.color), color2: hex(w.color2) }; };
  return {
    v: 1, kind, build: word(r.build), height: Number.isFinite(r.height) ? Math.round(Math.min(1.2, Math.max(0.8, r.height)) * 1000) / 1000 : undefined, skin: hex(r.skin),
    face: { eyes: word(f.eyes), eyeColor: hex(f.eyeColor), brows: word(f.brows), mouth: word(f.mouth), marks: word(f.marks), beard: word(f.beard) },
    hair: { style: word(obj(r.hair).style), color: hex(obj(r.hair).color) },
    top: wear('top'), bottom: wear('bottom'), shoes: wear('shoes'), outer: wear('outer'), hat: wear('hat'), glasses: wear('glasses'), back: wear('back'),
  };
}
