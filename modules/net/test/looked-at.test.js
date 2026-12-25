// What one looks at wins, not what stands nearer to one's elbow. Neighbours as they really stand in the worlds of the house, each looked at from ten sides,
// near and far, at its middle and towards its corners, through the own eyes and over both shoulders.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInteract, passes } from '../../../client/kernel/interact.js';
import { propUse } from '../../../client/kernel/props.js';

const MAY_MISS = 0.015;             // of all looks: where two things overlap in the picture, a hair decides
const EYE = 1.62, WALL = 'wall', PERSON = 'person', CABINET = 'cabinet';
const VIEWS = { 'own eyes': null, 'in a narrow room': { back: 0.9, side: 0.5 }, 'right shoulder': { back: 2.7, side: 0.95 }, 'left shoulder': { back: 2.7, side: -0.95 } };
const SPOTS = [[0, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];      // parts of half the width and height, from the middle

// name: [x, y, z, yaw, scale], [size], range, kind, and for what stands on legs which part of its width is really there. floor: where one stands, room: x and z between which one can stand
const PAIRS = [
  { where: 'The Repair Shop, inventory room', floor: 8, room: [124.6, 50.1, 131.4, 59.9], things: { chair: [[126.6, 8, 51.1, 3.14, 1], [0.56, 1, 0.56], 3.8], clock: [[128, 9.85, 50.03, 0, 1], [0.9, 0.9, 0.12], 3.8, WALL] } },
  { where: 'The Repair Shop, at the bench', floor: 8, room: [126.1, 50.1, 131.4, 59.9], things: { cups: [[125.55, 9, 56.1, 1.57, 1], [0.6, 0.2, 0.36], 3.8], 'bench lamp': [[125.5, 9, 54, 1.57, 1], [0.7, 1.8, 0.7], 3.8] } },
  { where: 'The Repair Shop, at the way out', floor: 8, room: [124.6, 50.1, 131.4, 59.9], things: { coin: [[130.64, 9.12, 56.86, 0, 1], [0.16, 0.16, 0.16], 3.8], switch: [[130.5, 9.15, 59.98, 3.14, 1], [0.3, 0.44, 0.16], 3.8, WALL] } },
  { where: 'the Amalgam office', floor: 40, room: [219, 122.9, 229, 128], things: { bell: [[223, 41, 122.3, 0, 1], [1.1, 0.65, 0.5], 3.2], tray: [[225, 41, 122.3, 0, 1], [0.8, 0.65, 0.6], 3] } },
  { where: 'the terrace of Overglass', floor: 56, things: { telescope: [[283.8, 56, 186, 1.57, 1], [0.7, 1.75, 1.2], 3], fingerpost: [[283.7, 56, 188.3, 1, 1], [1.8, 3.3, 0.4], 3] } },
  { where: 'a friend beside the telescope, seen from the side', floor: 56, room: [280, 185, 288, 187.8], things: { telescope: [[283.8, 56, 186, 1.57, 1], [0.7, 1.75, 1.2], 3, undefined, 0.3], Bob: [[283.8, 56, 187, 0, 1], null, 3.6, PERSON] } },
  { where: 'Round the Clock', floor: 4, things: { bench: [[37.21, 4, 50.08, -2.88, 1], [2.2, 0.95, 0.75], 3], 'guest book': [[36.4, 4, 51.6, 3.49, 1], [0.9, 1.5, 0.7], 3] } },
  { where: 'The Unfinished World', floor: 28, things: { broom: [[52.6, 28, 95.1, 0, 1], [0.6, 1.5, 0.5], 3], lever: [[54.2, 28, 95.2, 0, 1], [0.9, 1.5, 0.7], 3.6] } },
  { where: 'the picture house', floor: 7.5, things: { seat: [[34.6, 7.5, 51, 3.14, 1], [0.74, 1.14, 0.8], 2.4], note: [[34, 8, 53, -0.6, 1], [0.66, 1.3, 0.4], 3] } },
  { where: 'The Night Bus, a door and what stands beside it', floor: 8, room: [28, 30, 38, 39], things: { door: [[32.5, 8, 39.5, 3.14, 0.54], [3.8, 5.3, 1.4], 3.4], 'guest book': [[34.55, 8, 39.1, -1.88, 0.7], [0.9, 1.5, 0.7], 3] } },
  { where: 'The Tuppenny', floor: 8, room: [48, 44, 54.9, 56], things: { 'one cabinet': [[54.8, 8, 50, -1, 1], [0.95, 2.05, 1], 3, CABINET], 'the next one': [[55.7, 8, 51.4, -1, 1], [0.95, 2.05, 1], 3, CABINET] } },
  { where: 'a person beside a stall', floor: 8, room: [96, 101, 106, 106], things: { stall: [[100, 8, 100, 0, 1], [2.6, 2.5, 1.2], 2.6], Bob: [[102, 8, 101, 0, 1], null, 3.6, PERSON] } },
];

function made(name, [[x, y, z, yaw, scale], size, range, kind, solid]) {
  if (kind === PERSON) return { name, person: true, at: [x, y + 1.2, z], range, box: { c: [x, y + 1.2, z], h: [0.35, 0.55, 0.35], yaw: 0 } };          // from the hips up
  const use = propUse({ size, range, mount: kind === WALL ? WALL : undefined }, { x, y, z, yaw, scale });
  if (kind !== CABINET) return { name, ...use, target: use, ...(solid && { body: { ...use.box, h: [use.box.h[0] * solid, use.box.h[1], use.box.h[2] * solid] } }) };
  const at = [x + Math.sin(yaw) * 0.3, y + 1.23, z + Math.cos(yaw) * 0.3];               // modules/arcade says only a point
  return { name, at, range, box: use.box, target: { at, range, priority: 0.04 } };
}
const direction = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const out = { miss: 0, depth: 0 };
const hit = (from, dir, box) => (passes(from, dir, box.c, box.h, box.yaw, out).miss === 0 ? out.depth : null);

/** A player among things, without a page: aim() turns until a point lies under the crosshair, ask() says who has the prompt. */
function stage(things) {
  const eye = [0, 0, 0], lens = { x: 0, y: 0, z: 0 }, player = { yaw: 0, pitch: 0, _aim: null, eye: () => eye };
  player.look = () => {
    const to = player._aim;
    if (!to) return direction(player.yaw, player.pitch);
    const d = far([to.x, to.y, to.z], eye);
    return [(to.x - eye[0]) / d, (to.y - eye[1]) / d, (to.z - eye[2]) / d];
  };
  const ray = (from, dir) => { let t = Infinity; for (const o of things) t = Math.min(t, hit(from, dir, o.body ?? o.box) ?? Infinity); return t < Infinity ? { t } : null; };
  let frame = null, who = null;
  const app = { player, voxels: {}, physics: { ray }, store: { get: () => 'play' }, input: { action() {}, glyph: () => 'E', held: () => false }, engine: { camera: { position: lens }, onUpdate: fn => { frame = fn; } },
    ui: { h: () => ({ style: {}, append() {} }), anyOpen: () => false, hud: d => d.mount({ append() {} }) }, _report: (owner, err) => { throw err; } };
  const interact = createInteract(app);
  for (const o of things) if (!o.person) interact.add({ id: o.name, label: o.name, run() {}, ...o.target });
  const people = things.filter(o => o.person);
  if (people.length) interact.add({                             // as in client/kernel/ui-menu.js
    id: 'ui.player', priority: -10, range: 4, label: () => who.name, run() {},
    at() {
      const l = player.look();
      who = people.find(o => { const d = far(o.at, eye) || 1; return d < 3.6 && ((o.at[0] - eye[0]) * l[0] + (o.at[1] - eye[1]) * l[1] + (o.at[2] - eye[2]) * l[2]) / d > 0.93; }) ?? null;
      return who?.at ?? null;
    },
  });
  return {
    eye,
    aim(point, arm) {
      let from = eye;
      for (let i = 0; i < 40; i++) {
        const d = far(point, from), dir = direction(player.yaw = Math.atan2(from[0] - point[0], from[2] - point[2]), player.pitch = Math.asin((point[1] - from[1]) / d));
        if (!arm) break;
        const c = Math.cos(player.yaw), s = Math.sin(player.yaw);
        from = [eye[0] + c * arm.side - dir[0] * arm.back, eye[1] + 0.14 - dir[1] * arm.back, eye[2] - s * arm.side - dir[2] * arm.back];
      }
      return this.look(from, arm);
    },
    /** Sets the picture for the present yaw and pitch, and says how far away each thing is under the crosshair. */
    look(from, arm) {
      const dir = direction(player.yaw, player.pitch), start = arm ? from.map((v, i) => v + dir[i] * arm.back) : eye, t = ray(start, dir)?.t ?? 80;
      [lens.x, lens.y, lens.z] = from;
      player._aim = arm ? { x: start[0] + dir[0] * t, y: start[1] + dir[1] * t, z: start[2] + dir[2] * t } : null;
      return o => { const own = hit(start, dir, o.body ?? o.box); return own !== null && own <= t + 1e-6; };
    },
    ask() { for (let i = 0; i < 4; i++) frame(); const c = interact.current(); return c?.label ?? null; },
    player,
  };
}

for (const pair of PAIRS) test(`what lies under the crosshair has the prompt: ${pair.where}`, () => {
  const things = Object.entries(pair.things).map(([name, d]) => made(name, d)), wrong = [];
  let asked = 0;
  for (const [view, arm] of Object.entries(VIEWS)) for (const o of things) for (let side = 0; side < 10; side++) for (const away of [1.7, 2.6]) for (const [right, up] of SPOTS) {
    const s = stage(things), a = side / 10 * Math.PI * 2 + 0.2, { c, h, yaw } = o.box, [x0, z0, x1, z1] = pair.room ?? [-1e9, -1e9, 1e9, 1e9];
    s.eye[0] = c[0] + Math.sin(a) * away; s.eye[1] = pair.floor + EYE; s.eye[2] = c[2] + Math.cos(a) * away;
    if (s.eye[0] < x0 || s.eye[2] < z0 || s.eye[0] > x1 || s.eye[2] > z1 || far(o.at, s.eye) > o.range) continue;
    const sees = s.aim([c[0] + h[0] * Math.cos(yaw) * right, c[1] + h[1] * up, c[2] - h[0] * Math.sin(yaw) * right], arm);
    if (!sees(o)) continue;                                      // the neighbour stands in front of it
    asked++;
    const got = s.ask();
    if (got !== o.name) wrong.push(`${o.name} from ${s.eye.map(v => v.toFixed(1))}, ${view}: ${got}`);
  }
  assert.ok(asked > 60, `only ${asked} looks`);
  assert.ok(wrong.length <= asked * MAY_MISS, `${wrong.length} of ${asked} looks went to the neighbour:\n${wrong.slice(0, 12).join('\n')}`);
});

const simple = (name, at, size, more = {}) => { const use = propUse({ size, range: 3, ...more }, { x: at[0], y: at[1], z: at[2], yaw: 0, scale: 1 }); return { name, ...use, target: { ...use, ...(more.priority && { priority: more.priority }) } }; };

test('a chair one step too far away does not hand the key to the clock beside it', () => {
  const s = stage([simple('chair', [0, 0, -4], [0.56, 1, 0.56]), simple('clock', [1.2, 1.6, -2.2], [0.9, 0.9, 0.12])]);
  s.eye[1] = EYE;
  s.aim([0, 0.6, -4], null);
  assert.equal(s.ask(), null, 'the chair is under the crosshair and out of reach');
  s.aim([1.2, 2, -2.2], null);
  assert.equal(s.ask(), 'clock');
  s.aim([0.4, 1.6, -2.2], null);
  assert.equal(s.ask(), 'clock', 'nothing is under the crosshair: the old rule');
});

test('the prompt does not flicker while one sways between two things', () => {
  const s = stage([simple('left', [-0.4, 0, -2], [0.4, 1.2, 0.4]), simple('right', [0.4, 0, -2], [0.4, 1.2, 0.4])]);
  s.eye[1] = EYE;
  s.aim([-0.4, 0.8, -2], null);
  assert.equal(s.ask(), 'left');
  let changes = 0, was = 'left';
  s.aim([0, 0.8, -2], null);
  const { yaw } = s.player;
  for (let i = 0; i < 80; i++) { s.player.yaw = yaw + Math.sin(i * 0.9) * 0.012; s.look(s.eye, null); const now = s.ask(); if (now !== was) changes++; was = now; }
  assert.ok(changes <= 1, `${changes} changes`);
  s.aim([0.4, 0.8, -2], null);
  assert.equal(s.ask(), 'right', 'and whoever really looks at the other one gets it');
});

test('a friend who plays at a machine leaves it to whoever stands behind them, and a friend one looks at is not taken for the machine', () => {
  const machine = simple('machine', [0, 0, -2.6], [0.95, 2.05, 1]), friend = z => ({ name: 'Bob', person: true, at: [0, 1.2, z], range: 3.6, box: { c: [0, 0.9, z], h: [0.35, 0.9, 0.35], yaw: 0 } });
  const behind = stage([machine, friend(-1.6)]);
  behind.eye[1] = EYE;
  behind.aim([0, 1.3, -2.6], null);
  assert.equal(behind.ask(), 'machine');
  const alone = stage([simple('stall', [0, 0, -3.4], [2.6, 2.5, 1.2]), friend(-1.2)]);
  alone.eye[1] = EYE;
  alone.aim([0, 1.3, -1.2], null);
  assert.equal(alone.ask(), 'Bob', 'the stall is two steps behind him');
});

test('a module that has decided itself, and what comes before everything, keep the key', () => {
  const nowhere = { c: [0, -50, 0], h: [0, 0, 0], yaw: 0 }, on = { bolt: false, lift: false };
  let s = null;
  // the bolt of a meter puts its point right before the eyes, as modules/folk does; a friend who is down counts wherever one looks
  const before = () => { const l = s.player.look(); return on.bolt ? s.eye.map((v, i) => v + l[i] * 0.5) : null; };
  s = stage([simple('door', [0, 0, -2], [2, 2.6, 0.4]), { name: 'bolt', box: nowhere, target: { at: before, range: 4.6, priority: 3 } }, { name: 'lift', box: nowhere, target: { at: () => (on.lift ? [0.9, 0.6, -1] : null), range: 4, priority: 20 } }]);
  s.eye[1] = EYE;
  for (const arm of Object.values(VIEWS)) {
    on.bolt = on.lift = false;
    s.aim([0, 1.4, -2], arm);
    assert.equal(s.ask(), 'door');
    on.bolt = true;
    assert.equal(s.ask(), 'bolt');
    on.lift = true;
    assert.equal(s.ask(), 'lift');
  }
});

test('how a line passes a box', () => {
  const o = { miss: 0, depth: 0 }, box = [[0, 1, -3], [0.5, 1, 0.25]];
  assert.deepEqual({ ...passes([0, 1, 0], [0, 0, -1], ...box, 0, o) }, { miss: 0, depth: 2.75 });
  assert.ok(Math.abs(passes([0.8, 1, 0], [0, 0, -1], ...box, 0, o).miss - 0.3) < 1e-6);
  assert.ok(Math.abs(passes([0.8, 1, 0], [0, 0, -1], ...box, Math.PI / 2, o).miss - 0.55) < 1e-6, 'a turned box is narrow from here');
  assert.ok(passes([0, 1, 0], [0, 0, 1], ...box, 0, o).depth === 0, 'what stands behind is not on the line');
});
