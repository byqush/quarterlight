// Being in the Repair Shop: which memory one stands in, what is heard there, the light of lamps and screens, and the one line that is read. Owner: W13.3.
import { ORDER } from '../../../../shared/constants.js';
import { CORNER, ROOMS, inBox } from '../../shared/defs/memory.js';
import { SLUG } from '../../shared/ids.js';
import { lightOf, pointOf } from '../lib.js';

const SHOP_BED = 'hunt:memory-shop', STEAM_S = 2.6;
const GREY_PASS = 215, GREY_IN_S = 0.8, GREY_OUT_S = 3.1;      // after the tone curve; the colour comes back as slowly as the lamps go on
const GREY = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform float uGrey;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(mix(c, mix(vec3(l), c, 0.2) * vec3(0.80, 0.90, 1.0) * 0.88, uGrey), 1.0);
}`;
const LAMP = { bench: { at: [0, 0.45, 0.2], rgb: [13, 9, 4] }, standing: { at: [0, 1.5, 0], rgb: [13, 9, 5] }, ceiling: { at: [0, -0.3, 0], rgb: [13, 11, 8] } };

/** The light a thing gives because of how it stands right now; the definition of a prop can only say what is always so. */
function lightFrom(p) {
  if (p.type === 'hunt:lamp' || p.type === 'hunt:evening-lamp') return p.data.on ? LAMP[p.data.kind] : null;
  if (p.type === 'hunt:cabinet') return p.data.on ? { at: [0, 1.4, 0.6], rgb: [6, 11, 10] } : p.data.meter ? { at: [0.47, 1.2, 0.5], rgb: [5, 1, 2] } : null;
  if (p.type === 'hunt:screen-door') return { at: [0, 1.6, 1], rgb: lightOf(p.data.color, 12) };
  if (p.type === 'hunt:washer') return Math.round(p.data.phase / 0.7) % 2 ? null : { at: [0, 0.72, 0.8], rgb: [3, 10, 9] };
  return null;
}

export function createMood(hunt) {
  const { app } = hunt, { h } = app.ui, lit = new Set();
  let bed = null, playing = '', steam = 0, line = null, hide = 0;

  // ── lamps ───────────────────────────────────────────────────────────────
  function shine(p) {
    const l = lightFrom(p), id = `hunt.memory.${p.id}`;
    if (l) { app.voxels.emitter(id, pointOf(p, l.at), l.rgb); lit.add(id); } else if (lit.delete(id)) app.voxels.emitter(id, null);
  }
  function dark(p) { const id = `hunt.memory.${p.id}`; if (lit.delete(id)) app.voxels.emitter(id, null); }
  const mine = p => p.type.startsWith('hunt:');
  app.bus.on('world:enter', () => { if (hunt.inWorld(SLUG.shop)) for (const p of app.props.all()) if (mine(p)) shine(p); });
  app.bus.on('prop:add', ({ prop }) => { if (mine(prop) && hunt.inWorld(SLUG.shop)) shine(prop); });
  app.bus.on('prop:update', ({ prop }) => { if (mine(prop) && hunt.inWorld(SLUG.shop)) shine(prop); });
  app.bus.on('prop:remove', ({ prop }) => { if (prop) dark(prop); });
  app.bus.on('world:leave', () => { for (const id of lit) app.voxels.emitter(id, null); lit.clear(); listen(''); say(''); });

  // ── the grey of the inventory room ──────────────────────────────────────
  let grey = 0, cold = false, material = null;
  app.engine.pass({
    id: 'hunt.memory.grey', order: GREY_PASS, enabled: () => grey > 0.002,
    render(ctx) { material ??= ctx.material({ tInput: { value: null }, uGrey: { value: 0 } }, GREY); material.uniforms.uGrey.value = grey; ctx.apply(material); },
  });
  app.engine.onUpdate(dt => {
    const to = cold && hunt.inWorld(SLUG.shop) && inBox(CORNER.box, app.player.x, app.player.z) ? 1 : 0;
    if (grey !== to) grey = to ? Math.min(1, grey + dt / GREY_IN_S) : Math.max(0, grey - dt / (cold ? GREY_IN_S : GREY_OUT_S));
  }, ORDER.LATE);

  // ── what is heard ───────────────────────────────────────────────────────
  function listen(id) {
    if (id === playing) return;
    bed?.stop(900);
    playing = id;
    bed = id ? app.audio.loop(id, { volume: 1 }) : null;
  }
  const roomAt = (x, z) => ROOMS.find(r => inBox(r.box, x, z)) ?? null;
  let wait = 0;
  app.engine.onUpdate(dt => {
    wait += dt;
    if (wait < 0.3) return;
    const step = wait;
    wait = 0;
    if (!hunt.inWorld(SLUG.shop)) return;
    const { x, z } = app.player, r = roomAt(x, z);
    listen(r?.bed ?? SHOP_BED);
    steam -= step;
    if (r?.id !== 'launderette' || steam > 0) return;
    steam = STEAM_S * (0.7 + Math.random() * 0.7);
    const all = app.props.all('hunt:washer'), p = all[Math.floor(Math.random() * all.length)];
    if (p) app.fx.burst('steam', pointOf(p, [0.2, 1.5, 0]), { dir: [0, 1, 0], count: 5, scale: 0.7, color: '#cfe6e2' });
  }, ORDER.LATE);

  // ── one line ────────────────────────────────────────────────────────────
  app.ui.hud({
    id: 'hunt.memory', slot: 'bottom', order: 6,
    mount(el) { line = h('div.hunt-memory-line', { role: 'status', hidden: true }); el.append(line); return () => { line = null; }; },
  });
  /** A sentence in the middle, below: long enough to be read, gone by itself. '' takes it away. */
  function say(text, { head = '', color = 'var(--bulb)', ms = 2600 + text.length * 45 } = {}) {
    clearTimeout(hide);
    if (!line) return;
    line.hidden = !text;
    if (!text) return;
    line.style.setProperty('--edge', color);
    line.replaceChildren(...[head && h('b', null, head), h('span', null, text)].filter(Boolean));
    line.classList.remove('is-new'); void line.offsetWidth; line.classList.add('is-new');
    hide = setTimeout(() => { if (line) line.hidden = true; }, ms);
  }
  return {
    say,
    /** on: whoever stands in her corner sees it as Amalgam left it, without its colours. */
    cold(on) { cold = on; },
  };
}
