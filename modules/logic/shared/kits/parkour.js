export default {
  id: 'parkour', title: 'Rooftop Run', icon: 'move', players: '1 or more', minutes: 3, size: [24, 20, 44],
  blurb: 'Moving platforms, fading tiles, a long way down. Falling costs you only seconds.',
  build(b) {
    const [w, , d] = b.size;
    b.box(0, 0, 0, w - 1, 0, d - 1, 'terrazzo-night');
    b.prop('game', 'logic:game', 18, 1, d - 2, { data: { title: 'ROOFTOP RUN', kind: 'run' } });
    b.prop('start', 'logic:start', w / 2, 1, d - 6);
    b.prop('one', 'logic:platform', w / 2, 2, 28, { data: { dx: 0, dz: -8 } });
    b.prop('finish', 'logic:finish', w / 2, 1, 4);
  },
};
