export default {
  id: 'hold', title: 'Hold the Lamp', icon: 'crosshair', players: '2 to 16', minutes: 4, size: [32, 10, 32],
  blurb: 'One lamp in the middle. Stand in its light, keep everybody else out.',
  build(b) {
    const [w, , d] = b.size;
    b.box(0, 0, 0, w - 1, 0, d - 1, 'terrazzo-night');
    b.prop('game', 'logic:game', w / 2 + 3, 1, d - 3, { data: { title: 'HOLD THE LAMP', kind: 'round', seconds: 180, goal: 60, teams: true } });
    b.prop('lamp', 'logic:hold', w / 2, 1, 14);
    b.prop('ember', 'logic:team-pad', 6, 1, d - 4, { data: { team: 'a' } });
    b.prop('teal', 'logic:team-pad', w - 6, 1, d - 4, { data: { team: 'b' } });
  },
};
