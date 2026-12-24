// The built-in effects. An effect is a list of layers; app.fx.define(name, layer or [layers]) adds more of them with the same fields:
//
//   shape   one of SHAPES in fx-particles.js            count   particles (opts.count replaces the first layer's, the others follow)
//   color   '#rrggbb', a list to pick from, or 'tint' = opts.color; a list may contain 'tint'
//   glow    0 matter lit by its surroundings, above 0 light of its own (1 plain, 3 blazing)
//   life    [from, to] seconds                           size    [from, to] metres, half the width       grow   size at the end, 1 = same
//   speed   [from, to] m/s in the direction of the burst cone    0 straight along dir .. 1 every direction
//   lift    extra speed upwards                          radius  spawns inside this ball                  gravity, drag   1/s
//   floor   true: stops on the ground below              extra   streak, bolt: length per m/s. chip, coin, leaf, puff, glint: turns. soft, bubble: how far it wanders
//   along   true: spread over the ring around dir instead of a cone (shock waves of dust)

// What there is, and what it is for:
//   dust sparks coin place break splash smoke embers confetti warp heal hit glow-motes
//   portal     somebody goes through a door; dir is the way through it        shock      something heavy lands, a wave runs over the ground
//   magic      an unexplained good thing happens                              bubbles    rise and pop, in water and out of it
//   leaves     from a tree or a kicked heap, they drift with the wind         petals     the same for blossoms, lighter and slower
//   steam      a valve, a kettle, a machine under pressure; dir is the jet    zap        electricity between two things, a broken wire
//   crumble    a wall or a platform gives way: it falls instead of flying     lantern    paper lamps rise into the evening
//   sparkle    a small gleam on something new or found

export const EFFECTS = {
  dust: [
    { shape: 'puff', count: 7, color: 'tint', base: '#b7a58f', life: [0.45, 0.9], size: [0.12, 0.24], grow: 2.6, speed: [0.5, 1.5], cone: 0.9, lift: 0.35, radius: 0.18, gravity: -0.3, drag: 2.6, extra: 0.8 },
  ],
  sparks: [
    { shape: 'streak', count: 18, color: ['tint', 'tint', '#fff2c8'], base: '#ffb648', glow: 2.6, life: [0.25, 0.75], size: [0.012, 0.022], grow: 0.4, speed: [3, 8.5], cone: 0.55, lift: 1.2, gravity: 15, drag: 0.8, floor: true, extra: 0.9 },
    { shape: 'soft', count: 1, color: 'tint', base: '#ffb648', glow: 1.6, life: [0.12, 0.16], size: [0.32, 0.4], grow: 1.5, speed: [0, 0] },
  ],
  coin: [
    { shape: 'coin', count: 6, color: 'tint', base: '#ffc24d', glow: 0.55, life: [0.6, 0.95], size: [0.07, 0.09], speed: [1.6, 3.2], cone: 0.4, lift: 2.2, gravity: 13, drag: 0.4, floor: true, extra: 13 },
    { shape: 'glint', count: 7, color: '#fff0b8', glow: 2.2, life: [0.35, 0.7], size: [0.1, 0.22], grow: 0.8, speed: [0.3, 1.4], cone: 1, lift: 0.8, radius: 0.35, drag: 2, extra: 1.2 },
    { shape: 'ring', count: 1, color: 'tint', base: '#ffc24d', glow: 1.4, life: [0.34, 0.34], size: [0.12, 0.12], grow: 5, speed: [0, 0] },
  ],
  place: [
    { shape: 'puff', count: 8, color: 'tint', base: '#c9bba4', life: [0.28, 0.5], size: [0.09, 0.15], grow: 2.2, speed: [1.1, 1.9], cone: 1, along: true, radius: 0.42, drag: 4, extra: 0.8 },
    { shape: 'chip', count: 4, color: 'tint', base: '#c9bba4', life: [0.3, 0.55], size: [0.022, 0.04], speed: [1, 2.2], cone: 0.8, lift: 1.2, radius: 0.4, gravity: 14, drag: 0.6, floor: true, extra: 9 },
  ],
  break: [
    { shape: 'chip', count: 22, color: 'tint', base: '#a89a88', life: [0.7, 1.4], size: [0.035, 0.09], speed: [0.8, 3.4], cone: 1, lift: 2, radius: 0.36, gravity: 17, drag: 0.5, floor: true, extra: 10 },
    { shape: 'puff', count: 6, color: 'tint', base: '#a89a88', life: [0.4, 0.8], size: [0.18, 0.3], grow: 2, speed: [0.3, 1], cone: 1, lift: 0.3, radius: 0.3, drag: 3, extra: 0.7 },
  ],
  splash: [
    { shape: 'streak', count: 22, color: 'tint', base: '#bfe6ee', glow: 0.5, life: [0.45, 0.85], size: [0.02, 0.035], grow: 0.5, speed: [1.6, 4.6], cone: 0.42, lift: 1.4, radius: 0.2, gravity: 15, drag: 0.5, floor: true, extra: 0.14 },
    { shape: 'puff', count: 6, color: 'tint', base: '#bfe6ee', life: [0.35, 0.7], size: [0.12, 0.22], grow: 2.4, speed: [0.5, 1.2], cone: 0.8, lift: 0.8, radius: 0.2, gravity: 3, drag: 2.2, extra: 0.5 },
    { shape: 'wave', count: 2, color: 'tint', base: '#bfe6ee', glow: 0.3, life: [0.6, 1], size: [0.18, 0.26], grow: 5, speed: [0, 0] },
  ],
  smoke: [
    { shape: 'puff', count: 10, color: 'tint', base: '#6b6474', life: [1.4, 2.8], size: [0.22, 0.42], grow: 3.4, speed: [0.3, 0.9], cone: 0.5, lift: 0.7, radius: 0.2, gravity: -0.6, drag: 1.2, extra: 0.5 },
  ],
  embers: [
    { shape: 'soft', count: 14, color: ['tint', 'tint', '#ffd27a'], base: '#ff6a2a', glow: 2.6, life: [1.3, 3], size: [0.018, 0.04], grow: 0.4, speed: [0.3, 1.2], cone: 0.8, lift: 1, radius: 0.35, gravity: -0.9, drag: 1.1, extra: 0.28 },
  ],
  confetti: [
    { shape: 'chip', count: 60, color: ['#ff4f7b', '#ffd27a', '#38d6c4', '#6aa8ff', '#ff7a3d', '#f5ecdd'], glow: 0.12, life: [2.2, 4], size: [0.035, 0.06], speed: [3.5, 8], cone: 0.42, lift: 3, gravity: 5.5, drag: 2.1, floor: true, extra: 7 },
  ],
  warp: [
    { shape: 'streak', count: 36, color: ['tint', 'tint', '#f5ecdd'], base: '#ffd27a', glow: 2.2, life: [0.4, 0.9], size: [0.018, 0.03], grow: 0.4, speed: [2.5, 7], cone: 0.12, lift: 1, radius: 0.55, drag: 1, extra: 0.5 },
    { shape: 'ring', count: 2, color: 'tint', base: '#ffd27a', glow: 1.8, life: [0.4, 0.65], size: [0.3, 0.4], grow: 5, speed: [0, 0] },
    { shape: 'wave', count: 1, color: 'tint', base: '#ffd27a', glow: 1.6, life: [0.7, 0.7], size: [0.4, 0.4], grow: 5.5, speed: [0, 0] },
    { shape: 'soft', count: 1, color: 'tint', base: '#ffd27a', glow: 0.5, life: [0.35, 0.35], size: [0.8, 0.8], grow: 1.6, speed: [0, 0] },
  ],
  heal: [
    { shape: 'plus', count: 7, color: 'tint', base: '#38d6c4', glow: 1.6, life: [0.7, 1.2], size: [0.055, 0.1], grow: 0.8, speed: [0.1, 0.4], cone: 1, lift: 1.1, radius: 0.5, drag: 0.8 },
    { shape: 'soft', count: 10, color: 'tint', base: '#38d6c4', glow: 1.8, life: [0.6, 1.3], size: [0.025, 0.05], grow: 0.5, speed: [0.1, 0.5], cone: 1, lift: 1.3, radius: 0.55, drag: 0.7, extra: 0.12 },
  ],
  hit: [
    { shape: 'streak', count: 12, color: ['tint', '#fff2e0'], base: '#ff4f7b', glow: 2.6, life: [0.12, 0.3], size: [0.018, 0.03], grow: 0.3, speed: [4, 10], cone: 0.7, drag: 4, extra: 0.09 },
    { shape: 'glint', count: 1, color: '#fff2e0', glow: 3, life: [0.16, 0.16], size: [0.55, 0.65], grow: 1.3, speed: [0, 0], extra: 2 },
    { shape: 'ring', count: 1, color: 'tint', base: '#ff4f7b', glow: 1.8, life: [0.22, 0.22], size: [0.14, 0.14], grow: 5, speed: [0, 0] },
  ],
  'glow-motes': [
    { shape: 'soft', count: 12, color: ['tint', 'tint', '#fff0c8'], base: '#ffd27a', glow: 1.7, life: [2.5, 5], size: [0.018, 0.045], speed: [0.05, 0.25], cone: 1, lift: 0.12, radius: 1.2, drag: 0.6, extra: 0.45 },
  ],
  portal: [
    { shape: 'streak', count: 44, color: ['tint', 'tint', '#f5ecdd'], base: '#38d6c4', glow: 2.4, life: [0.35, 0.8], size: [0.012, 0.024], grow: 0.4, speed: [1.6, 4.6], cone: 1, along: true, radius: 0.5, drag: 1.6, extra: 0.22 },
    { shape: 'soft', count: 26, color: 'tint', base: '#38d6c4', glow: 2, life: [0.7, 1.7], size: [0.02, 0.045], grow: 0.4, speed: [0.5, 1.8], cone: 1, along: true, radius: 1, lift: 0.25, drag: 1.8, extra: 0.3 },
    { shape: 'ring', count: 2, color: 'tint', base: '#38d6c4', glow: 2, life: [0.45, 0.8], size: [0.22, 0.32], grow: 5.5, speed: [0, 0] },
    { shape: 'soft', count: 1, color: 'tint', base: '#38d6c4', glow: 0.7, life: [0.45, 0.45], size: [1.1, 1.1], grow: 1.5, speed: [0, 0] },
  ],
  shock: [
    { shape: 'puff', count: 26, color: 'tint', base: '#b7a58f', life: [0.6, 1.2], size: [0.2, 0.36], grow: 2.6, speed: [6, 9.5], cone: 1, along: true, radius: 0.3, lift: 0.5, drag: 3.4, extra: 0.7 },
    { shape: 'chip', count: 14, color: 'tint', base: '#8f8071', life: [0.6, 1.1], size: [0.03, 0.07], speed: [2.5, 6], cone: 0.8, lift: 2.6, radius: 0.5, gravity: 18, drag: 0.5, floor: true, extra: 9 },
    { shape: 'wave', count: 2, color: '#fff2cf', glow: 0.7, life: [0.36, 0.6], size: [0.4, 0.55], grow: 6, speed: [0, 0] },
    { shape: 'soft', count: 1, color: '#fff2cf', glow: 1, life: [0.14, 0.14], size: [1.2, 1.2], grow: 1.5, speed: [0, 0] },
  ],
  magic: [
    { shape: 'glint', count: 14, color: ['tint', 'tint', '#fff2cf'], base: '#ffd27a', glow: 2.4, life: [0.5, 1.3], size: [0.07, 0.2], grow: 0.6, speed: [0.3, 1.6], cone: 0.9, lift: 0.7, radius: 0.55, drag: 1.6, extra: 1.1 },
    { shape: 'soft', count: 22, color: ['tint', 'tint', '#f5ecdd'], base: '#ffd27a', glow: 2, life: [0.9, 2.2], size: [0.016, 0.04], grow: 0.4, speed: [0.3, 1.5], cone: 1, lift: 0.8, radius: 0.5, gravity: -0.3, drag: 1.4, extra: 0.42 },
    { shape: 'ring', count: 1, color: 'tint', base: '#ffd27a', glow: 1.2, life: [0.6, 0.6], size: [0.2, 0.2], grow: 6, speed: [0, 0] },
  ],
  bubbles: [
    { shape: 'bubble', count: 13, color: 'tint', base: '#d8f6ff', glow: 0.7, life: [1.4, 3.4], size: [0.035, 0.12], grow: 1.25, speed: [0.2, 0.9], cone: 0.7, lift: 0.4, radius: 0.35, gravity: -1.1, drag: 1.7, extra: 0.16 },
  ],
  leaves: [
    { shape: 'leaf', count: 22, color: ['tint', 'tint', '#c8692e', '#d9a441', '#8a4a2a'], base: '#b8552a', life: [3, 6], size: [0.08, 0.14], speed: [0.6, 2.4], cone: 0.8, lift: 1.6, radius: 0.7, gravity: 1.9, drag: 2.1, floor: true, extra: 3.4 },
  ],
  petals: [
    { shape: 'leaf', count: 20, color: ['tint', 'tint', '#ffd3dc', '#fff0ee'], base: '#ff9fb4', life: [4, 7.5], size: [0.045, 0.075], speed: [0.3, 1.3], cone: 1, lift: 0.8, radius: 0.9, gravity: 1.2, drag: 2.3, floor: true, extra: 2.6 },
  ],
  steam: [
    { shape: 'puff', count: 14, color: 'tint', base: '#e6e2ea', life: [0.7, 1.7], size: [0.07, 0.14], grow: 5.5, speed: [2, 5.2], cone: 0.09, lift: 0.4, radius: 0.05, gravity: -1.2, drag: 2.4, extra: 0.6 },
  ],
  zap: [
    { shape: 'bolt', count: 7, color: ['tint', 'tint', '#eaf4ff'], base: '#8fc4ff', glow: 3, life: [0.1, 0.26], size: [0.14, 0.26], speed: [0.7, 1.6], cone: 1, radius: 0.1, drag: 5, extra: 2.4 },
    { shape: 'streak', count: 10, color: ['tint', '#ffffff'], base: '#8fc4ff', glow: 2.8, life: [0.2, 0.5], size: [0.009, 0.016], grow: 0.4, speed: [2, 6], cone: 1, gravity: 13, drag: 0.8, floor: true, extra: 0.6 },
    { shape: 'soft', count: 1, color: 'tint', base: '#8fc4ff', glow: 1.2, life: [0.13, 0.13], size: [0.34, 0.34], grow: 1.3, speed: [0, 0] },
  ],
  crumble: [
    { shape: 'chip', count: 30, color: 'tint', base: '#a89a88', life: [0.9, 1.9], size: [0.03, 0.12], speed: [0.1, 0.9], cone: 1, radius: 0.75, gravity: 15, drag: 0.3, floor: true, extra: 5 },
    { shape: 'puff', count: 12, color: 'tint', base: '#a89a88', life: [0.9, 2], size: [0.2, 0.4], grow: 2.6, speed: [0.2, 0.9], cone: 1, radius: 0.7, gravity: 0.9, drag: 2, extra: 0.5 },
  ],
  lantern: [
    { shape: 'lantern', count: 3, color: ['tint', 'tint', '#ffd27a'], base: '#ff9a4a', glow: 1.1, life: [8, 12], size: [0.24, 0.32], speed: [0.1, 0.4], cone: 1, lift: 0.5, radius: 0.9, gravity: -0.75, drag: 0.95 },
  ],
  sparkle: [
    { shape: 'glint', count: 6, color: ['tint', '#fff8e2'], base: '#fff0b8', glow: 2.6, life: [0.3, 0.75], size: [0.06, 0.17], grow: 0.7, speed: [0.05, 0.4], cone: 1, radius: 0.32, drag: 1.5, extra: 1.4 },
  ],
};
