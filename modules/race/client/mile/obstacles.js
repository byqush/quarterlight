// What moves across the Mile: coins that roll in the curl of the chute, plumb bobs that swing from an arch, ticket punches that come down on one half of the road and then on
// the other. Owner: W14.2. Where a thing is depends on the clock of the server and on nothing else, so everybody sees it in the same place. A half of the road is always free.
import { OBSTACLES } from '../../shared/defs/tracks.js';

export const COIN = { r: 1.7, thick: 0.34, reach: 3.9 };
export const BOB = { rope: 7.6, high: 9, swing: 0.7, r: 1.05 };
export const PUNCH = { high: 3.7, wide: 5.2, long: 1.9, warn: 0.17, down: 0.5, up: 0.7 };                 // parts of a round: the lamp goes on, it lies on the road, it rises again
const CART = { half: 0.75, high: 1.2, front: 1.1 };
const AGAIN = 1400;                          // ms in which the same person is not hit twice

const part = (o, now, more = 0) => { const p = ((now + o.shift) % o.every) / o.every + more; return p >= 1 ? p - 1 : p; };
const smooth = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

/** Where an obstacle is at a time of the server. coin: { u }. bob: { a (radians), u, h (metres of its middle above the road) }. punch: { left, right (metres above the road), warnLeft, warnRight }. */
export function at(o, now, out = {}) {
  if (o.kind === 'coin') { out.u = Math.sin(part(o, now) * Math.PI * 2) * COIN.reach; return out; }
  if (o.kind === 'bob') { out.a = Math.sin(part(o, now) * Math.PI * 2) * BOB.swing; out.u = Math.sin(out.a) * BOB.rope; out.h = BOB.high - Math.cos(out.a) * BOB.rope; return out; }
  const l = part(o, now), r = part(o, now, 0.5);
  out.left = head(l); out.right = head(r);
  out.warnLeft = l > PUNCH.warn && l < PUNCH.up; out.warnRight = r > PUNCH.warn && r < PUNCH.up;
  return out;
}
/** Height of a punch: it waits, trembles, falls in 90 ms, lies there and climbs. */
function head(p) {
  if (p < PUNCH.down - 0.03) return PUNCH.high + (p > PUNCH.warn ? 0.25 * smooth((p - PUNCH.warn) / 0.2) : 0);
  if (p < PUNCH.down) return (PUNCH.high + 0.25) * (1 - ((p - PUNCH.down + 0.03) / 0.03) ** 2);
  return p < PUNCH.up ? 0 : PUNCH.high * smooth((p - PUNCH.up) / (0.95 - PUNCH.up));
}

/** What a cart at u metres across, h above the road and ds metres past the obstacle gets from it, or null: { side: -1 | 1 (to the right), push, up, spin }. */
export function touch(o, state, ds, u, h) {
  if (o.kind === 'coin') {
    if (Math.abs(ds) > CART.front + COIN.thick / 2 || h > COIN.r * 2 || Math.abs(u - state.u) > COIN.r * 0.9 + CART.half) return null;
    return { side: Math.sign(u - state.u) || 1, push: 9, up: 2, spin: 0.45 };
  }
  if (o.kind === 'bob') {
    if (Math.abs(ds) > CART.front + BOB.r * 0.8 || state.h - BOB.r * 1.2 > h + CART.high || Math.abs(u - state.u) > BOB.r * 0.9 + CART.half) return null;
    return { side: Math.sign(u - state.u) || 1, push: 10, up: 3, spin: 0.45 };
  }
  const high = u < 0 ? state.left : state.right;
  if (Math.abs(ds) > CART.front + PUNCH.long / 2 || high > h + CART.high || Math.abs(u) > PUNCH.wide + CART.half) return null;
  return { side: u < 0 ? 1 : -1, push: 7, up: 1, spin: 0.7 };
}

// ── models ──────────────────────────────────────────────────────────────────
function coinModel(kit) {
  const { THREE } = kit, gold = kit.mat({ color: '#e0a83c', metal: 0.75, rough: 0.3 }), dark = kit.mat({ color: '#6e4a17', metal: 0.5, rough: 0.5 }), lit = kit.mat({ color: '#ffd27a', glow: true, glowPower: 0.7 });
  const g = new THREE.Group(), flat = m => { m.rotation.x = Math.PI / 2; return m; };
  g.add(flat(kit.cyl(COIN.r, COIN.r, COIN.thick, gold, [0, 0, 0], 28)), flat(kit.cyl(COIN.r * 0.8, COIN.r * 0.8, COIN.thick + 0.05, dark, [0, 0, 0], 24)));
  // the small window that is on every coin here, four panes
  for (const side of [-1, 1]) for (const [x, y] of [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.36], [0.36, -0.36]]) g.add(kit.box(0.6, 0.6, 0.06, lit, [x, y, side * (COIN.thick / 2 + 0.04)]));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add(kit.box(0.2, 0.2, COIN.thick + 0.12, lit, [Math.cos(a) * COIN.r * 0.9, Math.sin(a) * COIN.r * 0.9, 0])); }
  return kit.join(g);
}
function arch(kit, half, high, paint, depth = 0.7) {
  const post = kit.mat({ color: '#38324a', rough: 0.5, metal: 0.3 }), foot = kit.mat({ color: '#1c1830', rough: 0.7 }), lamp = kit.mat({ color: paint, glow: true, glowPower: 0.8 }), g = kit.group();
  for (const x of [-half, half]) g.add(kit.box(0.6, high + 1.4, depth, post, [x, high / 2 - 0.7, 0]), kit.box(1, 0.9, depth + 0.4, foot, [x, 0.2, 0]), kit.box(0.14, high - 1.6, 0.1, lamp, [x, high / 2 + 0.4, depth / 2 + 0.04]));
  g.add(kit.box(half * 2 + 1.4, 0.8, depth, post, [0, high, 0]), kit.box(half * 2 - 0.4, 0.12, 0.1, lamp, [0, high - 0.24, depth / 2 + 0.04]));
  return g;
}
function bobModel(kit) {
  const { THREE } = kit, brass = kit.mat({ color: '#c98a3a', metal: 0.7, rough: 0.35 }), steel = kit.mat({ color: '#8d8799', metal: 0.6, rough: 0.4 }), lit = kit.mat({ color: '#ff4f7b', glow: true, glowPower: 0.9 }), g = new THREE.Group();
  g.add(kit.cyl(0.07, 0.07, BOB.rope - BOB.r, steel, [0, -(BOB.rope - BOB.r) / 2, 0], 8));
  const body = kit.lathe([[0.02, -1.35], [0.3, -1.0], [BOB.r, 0.1], [BOB.r, 0.5], [0.5, 0.9], [0.22, 1.15]], brass); body.position.y = -BOB.rope; g.add(body);
  g.add(kit.cyl(BOB.r + 0.04, BOB.r + 0.04, 0.16, lit, [0, -BOB.rope + 0.3, 0], 24));
  return kit.join(g);
}
function headModel(kit) {
  const steel = kit.mat({ color: '#6c6880', metal: 0.6, rough: 0.35 }), dark = kit.mat({ color: '#1c1830', rough: 0.6 }), red = kit.mat({ color: '#c23a5c', rough: 0.45 }), g = kit.group();
  g.add(kit.box(PUNCH.wide - 0.4, 0.9, PUNCH.long, red, [0, 0.95, 0]), kit.box(PUNCH.wide - 0.2, 0.3, PUNCH.long + 0.2, steel, [0, 0.4, 0]));
  for (let i = 0; i < 6; i++) g.add(kit.cyl(0.26, 0.2, 0.28, steel, [(i - 2.5) * 0.78, 0.14, 0], 10));
  for (const x of [-1.5, 1.5]) g.add(kit.cyl(0.2, 0.2, 5, dark, [x, 3.8, 0], 10));
  return kit.join(g);
}

/** road: what createRoad answers. */
export function createObstacles(race, road) {
  const { app } = race, { THREE } = app.engine, kit = app.props.kit, ribbon = road.main, group = new THREE.Group(), list = [], f = {}, base = new THREE.Matrix4(), state = {}, push = [0, 0, 0], p = {};
  const lampOff = new THREE.Color('#3a1420'), lampOn = new THREE.Color('#ff4f7b'), xAxis = new THREE.Vector3(), yAxis = new THREE.Vector3(), zAxis = new THREE.Vector3();
  let safe = 0;

  for (const o of OBSTACLES) {
    ribbon.at(o.s, f);
    // across is +X, up is +Y, and the front looks at whoever comes
    base.makeBasis(xAxis.set(f.rx, f.ry, f.rz), yAxis.set(f.ux, f.uy, f.uz), zAxis.set(-f.tx, -f.ty, -f.tz)).setPosition(f.x, f.y, f.z);
    const stand = new THREE.Group(), item = { o, stand, half: f.half, curl: f.curl, old: 0 };
    stand.applyMatrix4(base);
    if (o.kind === 'coin') stand.add(item.coin = coinModel(kit));
    if (o.kind === 'bob') {
      stand.add(kit.join(arch(kit, f.half + 1, BOB.high + 0.6, '#ff4f7b')), item.bob = bobModel(kit));
      item.bob.position.y = BOB.high;
    }
    if (o.kind === 'punch') {
      stand.add(kit.join(arch(kit, f.half + 1, 7.4, '#ff4f7b', 2.4)));
      item.lamps = [];
      for (const [name, x] of [['left', -2.9], ['right', 2.9]]) {
        item[name] = headModel(kit); item[name].position.x = x; stand.add(item[name]);
        const mat = kit.mat({ color: '#ff4f7b', glow: '#ff4f7b', glowPower: 1, own: true });
        stand.add(kit.box(PUNCH.wide - 0.5, 0.5, 0.12, mat, [x, 6.5, 1.28]));
        item.lamps.push(mat);
      }
    }
    app.engine.lit(stand);
    group.add(stand); list.push(item);
  }
  group.name = 'race.mile.obstacles';

  const hear = (id, item, volume) => { ribbon.point(item.o.s, 0, 1, p); if (Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z) < 90) app.audio.play(id, { at: [p.x, p.y, p.z], volume }); };

  return {
    object: group,
    update() {
      const now = race.now();
      for (const item of list) {
        const { o, stand } = item;
        stand.visible = road.covers('main', o.s);
        if (!stand.visible) continue;
        at(o, now, state);
        if (item.coin) {
          item.coin.position.set(state.u, ribbon.rise(state.u, item.half, item.curl) + COIN.r + 0.02, 0);
          item.coin.rotation.z = -state.u / COIN.r;
          if (Math.sign(state.u - item.old) !== item.way) { if (item.way) hear('race:mile-clink', item, 0.7); item.way = Math.sign(state.u - item.old); }
          item.old = state.u;
        } else if (item.bob) {
          item.bob.rotation.z = state.a;
          if (state.a * item.old < 0) hear('race:mile-swing', item, 0.7);
          item.old = state.a;
        } else {
          for (const [i, name] of [[0, 'left'], [1, 'right']]) {
            const y = state[name], warn = i ? state.warnRight : state.warnLeft;
            if (y === 0 && item[name].position.y > 0.1) hear('race:mile-punch', item, 1);
            // it trembles a little before it falls
            item[name].position.y = y + (warn && y > 3 && !race.calm() ? Math.sin(now * 0.09) * 0.03 : 0);
            item.lamps[i].glow.copy(warn ? lampOn : lampOff);
          }
        }
      }
    },
    /** Once per step of the simulation: does one of them touch my own cart? */
    step() {
      const { drive } = race, now = race.now();
      if (!drive.active || now < safe) return;
      const c = drive.cart;
      if (c.ribbon !== ribbon) return;
      for (const { o } of list) {
        const ds = c.s - o.s;
        if (ds < -3 || ds > 3) continue;
        const hit = touch(o, at(o, now, state), ds, c.u, c.spot?.h ?? 0);
        if (!hit) continue;
        ribbon.at(o.s, f);
        const side = hit.side * hit.push;
        push[0] = f.rx * side + f.ux * hit.up; push[1] = f.ry * side + f.uy * hit.up; push[2] = f.rz * side + f.uz * hit.up;
        safe = now + AGAIN;
        drive.hit({ push, spin: hit.spin });
        app.fx.burst('sparks', [c.x, c.y + 0.8, c.z], { color: '#ffd27a', count: 26, scale: 1.3 });
        app.audio.play('race:mile-hit', { at: [c.x, c.y + 0.6, c.z] });
        return;
      }
    },
    dispose() { for (const item of list) for (const m of item.lamps ?? []) m.dispose(); group.removeFromParent(); app.engine.dispose(group); },
  };
}
