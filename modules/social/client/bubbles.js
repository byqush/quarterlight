// Speech bubbles: small enamel signs on a post that stand in the world above the people who speak. Owner: W10.1.
//
// createBubbles(c) returns
//   show(line)       a sign for a LINE of the server; only lines for everybody here get one
//   without(ids)     takes the signs of these people down
//
// A sign is one mesh: a plate with a coloured edge and a dark rim, and its post. It is measured in letters (1 = the height of one line of writing)
// and gets larger with the distance, so that it can be read from three metres and from fifteen. Everything about its place is worked out on the
// screen, because it has to stand above the name of its speaker and clear of other names and signs. Walls hide it like any other thing.
import { ORDER } from '../../../shared/constants.js';
import { notes } from './tones.js';

const POOL = 24, EACH = 2, CROWD = 5;          // signs in all, for one person, and the number of speakers from which everybody gets only one
const LIFE = [4200, 62, 15000];                // ms: at least, for each character, at most
const OWN = [2600, 26, 6000];                  // the same for your own words: you know them, and they stand in front of the answer
const SEEN = 46;                               // metres
const NEAREST = 0.9;                           // closer than this it would fill the view, as your own does when you look through your own eyes
const SHOULDERS = 0.35;                        // metres from the middle of somebody to their side
const POST = 0.62, LINK = 0.3;                 // length of the post, and of the piece between two signs of one person
const EDGE = 0.13, RIM = 0.055, ROUND = 0.42, BEND = 5;   // coloured edge, dark rim outside of it, radius of the corners, steps per corner
const STIFF = 260, DAMP = 17;                  // the spring of the arrival
const LOOK_EVERY = 0.2;                        // seconds between two looks for walls beside a sign
const CREEP = 0.8;                             // metres somebody has to be nearer before the signs change their order
/** Height of a line of writing on the screen in rem, by distance. */
const SIZES = [[2, 1.42], [5, 1.24], [15, 1], [26, 0.76], [46, 0.5]];

function sizeAt(d) {
  let i = 1;
  while (i < SIZES.length - 1 && d > SIZES[i][0]) i++;
  const [d0, s0] = SIZES[i - 1], [d1, s1] = SIZES[i], t = Math.min(1, Math.max(0, (d - d0) / (d1 - d0)));
  return s0 + (s1 - s0) * t;
}

// ── painting the writing ──────────────────────────────────────────────────
const EM = 44;                                 // pixels of a letter on the canvas
const LEADING = 1.26, SIDE = 0.66, TOP = 0.4;  // line height and margins, in letters
const NARROW = 13, WIDE = 25;                  // a text longer than NARROW is broken into lines, never wider than WIDE
const MOST = 120;                              // letters on one sign: a longer one would grow over the name of the world and the line of the guide
const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** As much of a text as fits on a sign, up to the end of a word. The chat has all of it. */
function shorten(text) {
  if (text.length <= MOST) return text;
  const cut = [...text].slice(0, MOST).join(''), at = cut.lastIndexOf(' ');
  return `${(at > MOST * 0.6 ? cut.slice(0, at) : cut).trimEnd()}\u2026`;
}

/** Breaks a text into lines no wider than max pixels. Words that are too long are broken between two letters. */
function wrap(g, text, max) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (g.measureText(longer).width <= max) { line = longer; continue; }
    if (line) out.push(line);
    line = word;
    if (g.measureText(word).width <= max) continue;
    line = '';
    for (const { segment } of letters.segment(word)) {
      if (line && g.measureText(line + segment).width > max) { out.push(line); line = ''; }
      line += segment;
    }
  }
  if (line) out.push(line);
  return out;
}

/** Lines of about the same length: as narrow as the text can be without needing another line. */
function balanced(g, text) {
  const total = g.measureText(text).width / EM;
  if (total <= NARROW) return [text];
  let hi = Math.min(WIDE, Math.max(NARROW, Math.sqrt(total * LEADING * 4.6))) * EM, lines = wrap(g, text, hi), lo = hi * 0.55;
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) / 2, tried = wrap(g, text, mid);
    if (tried.length <= lines.length) { lines = tried; hi = mid; } else lo = mid;
  }
  return lines;
}

function paintCoin(g, x, y, r) {
  for (const [k, color] of [[1, '#a2762b'], [0.84, '#ffc65c'], [0.62, '#a2762b'], [0.5, '#ffd98f']]) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r * k, 0, Math.PI * 2); g.fill(); }
}

/** Paints what a line says on cream enamel. Resolves with { map, w, h }, the size in letters. */
async function paintSign(THREE, line) {
  const coin = line.kind === 'coin', font = `${line.kind === 'me' ? 'italic ' : ''}700 ${EM}px Barlow`;
  const said = shorten(line.text), text = coin ? line.text[0].toUpperCase() + line.text.slice(1) : line.kind === 'me' ? `${line.from.name} ${said}` : said;
  await document.fonts.load(font, text).catch(() => {});                      // without it the letters of the system do
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  g.font = font;
  const lines = balanced(g, text), room = coin ? EM * 1.35 : 0;
  const w = Math.ceil(Math.max(EM * 1.1, ...lines.map(l => g.measureText(l).width)) + room + SIDE * 2 * EM), h = Math.ceil((lines.length * LEADING + TOP * 2) * EM);
  canvas.width = w; canvas.height = h;
  const enamel = g.createLinearGradient(0, 0, 0, h);
  enamel.addColorStop(0, '#fbf4e6');
  enamel.addColorStop(1, '#eee3cf');
  g.fillStyle = enamel;
  g.fillRect(0, 0, w, h);
  g.font = font;
  g.textBaseline = 'alphabetic';
  g.direction = /[\u0590-\u08FF]/.test(text) ? 'rtl' : 'ltr';
  const middle = lines.length < 4 || g.direction === 'rtl';                   // a long text is easier to read from a straight edge
  g.textAlign = middle ? 'center' : 'left';
  if (coin) paintCoin(g, SIDE * EM + EM * 0.45, h / 2, EM * 0.5);
  g.fillStyle = '#05060d';                                                    // a shade under ink, because the glow of the plate lifts it
  g.strokeStyle = g.fillStyle;                                                // a little bolder: seen from afar the letters shrink to a third and would turn grey
  g.lineWidth = EM * 0.045;
  g.lineJoin = 'round';
  lines.forEach((l, i) => {
    const x = middle ? (w + room) / 2 : SIDE * EM, y = (TOP + LEADING * i + 0.98) * EM;
    g.strokeText(l, x, y);
    g.fillText(l, x, y);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapNearestFilter;                            // crisper than a blend of two sizes, which matters for small letters
  return { map, w: w / EM, h: h / EM };
}

// ── the sign ──────────────────────────────────────────────────────────────
const AROUND = (BEND + 1) * 4;                 // points around the plate
const RINGS = 4;                               // face, inner edge, outer edge, rim
const PLATE = 1 + AROUND * RINGS, POINTS = PLATE + 8;

/** One index list serves every sign: a fan for the face, bands around it, two strips for the post. */
function makeIndex() {
  const out = [], ring = (r, i) => 1 + r * AROUND + i % AROUND;
  for (let i = 0; i < AROUND; i++) {
    out.push(0, ring(0, i), ring(0, i + 1));
    for (const [a, b] of [[1, 2], [2, 3]]) out.push(ring(a, i), ring(b, i), ring(b, i + 1), ring(a, i), ring(b, i + 1), ring(a, i + 1));
  }
  for (const p of [PLATE, PLATE + 4]) out.push(p, p + 2, p + 3, p, p + 3, p + 1);
  return out;
}

export function createBubbles(c) {
  const { app } = c, { engine } = app, { THREE, camera } = engine;
  const signs = [];                            // every sign there is, up to POOL; free ones have no speaker
  const stacks = [];                           // one per speaker with signs, nearest first
  let group = null, generation = 0, rem = 16, turn = 0;
  const ink = new THREE.Color('#0b0d1a'), tone = new THREE.Color();
  const right = new THREE.Vector3(), up = new THREE.Vector3(), ahead = new THREE.Vector3(), eye = new THREE.Vector3(), from = [0, 0, 0], dir = [0, 0, 0];

  app.settings.define('social.bubbles', { label: 'Signs above people who speak', group: 'Interface', type: 'toggle', default: true });
  app.settings.on('social.bubbles', on => { if (!on) clear(); });
  app.audio.define('social:pop', {
    bus: 'sfx', volume: 0.3, seconds: 0.16, near: 3, far: 26, jitter: 0.05,
    make: notes([[0, 587, 0.5, 0.07]], [[1, 1], [2.62, 0.32, 0.5], [4.75, 0.14, 0.3]], { type: 'triangle', attack: 0.001 }),       // a knuckle on a small enamel sign
  });
  app.audio.define('social:line', { bus: 'ui', volume: 0.22, seconds: 0.5, make: notes([[0, 587.3, 0.4, 0.3], [0.07, 880, 0.3, 0.32]], [[1, 1]], { type: 'triangle' }) });
  app.audio.define('social:whisper', { bus: 'ui', volume: 0.3, seconds: 0.8, make: notes([[0, 880, 0.34, 0.3], [0.09, 740, 0.34, 0.32], [0.2, 1174.7, 0.26, 0.45]], [[1, 1]], { type: 'triangle' }) });

  // ── making and shaping ──────────────────────────────────────────────────
  function makeSign() {
    const geometry = new THREE.BufferGeometry(), add = (name, n) => geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(POINTS * n), n));
    add('position', 3); add('normal', 3); add('uv', 2); add('color', 3);
    geometry.setIndex(makeIndex());
    geometry.boundingSphere = new THREE.Sphere();
    const material = engine.material({ map: new THREE.Texture(), rough: 1, glow: '#ffffff', glowPower: 0.12, vertexColors: true, rim: 0, name: 'social bubble' });
    const place = new THREE.Group(), mesh = new THREE.Mesh(geometry, material);
    place.add(mesh);
    group.add(place);
    engine.lit(place);                         // the light is measured where the speaker stands, not up where the plate may touch a ceiling
    mesh.castShadow = false;
    mesh.visible = false;
    const sign = { place, mesh, geometry, material, stack: null, w: 0, h: 0, born: 0, until: 0, size: 0, speed: 0, y: 0, post: -1, near: 1, nearGoal: 1, look: 0, hides: false };
    signs.push(sign);
    return sign;
  }

  /** Writes the shape for a face of w by h letters. The origin is the middle of its lower edge, the post hangs below. */
  function shape(sign, w, h, color) {
    const { position: P, normal: N, uv: U, color: C } = sign.geometry.attributes;
    tone.set(/^#[0-9a-f]{6}$/i.test(color) ? color : '#8d8799');
    const lum = tone.r * 0.2126 + tone.g * 0.7152 + tone.b * 0.0722;
    if (lum < 0.09) tone.lerp(new THREE.Color('#ffffff'), 0.16);            // nearly black must still be a colour beside the dark rim
    const set = (i, x, y, z, nx, ny, nz, u, v, col) => {
      P.setXYZ(i, x, y, z); N.setXYZ(i, nx, ny, nz); U.setXY(i, u, v);
      if (col) C.setXYZ(i, col.r, col.g, col.b); else C.setXYZ(i, 1, 1, 1);
    };
    const base = EDGE + RIM;
    set(0, 0, base + h / 2, 0, 0, 0, 1, 0.5, 0.5, null);
    let n = 0;
    for (const [sx, sy, turnFrom] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
      for (let i = 0; i <= BEND; i++, n++) {
        const a = (turnFrom + i / BEND) * Math.PI / 2, nx = Math.cos(a), ny = Math.sin(a), cx = sx * (w / 2 - ROUND), cy = base + h / 2 + sy * (h / 2 - ROUND);
        const at = out => [cx + nx * (ROUND + out), cy + ny * (ROUND + out)];
        const [fx, fy] = at(0), [ex, ey] = at(EDGE), [rx, ry] = at(EDGE + RIM);
        set(1 + n, fx, fy, 0, 0, 0, 1, fx / w + 0.5, (fy - base) / h, null);
        set(1 + AROUND + n, fx, fy, 0, nx * 0.35, ny * 0.35, 0.94, 0, 0, tone);
        set(1 + AROUND * 2 + n, ex, ey, -0.05, nx * 0.75, ny * 0.75, 0.66, 0, 0, tone);
        set(1 + AROUND * 3 + n, rx, ry, -0.08, nx * 0.8, ny * 0.8, 0.6, 0, 0, ink);
      }
    }
    for (const [p, wide, tip, z, col] of [[PLATE, 0.2, 0.13, -0.09, ink], [PLATE + 4, 0.14, 0.07, -0.07, tone]]) {
      set(p, -wide, RIM, z, 0, 0, 1, 0, 0, col); set(p + 1, wide, RIM, z, 0, 0, 1, 0, 0, col);
      set(p + 2, -tip, 0, z, 0, 0, 1, 0, 0, col); set(p + 3, tip, 0, z, 0, 0, 1, 0, 0, col);
    }
    sign.w = w + base * 2;
    sign.h = h + base * 2;
    sign.post = -1;
    for (const a of [P, N, U, C]) a.needsUpdate = true;
  }

  /** The post is as long as it has to be to reach the head it belongs to. */
  function setPost(sign, length) {
    if (Math.abs(sign.post - length) < 0.01) return;
    sign.post = length;
    const P = sign.geometry.attributes.position;
    for (const i of [PLATE + 2, PLATE + 3]) P.setY(i, -length - 0.05);
    for (const i of [PLATE + 6, PLATE + 7]) P.setY(i, -length);
    P.needsUpdate = true;
    const ball = sign.geometry.boundingSphere;
    ball.center.set(0, (sign.h - length) / 2, 0);
    ball.radius = Math.hypot(sign.w / 2, (sign.h + length) / 2);
  }

  // ── coming and going ────────────────────────────────────────────────────
  function free(sign) {
    const { stack } = sign;
    sign.mesh.visible = false;
    sign.material.map?.dispose();
    sign.stack = null;
    if (!stack) return;
    stack.signs.splice(stack.signs.indexOf(sign), 1);
    if (!stack.signs.length) stacks.splice(stacks.indexOf(stack), 1);
  }
  function take() {
    const idle = signs.find(b => !b.stack);
    if (idle) return idle;
    if (signs.length < POOL) return makeSign();
    const oldest = signs.reduce((a, b) => (b.born < a.born ? b : a));
    free(oldest);
    return oldest;
  }

  function show(line) {
    if (line.channel !== 'here' || !line.from || !group || !app.settings.get('social.bubbles') || !app.players.get(line.from.id)) return;
    const here = generation;
    paintSign(THREE, line).then(painted => {
      const p = app.players.get(line.from.id);
      if (here !== generation || !p) { painted.map.dispose(); return; }
      put(p, line, painted);
    }).catch(err => app.log.warn('A speech bubble could not be painted:', err));
  }

  function put(p, line, { map, w, h }) {
    const now = performance.now();
    let stack = stacks.find(s => s.id === p.id);
    const alive = stack ? stack.signs.filter(b => b.until > now) : [];
    for (let i = (stacks.length > CROWD ? 1 : EACH) - 1; i < alive.length; i++) alive[i].until = now;       // newest first, so the last ones are the oldest
    const sign = take();
    stack = stacks.find(s => s.id === p.id);                                  // take() may have emptied it
    if (!stack) stacks.push(stack = { id: p.id, p, signs: [], depth: 0, lift: 0, goal: 0, fresh: true, sx: 0, base: 0, letter: 16, wide: 0, high: 0, shown: false });
    stack.p = p;
    shape(sign, w, h, line.from.color);
    sign.material.map = map;
    sign.stack = stack;
    sign.born = now;
    const [least, each, most] = p.me ? OWN : LIFE, letters = Math.min(MOST, line.text.length);
    sign.until = now + Math.min(most, least + letters * each);
    sign.size = app.ui.root.classList.contains('calm') ? 1 : 0.25;
    sign.speed = 0;
    sign.y = 0;
    sign.near = sign.nearGoal = 1;
    sign.look = 0;
    stack.signs.unshift(sign);
    rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    app.audio.play('social:pop', { at: [p.x, p.y + p.avatar.height, p.z] });
  }

  function clear() { for (const sign of signs) if (sign.stack) free(sign); }
  function without(ids) { for (const sign of signs) if (sign.stack && ids.includes(sign.stack.id)) free(sign); }

  function enter() {
    leave();
    group = new THREE.Group();
    group.name = 'speech bubbles';
    engine.scene.add(group);
    engine.renderer.compileAsync(makeSign().mesh, camera, engine.scene).catch(() => {});      // or the first word anybody says would make the picture stop for a moment
  }
  function leave() {
    generation++;
    clear();
    if (group) engine.dispose(group);
    group = null;
    signs.length = stacks.length = around.length = askAgain = 0;
  }
  app.bus.on('world:enter', enter);
  app.bus.on('world:leave', leave);
  app.bus.on('player:leave', ({ player }) => without([player.id]));

  // ── every frame ─────────────────────────────────────────────────────────
  // The module avatars draws plates instead of the plain names of the kernel (faces/plates.js). Height and width of both, in pixels.
  const PLATE_SIZES = [[9, 1.02], [18, 0.92], [28, 0.82], [Infinity, 0.74]];
  let plates = false;
  function nameHigh(p) {
    if (!plates) return Math.max(11, 17 - p.distance * 0.17) * 1.25;
    let i = 0;
    while (p.distance > PLATE_SIZES[i][0]) i++;
    return PLATE_SIZES[i][1] * rem * 1.64;
  }
  function nameWide(p, tall) {
    const tag = plates ? p.extra?.row?.tag : null;
    return (plates ? p.name.length * 0.33 + 1.3 + (tag ? tag.length * 0.3 + 0.8 : 0) : p.name.length * 0.45 + 0.8) * tall;
  }

  const names = Array.from({ length: 10 }, () => ({ x: 0, y: 0, wide: 0, high: 0, id: '' }));
  let named = 0, around = [], askAgain = 0;

  /** Where the names of the people near by are on the screen, as players.js in the kernel draws them. */
  function readNames(scale, wide, high) {
    named = 0;
    plates = app.ui.root.classList.contains('avatars-faces-on');
    if (!app.settings.get('players.names')) return;
    if (--askAgain <= 0) { askAgain = 12; around = app.players.near(from, 26); }
    for (let i = 0; i < around.length && named < names.length; i++) {
      const p = around[i];
      if (p.me) continue;
      const x = p.x - eye.x, y = p.y + p.avatar.height + 0.28 - eye.y, z = p.z - eye.z, depth = x * ahead.x + y * ahead.y + z * ahead.z;
      if (depth < 0.5) continue;
      const k = scale / depth, n = names[named++], tall = nameHigh(p);
      n.x = wide / 2 + (x * right.x + y * right.y + z * right.z) * k;
      n.y = high / 2 - (x * up.x + y * up.y + z * up.z) * k;
      n.wide = nameWide(p, tall);
      n.high = tall;
      n.id = p.id;
    }
  }

  function measure(stack, scale, wide, high) {
    const { p } = stack, mine = p.me || !app.settings.get('players.names');
    const x = p.x - eye.x, y = p.y + p.avatar.height + (mine ? 0.12 : 0.28) - eye.y, z = p.z - eye.z;
    stack.depth = x * ahead.x + y * ahead.y + z * ahead.z;
    stack.shown = stack.depth > NEAREST && stack.depth < SEEN;
    if (!stack.shown) return;
    const k = scale / stack.depth, body = SHOULDERS * k, head = high / 2 - (x * up.x + y * up.y + z * up.z) * k;
    stack.sx = wide / 2 + (x * right.x + y * right.y + z * right.z) * k;
    // A sign without its speaker says nothing: at the edge of the picture it would only cover other things. What was said stands in the chat.
    stack.shown = stack.sx > -body && stack.sx < wide + body && head < high && head + p.avatar.height * k > 0;
    if (!stack.shown) return;
    stack.base = head - (mine ? 0 : nameHigh(p) + 2);      // screen y of the foot of the post
    stack.letter = sizeAt(stack.depth) * rem;
    stack.wide = 0;
    stack.high = 0;
    for (const b of stack.signs) { stack.wide = Math.max(stack.wide, b.w); stack.high += b.h + LINK; }
    stack.wide *= stack.letter;
    stack.high *= stack.letter;
  }

  /** The nearer signs stay where they are, those behind them move up until they are free. */
  function arrange(dt, high) {
    for (let i = 1; i < stacks.length; i++) {
      if (stacks[i - 1].depth > stacks[i].depth + CREEP) { const s = stacks[i]; stacks[i] = stacks[i - 1]; stacks[i - 1] = s; }
    }
    const most = high * 0.34;
    for (let i = 0; i < stacks.length; i++) {
      const s = stacks[i];
      if (!s.shown) continue;
      const start = s.base - POST * s.letter;
      let foot = start;                                                       // lower edge of the lowest plate
      for (let pass = 0; pass < 3; pass++) {
        const before = foot;
        for (let j = 0; j < i; j++) {
          const o = stacks[j];
          if (!o.shown || Math.abs(o.sx - s.sx) > (o.wide + s.wide) / 2 + 6) continue;
          const low = o.base - (POST + o.goal) * o.letter, top = low - o.high;
          if (foot > top - 4 && foot - s.high < low + 4) foot = top - 5;
        }
        for (let j = 0; j < named; j++) {
          const n = names[j];
          if (n.id === s.id || Math.abs(n.x - s.sx) > (n.wide + s.wide) / 2 + 4) continue;
          if (foot > n.y - n.high && foot - s.high < n.y) foot = n.y - n.high - 4;
        }
        if (foot === before) break;
      }
      s.goal = (start - foot > most ? 0 : start - foot) / s.letter;
      s.lift = s.fresh ? s.goal : s.lift + (s.goal - s.lift) * (1 - Math.exp(-dt * 10));
      s.fresh = false;
    }
  }

  /** How far a ray from the eye gets on its way to a point, 0..1; blocks only. */
  function reach(x, y, z) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.hypot(dx, dy, dz);
    if (d < 0.3 || !app.voxels.world) return 1;
    dir[0] = dx / d; dir[1] = dy / d; dir[2] = dz / d;
    const hit = app.voxels.world.raycast(from, dir, d);
    return hit ? hit.t / d : 1;
  }

  /**
   * A wide sign beside a wall or under a ceiling would be cut off by it. While its speaker can be seen, it comes a little closer to the eye
   * instead and shrinks by the same measure, which looks the same on the screen. Behind a wall it stays, and stays hidden.
   */
  function dodge(b, p, x, y, z, unit) {
    b.nearGoal = 1;
    if (reach(p.x, p.y + p.avatar.height * 0.85, p.z) < 1) return;
    const w = b.w / 2 * unit, h = b.h * unit;
    for (let i = 0; i < 5; i++) {
      const sx = i === 4 ? 0 : i & 1 ? w : -w, sy = i === 4 ? h / 2 : i & 2 ? h : 0;
      const t = reach(x + right.x * sx + up.x * sy, y + right.y * sx + up.y * sy, z + right.z * sx + up.z * sy);
      if (t > 0.45 && t < 1) b.nearGoal = Math.min(b.nearGoal, t * 0.96);     // something close to the eye is simply in front of it
    }
  }

  function draw(stack, dt, now, scale, high) {
    const { p, letter } = stack, metre = stack.depth / scale, unit = letter * metre;        // metres per pixel, and per letter
    const dx = p.x - eye.x, dy = p.y + p.avatar.height - eye.y, dz = p.z - eye.z, side = dx * right.x + dy * right.y + dz * right.z;
    let height = 0, top = 0;                                                  // in letters above the foot of the lowest post: where the next sign belongs, where the last one ends now
    for (let i = 0; i < stack.signs.length; i++) {
      const b = stack.signs[i], going = now >= b.until;
      if (going) { b.size -= dt * 7; b.speed = 0; if (b.size <= 0.05) { free(b); i--; continue; } }
      else if (b.size !== 1 || b.speed !== 0) {
        const step = Math.min(dt, 0.033);
        b.speed += ((1 - b.size) * STIFF - b.speed * DAMP) * step;
        b.size += b.speed * step;
        if (Math.abs(1 - b.size) < 0.002 && Math.abs(b.speed) < 0.02) { b.size = 1; b.speed = 0; }
      }
      const goal = height + (i ? LINK : POST);
      b.y = b.y === 0 ? goal : b.y + (goal - b.y) * (1 - Math.exp(-dt * 14));                // without the lift, which all signs of a person share
      const y0 = b.y + stack.lift, post = Math.max(0.1, y0 - top);
      setPost(b, post);
      if (!going) height = goal + b.h;
      top = y0 + b.h * Math.min(1, b.size);
      const lift = (high / 2 - stack.base) * metre + (y0 - post * (1 - b.size)) * unit;      // along the up of the screen, from its middle
      const x = eye.x + ahead.x * stack.depth + right.x * side + up.x * lift;
      const y = eye.y + ahead.y * stack.depth + right.y * side + up.y * lift;
      const z = eye.z + ahead.z * stack.depth + right.z * side + up.z * lift;
      if ((b.look -= dt) <= 0) { b.look = LOOK_EVERY * (0.8 + (turn++ % 5) * 0.1); dodge(b, p, x, y, z, unit); }
      b.near += (b.nearGoal - b.near) * (1 - Math.exp(-dt * 12));
      const k = b.near;
      b.place.position.set(p.x, p.y + 0.9, p.z);
      b.mesh.position.set(eye.x + (x - eye.x) * k - p.x, eye.y + (y - eye.y) * k - p.y - 0.9, eye.z + (z - eye.z) * k - p.z);
      b.mesh.quaternion.copy(camera.quaternion);
      b.mesh.scale.setScalar(unit * b.size * k);
      b.mesh.visible = true;
    }
  }

  engine.onUpdate(dt => {
    if (!stacks.length) return;
    const now = performance.now(), wide = innerWidth, high = innerHeight;
    camera.updateMatrixWorld();
    const m = camera.matrixWorld.elements, scale = high * camera.projectionMatrix.elements[5] / 2;       // pixels per metre at one metre
    right.set(m[0], m[1], m[2]); up.set(m[4], m[5], m[6]); ahead.set(-m[8], -m[9], -m[10]); eye.set(m[12], m[13], m[14]);
    from[0] = eye.x; from[1] = eye.y; from[2] = eye.z;
    readNames(scale, wide, high);
    for (let i = 0; i < stacks.length; i++) measure(stacks[i], scale, wide, high);
    arrange(dt, high);
    for (let i = stacks.length - 1; i >= 0; i--) {
      const s = stacks[i];
      if (s.shown) { draw(s, dt, now, scale, high); continue; }
      for (let j = s.signs.length - 1; j >= 0; j--) { const b = s.signs[j]; b.mesh.visible = false; if (now >= b.until) free(b); }
    }
  }, ORDER.FX);

  return { show, without };
}
