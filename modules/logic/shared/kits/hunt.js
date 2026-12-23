export default {
  id: 'hunt', title: 'Loose Change', icon: 'sparkles', players: '1 to 12', minutes: 2, size: [32, 10, 32],
  blurb: 'Sparks have rolled into every corner of the yard. Ninety seconds, most sparks wins.',
  build(b) {
    const [w, , d] = b.size;
    b.box(0, 0, 0, w - 1, 0, d - 1, 'terrazzo-night');
    b.prop('game', 'logic:game', w / 2 + 3, 1, d - 3, { data: { title: 'LOOSE CHANGE', kind: 'round', seconds: 90 } });
    for (let i = 0; i < 6; i++) b.prop(null, 'logic:pickup', 4 + i * 4.5, 1, 8 + (i % 3) * 6);
  },
};
