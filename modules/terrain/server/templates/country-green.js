// What grows on the ground of Long Country: grass in drifts, flowers in colonies, reeds along the rivers. Called last, when everything else stands.
const RIVER = 4.5;                                     // metres from the water in which reeds stand
const CLEAR = 5;                                       // metres around the arrival that stay lawn, so that nobody lands in a bush
const STEEP = 0.9;

// For every land: how thickly it grows in the middle of a drift, what grows there, and the ground it needs. A list is read from the most common to the rarest.
const SOIL = { meadow: ['grass', 'grass-dry'], forest: ['grass', 'grass-autumn', 'moss'], moor: ['grass-dusk', 'grass-dry', 'moss'], desert: ['sand', 'sand-red'], snow: ['grass-frost'], shore: ['sand', 'grass-dry'] };
const COVER = {
  meadow: { thick: 0.62, grass: ['grass-tuft', 'grass-tuft', 'grass-tall'], flowers: ['daisies', 'poppies', 'asters', 'daisies', 'poppies'] },
  forest: { thick: 0.42, grass: ['fern', 'fern', 'grass-tuft', 'brambles'], flowers: ['foxgloves', 'toadstools', 'toadstools'] },
  moor: { thick: 0.55, grass: ['grass-tall-dry', 'grass-tuft', 'grass-tall-dry'], flowers: ['lavender', 'lavender', 'foxgloves'] },
  desert: { thick: 0.03, grass: ['shrub-dead', 'shrub-dead', 'grass-tall-dry'], flowers: ['shrub-dead'] },
  snow: { thick: 0.42, grass: ['grass-tall-frost'], flowers: ['grass-tall-frost'] },
  shore: { thick: 0.3, grass: ['grass-tall-dry'], flowers: ['grass-tall-dry'] },
};

/** c: the country as country.js has built it. LAND: its lands by name. grain: the noise of single cells. */
export function green(c, LAND, grain) {
  const { w, b, n, sx, sz, h } = c, { spawn } = c.places, reeds = b('reeds');
  const kinds = [];
  for (const [name, i] of Object.entries(LAND)) kinds[i] = { thick: COVER[name].thick, grass: COVER[name].grass.map(p => b(p)), flowers: COVER[name].flowers.map(p => b(p)), soil: new Set(SOIL[name].map(s => b(s))) };
  const mud = new Set(['grass', 'grass-dry', 'grass-dusk', 'grass-autumn', 'moss', 'gravel', 'dirt', 'sand', 'grass-frost'].map(s => b(s)));

  for (let z = 1, o = sx + 1; z < sz - 1; z++, o += 2) for (let x = 1; x < sx - 1; x++, o++) {
    if (c.wet[o] || c.busy[o] || c.path[o]) continue;
    const y = Math.floor(h[o]), luck = grain(x, z, 41);
    if (luck > 0.72 || w.get(x, y, z) !== 0) continue;                                      // a trunk, a half step, a landmark
    const ground = w.get(x, y - 1, z), near = c.river[o];
    if (near < RIVER && c.land[o] !== LAND.snow && c.land[o] !== LAND.desert) {
      if (luck < 0.62 - near * 0.1 && n.noise2(x / 7 + 9, z / 7) > -0.1 && mud.has(ground)) { w.set(x, y, z, reeds); continue; }
    }
    const k = kinds[c.land[o]];
    if (!k.soil.has(ground) || c.slope(x, z) > STEEP || Math.hypot(x - spawn.x, z - spawn.z) < CLEAR) continue;
    const drift = n.fbm2(x / 21 + 130, z / 21 + 40, 2) * 1.7 + 0.5;                        // below zero nothing grows, above it ever more
    if (luck >= k.thick * Math.min(1.15, drift)) continue;
    // One kind of flower to a colony, so that they stand in patches of one colour.
    const colony = n.noise2(x / 12 + 300, z / 12 + 77), list = colony > 0.2 ? k.flowers : k.grass;
    const which = colony > 0.2 ? Math.floor(grain(Math.floor(x / 26), Math.floor(z / 26), 43) * list.length) : Math.floor(grain(x, z, 47) * list.length);
    w.set(x, y, z, list[which]);
  }
}
