// Who is ahead, in which round, and how long still: as a line at the top of the screen, and on the big boards over the Ring and the Lot. Owner: W15.4.
import { MARK, STATE } from '../../shared/ids.js';
import { BOARD_PROP, RULES } from '../../shared/defs/rings.js';
import { SCREEN, SIGN, TIGHT, TINT, fit } from './models.js';

const WATCH = 34;                          // metres from the middle within which somebody watches, half the size of the place added for the Lot
const FACE = [8.4, 3.9], FOOT = 3.7, PX = 128;          // metres of the lit face, metres below it, canvas pixels per metre

/** 83000 -> '1:23'. Counts like a clock in an arcade: the last second is still a second. */
export const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** ms on the clock of a match, now. It stands still while somebody's line is broken. */
export const timeLeft = (m, now) => (m.until ? m.until - now : m.left);
/** One short line about what is going on. me: the side of whoever reads it, or null. */
export function headline(m, me = null) {
  const names = m.sides.map(s => s.name), of = side => names[side === 'ember' ? 0 : 1];
  if (m.phase === 'over') return m.why === 'cancelled' ? 'No result' : m.winner ? (me ? (m.winner === me ? 'You win' : `${of(m.winner)} wins`) : `${of(m.winner)} wins`) : m.machine && m.why === 'left' ? 'Stopped' : 'A draw';
  if (m.waits) return `Waiting for ${m.waits.name}`;
  if (m.phase === 'round') return m.last?.side ? (me === m.last.side ? 'Your round' : `Round to ${of(m.last.side)}`) : 'Nobody gets this round';
  if (m.extra) return 'The next point wins';
  if (m.machine) return m.kind === 'duel' ? `Round ${m.round}, against a machine` : `To ${m.to}, against machines`;
  return m.kind === 'duel' ? `Round ${m.round}` : m.kind === 'lamp' ? `Three lamps, to ${m.to}` : `Lights out, to ${m.to}`;
}

export function boards(arena) {
  const { app } = arena, { h } = app.ui, stateOf = place => app.store.get('state')?.[STATE[place]] ?? null;

  // ── the big board ───────────────────────────────────────────────────────
  function paint(g, w, hh, place, s, now) {
    const m = s?.match;
    g.fillStyle = '#090b16'; g.fillRect(0, 0, w, hh);
    g.textBaseline = 'middle'; g.textAlign = 'center';
    const line = (text, font, px, x, y, wide, color) => { g.fillStyle = color; fit(g, text, font, px, wide); g.fillText(text, x, y); };
    if (!m) {
      const [a] = s?.list ?? [];
      line(place === 'ring' ? 'THE RING' : 'THE LOT', SIGN, 120, w / 2, hh * 0.2, w * 0.9, place === 'ring' ? TINT.ember : TINT.teal);
      if (a) {
        line(`${a.name} waits`.toUpperCase(), TIGHT, 120, w / 2, hh * 0.52, w * 0.9, TINT.paper);
        line(a.stake ? `${a.stake} COINS EACH` : "YOU'VE GOT NEXT", SCREEN, 110, w / 2, hh * 0.8, w * 0.9, TINT.bulb);
      } else if (s?.top?.length) {
        s.top.forEach((t, i) => {
          const y = hh * (0.47 + i * 0.2);
          g.textAlign = 'left'; line(`${i + 1}  ${t.name}`, TIGHT, 84, w * 0.12, y, w * 0.5, i ? TINT.dim : TINT.paper);
          g.textAlign = 'right'; line(t.score === 1 ? '1 WIN' : `${t.score} WINS`, SCREEN, 92, w * 0.88, y, w * 0.28, TINT.bulb);
        });
        g.textAlign = 'center';
      } else {
        line("YOU'VE GOT NEXT", SCREEN, 130, w / 2, hh * 0.55, w * 0.9, TINT.bulb);
        line(place === 'ring' ? 'First to two rounds' : 'Two sides, three lamps', TIGHT, 76, w / 2, hh * 0.82, w * 0.9, TINT.dim);
      }
      return;
    }
    // two halves in the colours of the sides, the score as large as it gets
    [[0, TINT.ember], [1, TINT.teal]].forEach(([i, hue]) => {
      const side = m.sides[i], x = i ? w * 0.81 : w * 0.19, lost = m.phase === 'over' && m.winner && m.winner !== (i ? 'teal' : 'ember');
      g.globalAlpha = lost ? 0.4 : 1;
      g.fillStyle = hue; g.fillRect(i ? w * 0.63 : 0, 0, w * 0.37, hh * 0.27);
      line(side.name.toUpperCase(), TIGHT, 92, x, hh * 0.145, w * 0.33, TINT.ink);
      line(String(side.score), SIGN, 230, x, hh * 0.58, w * 0.34, hue);
      g.globalAlpha = 1;
    });
    const text = headline(m).toUpperCase(), fresh = m.phase === 'play' || m.waits;
    line(m.phase === 'over' ? 'END' : m.phase === 'round' ? '...' : m.phase === 'count' ? 'READY' : clock(timeLeft(m, now)), SCREEN, 170, w / 2, hh * 0.42, w * 0.25, m.waits ? TINT.dim : '#c8fff2');
    if (m.stake) line(`${m.stake * m.sides.reduce((n, x) => n + x.people.length, 0)} COINS`, SCREEN, 64, w / 2, hh * 0.13, w * 0.24, TINT.bulb);
    if (m.lamps) m.lamps.forEach((l, i) => { g.beginPath(); g.arc(w / 2 + (i - 1) * 74, hh * 0.66, 25, 0, Math.PI * 2); g.fillStyle = l.side ? TINT[l.side] : '#3a3850'; g.fill(); });
    line(text, TIGHT, fresh ? 74 : 88, w / 2, hh * 0.89, w * 0.94, TINT.paper);
  }
  app.props.model(BOARD_PROP, {
    build(kit, data) {
      const { THREE } = kit, [w, hh] = FACE, y = FOOT + hh / 2, steel = kit.mat({ color: '#2b2d38', rough: 0.4, metal: 0.5 }), lamp = kit.mat({ color: '#ffe2a6', glow: true, glowPower: 1.8 }), body = kit.group();
      for (const x of [-3.6, 3.6]) body.add(kit.box(0.34, FOOT, 0.34, steel, [x, FOOT / 2, -0.1]), kit.box(0.9, 0.16, 0.9, steel, [x, 0.08, -0.1]));
      for (const s of [-1, 1]) body.add(kit.tube([[s * 3.6, 0.5, -0.1], [-s * 3.6, FOOT - 0.3, -0.1]], 0.05, steel));
      body.add(kit.box(w + 0.5, hh + 0.5, 0.4, steel, [0, y, -0.12]), kit.box(w + 0.7, 0.16, 0.7, kit.mat({ color: data.place === 'ring' ? TINT.ember : TINT.teal, rough: 0.35 }), [0, y + hh / 2 + 0.3, 0]));
      for (let i = 0; i <= 14; i++) body.add(kit.ball(0.07, lamp, [(i / 14 - 0.5) * (w + 0.2), y - hh / 2 - 0.13, 0.11]), kit.ball(0.07, lamp, [(i / 14 - 0.5) * (w + 0.2), y + hh / 2 + 0.13, 0.11]));
      const canvas = document.createElement('canvas'); canvas.width = Math.round(w * PX); canvas.height = Math.round(hh * PX);
      const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), kit.mat({ map, rough: 0.35, glow: '#ffffff', glowPower: 0.85, own: true }));
      face.position.set(0, y, 0.09);
      const view = kit.group(kit.join(body), face);
      view.userData = { reach: 12, canvas, g: canvas.getContext('2d'), map, s: null, sec: -1 };
      return view;
    },
    update(view, prop) {
      const u = view.userData, s = stateOf(prop.data.place), now = arena.now(), sec = s?.match?.phase === 'play' ? Math.ceil(timeLeft(s.match, now) / 1000) : 0;
      if (u.s === s && u.sec === sec) return;
      u.s = s; u.sec = sec;
      paint(u.g, u.canvas.width, u.canvas.height, prop.data.place, s, now);
      u.map.needsUpdate = true;
    },
    dispose(view) { view.userData.map.dispose(); },
  });

  // ── the line at the top ─────────────────────────────────────────────────
  const el = {};
  let shown = null, sec = -1, match = null;
  const half = cls => { const e = { name: h('b'), pips: h('span.arena-ring-pips', { 'aria-hidden': 'true' }), score: h('strong') }; e.box = h(`div.arena-ring-side.is-${cls}`, null, e.name, e.pips, e.score); return e; };
  const hud = app.ui.hud({ id: 'arena.ring.score', slot: 'top', order: 10, mount(root) {
    el.ember = half('ember'); el.teal = half('teal'); el.time = h('span.arena-ring-time'); el.line = h('span.arena-ring-line'); el.lamps = h('span.arena-ring-lamps', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
    root.append(el.root = h('section.arena-ring-score', { 'aria-label': 'Score' }, el.ember.box, h('div.arena-ring-mid', null, el.time, el.lamps, el.line), el.teal.box));
  } });
  hud.show(false);

  /** The match we fight in or stand close to, as [place, match], or null. */
  function current() {
    const me = arena.me();
    for (const place of ['ring', 'lot']) {
      const m = stateOf(place)?.match;
      if (!m) continue;
      if (me.bout === m.bout) return [place, m];
      const c = app.store.get('world')?.marks?.[MARK[place]]?.[0];
      if (!me.bout && c && Math.hypot(app.player.x - c.x, app.player.z - c.z) < WATCH + (place === 'lot' ? 16 : 0)) return [place, m];
    }
    return null;
  }
  function draw(m) {
    const mine = arena.me().bout === m.bout ? arena.me().side : null;
    ['ember', 'teal'].forEach((side, i) => {
      const e = el[side], s = m.sides[i];
      e.name.textContent = mine === side && m.kind === 'duel' ? 'You' : s.name;
      e.box.classList.toggle('is-mine', mine === side); e.box.classList.toggle('is-out', m.phase === 'over' && !!m.winner && m.winner !== side);
      e.score.textContent = m.kind === 'duel' ? '' : String(s.score); e.score.hidden = m.kind === 'duel';
      e.pips.hidden = m.kind !== 'duel';
      if (m.kind === 'duel') e.pips.replaceChildren(...Array.from({ length: RULES.best }, (_, n) => h('i', { class: n < s.score ? 'is-won' : '' })));
      e.box.setAttribute('aria-label', `${s.name}: ${s.score}`);
    });
    el.line.textContent = headline(m, mine);
    el.lamps.hidden = !m.lamps;
    m.lamps?.forEach((l, i) => { el.lamps.children[i].className = l.side ? `is-${l.side}` : ''; });
  }
  app.engine.onUpdate(() => {
    const now = arena.now(), s = app.store.get('state'), ring = s?.[STATE.ring], lot = s?.[STATE.lot];
    const found = ring?.match || lot?.match ? current() : null, m = found?.[1] ?? null;
    if (m !== match) { match = m; if (!!m !== shown) { shown = !!m; hud.show(shown); } if (m) draw(m); sec = -1; }
    if (!m) return;
    const t = m.phase === 'play' ? Math.ceil(timeLeft(m, now) / 1000) : -2;
    if (t === sec) return;
    sec = t;
    el.time.textContent = t < 0 ? '' : clock(t * 1000);
    el.time.hidden = t < 0;
    el.time.classList.toggle('is-short', t >= 0 && t <= 10);
  }, 700);
  app.bus.on('world:leave', () => { match = null; shown = false; hud.show(false); });
  return { current };
}
