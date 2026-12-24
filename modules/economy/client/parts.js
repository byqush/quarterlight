// W11.3: loose parts that glint in the worlds. They turn slowly, hum when somebody is near, and are taken by walking into them.
import { ORDER } from '../../../shared/constants.js';
import { TELL } from '../shared/rules.js';
import { soundsOf } from './synth.js';

const SEEN = 70, NEAR = 13, TAKE = 1.15, HIGH = 1.9;       // metres: drawn, humming, taken, and how far above or below
const FLOAT = 0.42, SIZE = 1.15;                 // height above the ground, size of the model
const AGAIN = 1600;                              // ms before a part that could not be taken is tried once more
const SHOWN = 3400;                              // ms the picture of a find stays
const RARE = { common: '#fff0c8', uncommon: '#8ff0df', rare: '#a9ccff', epic: '#e2b3ff' };

function defineSounds(audio) {
  const def = soundsOf(audio);
  // glass that somebody strokes with a wet finger, very quietly
  def('part-hum', { volume: 0.3, seconds: 4, loop: true, near: 1.6, far: NEAR }, k => {
    for (const [f, gain, wob] of [[523.25, 0.2, 1.4], [784.9, 0.11, 2.1], [1047.6, 0.06, 2.6]]) k.tone({ f, gain, a: 0.2, vib: [wob, f * 0.004] });
  });
  def('part-found', { bus: 'ui', volume: 0.5, seconds: 1.2 }, k => {
    k.tone({ f: 2100, to: 1500, gain: 0.2, a: 0.001, d: 0.05, type: 'triangle' });
    [659.3, 987.8, 1318.5].forEach((f, i) => { k.tone({ f, gain: 0.24, a: 0.004, d: 0.5, t: 0.04 + i * 0.075, type: 'triangle' }); k.tone({ f: f * 2.76, gain: 0.05, a: 0.002, d: 0.18, t: 0.04 + i * 0.075 }); });
  });
  def('part-event', { bus: 'ui', volume: 0.6, seconds: 2.4 }, k => {
    [523.3, 659.3, 784, 1046.5, 1318.5, 1568].forEach((f, i) => { k.tone({ f, gain: 0.2, a: 0.005, d: 1.1, t: i * 0.09, type: 'triangle' }); k.tone({ f: f * 2, gain: 0.05, a: 0.005, d: 0.7, t: i * 0.09 }); });
  });
}

export function create(eco) {
  const { app, looks, pictures, cards } = eco, { engine, fx, audio, voxels } = app, { h } = app.ui, { scene, camera } = engine;
  const lying = new Map();                       // spot -> { spot, item, x, y, z, object, hum, glint, asked }
  let round = { world: null, spots: [] };        // what the server said last; it does not repeat it after a broken line
  defineSounds(audio);
  fx.define('economy:glint', [
    { shape: 'glint', count: 1, color: 'tint', base: '#fff0c8', glow: 2.6, life: [0.7, 0.9], size: [0.5, 0.75], speed: [0, 0], radius: 0.16, extra: 0.7 },
    { shape: 'soft', count: 2, color: 'tint', base: '#fff0c8', glow: 1.7, life: [1, 1.9], size: [0.02, 0.035], grow: 0.4, speed: [0.1, 0.35], cone: 0.6, lift: 0.25, radius: 0.35, drag: 0.6, extra: 0.15 },
  ]);
  const colourOf = item => RARE[cards.defOf(item)?.rarity] ?? RARE.common;
  const lampOf = spot => `economy.part:${spot}`;

  // ── what lies there ─────────────────────────────────────────────────────
  function show(s) {
    const object = looks.build(s.item), p = { ...s, object, hum: null, glint: Math.random() * 1.2, asked: 0 };
    object.scale.setScalar(SIZE);
    object.position.set(s.x, s.y + FLOAT, s.z);
    object.visible = false;
    engine.lit(object, { every: 500 });
    scene.add(object);
    voxels.emitter(lampOf(s.spot), [s.x, s.y + 0.6, s.z], [6, 5, 3]);
    lying.set(s.spot, p);
  }
  function hide(p) {
    if (!lying.delete(p.spot)) return;
    p.hum?.stop(200);
    voxels.emitter(lampOf(p.spot), null);
    p.object.removeFromParent();
    engine.dispose(p.object);
  }
  function clear() { for (const p of [...lying.values()]) hide(p); }
  function lay(spots) {
    clear();
    for (const s of spots) if (cards.defOf(s.item)) show(s);
  }

  // ── the picture of what was found ───────────────────────────────────────
  let off = 0;
  const card = h('div.economy-find', { role: 'status' });
  const hud = app.ui.hud({ id: 'economy.find', slot: 'bottom', order: 1, modes: ['play', 'build'], mount(el) { el.append(card); } });
  hud.show(false);
  function announce(item, left) {
    const def = cards.defOf(item), city = app.store.get('world')?.slug === 'overglass';
    const more = left > 0 ? `${left} more ${left === 1 ? 'lies' : 'lie'} around in ${city ? 'the city' : 'this world'} today` : city ? 'That was the last one in the city for today' : 'Other worlds hide one as well';
    card.dataset.rarity = def?.rarity ?? 'common';
    card.replaceChildren(pictures.picture(item, 84), h('div.economy-find-words', null, h('span.label', null, def?.rarity === 'epic' ? 'WHAT A FIND' : 'FOUND'), h('b', null, cards.title(item)), h('span.sub', null, more)));
    hud.show(true);
    card.classList.remove('is-on');
    void card.offsetWidth;
    card.classList.add('is-on');
    clearTimeout(off);
    off = setTimeout(() => hud.show(false), SHOWN);
  }

  async function take(p) {
    p.asked = performance.now() + AGAIN;
    try {
      const { item, left } = await app.net.request('economy.pick', { spot: p.spot });
      const event = cards.defOf(item)?.rarity === 'epic', at = [p.x, p.y + FLOAT + 0.2, p.z];
      round.spots = round.spots.filter(s => s.spot !== p.spot);
      hide(p);
      audio.play(event ? 'economy:part-event' : 'economy:part-found');
      fx.burst('coin', at, { color: colourOf(item), count: event ? 14 : 3, scale: event ? 1.4 : 0.8 });
      if (event) { fx.burst('confetti', at); app.ui.banner(cards.title(item), { sub: 'About one part in two hundred is one of these', tone: 'bulb', ms: 5000 }); }
      announce(item, left);
    } catch (err) {
      if (!/close enough/.test(err.message)) { app.ui.toast(err.message, { kind: 'info' }); p.asked = Infinity; }
    }
  }

  // ── every frame ─────────────────────────────────────────────────────────
  engine.onUpdate((dt, t) => {
    if (!lying.size) return;
    const { player } = app, may = player.alive !== false && app.store.get('mode') === 'play' && !app.travel.busy, now = performance.now();
    for (const p of lying.values()) {
      const dx = p.x - camera.position.x, dy = p.y - camera.position.y, dz = p.z - camera.position.z, far = Math.sqrt(dx * dx + dy * dy + dz * dz);
      p.object.visible = far < SEEN;
      const close = far < NEAR;
      if (close !== !!p.hum) { if (close) p.hum = audio.loop('economy:part-hum', { at: [p.x, p.y + 0.6, p.z] }); else { p.hum.stop(300); p.hum = null; } }
      if (!p.object.visible) continue;
      p.object.rotation.y = t * 0.9 + p.spot;
      p.object.position.y = p.y + FLOAT + Math.sin(t * 1.6 + p.spot * 2) * 0.06;
      if ((p.glint -= dt) < 0) { p.glint = 0.65 + Math.random() * 0.45; fx.burst('economy:glint', [p.x, p.y + FLOAT + 0.3, p.z], { color: colourOf(p.item), scale: 1 + Math.min(1.4, far / 32) }); }
      if (may && now > p.asked && Math.hypot(p.x - player.x, p.z - player.z) < TAKE && Math.abs(p.y - player.y) < HIGH) take(p);
    }
  }, ORDER.FX - 30);

  // ── news ────────────────────────────────────────────────────────────────
  app.net.on(TELL.spots, ({ spots }) => {
    round = { world: app.store.get('world')?.id ?? null, spots };
    lay(spots);
  });
  app.net.on(TELL.picked, ({ by, item }) => {
    const p = app.players.get(by);
    if (p && !p.me) fx.burst('economy:glint', [p.x, p.y + 1.3, p.z], { color: colourOf(item), scale: 0.8 });
  });
  app.bus.on('world:leave', () => { clear(); clearTimeout(off); hud.show(false); });
  app.bus.on('world:enter', ({ world }) => { if (round.world === world.id) lay(round.spots); });      // the same world after a lost connection

  return { lying: () => [...lying.values()].map(({ spot, item, x, y, z }) => ({ spot, item, x, y, z })) };
}
