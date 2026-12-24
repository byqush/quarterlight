// The lit sign for moments that matter: a marquee whose bulbs catch one after another. It waits in the same line as ui.banner (a function instead of a title), so the
// two never cover each other, and it steps aside for a countdown, which cannot wait.
import { readingTime } from '../lib.js';

const TONES = ['bulb', 'ember', 'rose', 'teal', 'ash'];
const SOUND = 'marquee:ignite';
const SHORTEST = 2200, USUAL = 5200, LONGEST = 15000, LEAVE = 320;       // ms
const FIRST = 420, SPREAD = 720, WARM = 240;                             // ms: the first bulb, until the last one starts, until a bulb is bright. The sound has the same times
const SWAP = 900;                                                        // ms between two looks of the slow chase afterwards
const WAIT = 150, PATIENCE = 25000;                                      // ms: how often and how long a sign waits for a countdown to end

/**
 * Where the bulbs sit: the middles of evenly spaced lamps on the edge of a w x h box. Each has at, 0 at the bottom in the middle and 1 at the top,
 * because the light climbs up both sides at once, and odd, true for every second one.
 */
export function bulbsAround(w, h, gap) {
  const across = Math.max(2, 2 * Math.round(w / gap / 2)), down = Math.max(1, Math.round(h / gap)), out = [];
  const put = (x, y) => { const side = Math.abs(x - w / 2), way = y >= h ? side : y <= 0 ? w / 2 + h + (w / 2 - side) : w / 2 + (h - y); out.push({ x, y, at: way / (w + h), odd: out.length % 2 === 1 }); };
  for (let i = 0; i < across; i++) put(w * i / across, 0);
  for (let i = 0; i < down; i++) put(w, h * i / down);
  for (let i = across; i > 0; i--) put(w * i / across, h);
  for (let i = down; i > 0; i--) put(0, h * i / down);
  return out;
}

/** How bright a bulb is, t ms after the sign appeared: dark, a small overshoot while it catches, then steady. */
export function glowOf(at, t) {
  const k = (t - FIRST - at * SPREAD) / WARM;
  return k <= 0 ? 0 : k >= 1 ? 1 : 1.25 * Math.sin(k * Math.PI * 0.705) ** 0.8;
}

/** The size of the letters follows the longest line. Long titles are set in two lines. */
export const lettersPerLine = title => { const n = [...title].length; return Math.max(9, n > 20 ? Math.ceil(n / 2) + 3 : n); };

export function createBig({ app }, { steady, counting }) {
  const { h } = app.ui;
  let live = null;

  /** One lamp with its halo, drawn once and stamped everywhere. bright: hot in the middle; otherwise it only glows in its own colour. */
  function lamp(size, warm, bright) {
    const c = h('canvas', { width: size * 4, height: size * 4 }), g = c.getContext('2d'), m = size * 2;
    const halo = g.createRadialGradient(m, m, 0, m, m, m);
    halo.addColorStop(0, bright ? '#fffaf0' : warm);
    halo.addColorStop(0.13, bright ? '#fff1cc' : warm);
    halo.addColorStop(0.21, bright ? warm : `${warm}b0`);
    halo.addColorStop(0.24, bright ? `${warm}58` : `${warm}30`);
    halo.addColorStop(0.5, bright ? `${warm}1c` : `${warm}0c`);
    halo.addColorStop(1, `${warm}00`);
    g.fillStyle = halo;
    g.fillRect(0, 0, m * 2, m * 2);
    return c;
  }

  function wire(canvas, frame, still) {
    const w = frame.offsetWidth, hgt = frame.offsetHeight, rem = parseFloat(getComputedStyle(document.documentElement).fontSize), scale = Math.min(2, window.devicePixelRatio || 1);
    const size = 0.86 * rem, pad = size * 2, inset = parseFloat(getComputedStyle(frame).paddingLeft) / 2;
    canvas.width = (w + pad * 2) * scale; canvas.height = (hgt + pad * 2) * scale;
    canvas.style.cssText = `inset:${-pad}px;width:${w + pad * 2}px;height:${hgt + pad * 2}px`;
    const g = canvas.getContext('2d'), colour = getComputedStyle(frame).getPropertyValue('--lamp').trim();
    const warm = /^#[0-9a-f]{6}$/i.test(colour) ? colour : '#ffd27a', hot = lamp(Math.round(size * scale), warm, true), mild = lamp(Math.round(size * scale), warm, false);
    const bulbs = bulbsAround(w - inset * 2, hgt - inset * 2, 1.45 * rem), t0 = performance.now(), last = FIRST + SPREAD + WARM;
    let drawn = '';

    function draw() {
      const t = still ? Infinity : performance.now() - t0, lit = t > last;
      const phase = still ? 0 : lit ? Math.floor((t - last) / SWAP) % 2 : 0, key = still ? 'still' : lit ? `lit${phase}` : '';
      if (key && key === drawn) return;                                  // between two swaps there is nothing to draw
      drawn = key;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, w + pad * 2, hgt + pad * 2);
      for (const b of bulbs) {
        const x = b.x + inset + pad, y = b.y + inset + pad;
        g.globalAlpha = 1;
        g.fillStyle = '#2b2536';                                         // the glass of a bulb that is not lit yet
        g.beginPath(); g.arc(x, y, size * 0.4, 0, Math.PI * 2); g.fill();
        const glow = still || lit ? 1 : glowOf(b.at, t), low = lit && !still && b.odd !== (phase === 1);
        if (glow <= 0) continue;
        const s = size * 4 * (glow > 1 ? 1 + (glow - 1) * 0.6 : 1);
        g.globalAlpha = Math.min(1, glow);
        g.drawImage(low ? mild : hot, x - s / 2, y - s / 2, s, s);
      }
    }
    draw();
    return still ? () => {} : app.engine.onUpdate(draw, 710);
  }

  function show(sign, { layer, end }) {
    const { title, sub, tone, ms, sound } = sign, still = steady();
    const canvas = h('canvas.shell-big-bulbs', { 'aria-hidden': 'true' });
    const frame = h('div.shell-big-frame', null, h('div.shell-big-face', null, h('strong.shell-big-title', null, title), sub ? h('span.shell-big-sub', null, sub) : null), canvas);
    const el = h('div.shell-big', { class: [`tone-${tone}`, still ? 'is-steady' : 'is-igniting'], role: 'status', style: { '--chars': String(lettersPerLine(title)) } },
      frame, h('i.shell-big-coin', { 'aria-hidden': 'true' }, h('b'), h('b'), h('b'), h('b')));
    layer.append(el);
    const dark = wire(canvas, frame, still), timers = [];
    if (sound && !app.ui.root.classList.contains('hidden-hud')) app.audio.play(sound);

    const gone = () => { if (live !== own) return; live = null; timers.forEach(clearTimeout); dark(); el.remove(); end(); };
    const leave = () => { el.classList.add('is-leaving'); timers.push(setTimeout(gone, LEAVE)); };
    const own = live = { gone, leave };
    timers.push(setTimeout(leave, ms));
  }

  /** big('YOUR MARQUEE IS LIT', 'Anyone in Overglass can see it now.', { tone, sound, ms }). sound: another sound id, or null for none. */
  function big(title, sub = '', { tone = 'bulb', sound = SOUND, ms = USUAL } = {}) {
    const sign = {
      title: String(title ?? '').trim(), sub: String(sub ?? '').trim(), tone: TONES.includes(tone) ? tone : 'bulb', sound,
      ms: Math.min(LONGEST, Math.max(SHORTEST, Number(ms) || USUAL, FIRST + readingTime(`${title} ${sub}`))),
    };
    if (!sign.title) return;
    app.ui.banner(turn => {
      const since = performance.now();
      (function begin() {
        if (!counting() && app.store.get('mode') !== 'travel') show(sign, turn);
        else if (performance.now() - since > PATIENCE) turn.end();
        else setTimeout(begin, WAIT);
      })();
    });
  }

  app.bus.on('world:leave', () => live?.gone());
  return { big, clear: () => live?.leave(), get showing() { return live !== null; } };
}
