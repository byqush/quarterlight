// The marquee in the world: two posts, a coin box, a board with the name. Dark until the coin falls; then relays, bulbs and the name
// come on in this order, for everybody who stands around. How it looks is a function of one number: seconds since the coin.

const STATE = 'worlds.lit';
/** Seconds after the coin at which things happen. The ceremony moves its camera by the same clock. */
export const SHOW = { coin: 1.1, relays: 2.9, run: 5.5, ran: 7.9, name: 8.4, end: 12 };
const RELAYS = [0, 0.56, 1.02, 1.4, 1.71, 1.97, 2.19, 2.38].map(t => SHOW.relays + t);
const DARK = -1, LIT = 1e9;

const IRON = '#23252f', BRASS = '#b98a45', WELL = '#120e1c';
const GLASS = [0.05, 0.04, 0.065], WARM = [1, 0.62, 0.2];
const UNLIT = '#ffcf96', EMBER = 0.24;           // the name of a dark board: as if one weak warm lamp hung before it, so that it can be read at night as well
export const SLOT_AT = [-0.17, 1.36, 0.31];        // where the coin goes in, relative to the prop

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** A tube that catches: dark, two false starts, then too bright, then steady. */
const FLICKER = [[0, 0.8], [0.07, 0], [0.19, 1.1], [0.25, 0.1], [0.42, 1.9]];
function catching(t) {
  if (t < 0) return 0;
  let v = 0;
  for (const [at, level] of FLICKER) if (t >= at) v = level;
  return t < 0.42 ? v : 1 + 0.9 * Math.exp(-(t - 0.42) * 2.2);
}

/** Lines of about equal length: at most two. */
function lines(text, limit) {
  if (text.length <= limit || !text.includes(' ')) return text;
  let best = -1;
  for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1)) if (best < 0 || Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2)) best = i;
  return `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

/** Many small lights in one mesh, each with a brightness of its own. items: [{ at, r }] */
function lights(THREE, kit, items) {
  const small = new THREE.OctahedronGeometry(1, 0), big = new THREE.IcosahedronGeometry(1, 0), firsts = [0];      // the large ones are seen from close up
  for (const { r } of items) firsts.push(firsts.at(-1) + (r > 0.06 ? big : small).attributes.position.count);
  const total = firsts.at(-1);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), color = new THREE.BufferAttribute(new Float32Array(total * 3), 3), level = new Float32Array(items.length).fill(-1);
  items.forEach(({ at, r }, i) => {
    const { array } = (r > 0.06 ? big : small).attributes.position;
    for (let v = 0; v < array.length / 3; v++) for (let k = 0; k < 3; k++) {
      const c = array[v * 3 + k], o = (firsts[i] + v) * 3 + k;
      pos[o] = at[k] + c * r; nor[o] = c;
    }
  });
  small.dispose();
  big.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', color.setUsage(THREE.DynamicDrawUsage));
  g.computeBoundingSphere();
  return {
    mesh: new THREE.Mesh(g, kit.mat({ color: '#ffffff', glow: true, glowPower: 1.5, rough: 0.3, vertexColors: true })),
    /** 0 is cold glass, 1 a burning bulb. */
    set(i, v) {
      if (Math.abs(level[i] - v) < 0.004) return;
      level[i] = v;
      const r = GLASS[0] + WARM[0] * v, gr = GLASS[1] + WARM[1] * v, b = GLASS[2] + WARM[2] * v;
      for (let o = firsts[i] * 3, end = firsts[i + 1] * 3; o < end; o += 3) { color.array[o] = r; color.array[o + 1] = gr; color.array[o + 2] = b; }
      color.needsUpdate = true;
    },
  };
}

/** Bulbs around the board, starting at the lower left and running along the bottom first. */
function edge(w, h, y0, z, nx, ny) {
  const out = [], put = (x, y) => out.push({ at: [x, y, z], r: 0.052 });
  for (let i = 0; i < nx; i++) put(-w / 2 + w * i / nx, y0);
  for (let i = 0; i < ny; i++) put(w / 2, y0 + h * i / ny);
  for (let i = 0; i < nx; i++) put(w / 2 - w * i / nx, y0 + h);
  for (let i = 0; i < ny; i++) put(-w / 2, y0 + h - h * i / ny);
  return out;
}

function body(kit, accent) {
  const g = kit.group(), gloss = c => kit.mat({ color: c, rough: 0.34 }), metal = kit.mat({ color: BRASS, rough: 0.34, metal: 0.75 });
  const box = (w, h, d, mat, at, bevel = 0) => g.add(kit.box(w, h, d, mat, at, { bevel }));
  for (const x of [-1.75, 1.75]) {
    box(0.48, 1.46, 0.48, gloss(IRON), [x, -0.31, 0]);                       // reaches into the ground, which may be uneven: ROUGH in server/ignite.js
    box(0.25, 2.75, 0.25, gloss(accent), [x, 1.76, 0]);
    box(0.34, 0.09, 0.34, metal, [x, 0.47, 0]);
    box(0.34, 0.09, 0.34, metal, [x, 3, 0]);
    for (const s of [-0.075, 0.075]) box(0.03, 2.3, 0.02, metal, [x + s, 1.72, 0.13]);
  }
  box(3.95, 1.3, 0.46, gloss(accent), [0, 3.75, 0], 0.05);
  for (const y of [3.09, 4.41]) box(4.06, 0.07, 0.56, metal, [0, y, 0]);
  for (const z of [-0.235, 0.235]) box(3.42, 0.84, 0.03, gloss(WELL), [0, 3.75, z]);
  box(1.5, 0.12, 0.4, gloss(IRON), [0, 4.5, 0]);
  const coin = kit.cyl(0.33, 0.33, 0.12, metal, [0, 4.74, 0], 14);
  coin.rotation.x = Math.PI / 2;
  g.add(coin);
  for (const z of [-0.063, 0.063]) for (const [x, y] of [[-0.075, 0.05], [0.075, 0.05], [-0.075, -0.13]]) box(0.12, 0.15, 0.012, gloss(IRON), [x, 4.74 + y, z]);
  // the coin box
  box(0.9, 1.2, 0.74, gloss(IRON), [0, -0.44, 0]);
  box(0.66, 0.98, 0.52, gloss('#2c2a3d'), [0, 0.63, 0], 0.03);
  box(0.78, 0.5, 0.56, gloss(accent), [0, 1.35, 0], 0.04);
  box(0.82, 0.05, 0.6, metal, [0, 1.62, 0]);
  box(0.82, 0.05, 0.6, metal, [0, 1.1, 0]);
  box(0.28, 0.38, 0.03, metal, [SLOT_AT[0], 1.36, 0.285]);
  box(0.034, 0.22, 0.012, gloss('#050409'), [SLOT_AT[0], 1.36, 0.303]);
  box(0.32, 0.38, 0.03, gloss('#071512'), [0.18, 1.36, 0.285]);
  box(0.3, 0.2, 0.05, metal, [0, 0.55, 0.27]);
  box(0.22, 0.12, 0.02, gloss('#050409'), [0, 0.56, 0.29]);
  box(3.3, 0.07, 0.12, gloss(IRON), [0, 0.04, -0.06]);                             // the wires to the posts
  return kit.join(g);
}

export function createSlot(app, c) {
  const { THREE } = app.engine, white = new THREE.Color('#ffffff');
  let since = 0, wasLit = false, last = DARK;                 // since: performance.now() of the coin while the show runs, else 0

  const world = () => app.store.get('world');
  const litBy = () => app.store.get('state')?.[STATE] ?? null;
  const isLit = () => !!litBy() || (!!world() && !world().ownerId);
  const isMine = () => !!world() && world().ownerId === app.store.get('me')?.id;
  /** Seconds since the coin: DARK without one, LIT long after it. */
  function clock() {
    if (!isLit()) return DARK;
    return since ? (performance.now() - since) / 1000 : LIT;
  }

  // ── the body ──────────────────────────────────────────────────────────
  function nameSigns(kit, text) {
    const words = lines(text.toUpperCase(), 14), out = [];
    for (const side of [1, -1]) {
      const sign = kit.sign(words, { color: '#ffb04a', size: 0.5, font: 'bungee', glow: 0.01 }), [w, height] = sign.userData.size;
      sign.material = sign.material.clone();                                        // shared by all signs, but this one goes on and off
      sign.scale.setScalar(Math.min(3.25 / (w - 0.34), 0.76 / (height * 0.8)));
      sign.position.set(0, 3.75, side * 0.262);
      if (side < 0) sign.rotation.y = Math.PI;
      sign.castShadow = false;
      out.push(sign);
    }
    return out;
  }
  /** What the little screen says. */
  function screenText() {
    const lit = litBy();
    if (!isLit()) return '1 COIN\nLIGHTS\nTHE NAME';
    if (clock() < SHOW.coin + 0.3) return '1 COIN\nLIGHTS\nTHE NAME';
    if (clock() < SHOW.name + 0.4 && !calm()) return '1 COIN\nIN';
    if (!lit) return 'LIT BY\nTHE HOUSE';
    const day = new Date(lit.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
    return `LIT BY\n${lines(lit.name.toUpperCase(), 11)}\n${day}`;
  }
  function screenSign(kit, text) {
    const sign = kit.sign(text, { color: '#8ff5df', size: 0.1, font: 'vt323', glow: 0.5 }), [w, height] = sign.userData.size;
    sign.scale.setScalar(Math.min(0.29 / (w - 0.07), 0.35 / height));
    sign.position.set(0.18, 1.36, 0.304);
    return sign;
  }

  function swap(view, key, text, make) {
    const u = view.userData;
    if (u.texts[key] === text) return;
    u.texts[key] = text;
    for (const m of u[key]) { m.removeFromParent(); if (!m.material.userData.shared) m.material.dispose(); }
    u[key] = [make(u.kit, text)].flat();
    view.add(...u[key]);
    if (u.placed) for (const m of u[key]) app.engine.lit(m);
    u.shown = null;
  }

  function build(kit, data, prop) {
    const relays = [];
    for (let i = 0; i < 8; i++) relays.push({ at: [i % 2 ? 1.75 : -1.75, 0.95 + Math.floor(i / 2) * 0.52, 0.16], r: 0.075 });
    const front = edge(3.7, 1.08, 3.21, 0.255, 16, 5), back = edge(3.7, 1.08, 3.21, -0.255, 16, 5);
    const crown = [{ at: [0.075, 4.61, 0.07], r: 0.08 }, { at: [-0.075, 4.61, -0.07], r: 0.08 }], call = [{ at: [SLOT_AT[0], 1.6, 0.3], r: 0.026 }];
    const bulbs = lights(THREE, kit, [...relays, ...front, ...back, ...crown, ...call]);
    const view = kit.group(body(kit, data.accent ?? '#ff7a3d'), bulbs.mesh);
    view.userData = { kit, bulbs, count: front.length, names: [], screen: [], texts: {}, shown: null, placed: false };
    dress(view);
    view.userData.placed = !!prop;
    paint(view, prop ? clock() : LIT, 0);
    if (prop) connect(prop);
    return view;
  }
  function dress(view) {
    swap(view, 'names', world()?.name || 'YOUR WORLD', nameSigns);
    swap(view, 'screen', screenText(), screenSign);
  }

  // ── what it looks like, s seconds after the coin ──────────────────────
  // even: no lamp blinks, runs or flares up, each simply comes on in its turn. calm: there is no show either.
  const { calm } = c;
  function paint(view, s, t) {
    const u = view.userData, { bulbs, count: n } = u, steady = s >= SHOW.end, still = calm(), even = c.steady(), phase = even ? 0 : Math.floor(t * 3);
    const look = s === DARK || steady ? `${s < 0 ? 'dark' : 'lit'}${even ? 'even' : ''}${s < 0 ? Math.round((even ? 0.5 : Math.sin(t * 2.6) * 0.5 + 0.5) * 12) : phase % 3}` : null;
    if (look && look === u.shown) return;
    u.shown = look;
    const soft = clamp((s - 0.5) / 2, 0, 1);                                         // calm: one slow brightening instead of the show
    for (let i = 0; i < 8; i++) bulbs.set(i, s < 0 ? 0 : steady ? 0.75 : still ? soft * 0.75 : s < RELAYS[i] ? 0 : 0.75 + (even ? 0 : 1.4 * Math.exp(-(s - RELAYS[i]) * 5)));
    const run = (SHOW.ran - SHOW.run) / n;
    for (let i = 0; i < n; i++) {
      let v = 0;
      if (s >= 0) {
        const at = SHOW.run + i * run;
        if (steady || (!still && s >= SHOW.name + 0.4)) v = even ? 0.85 : (i + phase) % 3 ? 0.62 : 1.5;
        else if (still) v = soft * 0.85;
        else if (s >= at) v = 0.7 + (even ? 0 : 1.8 * Math.exp(-(s - at) * 7));
      }
      bulbs.set(8 + i, v);
      bulbs.set(8 + n + i, v);
    }
    const name = s < 0 ? 0 : steady ? 1 : still ? soft : even ? clamp((s - SHOW.name) / 1.5, 0, 1) : catching(s - SHOW.name);
    bulbs.set(8 + n * 2, name * 1.3);
    bulbs.set(9 + n * 2, name * 1.3);
    bulbs.set(10 + n * 2, s >= 0 ? 0 : even ? 1 : 0.35 + 1.5 * (Math.sin(t * 2.6) * 0.5 + 0.5));       // the slot waits for a coin
    for (const m of u.names) {
      m.material.color.set(UNLIT).lerp(white, Math.min(1, name));
      m.material.glowPower = Math.max(EMBER, name * 0.95);
    }
  }

  function shine(prop, s) {
    const power = s < 0 ? 0 : s >= SHOW.name + 0.4 || calm() ? 1 : s >= SHOW.run ? 0.3 : 0, id = `worlds.slot:${prop.id}`, k = prop.scale || 1;
    app.voxels.emitter(id, power ? [prop.x + Math.sin(prop.yaw) * 1.5 * k, prop.y + 2.9 * k, prop.z + Math.cos(prop.yaw) * 1.5 * k] : null, [15 * power, 10 * power, 4 * power], { wave: s >= 0 });      // the light runs over the street, but only while somebody watches it happen
    return power;
  }

  // ── the prompt ────────────────────────────────────────────────────────
  const offs = new Map();
  function label() {
    const lit = litBy();
    if (lit) return `Lit by ${lit.by === app.store.get('me')?.id ? 'you' : lit.name}, ${c.ago(lit.at)}`;
    if (isLit()) return 'Lit by the house';
    return isMine() ? 'Drop a coin in' : `Dark until ${world()?.ownerName || 'its builder'} drops a coin in`;
  }
  async function press() {
    const here = world();
    if (!here) return;
    if (isLit() || !isMine()) { c.parts.atlas.page(here.id); return; }
    const open = here.visibility === 'public' ? 'Its door is open to everybody already.' : 'From then on everybody can find it and walk in. You can close it again in its settings.';
    const guests = app.players.all().length > 1 ? ' Your guests stay here meanwhile.' : '';
    const way = `The name goes up over the city, and you go along to see it.${guests} One press brings you back. `;
    if (await app.ui.confirm(`Light ${here.name}?\nOne coin does it, once and for ever. ${way}${open}`, { yes: 'Drop the coin', no: 'Not yet' })) c.parts.ignite.ignite(here.id);
  }
  function connect(prop) {
    offs.get(prop.id)?.();
    const k = prop.scale || 1, sin = Math.sin(prop.yaw), cos = Math.cos(prop.yaw);
    offs.set(prop.id, app.interact.add({
      id: `worlds.slot:${prop.id}`, at: [prop.x + sin * 0.3 * k, prop.y + 1.35 * k, prop.z + cos * 0.3 * k], range: 3.6, label, enabled: () => app.player.mode !== 'seat', run: press,
    }));
    shine(prop, clock());
  }

  app.props.model('worlds:slot', {
    build,
    update(view, prop, dt, t) {
      const s = clock();
      paint(view, s, t);
      const dx = app.engine.camera.position.x - prop.x, dz = app.engine.camera.position.z - prop.z, front = dx * Math.sin(prop.yaw) + dz * Math.cos(prop.yaw) > 0, near = Math.hypot(dx, dz) < 90;
      const { names, screen } = view.userData;
      names[0].visible = front && near;
      names[1].visible = !front && near;
      screen[0].visible = front && near && Math.hypot(dx, dz) < 24;
    },
    dispose(view, prop) {
      offs.get(prop.id)?.();
      offs.delete(prop.id);
      app.voxels.emitter(`worlds.slot:${prop.id}`, null);
    },
  });
  app.bus.on('prop:update', ({ prop, patch }) => { if (prop.type === 'worlds:slot' && !patch.data) connect(prop); });

  function redress() {
    for (const prop of app.props.all('worlds:slot')) {
      const view = app.props.view(prop.id);
      if (view?.userData.bulbs) { dress(view); paint(view, clock(), app.engine.time); }
    }
  }
  app.bus.on('world:update', ({ patch }) => { if ('name' in patch) redress(); });

  // ── the show ──────────────────────────────────────────────────────────
  /** The marquee nearest to the player, or null. */
  function nearest() {
    let best = null, least = Infinity;
    for (const p of app.props.all('worlds:slot')) {
      const d = Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z);
      if (d < least) { least = d; best = p; }
    }
    return best;
  }
  /** A point given relative to a marquee, in the world. */
  function point(p, [x, y, z]) {
    const k = p.scale || 1, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    return [p.x + (x * cos + z * sin) * k, p.y + y * k, p.z + (z * cos - x * sin) * k];
  }
  function moments(s) {
    const p = nearest(), hit = at => last < at && s >= at;
    if (!p) return;
    const at = point(p, [0, 3.4, 0.5]), quiet = calm();
    if (hit(SHOW.coin)) { app.audio.play('coin:insert', { at: point(p, SLOT_AT) }); if (!quiet) app.fx.burst('sparks', point(p, [SLOT_AT[0], SLOT_AT[1], 0.4]), { count: 7, scale: 0.35 }); }
    RELAYS.forEach((when, i) => { if (hit(when)) app.audio.play('relay:click', { at: point(p, [i % 2 ? 1.75 : -1.75, 1.5, 0]), volume: 1.25, rate: 0.86 + i * 0.035 }); });
    for (let i = 0; i < 11; i++) if (hit(SHOW.run + i * 0.22)) app.audio.play('relay:click', { at, volume: 0.42, rate: 1.15 + i * 0.05 });
    if (hit(SHOW.coin + 0.3) || hit(SHOW.name + 0.4)) redress();
    if (hit(SHOW.run) || hit(SHOW.name + 0.4)) for (const q of app.props.all('worlds:slot')) shine(q, s);
    if (hit(SHOW.name)) app.audio.play('marquee:ignite', { at });
    if (hit(SHOW.name + 0.42) && !quiet) {
      for (const x of [-1.8, 1.8]) app.fx.burst('sparks', point(p, [x, 4.45, 0.3]), { color: '#ffc24d', count: 26, scale: 0.8 });
      app.fx.burst('glow-motes', point(p, [0, 3.9, 1]), { count: 40, scale: 1.7 });
      app.fx.burst('embers', point(p, [0, 3.2, 0.9]), { color: '#ff9a3d', count: 26, scale: 1.3 });
    }
  }
  app.engine.onUpdate(() => {
    if (!since) return;
    const s = clock();
    moments(s);
    last = s;
    if (s >= SHOW.end) since = 0;
  }, 650);

  app.bus.on('world:enter', () => { wasLit = isLit(); since = 0; });
  app.bus.on('world:leave', () => { since = 0; });
  app.bus.on('state', ({ key }) => {
    if (key !== STATE) return;
    const now = isLit();
    if (now && !wasLit) { since = performance.now(); last = 0; if (calm()) for (const p of app.props.all('worlds:slot')) shine(p, 0); }
    if (now !== wasLit) redress();
    wasLit = now;
  });

  return {
    nearest, point, clock,
    /** The show from the beginning, for somebody whose page was loaded anew while it ran. */
    again() {
      since = performance.now();
      last = 0;
      redress();
      for (const p of app.props.all('worlds:slot')) shine(p, 0);
    },
    /** To the end of the show at once. */
    finish() {
      since = 0;
      redress();
      for (const p of app.props.all('worlds:slot')) shine(p, LIT);
    },
  };
}
