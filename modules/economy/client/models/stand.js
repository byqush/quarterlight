// What all stalls of the market have in common, so that six of them made by three people look like one street.

/** The painted name of a stall: gold letters on dusk in a brass frame. Hang it at [0, 2.45, 1.35] under the awning. Not taller than half a metre. */
export function nameBoard(kit, text, { color = '#ffd27a', width = 3.6 } = {}) {
  const sign = kit.sign(text, { color, size: 0.52 }), k = Math.min(1, (width - 0.2) / sign.userData.size[0]);
  const brass = kit.mat({ color: '#b98a45', metal: 0.8, rough: 0.35 }), board = kit.mat({ color: '#241a38', rough: 0.7 });
  sign.scale.setScalar(k);
  sign.position.set(0, 0, 0.045);
  return kit.group(kit.box(width, 0.5, 0.06, board), kit.box(width + 0.08, 0.05, 0.09, brass, [0, 0.26, 0]), kit.box(width + 0.08, 0.05, 0.09, brass, [0, -0.26, 0]),
    kit.box(0.03, 0.4, 0.03, brass, [-width / 2 + 0.25, 0.46, 0]), kit.box(0.03, 0.4, 0.03, brass, [width / 2 - 0.25, 0.46, 0]), sign);
}

/** A counter of planks with a brass edge, its top at 0.95 m. Middle of the front edge at the origin, it reaches back by depth. */
export function counter(kit, { width = 4.4, depth = 0.7, color = '#17786d' } = {}) {
  const wood = kit.mat({ color: '#7a4a32', rough: 0.75 }), paint = kit.mat({ color, rough: 0.7 }), brass = kit.mat({ color: '#b98a45', metal: 0.8, rough: 0.35 });
  const out = kit.group(kit.box(width, 0.07, depth + 0.1, wood, [0, 0.915, -depth / 2]), kit.box(width + 0.02, 0.035, 0.03, brass, [0, 0.9, 0.06]), kit.box(width - 0.1, 0.88, depth - 0.08, paint, [0, 0.44, -depth / 2 - 0.02]));
  const n = Math.max(2, Math.round(width / 0.9));
  for (let i = 0; i <= n; i++) out.add(kit.box(0.07, 0.86, 0.05, wood, [-width / 2 + 0.08 + i * (width - 0.16) / n, 0.44, -0.02]));
  return out;
}
