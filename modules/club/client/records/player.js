// The record player that stands in the world: a cabinet on four legs. The record is that of the world, turns 33 and a third times a minute on the
// server clock, and the arm stands where the music really is: at the rim when the tune begins, near the label when it comes round again.
import { EPOCH } from '../../shared/beat.js';
import { TRACKS } from '../../shared/tracks.js';
import { printed } from './sleeves.js';

const TURN_MS = 60000 / (100 / 3);
const WALNUT = '#7a4526', EDGE = '#9a5f36', DARK = '#33201a', CLOTH = '#d3bd94', BRASS = '#b98a45', INK = '#171a28';
const RECORD = [-0.25, 0.806, 0.02], PIVOT = [0.055, 0.845, -0.15], ARM = 0.3;
const OUTER = 0.185, INNER = 0.082;             // where the needle begins and ends, metres from the middle

const dx = RECORD[0] - PIVOT[0], dz = RECORD[2] - PIVOT[2], APART = Math.hypot(dx, dz), TOWARDS = Math.atan2(dz, dx);
/** The turn of the arm that puts the needle r metres from the middle of the record. */
const armAt = r => -(TOWARDS - Math.acos((ARM * ARM + APART * APART - r * r) / (2 * ARM * APART)));

/** Moves the picture coordinates of a shape onto the left (0) or the right (1) half of the printed sheet. */
function onto(geometry, half) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + half) / 2);
  return geometry;
}

export function createPlayerModel(club) {
  const { app } = club, sheets = new Map(), usual = TRACKS[0];

  function sheetOf(THREE, track) {
    let map = sheets.get(track.id);
    if (!map) {
      map = new THREE.CanvasTexture(printed(track));
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.userData.shared = true;
      sheets.set(track.id, map);
    }
    return map;
  }

  function cabinet(kit) {
    const wood = kit.mat({ color: WALNUT, rough: 0.66 }), edge = kit.mat({ color: EDGE, rough: 0.66 }), dark = kit.mat({ color: DARK, rough: 0.66 }), cloth = kit.mat({ color: CLOTH, rough: 0.66 });
    const brass = kit.mat({ color: BRASS, rough: 0.33, metal: 0.75 }), black = kit.mat({ color: INK, rough: 0.33, metal: 0.75 }), parts = [];
    for (const x of [-0.45, 0.45]) for (const z of [-0.22, 0.22]) parts.push(kit.cyl(0.026, 0.015, 0.27, edge, [x, 0.165, z], 6), kit.cyl(0.018, 0.018, 0.035, brass, [x, 0.018, z], 6));
    for (const y of [0.31, 0.71]) parts.push(kit.box(1.1, 0.04, 0.64, wood, [0, y, 0], { bevel: 0.01 }));
    for (const x of [-0.53, 0.53]) parts.push(kit.box(0.04, 0.36, 0.62, wood, [x, 0.51, 0], { bevel: 0 }));
    parts.push(kit.box(1.02, 0.36, 0.03, wood, [0, 0.51, -0.29], { bevel: 0 }), kit.box(0.03, 0.36, 0.6, edge, [0, 0.51, 0], { bevel: 0 }), kit.box(0.48, 0.36, 0.02, dark, [0.26, 0.51, -0.26], { bevel: 0 }));
    parts.push(kit.box(0.5, 0.36, 0.02, cloth, [-0.265, 0.51, 0.25], { bevel: 0 }));
    for (let i = 0; i < 6; i++) parts.push(kit.box(0.014, 0.36, 0.03, edge, [-0.265 + (i - 2.5) * 0.084, 0.51, 0.27], { bevel: 0 }));
    // The other records of the house, in the order of the crate.
    TRACKS.forEach((t, i) => {
      const s = kit.box(0.02, 0.3, 0.46, kit.mat({ color: t.color, rough: 0.66 }), [0.075 + i * 0.05, 0.484, 0.03 + (i % 3) * 0.012], { bevel: 0 });
      s.rotation.z = [0.05, 0.03, 0.05, 0.1, 0.02, 0.05, 0.12, 0.05][i];
      parts.push(s);
    });
    parts.push(kit.box(0.7, 0.05, 0.5, black, [-0.17, 0.757, 0.02], { bevel: 0.012 }), kit.box(0.716, 0.012, 0.516, brass, [-0.17, 0.736, 0.02], { bevel: 0 }));
    parts.push(kit.cyl(0.222, 0.222, 0.016, brass, [RECORD[0], 0.791, RECORD[2]], 28), kit.cyl(0.005, 0.005, 0.03, brass, [RECORD[0], 0.815, RECORD[2]], 6));
    parts.push(kit.cyl(0.026, 0.034, 0.055, brass, [PIVOT[0], 0.81, PIVOT[2]], 10), kit.cyl(0.02, 0.02, 0.018, brass, [0.09, 0.79, 0.19], 10), kit.cyl(0.02, 0.02, 0.018, brass, [0.09, 0.79, 0.12], 10));
    parts.push(kit.box(0.34, 0.014, 0.05, brass, [0.36, 0.737, -0.1], { bevel: 0 }));
    return kit.join(kit.group(...parts));
  }

  function arm(kit) {
    const brass = kit.mat({ color: '#d9d4cc', rough: 0.33, metal: 0.75 }), dark = kit.mat({ color: INK, rough: 0.33, metal: 0.75 });
    const head = kit.box(0.042, 0.016, 0.022, dark, [ARM - 0.006, -0.02, 0], { bevel: 0 });
    return kit.join(kit.group(kit.cyl(0.006, 0.006, ARM + 0.02, brass, [0, 0, 0], 6).rotateZ(Math.PI / 2).translateY(-(ARM - 0.02) / 2), kit.cyl(0.019, 0.019, 0.04, dark, [-0.045, 0, 0], 8).rotateZ(Math.PI / 2), head));
  }

  function dress(view, track) {
    const u = view.userData, mat = u.kit.mat({ map: sheetOf(u.kit.THREE, track), rough: 0.42 });
    u.disc.material = u.cover.material = mat;
    u.track = track.id;
  }

  return {
    build(kit) {
      const { THREE } = kit, view = kit.group(cabinet(kit)), pivot = arm(kit), lamp = kit.mat({ color: '#ffd27a', glow: '#ffb85a', glowPower: 0.9, own: true });
      const disc = new THREE.Mesh(onto(new THREE.CircleGeometry(0.21, 40).rotateX(-Math.PI / 2), 1)), cover = new THREE.Mesh(onto(new THREE.PlaneGeometry(0.35, 0.35), 0));
      const lean = kit.group(cover, kit.box(0.35, 0.35, 0.008, kit.mat({ color: '#e8dcc6', rough: 0.66 }), [0, 0, -0.005], { bevel: 0 }));
      disc.position.set(...RECORD);
      lean.position.set(0.36, 0.915, -0.13); lean.rotation.x = -0.2;
      pivot.position.set(...PIVOT); pivot.rotation.y = armAt(OUTER);
      view.add(disc, lean, pivot, kit.box(0.3, 0.018, 0.012, lamp, [-0.25, 0.757, 0.272], { bevel: 0 }));
      Object.assign(view.userData, { kit, disc, cover, arm: pivot, lamp, track: null });
      dress(view, usual);
      return view;
    },
    update(view) {
      const u = view.userData, id = app.audio.music.now().world, ms = club.now();
      if (id && id !== u.track) { const track = TRACKS.find(t => t.id === id); if (track) dress(view, track); }
      u.disc.rotation.y = -(ms % TURN_MS) / TURN_MS * Math.PI * 2;
      const t = app.reg.tracks.get(u.track);
      if (!t) return;
      const beats = (ms - EPOCH) * t.bpm / 60000, round = (t.form ?? 32) * (t.beats ?? 4), gone = beats % round / round, beat = beats % 1;
      // Back to the rim in the last beats of a round, quickly but not at once.
      const back = Math.max(0, (gone * round - round + 2) / 2), r = back > 0 ? INNER + (OUTER - INNER) * back : OUTER + (INNER - OUTER) * gone;
      u.arm.rotation.y = armAt(r);
      u.arm.position.y = PIVOT[1] + (back > 0 ? 0.03 * Math.sin(back * Math.PI) : 0);
      u.lamp.glowPower = club.flashes() ? 0.45 + 1.1 * (1 - beat) ** 2 : 0.9;
    },
  };
}
