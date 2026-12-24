// Somebody has beaten the top line: for six seconds the lamps go down, every free glass shows the same three letters, the board of bulbs fills with them,
// paper falls and brass plays. In the city, where three machines stand under an open sky, only those three join in. Owner: W16.5.
//
// One at a time: a second record waits, and all of it waits for a sign that hangs over the screen already. Whatever was changed is put back at the end,
// and at once when somebody leaves the room.
import { MSG } from '../../shared/ids.js';
import { gameOf } from '../../shared/games/index.js';
import { C, glow, text } from '../paint.js';
import { points } from '../lib.js';

const LONG_MS = 6000, DOWN_MS = 500, UP_MS = 1100;
const LETTERS_AT = 700, EACH_MS = 450;
const MOST = 3;                                        // records that wait. More at once tell nobody anything
const STALE_MS = 20000;
const NEAR = 45;                                       // metres in the city within which it concerns anybody
const DARK = 0.12;                                     // what is left of the light on walls and floor
const PAPER = ['#ffd27a', '#ff4f7b', '#38d6c4', '#ff7a3d'];

// Lit surfaces go dark, whatever shines by itself stays: that is what a hall looks like when somebody turns the lamps down.
const FRAG = `varying vec2 vUv; uniform sampler2D tInput; uniform float uDark, uLeft;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float peak = max(max(c.r, c.g), c.b);
  gl_FragColor = vec4(c * mix(1.0, mix(uLeft, 1.0, smoothstep(0.7, 1.5, peak)), uDark), 1.0);
}`;

export function createShow(arcade, board) {
  const { app } = arcade, waiting = [], uniforms = { tInput: { value: null }, uDark: { value: 0 }, uLeft: { value: DARK } };
  let now = null, material = null;                     // now: { r, at, hall, offs: [], bursts: [[ms, fn]] }

  app.engine.pass({
    id: 'arcade.dim', order: 60, enabled: () => uniforms.uDark.value > 0.002,
    render(ctx) { material ??= ctx.material(uniforms, FRAG); ctx.apply(material); },
  });

  /** The letters on a glass, in the units of the games. */
  function paint(g) {
    if (!now) return;
    const { r } = now, t = performance.now() - now.at, game = gameOf(r.game), n = Math.floor((t - LETTERS_AT) / EACH_MS), steady = arcade.calm() || !arcade.flashes();
    g.fillStyle = C.well; g.fillRect(0, 0, 320, 240);
    if (n < 0) return;
    if (n < 3) { glow(g, 160, 120, 150, C.ember, 0.5); text(g, r.initials[n] ?? '', 160, 128, { size: 210, font: 'Bungee', color: C.bulb, align: 'center' }); return; }
    const tone = steady || Math.floor(t / 500) % 2 === 0 ? C.bulb : C.rose;
    glow(g, 160, 104, 150, tone, 0.45);
    text(g, r.initials, 160, 108, { size: 104, font: 'Bungee', color: tone, align: 'center' });
    text(g, game?.title ?? '', 160, 32, { size: 30, color: C.teal, align: 'center' });
    text(g, points(r.score), 160, 198, { size: 52, color: C.paper, align: 'center' });
  }

  /** Paper in four colours from under the vault, or beside the machine. */
  function paper(at, count) { app.fx.burst('confetti', at, { count, color: PAPER[Math.floor(Math.random() * PAPER.length)], dir: [0, 1, 0], scale: 1.2 }); }

  function begin(r) {
    const hall = arcade.inHall(), prop = app.props.get(r.id), me = app.player, calm = arcade.calm();
    if (!hall && (!prop || Math.hypot(prop.x - me.x, prop.z - me.z) > NEAR)) return;
    now = { r, at: performance.now(), hall, offs: [], bursts: [] };
    const { cabinets } = arcade, at = prop ? [prop.x, prop.y + 2.2, prop.z] : null, mine = cabinets?.playing?.()?.id === r.id;
    if (hall) {
      if (cabinets?.glass) now.offs.push(cabinets.glass(null, paint));
      board.start(r);
      now.offs.push(() => board.stop());
      app.audio.play('arcade:fanfare', { volume: 0.8 });
      app.audio.music.duck(4200);
      if (!calm) for (const [ms, n] of [[1950, 5], [2900, 4], [3900, 3]]) now.bursts.push([ms, () => { for (let i = 0; i < n; i++) paper([44 + Math.random() * 8, me.y + 6.5, me.z - 3 - i * 5], 34); }]);
    } else {
      for (const other of app.props.all('arcade:cabinet')) if (cabinets?.glass && Math.hypot(other.x - prop.x, other.z - prop.z) < NEAR) now.offs.push(cabinets.glass(other.id, paint));
      app.audio.play('arcade:fanfare', { at, volume: 0.8 });
    }
    if (at) now.bursts.push([LETTERS_AT, () => paper(at, calm ? 14 : 46)]);
    // Whoever has done it stands at the glass and reads it there; everybody else is told who it was.
    if (!mine) app.ui.banner(r.initials, { sub: `${r.name} holds ${gameOf(r.game)?.title ?? 'a machine'} with ${points(r.score)}`, tone: 'bulb', ms: LONG_MS - 1500 });
  }

  function end() {
    if (!now) return;
    const { offs } = now;
    now = null;
    uniforms.uDark.value = 0;
    for (const off of offs) try { off(); } catch (err) { app.log.error('The light show left something behind', err); }
  }

  app.net.on(MSG.record, r => { waiting.push({ r, at: performance.now() }); if (waiting.length > MOST) waiting.shift(); });
  app.bus.on('world:leave', () => { waiting.length = 0; end(); board.forget(); });
  app.engine.onUpdate(() => {
    if (!now) {
      if (!waiting.length || app.ui.root.classList.contains('has-banner')) return;
      const { r, at } = waiting.shift();
      if (performance.now() - at < STALE_MS) begin(r);
      return;
    }
    const t = performance.now() - now.at;
    if (t >= LONG_MS) { end(); return; }
    while (now.bursts.length && t >= now.bursts[0][0]) now.bursts.shift()[1]();
    if (now.hall) { const k = Math.max(0, Math.min(1, t / DOWN_MS, (LONG_MS - t) / UP_MS)); uniforms.uDark.value = k * k * (3 - 2 * k); }
  }, 650);

  return { /** For tests: the record that is being celebrated, or null. */ now: () => now?.r ?? null };
}

/** Brass, a drum and a handful of bells, about three seconds. */
export function defineFanfare(app) {
  const TUNE = [[0, 392, 0.16], [0.18, 392, 0.09], [0.29, 392, 0.09], [0.4, 523, 0.3], [0.74, 659, 0.3], [1.08, 784, 0.5], [1.62, 659, 0.16], [1.8, 784, 1.15]], LOW = [[0.4, 262, 0.62], [1.08, 330, 0.5], [1.8, 262, 1.15], [1.8, 523, 1.15], [1.8, 131, 1.15]];
  app.audio.define('arcade:fanfare', {
    volume: 0.7, seconds: 3.5, near: 5, far: 60, jitter: 0, priority: 2,
    make(ctx, out, at) {
      const all = [], horn = (when, hz, long, loud) => {
        const f = ctx.createBiquadFilter(), g = ctx.createGain(), t = at + when;
        f.type = 'lowpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(hz * 1.4, t); f.frequency.linearRampToValueAtTime(hz * 5, t + 0.05); f.frequency.linearRampToValueAtTime(hz * 2.6, t + long);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.025); g.gain.setValueAtTime(loud * 0.8, t + Math.max(0.03, long - 0.05)); g.gain.exponentialRampToValueAtTime(0.0005, t + long + 0.22);
        for (const off of [-5, 4]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = off; o.connect(f); o.start(t); o.stop(t + long + 0.25); all.push(o); }
        f.connect(g).connect(out);
      };
      for (const [when, hz, long] of TUNE) horn(when, hz, long, 0.13);
      for (const [when, hz, long] of LOW) horn(when, hz, long, 0.07);
      for (const when of [0, 0.4, 1.08, 1.8]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = at + when;
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.22); g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.4);
        o.connect(g).connect(out); o.start(t); o.stop(t + 0.42); all.push(o);
      }
      for (let i = 0; i < 10; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = at + 1.85 + i * 0.09;
        o.type = 'triangle'; o.frequency.value = [1568, 2093, 2637, 3136][i * 3 % 4]; g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.5);
        o.connect(g).connect(out); o.start(t); o.stop(t + 0.52); all.push(o);
      }
      return { stop(when) { for (const o of all) try { o.stop(when); } catch { /* it has already ended */ } } };
    },
  });
}
