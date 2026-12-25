// The game cabinet and the best list: the two things that speak in words. Their pictures are painted again only when the words change.
import { lightOf } from '../gadgets.js';
import { ASH, BRASS, BULB, INK, INK_HI, PAPER, ROSE, TEAL, glass, line, paint, picture, plain, put, quad, shine } from './parts.js';
import { clock, points, said } from './now.js';

const LOOK_MS = 0.2;                     // seconds between two looks at what the screen should say
const READ = 26;                         // metres
const PHOSPHOR = '#8ff5df', GLASS = '#071512';
const SIDE = [[-0.42, 0], [0.3, 0], [0.3, 0.8], [0.42, 0.88], [0.42, 0.99], [0.04, 1.13], [0.1, 1.68], [0.28, 1.8], [0.28, 2.08], [-0.42, 2.08]];   // the outline from the side: z, y

const dark = (kit, color, k) => `#${new kit.THREE.Color(color).multiplyScalar(k).getHexString()}`;

// ── the cabinet ───────────────────────────────────────────────────────────
function side(kit, x, color) {
  const { THREE } = kit, shape = new THREE.Shape(SIDE.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
  g.rotateY(-Math.PI / 2);                                         // the outline lies in z and y now, its thickness along x
  g.translate(x, 0, 0);
  const parts = [new THREE.Mesh(g, paint(kit, color))], brass = paint(kit, BRASS);
  for (let i = 1; i < SIDE.length - 1; i++) {                      // the brass moulding along the front
    const [z0, y0] = SIDE[i], [z1, y1] = SIDE[i + 1], l = Math.hypot(z1 - z0, y1 - y0);
    parts.push(put(kit.box(0.062, 0.016, l + 0.012, brass, undefined, plain), [x - 0.025, (y0 + y1) / 2, (z0 + z1) / 2], [-Math.atan2(y1 - y0, z1 - z0), 0, 0]));
  }
  return parts;
}

function buildCabinet(kit, data, prop) {
  const color = data.color ?? '#ff7a3d', ink = paint(kit, INK), hi = paint(kit, INK_HI), brass = paint(kit, BRASS), steel = paint(kit, '#8f94a1'), low = dark(kit, color, 0.5);
  const parts = [...side(kit, -0.41, color), ...side(kit, 0.46, color),
    kit.box(0.82, 0.8, 0.66, ink, [0, 0.42, -0.06], plain), kit.box(0.82, 1.28, 0.34, ink, [0, 1.44, -0.24], plain), kit.box(0.82, 0.3, 0.62, ink, [0, 1.93, -0.08], plain),
    put(kit.box(0.82, 0.05, 0.42, hi, undefined, plain), [0, 1.03, 0.2], [0.35, 0, 0]), kit.box(0.82, 0.12, 0.1, ink, [0, 0.93, 0.36], plain),
    kit.box(0.82, 0.1, 0.72, paint(kit, '#14161f'), [0, 0.05, -0.06], plain),
    kit.box(0.34, 0.4, 0.02, hi, [0, 0.45, 0.28]), kit.box(0.38, 0.44, 0.012, brass, [0, 0.45, 0.275], plain),
    kit.box(0.82, 0.05, 0.02, paint(kit, low), [0, 0.74, 0.28], plain),
    put(kit.cyl(0.026, 0.026, 0.12, steel, undefined, 8), [-0.2, 1.14, 0.17], [0.35, 0, 0]), kit.ball(0.05, paint(kit, color), [-0.2, 1.215, 0.2]),
    put(kit.cyl(0.075, 0.085, 0.03, brass, undefined, 16), [0.14, 1.075, 0.2], [0.35, 0, 0])];
  for (const x of [-0.07, 0.07]) parts.push(kit.box(0.022, 0.09, 0.02, brass, [x, 0.52, 0.292], plain), kit.box(0.05, 0.05, 0.02, paint(kit, '#0b0d14'), [x, 0.36, 0.292], plain));
  for (const y of [1.79, 2.07]) parts.push(kit.box(0.82, 0.022, 0.03, brass, [0, y, 0.235], plain));
  const face = picture(kit, 384, 512), button = glass(kit, ROSE, 1.2);
  const cap = put(kit.cyl(0.058, 0.062, 0.05, button, undefined, 16), [0.14, 1.1, 0.21], [0.35, 0, 0]);
  // marquee and screen are two faces on one picture: one draw call
  const faces = kit.join(kit.group(
    quad(kit, face.mat, [[-0.4, 1.8, 0.236], [0.4, 1.8, 0.236], [0.4, 2.06, 0.236], [-0.4, 2.06, 0.236]], [0, 0.75, 1, 1]),
    quad(kit, face.mat, [[-0.36, 1.16, -0.03], [0.36, 1.16, -0.03], [0.36, 1.72, 0.0], [-0.36, 1.72, 0.0]], [0, 0, 1, 0.74])));
  const body = kit.group(kit.join(kit.group(...parts)), faces, cap);
  body.userData = { face, button, cap, wait: 0, color, off: null, lit: '' };
  face.show('first', (pen, w, h) => draw(pen, w, h, { title: data.title ?? 'MY GAME', color, lines: [[prop ? '' : 'PLAY ME', 62]] }));
  return body;
}

/** lines: [[text, size, colour?], ...] from top to bottom. */
function draw(pen, w, h, { title, color, lines }) {
  const top = h * 0.25;
  const paper = pen.createLinearGradient(0, 0, 0, top);
  paper.addColorStop(0, color); paper.addColorStop(1, '#fff0c8');
  pen.fillStyle = '#2a1408'; pen.fillRect(0, 0, w, top);
  pen.fillStyle = paper; pen.fillRect(7, 7, w - 14, top - 14);
  line(pen, title.toUpperCase(), w / 2, top / 2 + 3, 58, w - 44, '#1a0d08', { font: 'Bungee' });
  pen.fillStyle = GLASS; pen.fillRect(0, top, w, h - top);
  const glow = pen.createRadialGradient(w / 2, h * 0.62, 20, w / 2, h * 0.62, w * 0.7);
  glow.addColorStop(0, '#12403a'); glow.addColorStop(1, GLASS);
  pen.fillStyle = glow; pen.fillRect(0, top + 6, w, h - top - 6);
  let y = top + (h - top - lines.reduce((n, l) => n + l[1], 0)) / 2;
  for (const [text, size, tint = PHOSPHOR] of lines) { y += size / 2; line(pen, text, w / 2, y, size, w - 40, tint); y += size / 2; }
  pen.fillStyle = 'rgba(0, 0, 0, 0.2)';
  for (let row = top + 8; row < h; row += 5) pen.fillRect(0, row, w, 2);
}

/** What the screen of a cabinet says at this moment. */
function words(game, state, t, id) {
  const left = ms => Math.max(0, Math.ceil(ms / 1000)), { best, unit } = state;
  if (game?.waits) return [[(game.players[0]?.name ?? '').toUpperCase(), 72, BULB], [game.players.length === 1 ? 'IS WAITING' : 'AND OTHERS WAIT', 54], [Math.floor(t / 700) % 3 ? `${game.waits} MORE TO PLAY` : ' ', 50]];
  if (game?.phase === 'lobby') return [['STARTS IN', 50], [String(left(game.t0 - t)), 150, BULB], [game.players.length === 1 ? '1 PLAYER' : `${game.players.length} PLAYERS`, 50]];
  if (game?.phase === 'over') {
    const names = game.players.filter(p => game.wins?.ids.includes(p.id)).map(p => p.name.toUpperCase());
    return names.length ? [[game.wins.tie ? 'A TIE' : 'WINNER', 56, BULB], ...names.slice(0, 3).map(n => [n, 72])] : [['GAME OVER', 72, BULB], ['ONCE MORE?', 52]];
  }
  if (game?.phase === 'on' && game.kind !== 'run') {
    const big = game.endsAt ? clock(game.endsAt - t, 0) : clock(t - game.t0, 0);
    if (game.teams) return [[big, 90, BULB], [`EMBER ${game.teams.a}`, 60, '#ff935f'], [`TEAL ${game.teams.b}`, 60, TEAL]];
    const top = [...game.players].sort((a, b) => (b.points ?? 0) - (a.points ?? 0)).slice(0, 3);
    return [[big, 90, BULB], ...(game.kind === 'together' ? [[game.goal ? `${game.total} OF ${game.goal}` : 'TOGETHER', 60]] : top.map(p => [`${p.name.toUpperCase()}  ${p.points ?? 0}`, 48]))];
  }
  const on = game?.players.filter(p => p.state === 'run').length ?? 0, prompt = [Math.floor(t / 700) % 3 ? "YOU'VE GOT NEXT" : ' ', 50, BULB];
  if (best) return [['TO BEAT', 46], [said(best.u ?? unit, best.s).toUpperCase(), 94, PAPER], [best.name.toUpperCase(), 52], on ? [on === 1 ? '1 IS RUNNING' : `${on} ARE RUNNING`, 46] : prompt];
  return [['NOBODY YET', 74], ['BE THE FIRST', 52], on ? [on === 1 ? '1 IS RUNNING' : `${on} ARE RUNNING`, 46] : prompt];
}

export function cabinet(app, tools, now) {
  function label(id) {
    const p = app.props.get(id), game = now.games.get(id), title = p?.data.title ?? 'the game', { mine } = now, me = mine.id === id ? mine.me : null;
    if (game?.waits) return !me ? `Join ${game.players[0]?.name ?? 'the others'} at ${title}` : game.players.length === 1 ? 'Play alone' : 'Start now';
    if (game?.phase === 'lobby') return me ? 'I am ready' : `Join ${title}, ${Math.max(0, Math.ceil((game.t0 - app.net.now()) / 1000))} s left`;
    if (p?.data.kind === 'run') return me ? 'Start again' : `Play ${title}`;
    if (game?.phase === 'on' && game.kind === 'together' && !me && !game.players.some(q => q.state === 'home')) return `Join ${title}`;
    if (game?.phase === 'on' || game?.phase === 'over') return 'Play in the next round';
    return `Play ${title}`;
  }
  /** Is there anything E could do here right now? */
  function idle(id) {
    const game = now.games.get(id), me = now.mine.id === id ? now.mine.me : null;
    if (!game || game.kind === 'run') return false;
    return game.phase === 'lobby' ? !!me && (!!me.set || (game.waits > 0 && !game.alone)) : (!!me && me.state !== 'out' && game.phase === 'on') || !!game.waiting?.includes(now.myId);
  }
  tools.gadgets.model('logic:game', {
    build: buildCabinet,
    place(body, prop) {
      body.userData.off?.();
      const s = Math.sin(prop.yaw), c = Math.cos(prop.yaw), k = prop.scale || 1;
      body.userData.off = app.interact.add({
        id: `logic.cabinet.${prop.id}`, at: [prop.x + s * 0.3 * k, prop.y + 1.25 * k, prop.z + c * 0.3 * k], range: 3.2 + k * 0.4, label: () => label(prop.id), enabled: () => app.player.mode !== 'seat' && !idle(prop.id),
        async run() {                    // whoever plays has empty hands: while building the keys of the game are asleep
          body.userData.press = 1;
          app.audio.play('coin:insert', { at: [prop.x, prop.y + 1, prop.z] });
          try { await app.props.use(prop.id); tools.away?.(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
        },
      });
    },
    dispose(body) { body.userData.off?.(); },
    update(body, prop, state, dt, t) {
      const u = body.userData, game = now.games.get(prop.id);
      u.press = Math.max(0, (u.press ?? 0) - dt * 4);
      u.cap.position.y = 1.1 - u.press * 0.022;
      const asks = !game || game.phase === 'idle' || game.phase === 'lobby' || game.kind === 'run';
      shine(u.button, asks ? (Math.sin(t * (game?.phase === 'lobby' ? 9 : 3.2)) > -0.2 ? 1.7 : 0.35) : 0.15, asks ? ROSE : ASH);
      u.wait -= dt;
      if (u.wait > 0) return;
      u.wait = LOOK_MS;
      if (Math.hypot(app.player.x - prop.x, app.player.z - prop.z) > READ && u.lit) return;
      const lines = words(game, state, app.net.now(), prop.id), title = prop.data.title;
      u.lit = 'on';
      u.face.show(JSON.stringify([title, lines]), (pen, w, h) => draw(pen, w, h, { title, color: u.color, lines }));
    },
  });
}

// ── the best list ─────────────────────────────────────────────────────────
function buildList(kit, data, prop) {
  const ink = paint(kit, INK), brass = paint(kit, BRASS), parts = [kit.box(2.36, 2.96, 0.1, ink, [0, 1.5, 0.05])];
  for (const x of [-1.17, 1.17]) parts.push(kit.box(0.05, 3, 0.15, brass, [x, 1.5, 0.075]));
  for (const y of [0.025, 2.3, 2.975]) parts.push(kit.box(2.34, 0.05, 0.15, brass, [0, y, 0.075]));
  const lamp = kit.mat({ color: BULB, glow: BULB, glowPower: 1.7 }), bulbs = [], { THREE } = kit, ball = new THREE.OctahedronGeometry(0.036, 1);
  for (let i = 0; i < 15; i++) for (const y of [2.36, 2.915]) { const m = new THREE.Mesh(ball, lamp); m.position.set(-1.05 + i * 0.15, y, 0.12); bulbs.push(m); }
  const face = picture(kit, 768, 960, 0.8);
  const board = quad(kit, face.mat, [[-1.13, 0.06, 0.104], [1.13, 0.06, 0.104], [1.13, 2.94, 0.104], [-1.13, 2.94, 0.104]]);
  const body = kit.group(kit.join(kit.group(...parts)), kit.join(kit.group(...bulbs)), board);
  body.userData = { face, me: null };
  if (!prop) drawList(face, { title: 'BEST', unit: 'time', rows: [] }, null);
  return body;
}
function drawList(face, { title, unit, rows, cabinet: game }, me) {
  face.show(JSON.stringify([title, unit, rows, game, me]), (pen, w, h) => {
    const row = 118, top = 336;
    pen.fillStyle = '#0a0d1a'; pen.fillRect(0, 0, w, h);
    pen.fillStyle = '#35284f'; pen.fillRect(0, 0, w, 206);
    line(pen, (title ?? 'BEST LIST').toUpperCase(), w / 2, 106, 76, w - 110, BULB, { font: 'Bungee' });
    const name = 'Barlow';
    if (!game) { line(pen, 'Put a game cabinet near this list', w / 2, h * 0.52, 54, w - 100, PAPER, { font: name, weight: 600 }); line(pen, 'and its best results appear here.', w / 2, h * 0.6, 54, w - 100, PAPER, { font: name, weight: 600 }); return; }
    line(pen, unit === 'time' && !rows?.[0]?.u ? 'FASTEST' : 'MOST POINTS', w / 2, 262, 76, w, PHOSPHOR);
    if (!rows?.length) { line(pen, 'Nobody yet.', w / 2, h * 0.5, 104, w - 100, PAPER, { font: name, weight: 700 }); line(pen, 'The first name could be yours.', w / 2, h * 0.61, 66, w - 70, '#c6bdb6', { font: name, weight: 600 }); return; }
    rows.forEach((r, i) => {
      const y = top + i * row + row / 2 - 8, tint = i === 0 ? BULB : PAPER;
      if (r.ids ? r.ids.includes(me) : r.id === me) { pen.fillStyle = '#35284f'; pen.fillRect(24, y - row / 2 + 7, w - 48, row - 14); pen.fillStyle = TEAL; pen.fillRect(24, y - row / 2 + 7, 8, row - 14); }
      line(pen, String(i + 1), 74, y, 80, 60, i === 0 ? BULB : ASH);
      if (r.ids?.length > 1) line(pen, r.name, 128, y, 56, 342, tint, { font: name, weight: 600, align: 'left' });          // one line for all who arrived together
      else { line(pen, r.i, 128, y - 2, 98, 150, tint, { align: 'left' }); line(pen, r.name, 284, y, 46, 186, '#c6bdb6', { font: name, weight: 600, align: 'left' }); }
      line(pen, r.u ? points(r.s) : unit === 'time' ? clock(r.s) : String(r.s), w - 48, y - 2, 92, 230, tint, { align: 'right' });
    });
  });
}
export function list(app, tools, now) {
  tools.gadgets.model('logic:board', {
    build: buildList,
    show(body, prop, state) { if (prop) drawList(body.userData.face, state, now.myId); },
  });
}

/** Light of a colour around something that is on only at times. */
export const emit = (app, id, at, color, power) => app.voxels.emitter(id, at, at ? lightOf(color, power) : undefined);
