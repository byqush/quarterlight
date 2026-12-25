// Fen and cart 13. She waits in the lay-by at the foot of the tower; whoever stops and gives her a push sees her open the shutter of the service chute and drive ahead.
// Owner: W14.2. The server decides who has helped (server/mile.js). Her drive is only seen here: she leads whoever sits before this screen. What she says: shared/defs/fen.js.
import { MSG } from '../../shared/ids.js';
import { quatOf } from '../../shared/ribbon.js';
import { CHUTE, FEN } from '../../shared/defs/tracks.js';
import { DRIVE } from '../../shared/defs/drive.js';
import { FEN_KNOWS, linesFor, readMs } from '../../shared/defs/fen.js';

const CLOSE = 8, SLOW = 1.8;                 // the server allows a little more
const HEAR = 46;                             // metres from which she calls: at full speed that leaves time to read it and to brake. From there on the key is hers, also while one still rolls: a slip of the finger must not cost the race
const WAITS = 4;                             // m/s: whoever is slower and still not beside her has stopped too early, and hears why she stands there
const LEAD = 22;                             // metres she stays ahead
const TALL = 3.4;                            // of the shutter
const FORK = CHUTE.from - FEN.s;             // metres of her way that lie on the Mile
const MAST = { s: -20, u: 9.7 };            // the lamp before the lay-by, metres from where she stands, and beside the road: past its wall
const FIRST = 14, NEXT = 100;                // metres down the chute at which she says the first thing, and from there to the next

/** The strokes on the wall beside her. from: metres on the Mile of the oldest; step, week: metres from one to the next, and more after seven; nights: so many so far, other: so many for the other chute. */
const TALLY = { from: FEN.s + 18.6, step: 0.22, week: 0.26, nights: 116, other: 71 };
/** Her hand, for the one word: each letter in lines, each line a row of points, x and y in steps of a letter that is four wide and six high. */
const TUESDAY = ['0646 2620', '06004046', '46060040 0333', '460603434000', '00062644422000', '002640 1232', '062346 2320'];

const LOOKS = {
  kind: 'human', build: 'medium', height: 0.98, skin: '#a86f45', face: { eyes: 'wide', eyeColor: '#6b4423', brows: 'thick', mouth: 'smirk', marks: 'freckles', beard: 'none' },
  hair: { style: 'puffs', color: '#17131c' }, top: { style: 'stripes', color: '#f5ecdd', color2: '#38d6c4' }, bottom: { style: 'dungarees', color: '#27485a', color2: '#ffd27a' },
  shoes: { style: 'boots', color: '#d9483b', color2: '#f5ecdd' }, outer: { style: 'scarf', color: '#ff7a3d', color2: '#ffd27a' }, hat: { style: 'none' }, glasses: { style: 'goggles', color: '#1d1a26', color2: '#38d6c4' },
};
const CART13 = { body: 'bumper', paint: '#f5ecdd', trim: '#38d6c4', glow: '#38d6c4', trail: 'none', horn: 'honk', number: 13 };

/** One line after the other: each stands as long as it takes to read it, and waits until she has come as far as it wants. */
export function createTalk() {
  const list = [];
  let line = '', until = 0;
  return {
    /** from: metres of her way. */
    add(text, from = 0) { list.push({ text, from }); },
    clear() { list.length = 0; line = ''; until = 0; },
    /** The line that stands there at this moment, or ''. now: ms, way: metres. */
    at(now, way) {
      if (now < until) return line;
      line = '';
      if (list.length && way >= list[0].from) { line = list.shift().text; until = now + readMs(line); }
      return line;
    },
  };
}

export function createFen(race, road) {
  const { app } = race, { THREE } = app.engine, { h } = app.ui, kit = app.props.kit, { main, short } = road;
  const root = new THREE.Group(), cart = new THREE.Group(), spot = main.point(FEN.s, FEN.u, 0, {}), frame = {}, p = {}, total = FORK + short.length;
  const helped = new Set(), talk = createTalk();
  let mode = 'wait', way = 0, speed = 0, side = FEN.u, lift = 0, said = '', lines = linesFor(0), inside = false, waved = 0, roll = 0, asked = false, raceId = null, bumped = 0;
  root.name = 'race.mile.fen';

  // ── her, the cart, and what she has put up around it ────────────────────
  const model = race.garage.model(CART13), fen = app.avatars.create(LOOKS, { name: 'Fen' });
  cart.add(model.object);
  const lamp = kit.mat({ color: '#ffb04a', glow: '#ffb04a', glowPower: 1, own: true });
  for (const x of [-0.6, 0.6]) for (const z of [-1.12, 1.12]) cart.add(kit.box(0.2, 0.14, 0.08, lamp, [x, 0.55, z]));
  const camp = new THREE.Group(), dark = kit.mat({ color: '#241a38', rough: 0.6 }), rose = kit.mat({ color: '#ff4f7b', glow: true, glowPower: 0.7 });
  const place = (object, s, u, turn = 0) => { const q = main.pose(s, u, 0.02); object.position.set(q.x, q.y, q.z); object.quaternion.fromArray(q.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)); return object; };
  // three little warning lamps on the road, a tool box, and her sign, readable for whoever comes down the road
  for (const [s, u] of [[-15, 6.6], [-10, 5.2], [-5.5, 4]]) camp.add(place(kit.group(kit.cyl(0.05, 0.26, 0.55, dark, [0, 0.28, 0], 10), kit.ball(0.13, rose, [0, 0.62, 0])), FEN.s + s, u));
  camp.add(place(kit.group(kit.box(0.7, 0.3, 0.34, kit.mat({ color: '#c23a5c', rough: 0.45 }), [0, 0.15, 0]), kit.box(0.5, 0.05, 0.05, dark, [0, 0.36, 0])), FEN.s - 1.4, 7, 0.5));
  const board = kit.sign('CART 13\nTHANK YOU, I KNOW', { color: '#1c1830', back: '#ffd27a', size: 0.3, font: 'barlow' });
  board.position.set(0, 1.25, 0.06);
  camp.add(place(kit.group(kit.box(0.08, 1.7, 0.08, dark, [-0.7, 0.85, 0]), kit.box(0.08, 1.7, 0.08, dark, [0.7, 0.85, 0]), board), FEN.s - 7, 7.2, 0.35));
  // One tall lamp where the lay-by begins: from the bend before it one sees that somebody stands there, long before one can read or hear her.
  const beacon = kit.mat({ color: '#ff4f7b', glow: '#ff4f7b', glowPower: 1, own: true }), thirteen = kit.sign('13', { color: '#1c1830', back: '#ffd27a', size: 1.3 });
  thirteen.position.set(0, 3.1, 0.1);
  const mast = place(kit.group(kit.box(0.18, 5, 0.18, dark, [0, 2.5, 0]), kit.box(0.9, 0.12, 0.9, dark, [0, 0.06, 0]), kit.cyl(0.42, 0.42, 0.12, dark, [0, 4.6, 0], 16), kit.ball(0.56, beacon, [0, 5.1, 0]), kit.cyl(0.1, 0.5, 0.24, dark, [0, 5.66, 0], 16), thirteen), FEN.s + MAST.s, MAST.u);
  camp.add(mast);
  const tally = createTally();
  root.add(camp, tally, cart, fen.object);
  app.engine.lit(camp); app.engine.lit(cart);
  app.voxels.emitter('race.fen', [spot.x - 3, spot.y + 2.6, spot.z + 2], [15, 11, 6]);
  main.point(FEN.s + MAST.s - 2, MAST.u, 3.5, p); app.voxels.emitter('race.mast', [p.x, p.y, p.z], [15, 11, 7]);          // so that her number can be read

  /**
   * On the wall beside her: a stroke of chalk for every night, seven to a week, in two rows, one for each of the two chutes she used to drive. The lower row ends on a Tuesday, and there
   * she has written the word. Read from the road, from left to right, two triangles to a line. This stretch of the Mile is never wound up, so the wall is always there.
   */
  function createTally() {
    const pos = [], nor = [], idx = [], chalk = '#f5ecdd', wild = n => { const x = Math.sin(n * 91.7) * 4375.5; return x - Math.floor(x) - 0.5; };       // no two strokes of a hand are the same
    /** A line on the wall from (a, v) to (b, w): metres to the right of the oldest stroke, and metres up. */
    const line = (a, v, b, w, wide = 0.05) => {
      const k = wide / 2 / Math.hypot(b - a, w - v), x = (b - a) * k, y = (w - v) * k, from = pos.length / 3;
      for (const [right, up] of [[a + y, v - x], [b + y, w - x], [b - y, w + x], [a - y, v + x]]) {
        main.at(TALLY.from - right, frame);
        const u = frame.half - 0.02, high = main.rise(frame.half, frame.half, frame.curl) + up;
        pos.push(frame.x + frame.rx * u + frame.ux * high, frame.y + frame.ry * u + frame.uy * high, frame.z + frame.rz * u + frame.uz * high);
        nor.push(-frame.rx, -frame.ry, -frame.rz);
      }
      idx.push(from, from + 1, from + 2, from, from + 2, from + 3);
    };
    const at = night => night * TALLY.step + Math.floor(night / 7) * TALLY.week;
    const stroke = (night, low, n) => line(at(night) + wild(n) * 0.03, low + wild(n + 0.2) * 0.03, at(night) + wild(n + 0.4) * 0.09, low + 0.25 + wild(n + 0.6) * 0.04);
    for (let night = 0; night < TALLY.nights; night++) stroke(night, 0.38, night);
    for (let night = 0; night < TALLY.other; night++) stroke(night, 0.07, night + 400);
    TUESDAY.forEach((letter, i) => {
      const left = at(TALLY.other - 1) + 0.24 + i * 0.215, point = (row, k) => [left + row[k] * 0.038, 0.06 + row[k + 1] * 0.045];
      for (const row of letter.split(' ')) for (let k = 2; k < row.length; k += 2) line(...point(row, k - 2), ...point(row, k), 0.04);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return new THREE.Mesh(g, app.engine.material({ color: chalk, rough: 1, rim: 0, glow: chalk, glowPower: 0.26 }));
  }

  // ── the shutter along the edge of the Mile ──────────────────────────────
  const shutter = createShutter();
  root.add(shutter.object);

  function createShutter() {
    const [a, b] = road.mouth, pos = [], nor = [], col = [], idx = [], n = Math.max(2, Math.round((b - a) / 1.5)), rows = 9, light = [0.22, 0.86, 0.77], slat = [[0.17, 0.2, 0.27], [0.12, 0.14, 0.2]];
    for (const face of [1, -1]) for (let j = 0; j < rows; j++) {                       // slats, each a little step deeper than the one below, seen from both sides
      const y0 = j / rows * TALL - 0.3, y1 = (j + 1) / rows * TALL - 0.3, c = j === rows - 1 ? light : slat[j % 2], from = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        main.at(a + (b - a) * i / n, frame);
        const u = -(frame.half + 0.2) - face * (j % 2 ? 0.05 : 0.09), top = main.rise(frame.half, frame.half, frame.curl);
        for (const y of [y0, y1]) { pos.push(frame.x + frame.rx * u + frame.ux * (top + y), frame.y + frame.ry * u + frame.uy * (top + y), frame.z + frame.rz * u + frame.uz * (top + y)); nor.push(frame.rx * face, frame.ry * face, frame.rz * face); col.push(...c); }
        if (i) { const k = from + i * 2; if (face > 0) idx.push(k - 2, k - 1, k, k, k - 1, k + 1); else idx.push(k - 2, k, k - 1, k, k + 1, k - 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const object = new THREE.Group(), door = new THREE.Mesh(g, app.engine.material({ vertexColors: true, rough: 0.5, metal: 0.3, side: THREE.DoubleSide }));
    const middle = (a + b) / 2, sign = kit.sign('SERVICE CHUTE', { color: '#8ff5df', back: '#12403c', size: 0.95, glow: 0.35 });
    main.at(middle, frame);
    const q = main.pose(middle, -(frame.half + 0.02), 0);
    // it hangs on the shutter, faces the road, and goes down with it
    sign.position.set(q.x + frame.ux * 1.5, q.y + frame.uy * 1.5, q.z + frame.uz * 1.5);
    sign.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(frame.tx, frame.ty, frame.tz), new THREE.Vector3(frame.ux, frame.uy, frame.uz), new THREE.Vector3(frame.rx, frame.ry, frame.rz)));
    sign.updateMatrix();
    object.add(door, sign);
    return { object, set(k) { object.position.y = -k * (TALL + 0.4); object.visible = k < 0.995; } };
  }

  // ── what she says ───────────────────────────────────────────────────────
  const sheet = h('link', { rel: 'stylesheet', href: app.url('mile/fen.css') });
  document.head.append(sheet);
  const words = h('p.race-mile-words', {}), key = h('kbd', {}), what = h('span', {}, 'Give cart 13 a push');
  const offer = h('button.race-mile-offer', { tabindex: '-1', onclick: () => app.input.press('race.help') }, key, what);          // on a phone this is the key
  const box = h('div.race-mile-say', { role: 'status' }, h('b.race-mile-name', {}, 'Fen'), words, offer);
  const hud = app.ui.hud({ id: 'race.fen', slot: 'bottom', order: 2, mount(el) { el.append(box); } });
  let shown = '', keyed = false;
  function say(line, withKey = false) {
    if (line === shown && withKey === keyed) return;
    shown = line; keyed = withKey;
    box.classList.toggle('is-on', !!line);
    box.classList.toggle('has-key', withKey);
    if (!line) return;
    words.textContent = line;
    if (withKey) key.textContent = app.input.glyph('race.help');
    if (line !== said) { said = line; app.audio.play('race:mile-fen', { volume: 0.5 }); }
  }
  /** Have we met? When nobody answers she takes me for a stranger, and that does no harm. */
  async function meet() {
    let times = 0;
    try { ({ times } = await app.net.request(FEN_KNOWS)); } catch (err) { app.log.debug('Fen does not remember:', err.message); }
    lines = linesFor(times);
  }

  const me = () => app.store.get('me')?.id;
  const onMile = () => !!race.run && race.run.track === 'mile' && race.drive.active && race.now() > race.run.startAt;
  const mine = () => !!race.run?.helped || helped.has(me());
  const away = () => { const c = race.drive.cart; return Math.hypot(c.x - spot.x, c.y - spot.y, c.z - spot.z); };
  const rolling = () => { const c = race.drive.cart; return Math.hypot(c.vx, c.vy, c.vz); };

  const offs = [
    app.input.action('race.help', { label: 'Give cart 13 a push', group: 'Driving', keys: ['KeyE'], pad: 'X', priority: 40, when: () => onMile() && !mine() && mode === 'wait' && away() < HEAR }, {
      async down() {
        if (asked) return;
        asked = true;
        await race.ask(MSG.help);
        asked = false;
      },
    }),
    app.net.on(MSG.helped, ({ user }) => { helped.add(user); if (user === me()) start(); }),
    app.bus.on('race:run', ({ run }) => { const id = run?.race ?? null; if (id !== raceId) { raceId = id; reset(); if (run?.track === 'mile') meet(); } }),
  ];

  function start() {
    if (mode !== 'wait') return;
    mode = 'go'; way = 0; speed = 0; side = FEN.u; inside = false;
    talk.clear(); talk.add(lines.go);
    app.fx.burst('steam', [spot.x, spot.y + 0.8, spot.z], { count: 30, scale: 1.4 });
    app.fx.burst('sparks', [spot.x, spot.y + 0.4, spot.z], { color: '#38d6c4', count: 20 });
    app.audio.play('race:mile-start', { at: [spot.x, spot.y + 0.6, spot.z] });
    main.point((road.mouth[0] + road.mouth[1]) / 2, -7, 1, p);
    app.audio.play('race:mile-shutter', { at: [p.x, p.y, p.z] });
    fen.stop();
  }
  function reset() { helped.clear(); talk.clear(); home('wait'); }
  function home(next) { mode = next; way = 0; speed = 0; side = FEN.u; stand(); }

  /** Back in the lay-by: the cart at the edge, she beside it, looking up the road. */
  function stand() {
    place(cart, FEN.s + 1.6, FEN.u + 0.5, 0.28);
    place(fen.object, FEN.s - 0.6, FEN.u - 0.7, Math.PI + 0.35);
    fen.motion({ mode: 'walk', speed: 0, vy: 0, flags: 1, yaw: 0, pitch: 0 });
  }

  /** Puts cart and driver at `way` metres of her way: a piece of the Mile, then the chute. */
  function drive(dt) {
    const on = way < FORK ? main : short, s = on === main ? FEN.s + way : way - FORK, pose = on.pose(Math.min(s, on.length - 0.5), side, 0.02);
    cart.position.set(pose.x, pose.y, pose.z); cart.quaternion.fromArray(pose.q);
    roll -= speed * dt / 0.26;
    for (const wheel of model.wheels) wheel.rotation.x = roll;
    const [r, u, b] = DRIVE.seat;
    fen.object.position.set(r, u, b).applyQuaternion(cart.quaternion).add(cart.position);
    fen.object.quaternion.copy(cart.quaternion);
    fen.motion({ mode: 'seat', speed, vy: 0, flags: 1, yaw: 0, pitch: 0 });
  }

  function lead(dt) {
    const at = road.placeOf(race.drive.id);
    if (!at || !race.drive.active) { talk.clear(); home('home'); return; }
    const own = at.short ? FORK + at.s : at.s <= CHUTE.from + 40 ? at.s - FEN.s : total + at.s - CHUTE.to, end = total - 16;
    // On the long way round nobody hears her.
    if (at.short && !inside) { inside = true; lines.chute.forEach((line, i) => talk.add(line, FORK + FIRST + i * NEXT)); }
    if (mode === 'go') {
      const want = Math.min(own + LEAD, end), fast = Math.max(0, Math.min(46, rolling() + (want - way) * 1.3));
      speed += Math.max(-40 * dt, Math.min(17 * dt, fast - speed));
      way = Math.max(way + speed * dt, Math.min(own + 7, end));                      // nobody runs over their guide
      side += ((way > end - 40 ? -3 : 0) - side) * (1 - Math.exp(-1.6 * dt));
      if (way >= end - 0.5) { mode = 'bye'; speed = 0; talk.add(inside ? lines.bye : lines.there); fen.play('wave'); }
      drive(dt);
    } else if (own > total + 70) home('home');
  }

  /** Only whoever has helped gets in. For everybody else the shutter is a wall like any other. */
  function bar(now) {
    const c = race.drive.cart;
    if (!race.drive.active || mine() || now < bumped || !(c.ribbon === main && c.s > road.mouth[0] && c.s < road.mouth[1] && c.u < -(c.spot.half - 1) || c.ribbon === short && c.s < 70)) return;
    main.at(c.ribbon === main ? c.s : CHUTE.from + c.s, frame);
    const across = c.vx * frame.rx + c.vy * frame.ry + c.vz * frame.rz, push = Math.max(0, -across) * 1.25 + 4;
    if (across > 2) return;
    bumped = now + 160;
    race.drive.hit({ push: [frame.rx * push, frame.ry * push, frame.rz * push] });
  }

  stand();
  return {
    object: root,
    get mode() { return mode; },
    /** Does this racer get the chute opened? */
    opens: id => (id === me() ? mine() : helped.has(id)),
    step() { bar(race.now()); },
    update(dt) {
      const now = race.now(), on = onMile(), near = on ? away() : Infinity, fast = on ? rolling() : 0;
      if (mode === 'go' || mode === 'bye') lead(dt);
      // the shutter: down for whoever has helped, and for a moment for somebody else who has
      let open = mode === 'go' || mode === 'bye' || on && mine();
      if (!open) for (const id of helped) { const e = app.ents.all('race:cart').find(c => c.owner === id), at = e && road.placeOf(e.id); if (at && (at.short ? at.s < 70 : at.s > FEN.s - 10 && at.s < CHUTE.from + 40)) open = true; }
      lift += Math.max(-dt * 1.2, Math.min(dt * 0.9, (open ? 1 : 0) - lift));
      shutter.set(lift * lift * (3 - 2 * lift));

      const eye = app.engine.camera.position, seen = (eye.x - fen.object.position.x) ** 2 + (eye.y - fen.object.position.y) ** 2 + (eye.z - fen.object.position.z) ** 2 < 150 * 150;
      cart.visible = fen.object.visible = tally.visible = seen;
      if (seen) {
        if ((mode === 'wait' || mode === 'home') && now > waved) { waved = now + 3600; fen.play('wave'); }
        fen.update(dt);
        const steady = !race.flashes(), blink = mode === 'go' ? 0.4 : steady ? 0.6 : now % 900 < 450 ? 1 : 0.05;
        lamp.glowPower = blink;
      }
      beacon.glowPower = !race.flashes() ? 1 : now % 1400 < 900 ? 1.5 : 0.35;          // slower than hers, and seen from farther away
      if (mode === 'wait') {
        if (!on || mine() || near > HEAR) say('');
        else if (near < CLOSE && fast < (keyed ? 2 * SLOW : SLOW)) say(lines.push, true);       // a key that stands there does not jump away under a thumb
        else say(near > CLOSE && fast < WAITS ? lines.wait : lines.stop);
      } else say(talk.at(now, way));
    },
    dispose() {
      for (const off of offs) off();
      app.voxels.emitter('race.fen', null); app.voxels.emitter('race.mast', null);
      hud.remove(); sheet.remove(); fen.dispose(); model.dispose?.(); lamp.dispose(); beacon.dispose();
      root.removeFromParent(); app.engine.dispose(root);
    },
  };
}
