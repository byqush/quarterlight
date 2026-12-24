// The crack in the pavement in front of the flower seller, with the label Ida once stuck over it. Juno tells about it (server/lines/north.js), so it lies there.
// It runs towards whoever stands before Juno, and the strip lies across it, a little crooked: she did it on her knees. Owner: L19.
import { PROP } from '../../shared/ids.js';

const DARK = '#15111b', TEAL = '#17605a';     // teal is the tape she takes for what is meant kindly
const TAPE = 0.23, UP = 0.011;                // height of the strip in metres, to be read from behind one's own back; and how far above the stones the two lie
const SEEN = 30;                              // metres
/** The line as [x, z, width] from the far end to the near one, then two short ones that leave it. */
const LINES = [
  [[0.2, -0.86, 0.006], [0.07, -0.66, 0.026], [0.15, -0.47, 0.03], [-0.02, -0.29, 0.042], [0.05, -0.06, 0.046], [-0.09, 0.13, 0.05], [-0.01, 0.36, 0.04], [-0.17, 0.55, 0.034], [-0.13, 0.72, 0.022], [-0.24, 0.88, 0.006]],
  [[-0.02, -0.29, 0.026], [-0.17, -0.39, 0.018], [-0.25, -0.55, 0.004]],
  [[-0.01, 0.36, 0.024], [0.15, 0.44, 0.018], [0.2, 0.6, 0.004]],
];

function ribbon(THREE) {
  const position = [], normal = [], index = [];
  for (const line of LINES) {
    const from = position.length / 3;
    line.forEach(([x, z, wide], i) => {
      const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], long = Math.hypot(bx - ax, bz - az), sx = (bz - az) / long * wide / 2, sz = -(bx - ax) / long * wide / 2;
      position.push(x + sx, 0, z + sz, x - sx, 0, z - sz);
      normal.push(0, 1, 0, 0, 1, 0);
      if (i) { const n = from + i * 2; index.push(n - 2, n - 1, n, n, n - 1, n + 1); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

export function registerCrack(app) {
  const { THREE } = app.engine;
  app.props.model(PROP.crack, {
    build(kit) {
      const crack = new THREE.Mesh(ribbon(THREE), kit.mat({ color: DARK, rough: 0.95 })), sign = kit.sign('NOT YET', { color: '#f5ecdd', back: TEAL, size: TAPE / 1.2, font: 'barlow' }), tape = sign.children[0];
      sign.remove(tape);                      // only the strip: its board would stand out of the ground
      crack.position.y = UP;
      tape.position.set(-0.03, UP + 0.006, 0.05); tape.rotation.set(-Math.PI / 2, 0, 0.1);
      crack.castShadow = tape.castShadow = false;
      return kit.group(crack, tape);
    },
    /** From the terrace nobody sees it, so there it costs nothing. */
    update(view, prop) {
      const near = Math.hypot(app.player.x - prop.x, app.player.z - prop.z) < SEEN;
      for (const part of view.children) part.visible = near;
    },
  });
}
