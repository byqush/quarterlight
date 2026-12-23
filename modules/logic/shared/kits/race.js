export default {
  id: 'race', title: 'Street Sprint', icon: 'flag', players: '1 or more', minutes: 2, size: [32, 8, 40],
  blurb: 'A lap around the block. Pass the gates in order and beat your own time.',
  build(b) {
    const [w, , d] = b.size;
    b.box(0, 0, 0, w - 1, 0, d - 1, 'terrazzo-night');
    b.prop('game', 'logic:game', 24, 1, d - 2, { data: { title: 'STREET SPRINT', kind: 'run' } });
    b.prop('start', 'logic:start', w / 2, 1, d - 8);
    b.prop('one', 'logic:checkpoint', 6, 1, 12, { data: { n: 1 } });
    b.prop('finish', 'logic:finish', w / 2, 1, d - 12);
  },
};
