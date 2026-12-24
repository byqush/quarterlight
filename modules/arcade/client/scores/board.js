// The lit boards on the walls: all eight top lines, or the table of one game. Three draw calls, painted again only when a line on them has changed. Owner: W16.4.
import { MSG, PROP, STATE } from '../../shared/ids.js';
import { GAMES, gameOf } from '../../shared/games/index.js';
import { points } from '../lib.js';
import { INK, print, whenFonts } from './plates.js';

const W = 2.4, H = 1.6, PX = 440;      // metres, canvas pixels per metre
const NEAR = 40;                       // metres from which on a board asks for its lines
const RETRY_MS = 5000;

export function createBoards(arcade, open) {
  const { app } = arcade, { THREE } = app.engine;
  const stateOf = key => app.store.get('state')?.[key] ?? null;

  function ground(g, w, h) {
    g.fillStyle = INK.well; g.fillRect(0, 0, w, h);
    g.fillStyle = '#12162b';
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1);
  }
  /** Rank or title, three letters and a score, as large as the row allows. */
  function row(g, w, y, tall, { left, leftColor, initials, score, color, back, wide = 0.5 }) {
    if (back) { g.fillStyle = back; g.fillRect(w * 0.03, y - tall * 0.47, w * 0.94, tall * 0.94); }
    print(g, left, w * 0.055, y, tall * 0.86, leftColor, { wide: w * wide });
    print(g, initials, w * 0.69, y + tall * 0.02, tall * 0.9, color, { align: 'right' });
    print(g, points(score), w * 0.945, y, tall * 0.9, color, { align: 'right', wide: w * 0.24 });
  }
  function paintAll(g, w, h, tops) {
    ground(g, w, h);
    print(g, 'THE BEST OF THE HOUSE', w / 2, h * 0.085, h * 0.098, INK.bulb, { font: 'Bungee', weight: 400, align: 'center', wide: w * 0.92 });
    const tall = h * 0.82 / GAMES.length;
    GAMES.forEach((game, i) => {
      const top = tops?.[game.id] ?? { initials: 'IDA', score: game.ida, ida: true };
      row(g, w, h * 0.165 + tall * (i + 0.5), tall, { left: game.title, leftColor: game.color, initials: top.initials, score: top.score, color: top.ida ? INK.bulb : INK.phosphor, back: i % 2 ? null : '#151a30' });
    });
  }
  function paintOne(g, w, h, game, data) {
    const mine = app.store.get('me')?.id, ever = (data?.ever ?? [{ rank: 1, initials: 'IDA', score: game.ida, ida: true }]).slice(0, 5), best = data?.today[0], tall = h * 0.125;
    ground(g, w, h);
    print(g, game.title, w / 2, h * 0.1, h * 0.125, game.color, { font: 'Bungee', weight: 400, align: 'center', wide: w * 0.92 });
    ever.forEach((e, i) => row(g, w, h * 0.185 + tall * (i + 0.5), tall, { left: `${e.rank}`, leftColor: INK.dim, initials: e.initials, score: e.score, color: e.userId && e.userId === mine ? INK.teal : e.ida ? INK.bulb : INK.paper, back: i % 2 ? null : '#151a30', wide: 0.2 }));
    if (ever.length < 5) print(g, 'YOU\'VE GOT NEXT', w / 2, h * 0.185 + tall * ((ever.length + 5) / 2), tall * 0.8, '#6d6480', { font: 'VT323', weight: 400, align: 'center' });
    g.fillStyle = game.color2; g.fillRect(w * 0.03, h * 0.835, w * 0.94, h * 0.135);
    print(g, best ? 'TODAY' : 'NOBODY YET TODAY', w * 0.055, h * 0.905, h * 0.11, INK.dark);
    if (best) { print(g, best.initials, w * 0.69, h * 0.907, h * 0.115, INK.dark, { align: 'right' }); print(g, points(best.score), w * 0.945, h * 0.905, h * 0.115, INK.dark, { align: 'right', wide: w * 0.24 }); }
  }

  function draw(view) {
    const { g, canvas, map, game, data, tops } = view.userData;
    whenFonts(() => { if (game) paintOne(g, canvas.width, canvas.height, game, data); else paintAll(g, canvas.width, canvas.height, tops); map.needsUpdate = true; });
  }
  async function ask(u, view, turn) {
    u.busy = true;
    try { u.data = await app.net.request(MSG.tables, { game: u.game.id }); u.turn = turn; if (!u.gone) draw(view); } catch { u.later = performance.now() + RETRY_MS; } finally { u.busy = false; }
  }

  app.props.model(PROP.table, {
    build(kit, data) {
      const wood = kit.mat({ color: '#5a2a3a', rough: 0.5 }), trim = kit.mat({ color: '#c0913f', rough: 0.5 }), lamp = kit.mat({ color: '#ffd98f', glow: true, glowPower: 1.2 }), body = kit.group();
      body.add(kit.box(W, H, 0.07, wood, [0, H / 2, 0.035]));
      for (const s of [-1, 1]) body.add(kit.box(W, 0.1, 0.13, trim, [0, H / 2 + s * (H / 2 - 0.05), 0.075]), kit.box(0.1, H - 0.18, 0.13, trim, [s * (W / 2 - 0.05), H / 2, 0.075]));
      for (let i = 0; i < 15; i++) for (const s of [-1, 1]) body.add(kit.ball(0.021, lamp, [(i / 14 - 0.5) * (W - 0.1), H / 2 + s * (H / 2 - 0.05), 0.147]));
      for (let i = 1; i < 9; i++) for (const s of [-1, 1]) body.add(kit.ball(0.021, lamp, [s * (W / 2 - 0.05), 0.05 + i * (H - 0.1) / 9, 0.147]));
      const canvas = document.createElement('canvas'), w = W - 0.2, h = H - 0.2;
      canvas.width = Math.round(w * PX); canvas.height = Math.round(h * PX);
      const map = new THREE.CanvasTexture(canvas), face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), app.engine.material({ map, rough: 0.5, glow: '#ffffff', glowPower: 0.75, rim: 0 }));
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      face.position.set(0, H / 2, 0.08); face.castShadow = false;
      const view = kit.group(kit.join(body), face);
      view.userData = { g: canvas.getContext('2d'), canvas, map, game: gameOf(data?.game), data: null, tops: stateOf(STATE.tops), turn: 0, busy: false, later: 0, gone: false };
      draw(view);
      return view;
    },
    update(view, prop) {
      const u = view.userData;
      if (!u.game) { const tops = stateOf(STATE.tops); if (tops && tops !== u.tops) { u.tops = tops; draw(view); } return; }
      const turn = stateOf('arcade.lines')?.[u.game.id] ?? 1;
      if (turn === u.turn || u.busy || performance.now() < u.later) return;
      const at = app.engine.camera.position;
      if (Math.hypot(at.x - prop.x, at.z - prop.z) < NEAR) ask(u, view, turn);
    },
    data(view, prop) { const u = view.userData; u.game = gameOf(prop.data.game); u.data = null; u.turn = 0; u.tops = stateOf(STATE.tops); draw(view); },
    dispose(view) { view.userData.gone = true; view.userData.map.dispose(); },
    use: prop => open(prop.data.game),
  });
}
