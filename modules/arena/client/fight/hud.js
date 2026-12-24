// What a fighter reads without looking for it: health and shield, the time while lying there, the ring that fills while lifting, and a mark over everybody who lies.
import { EXTRA, FULL, TIME } from '../../shared/ids.js';
import { createPlace } from './place.js';

const LOW = 30, HURT = 60;                                    // health at which the bar changes its colour
const ROUND = 2 * Math.PI * 27;                               // length of the ring in its own units
const LAST = 5000;                                            // ms at the end of which nobody should think about it any more

/** A ring that fills. set(k, words): k 0..1. */
function ring(h, cls) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), word = h('b');
  svg.setAttribute('viewBox', '0 0 64 64'); svg.setAttribute('aria-hidden', 'true');
  const [back, run] = ['back', 'run'].map(c => { const e = document.createElementNS(NS, 'circle'); for (const [k, v] of [['cx', 32], ['cy', 32], ['r', 27], ['class', c]]) e.setAttribute(k, v); svg.append(e); return e; });
  run.setAttribute('stroke-dasharray', ROUND);
  const el = h(`div.arena-ring-dial.${cls}`, null, svg, word);
  let was = '';
  void back;
  return { el, set(k, text) { run.setAttribute('stroke-dashoffset', (ROUND * (1 - Math.min(1, Math.max(0, k)))).toFixed(1)); if (text !== was) word.textContent = was = text; } };
}

const VERT = /* glsl */`
uniform vec2 uSize; varying vec2 vAt;
void main() { vAt = position.xy * 2.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * uSize; gl_Position = projectionMatrix * c; }`;
const FRAG = /* glsl */`
uniform vec3 uColor; uniform float uK, uAlpha; varying vec2 vAt;
void main() {
  float d = length(vAt), px = fwidth(d) * 1.2, turn = fract(atan(vAt.x, vAt.y) / 6.28318 + 1.0);
  float disc = 1.0 - smoothstep(0.98 - px, 0.98, d), band = smoothstep(0.7 - px, 0.7, d) * disc, on = step(turn, uK);
  float head = step(abs(vAt.x), (0.46 - vAt.y) * 0.95) * step(0.02, vAt.y), stem = step(abs(vAt.x), 0.14) * step(-0.42, vAt.y) * step(vAt.y, 0.05), sign = max(head, stem);
  vec3 c = mix(vec3(0.02, 0.025, 0.06), uColor, max(band * (0.25 + 0.75 * on), sign));
  if (disc < 0.01) discard;
  gl_FragColor = vec4(c, disc * uAlpha * (0.72 + 0.28 * max(band, sign)));
}`;

export function createHud(arena, { drop }) {
  const { app } = arena, { h, icon } = app.ui, { THREE, scene, camera } = app.engine;

  // ── health and shield ───────────────────────────────────────────────────
  const num = h('b.arena-health-num'), fill = h('i.arena-health-fill'), lag = h('i.arena-health-lag'), shield = h('i.arena-shield-fill'), coins = h('b'), word = h('span.arena-health-word');
  const shieldRow = h('div.arena-shield', { hidden: true }, icon('shield', 16), h('div.arena-shield-bar', null, shield), coins);
  const bar = h('div.arena-health', { role: 'meter', 'aria-label': 'Health', 'aria-valuemin': 0, 'aria-valuemax': FULL }, num,
    h('div.arena-health-side', null, shieldRow, h('div.arena-health-bar', null, lag, fill), word));
  const veil = h('div.arena-veil', { 'aria-hidden': 'true' });
  app.ui.root.append(veil);
  const health = createPlace(app, 'arena.health', bar, { low: 20, high: 10.5 });
  let shown = '', wasShield = 0, wasSafe = null;

  function showHealth(me, now, safeUntil) {
    const on = !!me.bout && me.state !== 'down', hp = Math.max(0, Math.min(FULL, me.hp)), key = on ? `${hp}|${me.shield}` : '', safe = on && now < safeUntil;
    if (safe !== wasSafe) { wasSafe = safe; bar.classList.toggle('is-safe', safe); say(on, hp); }
    if (key === shown) return;
    if (!on || !shown) health.show(on);
    shown = key;
    const low = on && hp <= LOW;
    veil.classList.toggle('is-low', low);
    if (!on) { wasShield = 0; return; }
    num.textContent = String(hp);
    fill.style.transform = lag.style.transform = `scaleX(${hp / FULL})`;
    bar.dataset.state = low ? 'low' : hp <= HURT ? 'hurt' : 'well';
    bar.setAttribute('aria-valuenow', hp);
    bar.setAttribute('aria-valuetext', `${hp} of ${FULL}${me.shield ? `, shield ${me.shield}` : ''}`);
    shieldRow.hidden = !me.shield;
    shield.style.transform = `scaleX(${me.shield / FULL})`;
    coins.textContent = String(me.shield);
    if (me.shield > wasShield && !arena.calm()) shieldRow.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    wasShield = me.shield;
    say(on, hp);
  }
  function say(on, hp) { const text = !on ? '' : wasSafe ? 'Nobody can hurt you yet' : hp <= LOW ? (['ring', 'lot'].includes(arena.me().kind) ? 'Low health' : 'Low health. Keep away to heal') : ''; if (word.textContent !== text) word.textContent = text; word.hidden = !text; }

  // ── lying there ─────────────────────────────────────────────────────────
  const dial = ring(h, 'is-down'), title = h('strong'), line = h('p'), key = h('kbd'), endWord = h('span'), end = h('button.small.ghost.arena-down-end', { onclick: () => drop() }, key, endWord);
  const lying = h('div.arena-down', { role: 'status' }, dial.el, h('div.arena-down-words', null, title, line, end));
  const down = app.ui.hud({ id: 'arena.down', slot: 'bottom', order: 19, mount(el) { el.append(lying); } });
  down.show(false);
  let isDown = false, whole = TIME.down, wasTitle = '', wasLine = '', sureUntil = 0;
  const put = (t, l) => { if (t !== wasTitle) title.textContent = wasTitle = t; if (l !== wasLine) line.textContent = wasLine = l; };
  /** Giving up takes a second press while a friend could still come. The key itself says so, because that is where one looks. */
  function sure(ms) { sureUntil = performance.now() + ms; }

  /** The nearest friend who still stands. */
  function helper(me) {
    let best = null;
    for (const p of app.players.all()) if (!p.me && p.extra?.[EXTRA.bout] === me.bout && p.extra[EXTRA.side] === me.side && p.extra[EXTRA.state] === 'up' && (!best || p.distance < best.distance)) best = p;
    return best;
  }
  function showDown(me, now) {
    const on = me.state === 'down';
    if (on !== isDown) {
      isDown = on;
      down.show(on);
      veil.classList.toggle('is-down', on);
      if (on) { whole = Math.max(TIME.alone, me.until - now); key.textContent = app.input.glyph('arena.drop'); key.hidden = app.input.device === 'touch'; }
    }
    if (!on) return;
    const { lift } = me;
    lying.classList.toggle('is-lifted', !!lift);
    if (lift) {
      dial.set((now - lift.from) / (lift.to - lift.from), '');
      put(`${app.players.get(lift.by)?.name ?? 'Somebody'} is lifting you`, 'Hold on.');
      end.hidden = true;
      return;
    }
    const left = Math.max(0, me.until - now), friend = helper(me);
    whole = Math.max(whole, left);
    dial.set(left / whole, String(Math.ceil(left / 1000)));
    lying.classList.toggle('is-last', left < LAST);
    put('You are down', friend ? `${friend.name} can lift you and is ${Math.max(1, Math.round(friend.distance))} m away.` : 'Nobody is left who could lift you.');
    end.hidden = !friend;
    const asks = performance.now() < sureUntil, word = asks ? 'Press again to give up' : 'Give up';
    if (endWord.textContent !== word) { endWord.textContent = word; end.classList.toggle('is-asking', asks); }
  }

  // ── lifting somebody ────────────────────────────────────────────────────
  const hold = ring(h, 'is-lift'), holdWord = h('span'), lifting = h('div.arena-lifting', { hidden: true, role: 'status' }, hold.el, holdWord);
  hold.el.append(icon('hand-helping', 42));
  app.ui.root.append(lifting);
  function showLift(name, k) {
    if (lifting.hidden !== (name === null)) lifting.hidden = name === null;
    if (name === null) return;
    hold.set(k, '');
    const text = `Lifting ${name}. Do not let go.`;
    if (holdWord.textContent !== text) holdWord.textContent = text;
  }

  // ── a mark over everybody who lies there, also through walls ────────────
  const marks = new Map(), idle = [], teal = new THREE.Color('#38d6c4'), rose = new THREE.Color('#ff4f7b');
  let plane = null;
  function mark() {
    plane ??= new THREE.PlaneGeometry(1, 1);
    const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color() }, uK: { value: 1 }, uAlpha: { value: 1 }, uSize: { value: new THREE.Vector2(1, 1) } } }));
    m.frustumCulled = false; m.renderOrder = 30;
    return m;
  }
  function release(id) { const m = marks.get(id); marks.delete(id); m.removeFromParent(); idle.push(m); }
  /** Friends of my side when I fight, everybody when I watch. */
  function showMarks(me, now) {
    for (const p of app.players.all()) {
      const e = p.extra, on = !p.me && e?.[EXTRA.state] === 'down' && (!me.bout || (e[EXTRA.bout] === me.bout && e[EXTRA.side] === me.side)) && p.distance < 90;
      let m = marks.get(p.id);
      if (!on) { if (m) release(p.id); continue; }
      if (!m) { marks.set(p.id, m = idle.pop() ?? mark()); scene.add(m); m.userData.whole = 0; }
      const u = m.material.uniforms, lift = e[EXTRA.lift], left = Math.max(0, (e[EXTRA.until] ?? now) - now), far = Math.hypot(p.x - camera.position.x, p.y + 1.5 - camera.position.y, p.z - camera.position.z);
      m.userData.whole = Math.max(m.userData.whole, left);
      m.position.set(p.x, p.y + 1.5, p.z);
      u.uSize.value.setScalar(Math.min(4, Math.max(0.55, far * 0.052)));
      u.uK.value = lift ? (now - lift.from) / (lift.to - lift.from) : left / Math.max(1, m.userData.whole);
      u.uColor.value.copy(lift || left > LAST ? teal : rose);
      u.uAlpha.value = far < 3 ? 0.5 : 1;
    }
    if (marks.size) for (const id of marks.keys()) if (!app.players.get(id)) release(id);
  }
  app.bus.on('world:leave', () => { for (const id of [...marks.keys()]) release(id); showLift(null, 0); });

  return {
    veil, showLift, sure,
    frame(me, now, safeUntil) { showHealth(me, now, safeUntil); showDown(me, now); showMarks(me, now); },
  };
}
