// A small model of a ready-made game, drawn from its plan as seen from above the entrance. It is always true: change the kit and the picture changes.
import { cellBoxes, cellNum, cellShape } from '../../../../shared/cells.js';
import { sizeOf, isArea } from './words.js';

const TOP = 1.08, LEFT = 0.8, RIGHT = 0.56;      // how bright the three sides one can see are

/** Draws a plan (shared/kit.js) into a canvas and fits it. reg: the registries. */
export function maquette(canvas, plan, reg) {
  const g = canvas.getContext('2d'), [w, h, d] = plan.size, { width, height } = canvas;
  const s = Math.min(width * 0.96 / ((w + d) * 0.866), height * 0.96 / ((w + d) * 0.44 + h * 0.8)), ux = s * 0.866, uy = s * 0.44, up = s * 0.8;
  const ox = width / 2 - (w - d) * ux / 2, oy = (height - (w + d) * uy - h * up) / 2 + h * up;
  const X = (x, z) => ox + (x - z) * ux, Y = (x, y, z) => oy + (x + z) * uy - y * up;
  const grid = new Map(), key = (x, y, z) => x + w * (z + d * y), paints = new Map();
  for (let i = 0; i < plan.cells.length; i += 4) if (plan.cells[i + 3]) grid.set(key(plan.cells[i], plan.cells[i + 1], plan.cells[i + 2]), plan.cells[i + 3]);
  const full = (x, y, z) => { const c = x < w && z < d ? grid.get(key(x, y, z)) : 0; return !!c && cellShape(c) === 0 && !(byNum(cellNum(c))?.opacity < 1); };
  const numbers = new Map(reg.blocks.all().map(b => [b.num, b])), byNum = n => numbers.get(n);

  const tone = (hex, k) => {
    const id = hex + k;
    let c = paints.get(id);
    if (!c) paints.set(id, c = `rgb(${[1, 3, 5].map(i => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k + 6))).join()})`);
    return c;
  };
  function face(color, points) {
    g.fillStyle = g.strokeStyle = color;
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) if (i) g.lineTo(points[i], points[i + 1]); else g.moveTo(points[0], points[1]);
    g.closePath();
    g.fill();
    g.stroke();                                   // closes the hairlines between neighbours
  }
  /** The three visible sides of a box: from above, towards the entrance (+Z) and to the right (+X). */
  function box(x0, y0, z0, x1, y1, z1, hex, glow, top, front, side) {
    const lit = glow ? 1.25 : 1;
    if (front) face(tone(hex, glow ? 1.05 : LEFT), [X(x0, z1), Y(x0, y0, z1), X(x1, z1), Y(x1, y0, z1), X(x1, z1), Y(x1, y1, z1), X(x0, z1), Y(x0, y1, z1)]);
    if (side) face(tone(hex, glow ? 0.95 : RIGHT), [X(x1, z0), Y(x1, y0, z0), X(x1, z1), Y(x1, y0, z1), X(x1, z1), Y(x1, y1, z1), X(x1, z0), Y(x1, y1, z0)]);
    if (top) face(tone(hex, TOP * lit), [X(x0, z0), Y(x0, y1, z0), X(x1, z0), Y(x1, y1, z0), X(x1, z1), Y(x1, y1, z1), X(x0, z1), Y(x0, y1, z1)]);
  }

  const jobs = [], halos = [];
  for (const [k, cell] of grid) {
    const x = k % w, z = Math.floor(k / w) % d, y = Math.floor(k / (w * d)), top = !full(x, y + 1, z), front = !full(x, y, z + 1), side = !full(x + 1, y, z);
    if (!top && !front && !side) continue;
    const b = byNum(cellNum(cell));
    if (!b) continue;
    const glow = !!b.light || b.glow > 0.4;
    if (glow && y > 0) halos.push([x + 0.5, y + 0.5, z + 0.5, b.color, 2.2]);
    jobs.push({ at: x + z + y * 1.001, draw: () => {
      g.globalAlpha = b.opacity < 1 ? 0.5 : 1;
      if (cellShape(cell) === 0) box(x, y, z, x + 1, y + 1, z + 1, b.color, glow, top, front, side);
      else for (const q of cellBoxes(cell)) box(x + q[0], y + q[1], z + q[2], x + q[3], y + q[4], z + q[5], b.color, glow, true, true, true);
    } });
  }
  for (const p of plan.props) {
    const def = reg.props.get(p.type);
    if (!def || isArea(def)) continue;
    const lamp = def.light ? `#${def.light.rgb.map(v => Math.round(Math.min(15, v + 3) * 17).toString(16).padStart(2, '0')).join('')}` : null, k = p.scale ?? 1;
    const color = p.data?.color ?? def.data?.color ?? lamp ?? (def.category === 'Nature' || /tree|bush|planter/.test(p.type) ? '#4d7a43' : '#6b5a4a'), quarter = Math.abs(Math.sin(p.yaw ?? 0)) > 0.7;
    const [sw, sh, sd] = sizeOf(def, { ...def.data, ...p.data }).map(v => v * k), hw = (quarter ? sd : sw) / 2, hd = (quarter ? sw : sd) / 2;
    if (p.type === 'logic:pickup') { halos.push([p.x, p.y + 0.7, p.z, color, 1.6]); jobs.push({ at: p.x + p.z + p.y, draw: () => { g.globalAlpha = 1; g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(X(p.x, p.z), Y(p.x, p.y + 0.7, p.z), s * 0.3, 0, 7); g.fill(); } }); continue; }
    if (lamp) halos.push([p.x, p.y + (def.light.at?.[1] ?? sh) * k, p.z, lamp, 2.8]);
    const slim = sh > 2.2 && Math.min(sw, sd) < 0.9 && !/logic:(door|shutter)/.test(p.type) ? 0.35 : 1;           // posts and arches: a hint is enough
    jobs.push({ at: p.x + p.z + p.y, draw: () => { g.globalAlpha = 1; box(p.x - hw * slim, p.y, p.z - hd * slim, p.x + hw * slim, p.y + sh, p.z + hd * slim, /^#[0-9a-f]{6}$/i.test(color) ? color : '#8d8799', !!lamp && sh < 2.5, true, true, true); } });
  }

  g.clearRect(0, 0, width, height);
  g.lineWidth = 0.6;
  g.lineJoin = 'round';
  jobs.sort((a, b) => a.at - b.at);
  for (const job of jobs) job.draw();
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, z, color, r] of halos) {
    const cx = X(x, z), cy = Y(x, y, z), glow = g.createRadialGradient(cx, cy, 0, cx, cy, s * r);
    glow.addColorStop(0, `${color}66`);
    glow.addColorStop(1, `${color}00`);
    g.fillStyle = glow;
    g.fillRect(cx - s * r, cy - s * r, s * r * 2, s * r * 2);
  }
  g.globalCompositeOperation = 'source-over';
}
