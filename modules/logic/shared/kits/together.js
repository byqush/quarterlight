export default {
  id: 'together', title: 'Hand in Hand', icon: 'users', players: '2, or 1 with patience', minutes: 5, size: [20, 8, 40],
  blurb: 'Three rooms that open only when you help each other.',
  build(b) {
    const [w, , d] = b.size;
    b.box(0, 0, 0, w - 1, 0, d - 1, 'terrazzo-night');
    b.prop('game', 'logic:game', 15, 1, d - 2, { data: { title: 'HAND IN HAND', kind: 'together' } });
    b.prop('left', 'logic:plate', 5, 1, 28);
    b.prop('right', 'logic:plate', w - 5, 1, 28);
    b.prop('both', 'logic:gate', w / 2 + 3, 1, 26, { data: { rule: 'all' } });
    b.prop('door', 'logic:door', w / 2, 1, 24, { data: { w: 4, hand: false } });
    b.wire('left.on', 'both.in').wire('right.on', 'both.in').wire('both.out', 'door.open');
  },
};
