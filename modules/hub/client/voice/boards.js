// The great sign, the screens on the houses and the tapes over the avenues: where they hang, what they show, and when they are painted again.
// All screens together are one mesh with one texture, and so are all tapes. A texture is painted only when its words have become other words.
import { ORDER } from '../../../../shared/constants.js';
import { NEWS_MAX, PROP, STATE } from '../../shared/ids.js';
import { SIGN, TAPE, WORLDS_STATE } from '../../shared/defs/voice.js';
import { KIND, Shapes, createBoard } from './lamps.js';
import { fontsReady, paintScreen, paintSign, paintTape } from './paint.js';

const CELL = [160, 100], ACROSS = 4, DOWN = 4;          // lamps of one screen (8 x 5 m), screens in the texture. More different screens than that share
const ROW = 32, LONG = 1024, ROWS = 12;                 // the tape: dots of its height, and how it is folded into the texture
const REST = 0.34;                                      // how bright the bulbs of the frame are
const IRON = '#3a3b48', DARK = '#15161f', BRASS = '#b98436', PLUM = '#4a2238';
const CALM_MS = 9000;                                   // with less motion the tape stands, and moves on by one line now and then
const RETRY_MS = 20000;                                 // before a picture of a world that did not come is asked for again
const QUIET = { text: 'You\'ve got next', sub: 'Overglass', big: false };

export function createBoards({ app, calm, state, now }) {
  const { THREE } = app.engine, pictures = new Map();
  let sign = null, screens = null, tape = null, live = false, off = null, timer = 0, laid = false, dirty = false;
  let own = null;                                       // { text, sub, until } what only this person reads: the own name on arrival
  let cells = [], total = 1, starts = [], shiftAt = 0;
  const shown = { sign: '', screens: [], tape: '' };

  // ── where they hang ─────────────────────────────────────────────────────
  function shapeSign() {
    const s = new Shapes(THREE), { w, h, lamp } = SIGN, x = w / 2 - 1, y0 = 1, y1 = h - 1;
    for (const prop of app.props.all(PROP.greatSign)) {
      s.at(prop);
      s.box([-w / 2, 0, 0], [w / 2, h, 1.1], DARK);
      s.frame(-w / 2 + 0.35, 0.35, w / 2 - 0.35, h - 0.35, 0.2, 1.4, 0.35, BRASS);
      s.face(-x, y0, 1.12, x * 2, y1 - y0, KIND.LAMPS, [0, 0, x * 2 / lamp, (y1 - y0) / lamp]);
      const bulb = { color: '#ffb84d', power: REST * 3 };
      s.face(-x, y1 + 0.02, 1.16, x * 2, 0.66, KIND.BULBS, [0, 0, x * 2 / 0.66, 1], bulb); s.face(-x, 0.32, 1.16, x * 2, 0.66, KIND.BULBS, [1, 0, x * 2 / 0.66, 1], bulb);
      const side = (left, from) => s.quad([[left, y0, 1.16], [left + 0.66, y0, 1.16], [left + 0.66, y1, 1.16], [left, y1, 1.16]], KIND.BULBS, { ...bulb, pix: [[from, 1], [from, 0], [from + 24, 0], [from + 24, 1]] });
      side(-w / 2 + 0.32, 2); side(w / 2 - 0.98, 0);
    }
    sign.shape(s);
  }

  /** Every different screen gets a part of the texture. */
  function shapeScreens() {
    const s = new Shapes(THREE), known = new Map(), [cw, ch] = CELL;
    for (const prop of app.props.all(PROP.screen)) {
      const { show = 'news', color = '#ffd27a', n = 0 } = prop.data ?? {}, key = `${show}|${color}|${n}`;
      if (!known.has(key)) known.set(key, known.size < ACROSS * DOWN ? known.size : known.size % (ACROSS * DOWN));
      if (known.size <= ACROSS * DOWN) cells[known.get(key)] = { show, color, n };
      const i = known.get(key), left = (i % ACROSS) * cw, top = Math.floor(i / ACROSS) * ch;
      s.at(prop);
      s.box([-4, 0, 0], [4, 5, 0.24], DARK);
      s.frame(-3.9, 0.1, 3.9, 4.9, 0.02, 0.4, 0.1, IRON);
      s.box([-4.1, 5, 0], [4.1, 5.16, 0.75], IRON);                                                      // a small roof keeps the rain off
      s.box([-3.9, 4.94, 0.3], [3.9, 5, 0.42], color, { kind: KIND.SHINE, power: 1.1 });
      s.face(-3.9, 0.1, 0.26, 7.8, 4.8, KIND.LAMPS, [left, top, cw, ch]);
    }
    cells.length = Math.min(known.size, ACROSS * DOWN);
    shown.screens.length = 0;
    screens.shape(s);
  }

  /** A strip of paper with a little slack, printed on both sides, between two reels. */
  function shapeTape() {
    const s = new Shapes(THREE), dots = ROW / TAPE.high, steps = 14;
    for (const prop of app.props.all(PROP.tape)) {
      const half = (prop.data?.length ?? 24) / 2, mid = TAPE.high / 2, sag = x => -0.42 * (1 - (x / half) ** 2), lean = x => 0.1 * Math.sin(x / half * 5);
      s.at(prop);
      for (let i = 0; i < steps; i++) {
        const a = -half + 0.5 + (half * 2 - 1) * i / steps, b = -half + 0.5 + (half * 2 - 1) * (i + 1) / steps, ya = sag(a), yb = sag(b), za = lean(a), zb = lean(b), h = TAPE.high, u = x => (x + half) * dots, v = x => (half - x) * dots;
        s.quad([[a, ya, za + 0.01], [b, yb, zb + 0.01], [b, yb + h, zb + 0.01], [a, ya + h, za + 0.01]], KIND.PAPER, { pix: [[u(a), 1], [u(b), 1], [u(b), 0], [u(a), 0]] });
        s.quad([[b, yb, zb - 0.01], [a, ya, za - 0.01], [a, ya + h, za - 0.01], [b, yb + h, zb - 0.01]], KIND.PAPER, { pix: [[v(b), 1], [v(a), 1], [v(a), 0], [v(b), 0]] });
      }
      for (const x of [-half + 0.35, half - 0.35]) {
        s.drum(x, mid - 0.1, -0.78, -0.66, 0.95, BRASS); s.drum(x, mid - 0.1, 0.66, 0.78, 0.95, BRASS);
        s.drum(x, mid - 0.1, -0.66, 0.66, 0.42, '#d9c7a0', 10); s.drum(x, mid - 0.1, -0.9, 0.9, 0.12, IRON, 6);
      }
      s.box([-half - 0.1, mid + 1.0, -0.12], [half + 0.1, mid + 1.14, 0.12], PLUM);
      for (let x = -half + 2; x < half - 1; x += 3) s.box([x - 0.09, mid + 0.86, -0.09], [x + 0.09, mid + 1.0, 0.09], '#ffd27a', { kind: KIND.SHINE, power: 2 });
    }
    tape.shape(s);
  }

  // ── what they show ──────────────────────────────────────────────────────
  const lines = () => (state(STATE.news) ?? []).slice(0, NEWS_MAX);
  /** The own name first, then what is said to everybody, then the latest news. until: when to look again. */
  function wordsOfSign() {
    const at = now(), said = state(STATE.sign);
    if (own && own.until > at) return { text: own.text, sub: own.sub, big: true, until: own.until };
    if (said && said.until > at) return { text: said.text, sub: said.sub, big: true, until: said.until };
    const [first] = lines();
    return first ? { text: first.text, sub: 'News', big: false } : QUIET;
  }
  function paintTheSign() {
    const words = wordsOfSign(), key = `${words.text}|${words.sub}|${words.big}`;
    clearTimeout(timer);
    if (words.until) timer = setTimeout(change, Math.min(60000, words.until - now() + 60));
    if (key === shown.sign) return;
    shown.sign = key;
    paintSign(sign.pen, sign.canvas.width, sign.canvas.height, words);
    sign.painted();
  }

  function paintScreens() {
    const data = { news: lines(), scores: state(STATE.scores) ?? [], worlds: state(WORLDS_STATE) ?? [], pictures }, [cw, ch] = CELL;
    let any = false;
    cells.forEach((cell, i) => {
      const list = data[cell.show] ?? [], item = list.length ? list[cell.n % list.length] : null;
      if (cell.show === 'worlds' && item) ask(item.id);
      const key = JSON.stringify([cell, item, cell.show === 'worlds' && !!pictures.get(item?.id)?.image]);
      if (shown.screens[i] === key) return;
      shown.screens[i] = key;
      paintScreen(screens.pen, (i % ACROSS) * cw, Math.floor(i / ACROSS) * ch, cw, ch, cell, data);
      any = true;
    });
    if (any) screens.painted();
  }
  /** The picture of a world comes from the module that takes them. Until then its name fills the screen. */
  async function ask(id) {
    const known = pictures.get(id), worlds = app.tryUse('worlds');
    if (typeof worlds?.thumb !== 'function' || (known && (known.image || performance.now() < known.again))) return;
    const entry = { image: null, again: performance.now() + RETRY_MS };
    pictures.set(id, entry);
    try {
      const image = new Image();
      image.src = await worlds.thumb(id);
      await image.decode();
      const small = document.createElement('canvas');                       // the address may be given back at any time, the dots stay
      small.width = CELL[0] * 2; small.height = Math.round(CELL[0] * 2 * image.naturalHeight / image.naturalWidth) || CELL[1] * 2;
      small.getContext('2d').drawImage(image, 0, 0, small.width, small.height);
      entry.image = small;
      change();
    } catch (err) { app.log.debug('No picture for the screen:', err?.message ?? err); }
  }

  function paintTheTape() {
    const news = lines().map(n => n.text), texts = news.length ? news : ['No news yet. You\'ve got next.', 'Light a world, and the whole city reads it here.'], key = texts.join('|');
    if (key === shown.tape) return;
    shown.tape = key;
    ({ total, starts } = paintTape(tape.pen, LONG, ROW * ROWS, ROW, texts));
    tape.uniforms.uTotal.value = total;
    shiftAt = now();
    tape.painted();
  }

  // ── every frame ─────────────────────────────────────────────────────────
  function frame() {
    if (laid) { laid = false; shapeSign(); shapeScreens(); shapeTape(); dirty = true; }
    if (dirty) { dirty = false; paintTheSign(); paintScreens(); paintTheTape(); }
    const still = calm(), t = now() - shiftAt;
    sign.uniforms.uChase.value = still ? 0 : 1.5;
    // The newest line comes in first at the right end, whatever was running before.
    tape.uniforms.uShift.value = still ? (starts.length ? starts[Math.floor(Math.max(0, t) / CALM_MS) % starts.length] : 0) : (total * 8 - 180 + t / 1000 * TAPE.speed * ROW / TAPE.high) % total;
  }
  const change = () => { dirty = true; };
  const MINE = new Set([PROP.greatSign, PROP.screen, PROP.tape]), WORDS = new Set([STATE.news, STATE.sign, STATE.scores, WORLDS_STATE]);
  app.bus.on('state', ({ key }) => { if (live && WORDS.has(key)) change(); });
  for (const evt of ['prop:add', 'prop:remove', 'prop:update']) app.bus.on(evt, ({ prop }) => { if (live && MINE.has(prop.type)) laid = true; });

  function enter() {
    const { w, h, lamp } = SIGN;
    let gone = false;
    live = true;
    fontsReady().then(() => {
      if (gone) return;
      sign = createBoard(app, { name: 'sign', width: (w - 2) / lamp, height: (h - 2) / lamp });
      screens = createBoard(app, { name: 'screens', width: CELL[0] * ACROSS, height: CELL[1] * DOWN });
      tape = createBoard(app, { name: 'tape', width: LONG, height: ROW * ROWS });
      tape.uniforms.uRow.value = ROW;
      laid = true;
      off = app.engine.onUpdate(frame, ORDER.FX);
    });
    return () => {
      gone = true; live = false;
      off?.(); off = null;
      clearTimeout(timer);
      for (const b of [sign, screens, tape]) b?.dispose();
      sign = screens = tape = own = null;
      cells = [];
      shown.sign = shown.tape = ''; shown.screens = [];
    };
  }

  return {
    enter,
    /** Shows words on the great sign that only this person reads. */
    greet(text, sub, ms) { own = { text, sub, until: now() + ms }; change(); },
    /** For tests: how often each texture went to the graphics card, and what stands on the sign. */
    get _state() { return { uploads: [sign, screens, tape].map(b => b?.uploads ?? 0), sign: shown.sign, tape: shown.tape, screens: [...shown.screens], calls: [sign, screens, tape].filter(b => b?.mesh.visible).length }; },
  };
}
