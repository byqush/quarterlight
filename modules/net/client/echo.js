// Somebody whose line broke stands there as an echo: a still figure of light, a countdown above it. When they are back a coin falls, and they light up again.
// And the calm sign for one's own line. Owner: W08.2.
//
// createEcho(c) -> { left(userId) -> seconds the place is still kept, 0 for people who are here }
//
// All echoes together cost two draw calls, and nothing at all while nobody is lost.
import { ORDER } from '../../../shared/constants.js';
import { EXTRA } from '../shared/messages.js';

const MOST = 12;                         // echoes with a sign at once, the nearest first
const FAR = 60;                          // metres; beyond that nobody can read it
const BLINK = 0.35;                      // seconds: a break shorter than this is not shown at all
const FADE = 1.4;                        // seconds at the end in which an echo dissolves
const FALL = 0.36, LIT = 0.75, WORDS = 1.7;      // seconds of the return: the coin falls, the body lights up, the words stay
const PHOSPHOR = '#8ff5df', BULB = '#ffd27a';
const W = 384, H = 80, COLS = 2, ROWS = MOST / COLS;       // pixels of one sign on the sheet
const DEEP = -50000;                     // players.hide puts people far below the world

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ── drawn by the graphics card ────────────────────────────────────────────
const SIGN_VERT = /* glsl */`
attribute vec4 eAt, eLook;               // place and slot; opacity, height of one sign in metres, how much time is left 0..1, tone
uniform float uHigh;                     // height of the picture in pixels
varying vec2 vMap, vUse;
varying vec3 vLook;
void main() {
  vec4 view = viewMatrix * vec4(eAt.xyz, 1.0);
  float metre = projectionMatrix[1][1] * uHigh * 0.5 / max(-view.z, 0.1);          // pixels per metre there
  float high = max(eLook.y, 27.0 / metre);                                          // never too small to read
  view.xy += position.xy * vec2(${(W / H).toFixed(2)}, 1.0) * high * 0.5 + vec2(0.0, high * 0.5 + 27.0 / metre);      // above the name, which has the same size at any distance
  gl_Position = eLook.x > 0.0 ? projectionMatrix * view : vec4(0.0, 0.0, 2.0, 1.0);
  vMap = (vec2(mod(eAt.w, ${COLS}.0), floor(eAt.w / ${COLS}.0)) + position.xy * vec2(0.5, -0.5) + 0.5) / vec2(${COLS}.0, ${ROWS}.0);
  vUse = position.xy;
  vLook = eLook.xzw;
}`;
const SIGN_FRAG = /* glsl */`
uniform sampler2D uText;
uniform vec3 uTone, uCoin;
uniform float uClock;
varying vec2 vMap, vUse;
varying vec3 vLook;
void main() {
  vec2 px = vUse * vec2(${W / 2}.0, ${H / 2}.0), edge = vec2(${W / 2}.0, ${H / 2}.0) - abs(px);
  float rim = min(edge.x, edge.y), plate = smoothstep(0.0, 1.5, rim) * 0.8, frame = smoothstep(4.5, 3.0, rim) * smoothstep(0.0, 1.5, rim);
  vec3 tone = mix(uTone, uCoin, vLook.z);
  float letters = texture2D(uText, vMap).r, lines = 0.9 + 0.1 * sin(px.y * 1.6 + uClock * 5.0);
  float bar = smoothstep(9.0, 8.0, edge.y) * step(4.5, edge.y) * step(px.y, 0.0) * step(4.5, edge.x);       // what is left of the time
  float full = step(px.x / ${W / 2}.0 * 0.5 + 0.5, vLook.y);
  vec3 c = vec3(0.004, 0.006, 0.014) * plate + tone * (letters * 1.25 * lines + frame * 0.32 + bar * mix(0.1, 0.8, full) * (1.0 - vLook.z));
  gl_FragColor = vec4(c * vLook.x, clamp(plate + letters + frame, 0.0, 1.0) * vLook.x);
}`;
const HALO_VERT = /* glsl */`
attribute vec4 eAt, eLook;               // the feet and the height; strength, -, -, tone
varying vec2 vUse;
varying vec3 vSee;
varying vec4 vLook;
void main() {
  vec4 at = vec4(eAt.xyz + position * vec3(0.52, eAt.w, 0.52), 1.0);
  vUse = vec2(position.y, position.y * eAt.w);
  vSee = vec3(normal.xz, 0.0);
  vec2 to = normalize(cameraPosition.xz - eAt.xz + vec2(1e-4));
  vSee.z = abs(dot(normal.xz, to));
  vLook = eLook;
  gl_Position = eLook.x > 0.0 ? projectionMatrix * viewMatrix * at : vec4(0.0, 0.0, 2.0, 1.0);
}`;
const HALO_FRAG = /* glsl */`
uniform vec3 uTone, uCoin;
uniform float uClock, uStill;
varying vec2 vUse;
varying vec3 vSee;
varying vec4 vLook;
void main() {
  float side = pow(1.0 - vSee.z, 1.6), up = vUse.x;
  float lines = 0.55 + 0.45 * smoothstep(0.35, 0.65, abs(fract(vUse.y * 14.0) * 2.0 - 1.0));             // the lines of a picture tube
  float sweep = fract(up * 0.8 - uClock * 0.22), scan = uStill > 0.5 ? 0.0 : exp(-sweep * 13.0);        // a brighter one that climbs
  float foot = exp(-up * 9.0), a = (side * 0.34 + 0.12 + scan * 0.3 + foot * 0.65) * lines * smoothstep(1.0, 0.55, up);
  gl_FragColor = vec4(mix(uTone, uCoin, vLook.w) * a * vLook.x, clamp(a * 1.5, 0.0, 0.72) * vLook.x);          // it covers a little too, or bright stone would swallow it by day
}`;

function createLights({ THREE, scene, uniforms }) {
  const at = new Float32Array(MOST * 4), look = new Float32Array(MOST * 4), feet = new Float32Array(MOST * 4), glow = new Float32Array(MOST * 4);
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), texts = new Array(MOST).fill(null), used = new Array(MOST).fill(false);
  canvas.width = W * COLS;
  canvas.height = H * ROWS;
  const sheet = new THREE.CanvasTexture(canvas);
  sheet.flipY = false;
  const shared = { uTone: { value: new THREE.Color(PHOSPHOR) }, uCoin: { value: new THREE.Color(BULB) }, uClock: { value: 0 }, uStill: { value: 0 }, uHigh: { value: 900 }, uText: { value: sheet } };
  const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

  function layer(name, from, order, vertexShader, fragmentShader, first, second) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = from.index;
    for (const key of ['position', 'normal']) g.setAttribute(key, from.attributes[key]);
    g.setAttribute('eAt', new THREE.InstancedBufferAttribute(first, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('eLook', new THREE.InstancedBufferAttribute(second, 4).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: { ...shared, uFogDensity: uniforms.uFogDensity }, side: THREE.DoubleSide, ...blend }));
    mesh.name = name;
    mesh.frustumCulled = mesh.visible = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  }
  const tube = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
  const signs = layer('net-echo-signs', new THREE.PlaneGeometry(2, 2), 912, SIGN_VERT, SIGN_FRAG, at, look), halos = layer('net-echo-halos', tube, 880, HALO_VERT, HALO_FRAG, feet, glow);

  function write(slot, text) {
    if (texts[slot] === text) return;
    texts[slot] = text;
    const x = slot % COLS * W, y = Math.floor(slot / COLS) * H;
    pen.fillStyle = '#000';
    pen.fillRect(x, y, W, H);
    pen.fillStyle = '#fff';
    pen.font = '64px VT323, monospace';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(text, x + W / 2, y + H / 2 - 2, W - 30);
    sheet.needsUpdate = true;
  }
  document.fonts?.load('64px VT323', 'CONTINUE? 0123456789').then(() => { texts.fill(null); }, () => {});      // until then the first sign may use another font

  return {
    claim() { const i = used.indexOf(false); if (i >= 0) used[i] = true; return i; },
    free(i) { if (i < 0) return; used[i] = false; look[i * 4] = glow[i * 4] = 0; },
    /** alpha and strength: how much of the sign and of the light. part: the time that is left, 0..1. tone: 0 phosphor, 1 the colour of a coin. */
    put(i, p, text, alpha, strength, part, tone) {
      const o = i * 4, tall = p.avatar?.height ?? 1.75;
      write(i, text);
      at[o] = p.x; at[o + 1] = p.y + tall + 0.28; at[o + 2] = p.z; at[o + 3] = i;
      look[o] = alpha; look[o + 1] = 0.3; look[o + 2] = part; look[o + 3] = tone;
      feet[o] = p.x; feet[o + 1] = p.y + 0.02; feet[o + 2] = p.z; feet[o + 3] = tall + 0.35;
      glow[o] = strength; glow[o + 3] = tone;
    },
    flush(t, high, still) {
      shared.uClock.value = t % 1000;
      shared.uHigh.value = high;
      shared.uStill.value = still ? 1 : 0;
      const on = used.includes(true);
      signs.visible = halos.visible = on;
      if (!on) return;
      for (const mesh of [signs, halos]) { mesh.geometry.attributes.eAt.needsUpdate = true; mesh.geometry.attributes.eLook.needsUpdate = true; }
    },
  };
}

// ── heard ─────────────────────────────────────────────────────────────────
/** One tone that slides, with a soft beginning and end. */
function tone(ctx, out, at, { f, to = f, volume, length, type = 'triangle' }) {
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0004, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.02);
}
function defineSounds(audio) {
  // A tube that is switched off: the tone sinks, a little hum stays behind.
  audio.define('net:lost', { bus: 'sfx', volume: 0.34, seconds: 1.1, near: 3, far: 30, make: (ctx, out, at) => {
    tone(ctx, out, at, { f: 520, to: 130, volume: 0.32, length: 0.42 });
    tone(ctx, out, at + 0.05, { f: 1040, to: 262, volume: 0.08, length: 0.3 });
    tone(ctx, out, at + 0.36, { f: 98, volume: 0.2, length: 0.7, type: 'sine' });
  } });
  // The machine takes the coin: three warm steps upwards.
  audio.define('net:relight', { bus: 'sfx', volume: 0.4, seconds: 1.5, near: 4, far: 40, make: (ctx, out, at) => {
    [[0, 392], [0.09, 587.33], [0.2, 783.99]].forEach(([t, f], i) => {
      tone(ctx, out, at + t, { f, volume: 0.22, length: 0.5 + i * 0.3 });
      tone(ctx, out, at + t, { f: f * 2.003, volume: 0.07, length: 0.4 + i * 0.25, type: 'sine' });
    });
  } });
}

// ── one's own line ────────────────────────────────────────────────────────
const SIGN_AFTER = 700, STILL_AWAY = 30000, SIGN_BACK = 2200;        // ms

/**
 * One calm sign at the top, in every mode but the title. A part without a list of modes stays away from a journey, and the tube to the next world hides the words of the kernel:
 * so the sign has a second place that is only there on the way. Behind a plain curtain, which covers the HUD, the kernel says it.
 */
export function createSign(app, onBack) {
  const { h } = app.ui, words = h('b.net-echo-words'), more = h('span.net-echo-more'), box = h('div.net-echo-sign', { role: 'status', hidden: true }, h('i.net-echo-lamp', { 'aria-hidden': 'true' }), h('div', null, words, more));
  let timer = 0, shown = false, trying = null;                 // trying: says the words for a long break again, because on a journey they are others
  const say = (tone, title, text) => { box.dataset.tone = tone; words.textContent = title; more.textContent = text; box.hidden = false; };
  const places = {}, move = () => (app.store.get('mode') === 'travel' ? places.way : places.here)?.append(box);
  app.ui.hud({ id: 'net.line', slot: 'top', order: 5, mount(el) { places.here = el; move(); } });
  app.ui.hud({ id: 'net.line-way', slot: 'top', order: 5, modes: ['travel'], mount(el) { places.way = el; move(); } });
  app.store.on('mode', () => { move(); trying?.(); });

  app.bus.on('net:lost', ({ restart, closed, unsaved } = {}) => {
    clearTimeout(timer);
    trying = null;
    const show = () => {
      shown = true;
      if (app.tryUse('ops')?.shut?.()) { say('poor', 'The doors are closed', 'Leave this page open, and you come back by yourself when they open again.'); return; }
      // Nobody should sit and wait for a place that has been closed for tonight. It says so once, and nothing gets worse from waiting.
      if (closed) { say('fair', 'Quarterlight has been closed', 'Everything is saved. Come back when it is opened again. If you leave this page open, you come back by yourself.'); return; }
      const n = app.net._waiting?.() ?? 0, kept = n ? `Your place is kept, and your last ${n === 1 ? 'block' : `${n.toLocaleString('en-US')} blocks`} with it.` : 'Your place is kept.';
      say('fair', unsaved ? 'The server has stopped' : restart ? 'The server is restarting' : 'Connection lost', `${kept} You come back by yourself${unsaved ? ' when it runs again' : ''}.`);      // unsaved: a full disk, and nobody knows whether it starts again
      timer = setTimeout(() => {
        trying = () => say('poor', restart ? 'The server is not back yet' : 'Still no connection', app.travel.busy ? 'This page goes on trying. You are let in as soon as the server answers.' : 'This page goes on trying. You will come back to this very spot.');
        trying();
      }, STILL_AWAY);
    };
    if (shown) show(); else timer = setTimeout(show, SIGN_AFTER);
  });
  app.bus.on('net:back', () => {
    clearTimeout(timer);
    trying = null;
    if (!shown) return;
    shown = false;
    say('good', 'You are back', '');               // no more than that: a race or a run may have ended meanwhile, and says so itself right below
    onBack();
    timer = setTimeout(() => { box.hidden = true; }, SIGN_BACK);
  });
}

// ── the echoes ────────────────────────────────────────────────────────────
export function createEcho({ app, kit }) {
  const { engine, bus, players, audio, fx } = app, { THREE } = engine, lights = createLights(engine), echoes = new Map();
  let coins = null;
  defineSounds(audio);

  const untilOf = p => p?.extra?.[EXTRA.lost] ?? 0;
  const left = userId => { const until = untilOf(players.get(userId)); return until ? Math.max(0, Math.ceil((until - app.net.now()) / 1000)) : 0; };
  const calm = () => app.ui.root.classList.contains('calm');
  const seen = p => p.y > DEEP && p.distance < FAR;

  // ── the coin that falls ───────────────────────────────────────────────
  function dropCoin(e) {
    coins ??= { shape: new THREE.CylinderGeometry(0.13, 0.13, 0.024, 24).rotateX(Math.PI / 2), stuff: engine.material({ color: BULB, glow: true, glowPower: 1.1, rough: 0.3 }) };
    e.coin = new THREE.Mesh(coins.shape, coins.stuff);
    e.coin.visible = false;
    engine.scene.add(e.coin);
  }
  function takeCoin(e) { e.coin?.removeFromParent(); e.coin = null; }

  // ── beginning and end ─────────────────────────────────────────────────
  /** The body as it should be, whatever was done to it. */
  function whole(e, p = players.get(e.id)) {
    if (e.hidden) { players.hide(e.id, false); e.hidden = false; }
    p?.avatar?.appear?.(1);
  }
  function end(e) {
    lights.free(e.slot);
    takeCoin(e);
    echoes.delete(e.id);
  }
  function begin(p) {
    const e = { id: p.id, state: 'lost', t: 0, slot: -1, told: false, hidden: false, coin: null, burst: false };
    echoes.set(p.id, e);
    return e;
  }
  function comeBack(e, p) {
    if (e.state === 'back') return;
    if (!e.told || !seen(p)) { whole(e, p); end(e); return; }              // nobody saw the break, so nobody needs to see its end
    whole(e, p);
    e.state = 'back';
    e.t = 0;
    e.burst = false;
    if (!calm()) dropCoin(e);
    audio.play('coin:insert', { at: [p.x, p.y + 1.4, p.z], volume: 0.8 });
  }

  /** Somebody came into the room, or something about them changed. */
  function look(p) {
    if (!p || p.me) return;
    const e = echoes.get(p.id);
    if (untilOf(p)) {
      if (e?.state === 'back') { p.avatar?.appear?.(1); end(e); }
      if (!echoes.has(p.id)) begin(p);
    } else if (e) comeBack(e, p);
  }
  const lookAtAll = () => { for (const p of players.all()) look(p); };

  // ── every frame ───────────────────────────────────────────────────────
  function stepLost(e, p, t) {
    if (e.t < BLINK) return;
    const rest = (untilOf(p) - app.net.now()) / 1000, there = clamp(rest / FADE), here = seen(p);
    if (!e.told) {
      e.told = true;
      if (here) audio.play('net:lost', { at: [p.x, p.y + 1, p.z] });
    }
    if (rest <= 0) {                                                        // quietly gone; the server says so within a second
      if (app.net.online && !e.hidden && p.y > DEEP) { players.hide(p.id, true); e.hidden = true; }
      lights.free(e.slot);
      e.slot = -1;
      return;
    }
    if (e.hidden) { players.hide(p.id, false); e.hidden = false; }
    if (!here) { lights.free(e.slot); e.slot = -1; return; }
    if (e.slot < 0) e.slot = lights.claim();
    const swing = calm() ? 0 : Math.sin(t * 1.7 + e.id.length) * 0.03 + (Math.sin(t * 23) * Math.sin(t * 3.1) > 0.93 ? -0.05 : 0);
    p.avatar?.appear?.(Math.min(0.99, (0.83 + swing) * there), PHOSPHOR);
    if (e.slot >= 0) lights.put(e.slot, p, `CONTINUE? ${Math.ceil(rest)}`, clamp((e.t - BLINK) * 4) * there * clamp((FAR - p.distance) / 12), there, clamp(rest / 30), 0);
  }
  function stepBack(e, p) {
    const after = e.t - (e.coin ? FALL : 0), tall = p.avatar?.height ?? 1.75;
    if (e.coin && after < 0) {
      const k = e.t / FALL;
      e.coin.visible = true;
      e.coin.position.set(p.x, p.y + tall + 1.3 - k * k * (1.3 + tall * 0.42), p.z);
      e.coin.rotation.set(0, e.t * 22, 0);
      p.avatar?.appear?.(0.83, PHOSPHOR);
    } else if (!e.burst) {
      e.burst = true;
      if (e.coin) e.coin.visible = false;
      e.t = e.coin ? FALL : e.t;
      const at = [p.x, p.y + tall * 0.6, p.z];
      fx.burst('coin', at, { color: BULB });
      audio.play('net:relight', { at });
    }
    const k = clamp(after / LIT), fade = clamp((WORDS - after) / 0.35);
    if (after >= 0) p.avatar?.appear?.(k >= 1 || calm() ? 1 : 0.18 + 0.82 * k, BULB);
    if (e.slot >= 0) lights.put(e.slot, p, after < 0 ? 'CONTINUE?' : '1 COIN IN', fade, after < 0 ? 1 : 1.9 * (1 - k), 1, after < 0 ? 0 : 1);
    if (after >= WORDS) { whole(e, p); end(e); }
  }

  engine.onUpdate((dt, t) => {
    if (!echoes.size) return;
    for (const e of [...echoes.values()]) {
      const p = players.get(e.id);
      if (!p) { end(e); continue; }
      e.t += dt;
      if (e.state === 'lost') stepLost(e, p, t); else stepBack(e, p);
    }
    lights.flush(t, innerHeight, calm());
  }, ORDER.FX + 5);

  bus.on('player:update', ({ player, patch }) => { if (patch.extra && EXTRA.lost in patch.extra) look(player); });
  bus.on('player:join', ({ player }) => look(player));
  bus.on('player:leave', ({ player }) => {
    const e = echoes.get(player.id);
    if (!e) return;
    end(e);
    if (e.hidden) queueMicrotask(() => players.hide(player.id, false));      // only after everybody has heard it, so that nobody waves goodbye to an echo
    lights.flush(0, innerHeight, true);
  });
  bus.on('world:enter', lookAtAll);
  bus.on('net:back', lookAtAll);
  bus.on('world:leave', () => {
    for (const e of [...echoes.values()]) { if (e.hidden) players.hide(e.id, false); end(e); }
    lights.flush(0, innerHeight, true);
  });

  /** The same for oneself: a coin, and light where one stands. */
  createSign(app, () => {
    const p = players.get(kit.me());
    if (!p || app.store.get('mode') === 'travel') return;
    audio.play('coin:insert', { volume: 0.5 });
    if (app.camera.mode !== 'first' && !echoes.has(p.id)) {
      const e = begin(p);
      Object.assign(e, { state: 'back', told: true, slot: lights.claim() });
      if (!calm()) dropCoin(e);
    } else audio.play('net:relight', { volume: 0.6 });
  });

  return { left };
}
