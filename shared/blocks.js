// The core block library, numbers 1 to 699. Numbers are saved in every world: append, never renumber, never reuse.
//
// Surface patterns (`pattern`), painted by client/kernel/voxels-patterns.js. `color` is the base, `color2` the second material of the pattern:
//   plain      flat, grain (fine speckle), noise (soft clouds), plaster, velvet, cloth, neon, lamp
//   masonry    brick, tile, checker, slab (paving), panel (cast concrete), roof, stone, cobble, strata (thin layers), bands (broad beds of rock), marble, terrazzo
//   ground     grass (color2 is the soil on its sides), asphalt, sand, snow, ice, leaves, crystal, ore (color2 is the ore), shell
//   wood       plank, log (color2 is the cut wood on its ends), shingle, crate
//   metal      plate (rivets), tread, brushed, corrugated, vent, grid (open grating)
//   city       stripes (diagonal), awning (upright), window (color2 is the lit pane), carpet (color2 is the figure), belt, rungs
//   machine    screen, circuit, bulbs
//   moving     water, lava, cloud
//   rooms      books, wallpaper (color2 is the print), timber (color2 is the beams), herringbone, leaded (panes from color to color2), mosaic, rubble
//   stage      fans, star-board (color2 is the painted figure)
//   put together from others   path, furrow, litter: a surface on top, earth at the sides
//   plants     tuft, tall, wheat, reeds, fern, twigs, bramble, toadstool, daisy, poppy, spikes, sunflower. Only with form: 'plant', which stands as two
//              crossed pictures in its cell. Give it solid: false. color is stem and leaf, color2 flower, ear or berry
// `scale` makes a pattern finer (2 = half as large). Turning a block turns the pattern on its top and bottom, and the direction of `push`.
// `room: true` says that a block stands for a lit room behind glass: its light goes out by day and comes on towards evening (client/kernel/voxels-glsl.js).
// Every block of glass with the pattern window does so by itself, unless it says `room: false`. Lamps, neon, screens and marquees shine at every hour.

export const PATTERNS = [
  'flat', 'grain', 'noise', 'plaster', 'velvet', 'cloth', 'neon', 'lamp',
  'brick', 'tile', 'checker', 'slab', 'panel', 'roof', 'stone', 'cobble', 'strata', 'bands', 'marble', 'terrazzo',
  'grass', 'asphalt', 'sand', 'snow', 'ice', 'leaves', 'crystal', 'ore', 'shell',
  'plank', 'log', 'shingle', 'crate',
  'plate', 'tread', 'brushed', 'corrugated', 'vent', 'grid',
  'stripes', 'awning', 'window', 'carpet', 'belt', 'rungs',
  'screen', 'circuit', 'bulbs',
  'water', 'lava', 'cloud',
  'books', 'wallpaper', 'timber', 'herringbone', 'leaded', 'mosaic', 'rubble', 'fans', 'star-board', 'path', 'furrow', 'litter',
  'tuft', 'tall', 'wheat', 'reeds', 'fern', 'twigs', 'bramble', 'toadstool', 'daisy', 'poppy', 'spikes', 'sunflower',
];

const SOIL = '#4a352a';

export default function registerBlocks(reg) {
  /** rows: [num, name, title, color, color2, extra]. The id is core:<name>. */
  const family = (category, common, rows) => {
    for (const [num, name, title, color, color2, extra] of rows) {
      reg.blocks.add({ id: `core:${name}`, num, title, category, color, color2: color2 ?? color, ...common, ...extra });
    }
  };

  // ── earth and nature, 1-99 ──────────────────────────────────────────────
  family('Earth', { rough: 0.95, sound: 'stone' }, [
    [1, 'stone', 'Stone', '#7d7a78', '#5d5a62', { pattern: 'stone' }],
    [2, 'dirt', 'Earth', '#5d4434', '#3f2d26', { pattern: 'noise', sound: 'grass' }],
    [3, 'grass', 'Grass', '#5d7a3a', SOIL, { pattern: 'grass', sound: 'grass' }],
    [4, 'grass-dry', 'Dry grass', '#a58d4c', '#5c4430', { pattern: 'grass', sound: 'grass' }],
    [5, 'grass-autumn', 'Autumn grass', '#95693a', SOIL, { pattern: 'grass', sound: 'grass' }],
    [6, 'grass-frost', 'Frosted grass', '#9db4aa', SOIL, { pattern: 'grass', sound: 'grass' }],
    [7, 'grass-dusk', 'Dusk grass', '#4a6a5c', '#392d33', { pattern: 'grass', sound: 'grass' }],
    [8, 'moss', 'Moss', '#56703a', '#374c29', { pattern: 'leaves', scale: 2, sound: 'grass' }],
    [9, 'mud', 'Mud', '#4a3930', '#2f2521', { pattern: 'noise', rough: 0.55, sound: 'soft' }],
    [10, 'clay', 'Clay', '#a66e50', '#8a553e', { pattern: 'bands' }],
    [11, 'gravel', 'Gravel', '#87817d', '#57535a', { pattern: 'cobble', scale: 3, sound: 'sand' }],
    [12, 'sand', 'Sand', '#d2b483', '#b48f60', { pattern: 'sand', sound: 'sand' }],
    [13, 'sand-red', 'Red sand', '#ba7049', '#965236', { pattern: 'sand', sound: 'sand' }],
    [14, 'sand-black', 'Black sand', '#403c48', '#2a2832', { pattern: 'sand', sound: 'sand', rough: 0.8 }],
    [15, 'snow', 'Snow', '#e4e9f1', '#b4c4dc', { pattern: 'snow', sound: 'snow', rough: 0.8 }],
    [16, 'snow-old', 'Old snow', '#c3cad6', '#8f9db4', { pattern: 'snow', sound: 'snow', rough: 0.85 }],
    [17, 'ice', 'Ice', '#a6d2e2', '#e3f4f8', { pattern: 'ice', sound: 'glass', rough: 0.08, opacity: 0.68, slip: 0.9 }],
    [18, 'ice-blue', 'Glacier ice', '#6da4cb', '#b9dcec', { pattern: 'ice', sound: 'glass', rough: 0.15, slip: 0.85 }],
    [19, 'bedrock', 'Bedrock', '#35313d', '#1f1d27', { pattern: 'stone', scale: 0.5 }],
    [20, 'basalt', 'Basalt', '#45434f', '#2e2c38', { pattern: 'stone', scale: 2, rough: 0.8 }],
    [21, 'limestone', 'Limestone', '#cdbf9f', '#ac9c7e', { pattern: 'stone' }],
    [22, 'sandstone', 'Sandstone', '#cda36d', '#ab7e50', { pattern: 'bands' }],
    [23, 'redrock', 'Red rock', '#ab5e41', '#7f4133', { pattern: 'bands' }],
    [24, 'slate', 'Slate', '#525b69', '#3b424f', { pattern: 'strata', scale: 2, rough: 0.7 }],
    [25, 'granite', 'Granite', '#938180', '#5b4f55', { pattern: 'terrazzo', scale: 3, rough: 0.7 }],
    [26, 'chalk', 'Chalk', '#dedacd', '#bdb7aa', { pattern: 'stone' }],
    [27, 'ember-rock', 'Ember rock', '#2c252c', '#ff6a26', { pattern: 'lava', scale: 0.5, glow: 1.1, light: [8, 3, 0], anim: 'pulse' }],
    [28, 'coral', 'Coral', '#e07a6c', '#b85358', { pattern: 'shell' }],
    [29, 'coral-blue', 'Blue coral', '#5a8fb6', '#3a6790', { pattern: 'shell' }],
  ]);
  family('Leaves', { pattern: 'leaves', rough: 0.9, sound: 'grass' }, [
    [30, 'leaves', 'Summer leaves', '#58793a', '#2f4a26'],
    [31, 'leaves-spring', 'Spring leaves', '#8fa94c', '#567432'],
    [32, 'leaves-blossom', 'Blossom', '#e6a3b4', '#a8607c'],
    [33, 'leaves-white', 'White blossom', '#e8dfd4', '#a89c96'],
    [34, 'leaves-gold', 'Golden leaves', '#d59b38', '#8f5c22'],
    [35, 'leaves-red', 'Red leaves', '#b5452f', '#6b2522'],
    [36, 'leaves-pine', 'Pine needles', '#36583f', '#1e3529', { scale: 2 }],
    [37, 'leaves-frost', 'Frosted needles', '#a9bfc0', '#5e7a7d', { scale: 2 }],
    [38, 'leaves-night', 'Nightleaf', '#2c6e74', '#1b3a4c', { glow: 0.35, light: [0, 4, 4] }],
    [39, 'hedge', 'Hedge', '#48683a', '#2b4227', { scale: 2 }],
    [40, 'hay', 'Hay', '#c9a24e', '#93702f', { pattern: 'shingle', scale: 2, sound: 'soft' }],
    [41, 'thatch', 'Thatch', '#a98a58', '#6e5535', { pattern: 'shingle', sound: 'soft' }],
    [42, 'mushroom', 'Mushroom cap', '#a8503f', '#e8d6bd', { pattern: 'shell', sound: 'soft', bounce: 0.6 }],
    [43, 'mushroom-glow', 'Lantern mushroom', '#58c4b0', '#d6fff0', { pattern: 'shell', sound: 'soft', glow: 0.9, light: [3, 11, 9], anim: 'pulse' }],
    [44, 'cactus', 'Cactus', '#5f7f4b', '#3a5636', { pattern: 'corrugated', sound: 'soft', hurt: 5 }],
  ]);
  family('Ores and crystals', { pattern: 'ore', rough: 0.75, sound: 'stone' }, [
    [50, 'ore-coal', 'Coal seam', '#74716f', '#232129'],
    [51, 'ore-copper', 'Copper ore', '#74716f', '#c97a4a', { metal: 0.2 }],
    [52, 'ore-iron', 'Iron ore', '#74716f', '#b28f78', { metal: 0.2 }],
    [53, 'ore-silver', 'Silver ore', '#5f5f69', '#cfd6de', { metal: 0.3 }],
    [54, 'ore-gold', 'Gold ore', '#6b6570', '#eab54c', { metal: 0.3 }],
    [55, 'ore-ruby', 'Ruby ore', '#4d4a56', '#d3365a', { glow: 0.4 }],
    [56, 'ore-emerald', 'Emerald ore', '#4d4a56', '#37b27c', { glow: 0.4 }],
    [57, 'ore-sapphire', 'Sapphire ore', '#4d4a56', '#4a83d8', { glow: 0.4 }],
    [58, 'ore-star', 'Starlight ore', '#363344', '#ffe2a0', { glow: 1.3, light: [7, 6, 3], anim: 'pulse' }],
    [60, 'crystal-rose', 'Rose crystal', '#d6557c', '#ffc2d2', { pattern: 'crystal', rough: 0.12, sound: 'glass', glow: 0.55, light: [10, 3, 5] }],
    [61, 'crystal-amber', 'Amber crystal', '#d98a34', '#ffe0a0', { pattern: 'crystal', rough: 0.12, sound: 'glass', glow: 0.55, light: [10, 6, 2] }],
    [62, 'crystal-teal', 'Teal crystal', '#2fa89c', '#b8fff2', { pattern: 'crystal', rough: 0.12, sound: 'glass', glow: 0.55, light: [2, 10, 9] }],
    [63, 'crystal-violet', 'Violet crystal', '#8159c4', '#ddc6ff', { pattern: 'crystal', rough: 0.12, sound: 'glass', glow: 0.55, light: [6, 3, 11] }],
    [64, 'crystal-clear', 'Rock crystal', '#b9c6d2', '#ffffff', { pattern: 'crystal', rough: 0.08, sound: 'glass' }],
  ]);

  // ── stone and brick, 100-149 ────────────────────────────────────────────
  family('Stone and brick', { rough: 0.9, sound: 'stone' }, [
    [100, 'cobble', 'Cobblestone', '#7f7b7a', '#48454d', { pattern: 'cobble' }],
    [101, 'cobble-moss', 'Mossy cobblestone', '#74785f', '#3f4f30', { pattern: 'cobble' }],
    [102, 'cobble-dark', 'Dark setts', '#4d4b57', '#2c2a34', { pattern: 'cobble', scale: 1.5, rough: 0.7 }],
    [103, 'stone-brick', 'Stone brick', '#85817e', '#5a5659', { pattern: 'brick', scale: 0.5 }],
    [104, 'stone-brick-dark', 'Dark stone brick', '#524f5b', '#33313b', { pattern: 'brick', scale: 0.5 }],
    [105, 'stone-smooth', 'Smooth stone', '#918d8a', '#77737a', { pattern: 'slab', rough: 0.7 }],
    [106, 'brick-red', 'Red brick', '#96493a', '#6f625c', { pattern: 'brick' }],
    [107, 'brick-brown', 'Brown brick', '#6d4736', '#4b413e', { pattern: 'brick' }],
    [108, 'brick-cream', 'Cream brick', '#cbb48e', '#97866f', { pattern: 'brick' }],
    [109, 'brick-soot', 'Sooty brick', '#4b3a3b', '#2a252b', { pattern: 'brick' }],
    [110, 'brick-white', 'Whitewashed brick', '#d6cfc3', '#aaa49d', { pattern: 'brick' }],
    [111, 'brick-teal', 'Glazed teal brick', '#2d706c', '#1b3c42', { pattern: 'brick', rough: 0.25 }],
    [112, 'brick-ink', 'Glazed ink brick', '#28304e', '#141827', { pattern: 'brick', rough: 0.25 }],
    [113, 'brick-rose', 'Glazed rose brick', '#a84b5f', '#5a2c3c', { pattern: 'brick', rough: 0.25 }],
    [114, 'brick-ochre', 'Glazed ochre brick', '#c08a36', '#6f4e28', { pattern: 'brick', rough: 0.25 }],
    [115, 'marble-white', 'White marble', '#dfdad2', '#97919a', { pattern: 'marble', rough: 0.2 }],
    [116, 'marble-black', 'Black marble', '#26242e', '#a79a86', { pattern: 'marble', rough: 0.15 }],
    [117, 'marble-rose', 'Rose marble', '#c99a90', '#8c5c5f', { pattern: 'marble', rough: 0.2 }],
    [118, 'marble-green', 'Green marble', '#315a4b', '#a5b9a4', { pattern: 'marble', rough: 0.18 }],
    [119, 'marble-floor', 'Marble chequers', '#d8d1c6', '#2c2934', { pattern: 'checker', rough: 0.15 }],
    [120, 'flagstone', 'Flagstone', '#8b7f72', '#5d544e', { pattern: 'slab' }],
    [121, 'concrete', 'Concrete', '#94908d', '#77737a', { pattern: 'panel' }],
    [122, 'concrete-dark', 'Dark concrete', '#4d4b55', '#393742', { pattern: 'panel' }],
    [123, 'concrete-warm', 'Warm concrete', '#ac9a88', '#8c7a6c', { pattern: 'panel' }],
    [124, 'sandstone-brick', 'Sandstone brick', '#cba673', '#977249', { pattern: 'brick', scale: 0.5 }],
    [125, 'roof-clay', 'Clay roof tiles', '#ab5b3e', '#6b3328', { pattern: 'roof', rough: 0.8 }],
    [126, 'roof-slate', 'Slate roof tiles', '#4c5463', '#2c313d', { pattern: 'roof', rough: 0.6 }],
    [127, 'roof-teal', 'Glazed roof tiles', '#2f6f73', '#1a3b45', { pattern: 'roof', rough: 0.3 }],
    [128, 'roof-plum', 'Plum roof tiles', '#5d3a52', '#35202f', { pattern: 'roof', rough: 0.5 }],
  ]);

  // ── wood, 150-179 ───────────────────────────────────────────────────────
  const WOODS = [
    ['oak', 'Oak', '#a87b4b', '#7a5532', '#5b4634', '#b98f5c'], ['birch', 'Birch', '#d2b787', '#ab8d60', '#cfc8bb', '#dcc597'],
    ['pine', 'Pine', '#bf8d52', '#94673a', '#6b4a36', '#cda068'], ['walnut', 'Walnut', '#694734', '#472e24', '#41322c', '#82593f'],
    ['cherry', 'Cherry', '#95503a', '#6b3329', '#563633', '#ad664a'], ['ebony', 'Ebony', '#3e3336', '#262025', '#2c272d', '#5a4a48'],
  ];
  WOODS.forEach(([id, title, face, seam, bark, cut], i) => {
    family('Wood', { rough: 0.7, sound: 'wood' }, [
      [150 + i, `plank-${id}`, `${title} planks`, face, seam, { pattern: 'plank' }],
      [156 + i, `log-${id}`, `${title} log`, bark, cut, { pattern: 'log', rough: 0.9 }],
    ]);
  });
  family('Wood', { rough: 0.75, sound: 'wood' }, [
    [162, 'plywood', 'Plywood', '#c49d68', '#a67e4e', { pattern: 'strata', scale: 0.5 }],
    [163, 'parquet', 'Parquet', '#94643e', '#5f3d29', { pattern: 'brick', scale: 1, rough: 0.35 }],
    [164, 'crate', 'Crate wood', '#a87d4d', '#6f4d30', { pattern: 'crate' }],
    [165, 'shingle', 'Wooden shingles', '#85654b', '#4c382d', { pattern: 'shingle' }],
    [166, 'driftwood', 'Driftwood', '#9a9086', '#6d655f', { pattern: 'plank', rough: 0.95 }],
    [167, 'deck', 'Stained decking', '#5b3a30', '#38231f', { pattern: 'plank', scale: 1.5, rough: 0.4 }],
    [168, 'plank-white', 'Painted boards', '#d9d1c2', '#a79f94', { pattern: 'plank', rough: 0.6 }],
    [169, 'plank-teal', 'Teal boards', '#3b7672', '#234b4d', { pattern: 'plank', rough: 0.6 }],
    [170, 'plank-red', 'Barn boards', '#8b3b34', '#582523', { pattern: 'plank', rough: 0.7 }],
  ]);

  // ── metal, 180-209 ──────────────────────────────────────────────────────
  family('Metal', { rough: 0.38, metal: 0.85, sound: 'metal' }, [
    [180, 'steel', 'Steel plate', '#8b9099', '#5b606b', { pattern: 'plate' }],
    [181, 'steel-dark', 'Dark steel plate', '#4a4d58', '#2c2e38', { pattern: 'plate' }],
    [182, 'steel-brushed', 'Brushed steel', '#a3a7ae', '#7c818b', { pattern: 'brushed', rough: 0.3 }],
    [183, 'iron', 'Cast iron', '#46444b', '#2d2b33', { pattern: 'grain', rough: 0.6 }],
    [184, 'copper', 'Copper', '#c1744c', '#894a34', { pattern: 'plate', rough: 0.3 }],
    [185, 'copper-old', 'Verdigris copper', '#5f9b86', '#8a5a40', { pattern: 'noise', rough: 0.7, metal: 0.4 }],
    [186, 'brass', 'Brass', '#c89b4a', '#8a652f', { pattern: 'brushed', rough: 0.28 }],
    [187, 'bronze', 'Bronze', '#8d6440', '#5a3d2a', { pattern: 'plate', rough: 0.4 }],
    [188, 'gold', 'Gold', '#e6b450', '#b07c2c', { pattern: 'brushed', rough: 0.18, metal: 1 }],
    [189, 'chrome', 'Chrome', '#cfd4da', '#a2a8b2', { pattern: 'flat', rough: 0.05, metal: 1 }],
    [190, 'rust', 'Rusted plate', '#8d5135', '#4f3530', { pattern: 'plate', rough: 0.85, metal: 0.35 }],
    [191, 'tread', 'Tread plate', '#767b85', '#50545e', { pattern: 'tread' }],
    [192, 'tread-brass', 'Brass tread plate', '#b08a48', '#735528', { pattern: 'tread' }],
    [193, 'plate-red', 'Red enamelled plate', '#a03a36', '#64242a', { pattern: 'plate', metal: 0.1, rough: 0.3 }],
    [194, 'plate-teal', 'Teal enamelled plate', '#2f7c78', '#1c4a50', { pattern: 'plate', metal: 0.1, rough: 0.3 }],
    [195, 'plate-cream', 'Cream enamelled plate', '#dccdae', '#a89878', { pattern: 'plate', metal: 0.1, rough: 0.3 }],
    [196, 'plate-ash', 'Amalgam plate', '#8d8799', '#625e6e', { pattern: 'plate', metal: 0.2, rough: 0.5 }],
  ]);

  // ── city, 210-269 ───────────────────────────────────────────────────────
  family('City', { rough: 0.85, sound: 'stone' }, [
    [210, 'asphalt', 'Asphalt', '#3b3a42', '#5e5c63', { pattern: 'asphalt', rough: 0.75 }],
    [211, 'asphalt-old', 'Worn asphalt', '#504e55', '#77737a', { pattern: 'asphalt' }],
    [212, 'road-white', 'White road paint', '#d3cdc0', '#8f8b88', { pattern: 'asphalt', rough: 0.6 }],
    [213, 'road-yellow', 'Yellow road paint', '#d6a13c', '#8d6d35', { pattern: 'asphalt', rough: 0.6 }],
    [214, 'paving', 'Paving', '#8f8a88', '#5f5c62', { pattern: 'slab', scale: 2 }],
    [215, 'paving-dark', 'Dark paving', '#57545e', '#36343e', { pattern: 'slab', scale: 2, rough: 0.6 }],
    [216, 'kerb', 'Kerb stone', '#a39e98', '#7c787a', { pattern: 'grain' }],
    [217, 'terrazzo', 'Cream terrazzo', '#d8ccb6', '#a5533f', { pattern: 'terrazzo', rough: 0.2 }],
    [218, 'terrazzo-rose', 'Rose terrazzo', '#7c5660', '#a98a80', { pattern: 'terrazzo', rough: 0.2 }],
    [219, 'terrazzo-teal', 'Teal terrazzo', '#3a6f6e', '#d8d2b8', { pattern: 'terrazzo', rough: 0.2 }],
    [220, 'terrazzo-night', 'Night terrazzo', '#2a2838', '#86694f', { pattern: 'terrazzo', rough: 0.15 }],
    [221, 'tile-white', 'White tiles', '#ddd8cd', '#8d8a8c', { pattern: 'tile', rough: 0.15 }],
    [222, 'tile-teal', 'Teal tiles', '#2f807b', '#17383f', { pattern: 'tile', rough: 0.15 }],
    [223, 'tile-ink', 'Ink tiles', '#262d49', '#11141f', { pattern: 'tile', rough: 0.15 }],
    [224, 'tile-rose', 'Rose tiles', '#c0586c', '#6e2f42', { pattern: 'tile', rough: 0.15 }],
    [225, 'tile-mustard', 'Mustard tiles', '#c8963b', '#6d4f28', { pattern: 'tile', rough: 0.15 }],
    [226, 'tile-moss', 'Bottle-green tiles', '#3a5e45', '#1d3329', { pattern: 'tile', rough: 0.15 }],
    [227, 'floor-diner', 'Diner floor', '#d9cdb8', '#9a3b3d', { pattern: 'checker', scale: 2, rough: 0.25 }],
    [228, 'floor-arcade', 'Arcade floor', '#25223a', '#3f7f86', { pattern: 'checker', scale: 2, rough: 0.25 }],
    [229, 'plaster-cream', 'Cream plaster', '#dccba9', '#b9a583', { pattern: 'plaster' }],
    [230, 'plaster-ochre', 'Ochre plaster', '#c59350', '#9b6c39', { pattern: 'plaster' }],
    [231, 'plaster-rose', 'Rose plaster', '#c18179', '#985c5b', { pattern: 'plaster' }],
    [232, 'plaster-teal', 'Teal plaster', '#5c908b', '#416d6d', { pattern: 'plaster' }],
    [233, 'plaster-grey', 'Grey plaster', '#9b979a', '#7a767d', { pattern: 'plaster' }],
    [234, 'plaster-dusk', 'Dusk plaster', '#54466a', '#3c314f', { pattern: 'plaster' }],
    [235, 'corrugated', 'Corrugated iron', '#8c9198', '#5c616a', { pattern: 'corrugated', sound: 'metal', metal: 0.6, rough: 0.5 }],
    [236, 'corrugated-rust', 'Rusty corrugated iron', '#95593c', '#5b3a33', { pattern: 'corrugated', sound: 'metal', metal: 0.3, rough: 0.8 }],
    [237, 'corrugated-teal', 'Teal corrugated iron', '#3d7774', '#24474c', { pattern: 'corrugated', sound: 'metal', metal: 0.2, rough: 0.5 }],
    [238, 'corrugated-red', 'Red corrugated iron', '#93413a', '#592a2c', { pattern: 'corrugated', sound: 'metal', metal: 0.2, rough: 0.5 }],
    [239, 'shutter', 'Roller shutter', '#767581', '#4d4c58', { pattern: 'vent', scale: 0.5, sound: 'metal', metal: 0.5, rough: 0.5 }],
    [240, 'vent', 'Air vent', '#7f838b', '#26272f', { pattern: 'vent', sound: 'metal', metal: 0.6, rough: 0.45 }],
    [241, 'grate', 'Steel grating', '#7d818a', '#191a22', { pattern: 'grid', sound: 'metal', metal: 0.7, rough: 0.45 }],
    [242, 'grate-brass', 'Brass grating', '#b18b4b', '#211b1c', { pattern: 'grid', sound: 'metal', metal: 0.7, rough: 0.4 }],
    [243, 'hazard', 'Hazard stripes', '#d9a43a', '#2b2830', { pattern: 'stripes', sound: 'metal', rough: 0.5 }],
    [244, 'barrier', 'Barrier stripes', '#d8d0c2', '#b03f3a', { pattern: 'stripes', sound: 'metal', rough: 0.5 }],
    [245, 'window-warm', 'Warm window', '#39303a', '#ffbd6b', { pattern: 'window', sound: 'glass', rough: 0.3, glow: 1.1, light: [9, 6, 3] }],
    [246, 'window-rose', 'Rose window', '#39303a', '#ff8f86', { pattern: 'window', sound: 'glass', rough: 0.3, glow: 0.9, light: [8, 3, 4] }],
    [247, 'window-cool', 'Television window', '#2f323f', '#8cc4ec', { pattern: 'window', sound: 'glass', rough: 0.3, glow: 0.9, light: [3, 5, 8], anim: 'flicker' }],
    [248, 'window-dark', 'Dark window', '#3b3540', '#27304a', { pattern: 'window', sound: 'glass', rough: 0.12 }],
  ]);

  // ── glass, 270-289 ──────────────────────────────────────────────────────
  family('Glass', { pattern: 'flat', rough: 0.04, sound: 'glass', opacity: 0.42 }, [
    [270, 'glass', 'Clear glass', '#cfe0e2', '#ffffff', { opacity: 0.16 }],
    [271, 'glass-smoke', 'Smoked glass', '#3d3a47', '#6d6a78', { opacity: 0.62 }],
    [272, 'glass-rose', 'Rose glass', '#e0547a'],
    [273, 'glass-ember', 'Ember glass', '#e5743c'],
    [274, 'glass-amber', 'Amber glass', '#e6aa45'],
    [275, 'glass-green', 'Bottle glass', '#4e9a5c'],
    [276, 'glass-teal', 'Teal glass', '#35b3a6'],
    [277, 'glass-sky', 'Sky glass', '#5f9be0'],
    [278, 'glass-violet', 'Violet glass', '#8a62cc'],
    [279, 'glass-frost', 'Frosted glass', '#d5dde2', '#ffffff', { pattern: 'grain', rough: 0.55, opacity: 0.72 }],
    [280, 'glass-ribbed', 'Ribbed glass', '#c5d8d4', '#eef8f4', { pattern: 'corrugated', scale: 2, rough: 0.15, opacity: 0.5 }],
  ]);

  // ── paint, 300-347 ──────────────────────────────────────────────────────
  const PAINTS = [
    ['paper', 'Paper', '#efe5d3'], ['bone', 'Bone', '#d3c4a8'], ['fog', 'Fog', '#b4b2b8'], ['ash', 'Ash', '#8d8799'], ['slate', 'Slate', '#5b6172'], ['soot', 'Soot', '#37343f'],
    ['ink', 'Ink', '#1d2136'], ['dusk', 'Dusk', '#3d2f58'], ['plum', 'Plum', '#6a3b5e'], ['mauve', 'Mauve', '#a37a9c'], ['rose', 'Rose', '#cf5470'], ['blush', 'Blush', '#dfa69c'],
    ['brick', 'Brick', '#8f3f36'], ['rust', 'Rust', '#b05e38'], ['ember', 'Ember', '#dd7440'], ['apricot', 'Apricot', '#e3a673'], ['mustard', 'Mustard', '#bf9036'], ['bulb', 'Bulb', '#eac377'],
    ['olive', 'Olive', '#76763e'], ['fern', 'Fern', '#5c8152'], ['pine', 'Pine', '#2c5348'], ['teal', 'Teal', '#36938a'], ['harbour', 'Harbour', '#2f5b7f'], ['sky', 'Sky', '#7ba6d0'],
  ];
  PAINTS.forEach(([id, title, color], i) => {
    family('Paint', { sound: 'stone', tags: ['paint'] }, [
      [300 + i, `paint-${id}`, `${title} paint`, color, null, { pattern: 'plaster', scale: 2, rough: 0.9 }],
      [324 + i, `enamel-${id}`, `${title} enamel`, color, null, { pattern: 'flat', rough: 0.12, sound: 'metal' }],
    ]);
  });

  // ── neon, 360-375 ───────────────────────────────────────────────────────
  const NEONS = [
    ['rose', 'Rose', '#ff4f7b', [15, 3, 6]], ['red', 'Red', '#ff3b30', [15, 2, 1]], ['ember', 'Ember', '#ff7a3d', [15, 6, 2]], ['amber', 'Amber', '#ffa52e', [15, 9, 2]],
    ['bulb', 'Bulb', '#ffd27a', [15, 12, 6]], ['lemon', 'Lemon', '#f4ec4e', [14, 14, 3]], ['lime', 'Lime', '#a6f03c', [8, 15, 2]], ['green', 'Green', '#3fe06a', [2, 15, 5]],
    ['mint', 'Mint', '#7af0b4', [6, 15, 10]], ['teal', 'Teal', '#38d6c4', [2, 14, 13]], ['cyan', 'Cyan', '#3cd2ff', [2, 13, 15]], ['sky', 'Sky', '#6aa8ff', [5, 10, 15]],
    ['blue', 'Blue', '#3f62ff', [2, 4, 15]], ['violet', 'Violet', '#9a5cff', [8, 4, 15]], ['magenta', 'Magenta', '#f04fe0', [15, 3, 14]], ['white', 'White', '#fff1dc', [15, 14, 13]],
  ];
  NEONS.forEach(([id, title, color, light], i) => {
    family('Neon', { pattern: 'neon', rough: 0.3, sound: 'neon', glow: 2.2 }, [[360 + i, `neon-${id}`, `${title} neon`, color, null, { light }]]);
  });

  // ── lamps, 380-399 ──────────────────────────────────────────────────────
  family('Lamps', { pattern: 'lamp', rough: 0.4, sound: 'glass' }, [
    [380, 'lamp-sodium', 'Sodium lamp', '#ff9d42', '#5b4636', { glow: 2, light: [15, 9, 3] }],
    [381, 'lamp-warm', 'Warm lamp', '#ffd9a0', '#6a5844', { glow: 1.8, light: [15, 12, 8] }],
    [382, 'lamp-cool', 'Cool lamp', '#dcebff', '#59606e', { glow: 1.8, light: [12, 14, 15] }],
    [383, 'lamp-paper', 'Paper lantern', '#ffb46a', '#b2543a', { pattern: 'corrugated', glow: 0.9, light: [13, 8, 3], sound: 'soft' }],
    [384, 'lamp-rose', 'Rose lantern', '#ff6f88', '#7e2f45', { pattern: 'corrugated', glow: 0.9, light: [13, 4, 6], sound: 'soft' }],
    [385, 'bulbs', 'Marquee bulbs', '#6b2a2c', '#ffd27a', { pattern: 'bulbs', glow: 2.6, light: [12, 9, 4], sound: 'metal' }],
    [386, 'bulbs-chase', 'Chasing bulbs', '#232136', '#ffd27a', { pattern: 'bulbs', glow: 2.6, light: [12, 9, 4], sound: 'metal', anim: 'scroll' }],
    [387, 'bulbs-rose', 'Rose bulbs', '#2b2036', '#ff6d8f', { pattern: 'bulbs', glow: 2.6, light: [12, 3, 5], sound: 'metal' }],
    [388, 'bulbs-teal', 'Teal bulbs', '#1f2438', '#6df0dd', { pattern: 'bulbs', glow: 2.4, light: [3, 12, 10], sound: 'metal' }],
    [389, 'lamp-candle', 'Candle glass', '#ffb95e', '#4a332a', { glow: 1.3, light: [11, 7, 2], anim: 'flicker' }],
    [390, 'lamp-old', 'Failing lamp', '#e8f0d8', '#4e5450', { glow: 1.6, light: [9, 10, 8], anim: 'flicker' }],
  ]);

  // ── screens and circuits, 400-429 ───────────────────────────────────────
  family('Machine', { pattern: 'screen', rough: 0.2, sound: 'glass' }, [
    [400, 'screen-off', 'Dark screen', '#14161f', '#262b38'],
    [401, 'screen-amber', 'Amber screen', '#1b1410', '#ffb347', { glow: 1.3, light: [8, 5, 1], anim: 'scroll' }],
    [402, 'screen-green', 'Green screen', '#0f1a15', '#66ef8e', { glow: 1.2, light: [2, 8, 3], anim: 'scroll' }],
    [403, 'screen-sky', 'Blue screen', '#0f1628', '#6aa8ff', { glow: 1.3, light: [2, 5, 9], anim: 'scroll' }],
    [404, 'screen-rose', 'Rose screen', '#1f0f1b', '#ff4f7b', { glow: 1.3, light: [9, 2, 4], anim: 'scroll' }],
    [405, 'screen-static', 'Static', '#1a1a20', '#d9dde4', { pattern: 'grain', glow: 0.8, light: [6, 6, 7], anim: 'flicker' }],
    [406, 'circuit-green', 'Circuit board', '#1d4a3a', '#d8a94f', { pattern: 'circuit', rough: 0.4 }],
    [407, 'circuit-ink', 'Live circuit', '#181c33', '#38d6c4', { pattern: 'circuit', rough: 0.35, glow: 1.4, light: [1, 7, 6], anim: 'pulse' }],
    [408, 'circuit-ember', 'Hot circuit', '#2a171c', '#ff7a3d', { pattern: 'circuit', rough: 0.35, glow: 1.4, light: [8, 4, 1], anim: 'pulse' }],
    [409, 'circuit-gold', 'Gold circuit', '#241a38', '#ffd27a', { pattern: 'circuit', rough: 0.35, metal: 0.4, glow: 0.6, light: [4, 3, 1] }],
    [410, 'machine-panel', 'Machine panel', '#3d4150', '#22242e', { pattern: 'plate', scale: 2, sound: 'metal', metal: 0.6, rough: 0.45 }],
    [411, 'machine-vent', 'Relay rack', '#33363f', '#ff7a3d', { pattern: 'vent', scale: 2, sound: 'metal', metal: 0.4, glow: 0.6, light: [4, 2, 0] }],
    [412, 'machine-coil', 'Copper coil', '#b56a40', '#6b3a2a', { pattern: 'corrugated', scale: 3, sound: 'metal', metal: 0.9, rough: 0.3 }],
    [413, 'machine-core', 'Machine core', '#ffd27a', '#ff7a3d', { pattern: 'lava', scale: 1, glow: 2, light: [15, 10, 4], anim: 'flow' }],
  ]);

  // ── cloth, 430-459 ──────────────────────────────────────────────────────
  family('Cloth', { pattern: 'cloth', rough: 1, sound: 'soft' }, [
    [430, 'velvet-red', 'Red velvet', '#7e1f2e', '#4a1220', { pattern: 'velvet' }],
    [431, 'velvet-teal', 'Teal velvet', '#1f5e60', '#123539', { pattern: 'velvet' }],
    [432, 'velvet-plum', 'Plum velvet', '#54284f', '#30152f', { pattern: 'velvet' }],
    [433, 'velvet-ink', 'Midnight velvet', '#23284a', '#12152a', { pattern: 'velvet' }],
    [434, 'velvet-gold', 'Gold velvet', '#a8782c', '#694618', { pattern: 'velvet' }],
    [435, 'cloth-paper', 'Linen', '#dccfb6', '#b8a98d'],
    [436, 'cloth-rose', 'Rose cloth', '#c1677a', '#944658'],
    [437, 'cloth-ember', 'Ember cloth', '#c96c3f', '#96492b'],
    [438, 'cloth-moss', 'Moss cloth', '#6e7a4b', '#4d5735'],
    [439, 'cloth-teal', 'Teal cloth', '#4a8a85', '#316461'],
    [440, 'cloth-navy', 'Navy cloth', '#34415f', '#222b43'],
    [441, 'cloth-soot', 'Charcoal felt', '#45414b', '#2e2b34'],
    [442, 'awning-red', 'Red awning', '#dccfb6', '#a63d3a', { pattern: 'awning' }],
    [443, 'awning-teal', 'Teal awning', '#dccfb6', '#2f7b76', { pattern: 'awning' }],
    [444, 'awning-ink', 'Ink awning', '#d9b56b', '#262c48', { pattern: 'awning' }],
    [445, 'carpet-arcade', 'Arcade carpet', '#231b38', '#e0587c', { pattern: 'carpet' }],
    [446, 'carpet-night', 'Night carpet', '#171d33', '#48b9ae', { pattern: 'carpet' }],
    [447, 'carpet-theatre', 'Theatre carpet', '#6b1f2b', '#cf9d4c', { pattern: 'carpet', scale: 2 }],
    [448, 'leather-brown', 'Brown leather', '#6b432f', '#452a20', { pattern: 'shell', scale: 2, rough: 0.5 }],
    [449, 'leather-red', 'Red leather', '#8a2f33', '#551c24', { pattern: 'shell', scale: 2, rough: 0.45 }],
  ]);

  // ── liquids, 460-469 ────────────────────────────────────────────────────
  family('Liquids', { liquid: true, solid: false, sound: 'water', anim: 'flow' }, [
    [460, 'water', 'Water', '#1f5f70', '#8fd8d4', { pattern: 'water', rough: 0.05, opacity: 0.84 }],
    [461, 'lava', 'Lava', '#3a1a18', '#ff6a1f', { pattern: 'lava', rough: 0.8, glow: 2.2, light: [15, 6, 1], hurt: 25 }],
    [462, 'ink', 'Ink', '#141430', '#4a4f8c', { pattern: 'water', rough: 0.04, opacity: 0.94 }],
    [463, 'tonic', 'Glowing tonic', '#1fa58e', '#bfffe6', { pattern: 'water', rough: 0.08, opacity: 0.78, glow: 0.9, light: [3, 13, 10] }],
  ]);

  // ── special, 470-499 ────────────────────────────────────────────────────
  family('Special', { rough: 0.6, sound: 'soft' }, [
    [470, 'bouncy', 'Trampoline', '#cf5470', '#7a2c48', { pattern: 'cloth', bounce: 1 }],
    [471, 'slick', 'Slick floor', '#8fd0d6', '#dff6f4', { pattern: 'flat', rough: 0.02, slip: 0.95, sound: 'glass' }],
    [472, 'net', 'Climbing net', '#8a6e48', '#2e2622', { pattern: 'grid', scale: 0.5, climb: true }],
    [473, 'rungs', 'Rungs', '#9da2ab', '#3a3b46', { pattern: 'rungs', climb: true, sound: 'metal', metal: 0.5, rough: 0.4 }],
    [474, 'ivy', 'Ivy', '#456b3b', '#283f28', { pattern: 'leaves', climb: true, sound: 'grass', rough: 0.9 }],
    [475, 'conveyor', 'Conveyor', '#35343f', '#d9a43a', { pattern: 'belt', push: [0, 0, 4], anim: 'scroll', sound: 'metal' }],
    [476, 'conveyor-fast', 'Fast conveyor', '#35343f', '#ff4f7b', { pattern: 'belt', push: [0, 0, 10], anim: 'scroll', sound: 'metal' }],
    [477, 'cloud', 'Cloud', '#ece7ee', '#b9b2cc', { pattern: 'cloud', opacity: 0.86, rough: 1 }],
    [478, 'cloud-dusk', 'Dusk cloud', '#f0b39c', '#8d6a94', { pattern: 'cloud', opacity: 0.86, rough: 1 }],
    [479, 'hot-plate', 'Hot plate', '#3a2a2a', '#ff5a2a', { pattern: 'grid', scale: 0.5, glow: 1.4, light: [9, 3, 1], hurt: 12, sound: 'metal' }],
  ]);

  // ── plants, 500-529 ─────────────────────────────────────────────────────
  // Two crossed pictures instead of a cube, nothing to bump into. `color` is stem and leaf, `color2` flower, ear or berry.
  family('Plants', { form: 'plant', solid: false, rough: 1, sound: 'grass' }, [
    [500, 'grass-tuft', 'Grass tuft', '#6c8f42', '#b3b862', { pattern: 'tuft', tags: ['plant', 'meadow', 'lawn', 'nature'] }],
    [501, 'grass-tall', 'Tall grass', '#66893f', '#c9b266', { pattern: 'tall', tags: ['plant', 'meadow', 'high', 'nature'] }],
    [502, 'grass-tall-dry', 'Tall dry grass', '#a8924f', '#d8bd7c', { pattern: 'tall', tags: ['plant', 'savanna', 'steppe', 'straw', 'nature'] }],
    [503, 'grass-tall-frost', 'Frozen grass', '#8fa9a4', '#dfeaf0', { pattern: 'tuft', sound: 'snow', tags: ['plant', 'winter', 'ice', 'cold', 'nature'] }],
    [504, 'fern', 'Fern', '#4d7a3e', '#7c8a3c', { pattern: 'fern', tags: ['plant', 'forest', 'undergrowth', 'nature'] }],
    [505, 'reeds', 'Reeds', '#6f8a4a', '#6b4329', { pattern: 'reeds', tags: ['plant', 'cattail', 'bulrush', 'pond', 'shore', 'swamp', 'nature'] }],
    [506, 'wheat', 'Wheat', '#b39a4e', '#e2b656', { pattern: 'wheat', tags: ['plant', 'corn', 'grain', 'crop', 'farm', 'harvest'] }],
    [507, 'daisies', 'Daisies', '#5f8640', '#f1ece2', { pattern: 'daisy', tags: ['plant', 'flower', 'meadow', 'garden', 'white'] }],
    [508, 'asters', 'Blue asters', '#5a7f48', '#6f86d8', { pattern: 'daisy', tags: ['plant', 'flower', 'garden', 'blue'] }],
    [509, 'poppies', 'Poppies', '#64864a', '#d8432f', { pattern: 'poppy', tags: ['plant', 'flower', 'meadow', 'red'] }],
    [510, 'lavender', 'Lavender', '#75895c', '#9276c4', { pattern: 'spikes', tags: ['plant', 'flower', 'garden', 'herb', 'purple'] }],
    [511, 'foxgloves', 'Foxgloves', '#567a44', '#d77a9a', { pattern: 'spikes', tags: ['plant', 'flower', 'garden', 'pink'] }],
    [512, 'sunflowers', 'Sunflowers', '#5d8340', '#efb431', { pattern: 'sunflower', tags: ['plant', 'flower', 'field', 'farm', 'yellow'] }],
    [513, 'brambles', 'Brambles', '#48693d', '#8e2747', { pattern: 'bramble', tags: ['plant', 'bush', 'shrub', 'berry', 'thorns', 'red'] }],
    [514, 'shrub-dead', 'Dead shrub', '#7f6650', '#a58a6b', { pattern: 'twigs', sound: 'wood', tags: ['plant', 'bush', 'dry', 'twigs', 'desert', 'branch'] }],
    [515, 'toadstools', 'Toadstools', '#e6d8bd', '#b8442f', { pattern: 'toadstool', sound: 'soft', tags: ['plant', 'mushroom', 'fungus', 'small', 'forest', 'red'] }],
    [516, 'glowcaps', 'Glowcaps', '#8fc9bb', '#4be0c4', { pattern: 'toadstool', sound: 'soft', glow: 0.75, light: [2, 7, 6], tags: ['plant', 'mushroom', 'fungus', 'small', 'cave', 'magic', 'teal'] }],
    [517, 'nightbells', 'Nightbells', '#2f5f62', '#8d9cff', { pattern: 'spikes', glow: 0.85, light: [3, 4, 9], anim: 'pulse', tags: ['plant', 'flower', 'night', 'magic', 'blue'] }],
  ]);

  // ── what rooms, farms and old streets are made of, 530-599 ──────────────
  family('Stone and brick', { rough: 0.95, sound: 'stone' }, [
    [530, 'rubble', 'Rubble wall', '#8f8a84', '#5b5458', { pattern: 'rubble', tags: ['dry stone', 'field stone', 'ruin', 'castle', 'cottage'] }],
    [531, 'rubble-warm', 'Limestone rubble', '#c9b48c', '#8f7459', { pattern: 'rubble', tags: ['dry stone', 'field stone', 'village', 'cottage'] }],
    [532, 'herringbone-brick', 'Herringbone brick', '#a05643', '#5f4a42', { pattern: 'herringbone', tags: ['paving', 'floor', 'yard', 'path'] }],
    [533, 'timber-cream', 'Timber frame', '#dccba9', '#4b3428', { pattern: 'timber', rough: 0.85, tags: ['half-timbered', 'beam', 'wood', 'cottage', 'village', 'old house'] }],
    [534, 'timber-ochre', 'Ochre timber frame', '#c08d4c', '#3a2b28', { pattern: 'timber', rough: 0.85, tags: ['half-timbered', 'beam', 'wood', 'tavern', 'village', 'old house'] }],
  ]);
  family('Earth', { rough: 1, sound: 'grass' }, [
    [535, 'path', 'Trodden path', '#7a5f48', '#b39a7c', { pattern: 'path', tags: ['trail', 'dirt road', 'track', 'way', 'gravel'] }],
    [536, 'field', 'Ploughed field', '#5e4232', '#38271f', { pattern: 'furrow', scale: 0.75, sound: 'sand', tags: ['farm', 'soil', 'furrow', 'acre', 'garden', 'crop'] }],
    [537, 'leaf-litter', 'Fallen leaves', '#a8682f', '#56392a', { pattern: 'litter', tags: ['forest floor', 'autumn', 'woods', 'ground'] }],
  ]);
  family('Wood', { rough: 0.4, sound: 'wood' }, [
    [540, 'herringbone', 'Herringbone parquet', '#a9753f', '#6a4427', { pattern: 'herringbone', tags: ['floor', 'hall', 'ballroom', 'room'] }],
    [541, 'herringbone-dark', 'Dark herringbone parquet', '#5f3d2c', '#33211c', { pattern: 'herringbone', rough: 0.3, tags: ['floor', 'hall', 'library', 'room'] }],
  ]);
  family('Home', { rough: 0.85, sound: 'wood' }, [
    [545, 'books', 'Bookshelf', '#8a5232', '#2f7370', { pattern: 'books', tags: ['books', 'library', 'shelf', 'study', 'reading'] }],
    [546, 'books-old', 'Old library shelf', '#5d3a2a', '#8c2f35', { pattern: 'books', tags: ['books', 'library', 'archive', 'leather', 'dark'] }],
    [547, 'books-paper', 'Paperback shelf', '#b98a55', '#4d7fb8', { pattern: 'books', tags: ['books', 'library', 'comics', 'shop', 'bright'] }],
    [548, 'wallpaper-rose', 'Rose wallpaper', '#d9b8a6', '#a8475a', { pattern: 'wallpaper', sound: 'soft', tags: ['room', 'damask', 'flowers', 'parlour'] }],
    [549, 'wallpaper-green', 'Green wallpaper', '#365a4a', '#b09a5a', { pattern: 'wallpaper', sound: 'soft', tags: ['room', 'damask', 'flowers', 'parlour'] }],
    [550, 'wallpaper-night', 'Midnight wallpaper', '#262b4a', '#c79a52', { pattern: 'wallpaper', sound: 'soft', tags: ['room', 'damask', 'flowers', 'hotel', 'gold'] }],
    [551, 'tin-ceiling', 'Pressed tin', '#c9c4ba', '#a59f98', { pattern: 'wallpaper', sound: 'metal', rough: 0.4, metal: 0.55, tags: ['ceiling', 'bar', 'diner', 'saloon', 'metal'] }],
    [552, 'wicker', 'Wicker', '#c59a5e', '#7c5630', { pattern: 'cloth', scale: 0.5, tags: ['basket', 'rattan', 'garden', 'woven'] }],
    [553, 'corkboard', 'Cork board', '#b98858', '#8a5d38', { pattern: 'grain', scale: 0.5, sound: 'soft', tags: ['notice board', 'pin board', 'office', 'studio'] }],
    [554, 'chalkboard', 'Chalkboard', '#2b3f37', '#4a5d53', { pattern: 'noise', scale: 0.5, sound: 'stone', rough: 0.95, tags: ['blackboard', 'school', 'cafe', 'menu', 'classroom'] }],
    [555, 'screen-paper', 'Paper screen', '#4a3229', '#f0e2c4', { pattern: 'window', sound: 'soft', glow: 0.18, tags: ['room divider', 'partition', 'sliding wall', 'tea house'] }],
  ]);
  family('Glass', { pattern: 'leaded', rough: 0.12, sound: 'glass' }, [
    [560, 'leaded-sunset', 'Sunset stained glass', '#ffb03e', '#e03a5c', { opacity: 0.62, tags: ['church', 'chapel', 'window', 'leaded', 'red', 'orange'] }],
    [561, 'leaded-sea', 'Harbour stained glass', '#6fe0b8', '#2f62d0', { opacity: 0.62, tags: ['church', 'chapel', 'window', 'leaded', 'blue', 'teal'] }],
    [562, 'leaded-lit', 'Lit stained glass', '#ffc65a', '#d8416e', { glow: 0.8, light: [9, 6, 3], room: true, tags: ['church', 'chapel', 'window', 'leaded', 'lantern'] }],
    [563, 'glass-brick', 'Glass bricks', '#bfd8d6', '#eef8f4', { pattern: 'tile', opacity: 0.6, tags: ['wall', 'bathroom', 'pool', 'bar'] }],
  ]);
  family('City', { rough: 0.2, sound: 'stone' }, [
    [565, 'mosaic-sea', 'Sea mosaic', '#2f8a90', '#d9d3b6', { pattern: 'mosaic', tags: ['tiles', 'bath', 'pool', 'fountain', 'floor'] }],
    [566, 'mosaic-ember', 'Ember mosaic', '#c65a34', '#e6bd72', { pattern: 'mosaic', tags: ['tiles', 'court', 'fountain', 'floor'] }],
    [567, 'mosaic-gold', 'Gold mosaic', '#d6a23e', '#7a3f2c', { pattern: 'mosaic', metal: 0.6, rough: 0.3, tags: ['tiles', 'dome', 'temple', 'palace'] }],
  ]);
  family('Stage', { rough: 0.5, sound: 'wood' }, [
    [570, 'fans-red', 'Picture house fans', '#74202c', '#d8a34e', { pattern: 'fans', sound: 'soft', rough: 0.9, tags: ['theatre', 'cinema', 'art deco', 'curtain', 'wall', 'gold'] }],
    [571, 'fans-night', 'Midnight fans', '#1f2440', '#c99a4c', { pattern: 'fans', rough: 0.35, tags: ['theatre', 'cinema', 'art deco', 'foyer', 'wall', 'gold'] }],
    [572, 'fans-tile', 'Fan tiles', '#2f7d78', '#e2d8c0', { pattern: 'fans', rough: 0.15, sound: 'stone', tags: ['theatre', 'art deco', 'foyer', 'floor', 'bath'] }],
    [573, 'star-red', 'Red star board', '#a5322f', '#ecdcb8', { pattern: 'star-board', tags: ['painted sign', 'fairground', 'circus', 'arcade', 'cabinet'] }],
    [574, 'star-ink', 'Ink star board', '#232a4c', '#e6b75a', { pattern: 'star-board', tags: ['painted sign', 'fairground', 'arcade', 'cabinet', 'magic'] }],
    [575, 'star-cream', 'Cream star board', '#e0d2b2', '#2c7a76', { pattern: 'star-board', tags: ['painted sign', 'fairground', 'booth', 'arcade', 'cabinet'] }],
  ]);
}
