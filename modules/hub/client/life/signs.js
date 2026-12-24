// The lit letters of the ring line: at every shelter the seconds until the next car, on every car where it goes. All of them live on one small picture with a row for each,
// which is only painted while somebody is near enough to read it.
import * as THREE from 'three';
import { CARS, SHELTER, SHELTERS, STOPS, nextCar, plan } from '../../shared/tram.js';
import { BOARDS } from './car.js';

const W = 512, H = 64, ROWS = STOPS.length + CARS;
const EVERY = 250;                                      // ms between two looks at the clock
const FACE = '400 34px Bungee, sans-serif';

/** Panels that show rows of the picture: [{ at: Matrix4, wide, high, row }] */
function panels(list) {
  const position = [], normal = [], uv = [], index = [], v = new THREE.Vector3(), out = new THREE.Vector3();
  list.forEach(({ at, wide, high, row }, i) => {
    out.set(0, 0, 1).transformDirection(at);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(x * wide / 2, y * high / 2, 0).applyMatrix4(at);
      position.push(v.x, v.y, v.z);
      normal.push(out.x, out.y, out.z);
      uv.push((x + 1) / 2, 1 - (row + (1 - y) / 2) / ROWS);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
const placed = (x, y, z, yaw) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);

/** Seconds as one says them: never 0 while nothing stands there. */
export const wait = s => Math.max(1, Math.ceil(s));
const shorter = { 'BREAKERS ROAD': 'BREAKERS RD', 'CHUTES ROAD': 'CHUTES RD' };

export function createSigns(app) {
  const canvas = document.createElement('canvas'), said = new Array(ROWS).fill(''), state = {};
  canvas.width = W; canvas.height = H * ROWS;
  const g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const material = app.engine.material({ map, color: '#000000', glow: '#ffffff', glowPower: 1.1 });
  const stops = new THREE.Mesh(panels(SHELTERS.flatMap(({ stop, x, z, yaw }) => [0, Math.PI].map(turn => ({
    at: placed(x + Math.sin(yaw + turn) * 0.056, 40 + SHELTER.high - 0.62, z + Math.cos(yaw + turn) * 0.056, yaw + turn), wide: SHELTER.wide - 0.6, high: (SHELTER.wide - 0.6) * H / W, row: stop,
  })))), material);
  const cars = Array.from({ length: CARS }, (_, car) => panels(BOARDS.map(([x, y, z, yaw, wide, high]) => ({ at: placed(x, y, z, yaw), wide, high, row: STOPS.length + car }))));
  const board = new THREE.Mesh(cars[0], material);
  stops.name = 'hub:tram-stops'; board.name = 'hub:tram-board'; board.matrixAutoUpdate = false;
  stops.visible = board.visible = false;
  let next = 0, fonts = false;
  document.fonts.load(FACE).then(() => { fonts = true; said.fill(''); }, () => { fonts = true; });

  /** A row: something to the left in cream, something to the right in the colour of what matters. */
  function write(row, left, right, color) {
    const text = `${left}|${right}`;
    if (said[row] === text) return false;
    said[row] = text;
    g.fillStyle = '#0c0a14'; g.fillRect(0, row * H, W, H);
    g.font = FACE; g.textBaseline = 'middle';
    const y = row * H + H / 2 + 2, room = W - 36 - (right ? g.measureText(right).width + 22 : 0);
    g.textAlign = 'left'; g.fillStyle = '#ffe2b0'; g.fillText(left, 18, y, room);
    if (right) { g.textAlign = 'right'; g.fillStyle = color; g.fillText(right, W - 18, y); }
    return true;
  }

  return {
    stops, board,
    /** near: a shelter can be read, car: the car whose boards can be read or -1, matrix: where that car is. */
    show(now, near, car, matrix) {
      stops.visible = near && fonts; board.visible = car >= 0 && fonts;
      if (car >= 0) { board.geometry = cars[car]; board.matrix.copy(matrix); board.matrixWorldNeedsUpdate = true; }
      if ((!near && car < 0) || now < next || !fonts) return;
      next = now + EVERY;
      let changed = false;
      if (near) for (let i = 0; i < STOPS.length; i++) { const s = nextCar(i, now); changed = write(i, STOPS[i].name, s ? `${wait(s)} S` : 'GET ON', s ? '#ffb347' : '#5ff0c4') || changed; }
      if (car >= 0) { const p = plan(car, now, state), { name } = STOPS[p.stop]; changed = write(STOPS.length + car, p.standing ? `NOW ${shorter[name] ?? name}` : `TO ${shorter[name] ?? name}`, `${wait(p.left)}`, p.standing ? '#5ff0c4' : '#ffb347') || changed; }
      if (changed) map.needsUpdate = true;
    },
    /** For whoever cannot see it: what the boards say. */
    said: () => [...said],
    free() { stops.removeFromParent(); board.removeFromParent(); stops.geometry.dispose(); for (const c of cars) c.dispose(); material.dispose(); map.dispose(); },
  };
}
