// What things look like in three dimensions. One model per item serves its picture, the turntable, the hand that holds it, the show case and the stall.
// A model fits into half a metre, stands on y = 0 in the middle of x and z, and its front looks towards +Z.

const HEX = /^#[0-9a-f]{6}$/i;
/** The colours and the finish of one piece of clothing for the avatars: its own, unless somebody has dyed it. */
export const dyed = (def, meta) => ({ c: def.data.colors.slice(0, 3).map((own, i) => (HEX.test(meta?.dye?.[i]) ? meta.dye[i] : own)), f: typeof meta?.finish === 'string' ? meta.finish : null });

export function createLooks(app) {
  const models = new Map(), { kit } = app.props;

  /** set('race:cup', (kit, def, meta) => Object3D). The last one wins, so a squad can replace a stand-in. */
  function set(itemId, build) { models.set(itemId, build); }

  /** A parcel in the colour of the thing, tied with a ribbon in the colour of its rarity: honest when nobody has drawn it yet. */
  function parcel(def) {
    const paper = kit.mat({ color: def?.color ?? '#6b6875', rough: 0.85 }), ribbon = kit.mat({ color: RIBBON[def?.rarity] ?? RIBBON.common, rough: 0.4 });
    return kit.group(kit.box(0.36, 0.26, 0.3, paper, [0, 0.13, 0]), kit.box(0.05, 0.268, 0.308, ribbon, [0, 0.13, 0], { bevel: 0.004 }), kit.box(0.368, 0.268, 0.05, ribbon, [0, 0.13, 0], { bevel: 0.004 }),
      kit.tube([[0, 0.265, 0], [-0.1, 0.34, 0.02], [-0.12, 0.28, 0.04], [0, 0.265, 0]], 0.014, ribbon), kit.tube([[0, 0.265, 0], [0.1, 0.34, 0.02], [0.12, 0.28, 0.04], [0, 0.265, 0]], 0.014, ribbon));
  }

  /** A new object, joined into few draw calls; its owner disposes of it with app.engine.dispose. */
  function build(itemId, meta = null) {
    const def = app.reg.items.get(itemId), make = models.get(itemId);
    if (make) {
      try { return make(kit, def, meta); } catch (err) { app.log.error(`the model of ${itemId} could not be built`, err); }
    }
    return kit.join(fallback(def));
  }

  /** W11.1 may set a better stand-in per kind: looks.fallback = def => Object3D. */
  let fallback = parcel;
  return { set, build, has: id => models.has(id), get fallback() { return fallback; }, set fallback(fn) { fallback = fn; } };
}

const RIBBON = { common: '#c6bdb6', uncommon: '#38d6c4', rare: '#6aa8ff', epic: '#d58bff', legendary: '#ffb13d', unique: '#ff4f7b' };
