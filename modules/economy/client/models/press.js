// Melts a stall, a cart or a bench with everything on it into a handful of draw calls: every surface is made one of a few finishes.

const BRASS = { color: '#b98a45', metal: 0.75, rough: 0.33 };

/** The finish a surface gets: matt, metal, softly or brightly shining, or glass. Pictures stay what they are. */
function plainer(kit, material) {
  const k = material.userData.kit;
  if (!k || k.map) return material;
  if (k.vertexColors) return kit.mat(k.glow ? { vertexColors: true, glow: true, glowPower: 1 } : { vertexColors: true, rough: 0.7 });
  if (k.glow) return kit.mat({ color: k.glow === true ? k.color ?? '#ffffff' : k.glow, glow: true, glowPower: (k.glowPower ?? 1) < 0.9 ? 0.5 : 1.5 });
  if ((k.opacity ?? 1) < 1 || k.transparent) return kit.mat({ color: '#d5ecf5', opacity: 0.3, rough: 0.08, rim: 0.9 });
  return kit.mat((k.metal ?? 0) >= 0.4 ? { ...BRASS, color: k.color } : { color: k.color, rough: 0.7 });
}

/** The other side of a piece of cloth, so that it does not need a material that is drawn twice. */
function lining(THREE, geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone(), n = g.attributes.normal.array;
  for (let i = 0; i < n.length; i++) n[i] = -n[i];
  for (const { array: a, itemSize: s } of Object.values(g.attributes)) for (let v = 0; v < a.length; v += s * 3) for (let i = 0; i < s; i++) { const t = a[v + s + i]; a[v + s + i] = a[v + 2 * s + i]; a[v + 2 * s + i] = t; }
  return g;
}

export function press(kit, object) {
  const cloth = [];
  object.traverse(o => {
    if (!o.isMesh) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m.userData.kit?.side && o.geometry.attributes.normal) cloth.push(o);
    o.material = plainer(kit, m);
  });
  const backs = cloth.map(o => { const back = new kit.THREE.Mesh(lining(kit.THREE, o.geometry), o.material); o.add(back); return back; });
  const out = kit.join(object);
  for (const b of backs) b.geometry.dispose();
  out.traverse(o => { if (o.isMesh && o.material.transparent) o.renderOrder = 4; });
  return out;
}
