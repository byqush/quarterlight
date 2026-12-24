// The table itself: smoked glass and enamel, two beds of lanes side by side, and over them a sign whose screens tell the room what is being played.
// Everybody sees the notes run, because they follow from the song and the clock of the server. Only the players hear them.
import { chart, songOf } from '../../shared/chart.js';
import { TABLE, turnOf } from '../../shared/defs/lanes.js';
import { createBed } from './bed.js';

const INK = '#12131f', EDGE = '#241a38', CHROME = '#7f7b90', TEAL = '#38d6c4', ROSE = '#ff4f7b';
const SCREEN = { w: 1.42, h: 0.34, x: 1024, y: 245 };
const fmt = n => Math.round(n).toLocaleString('en-US');
const cut = (pen, text, wide) => { let s = String(text); while (s.length > 1 && pen.measureText(s).width > wide) s = `${s.slice(0, -2).trimEnd()}.`; return s; };

/** A pair of headphones, for the hook on the post and for the head of whoever plays. The middle of the head is its origin. */
export function buildHeadphones(kit, color = TEAL) {
  const dark = kit.mat({ color: INK, rough: 0.45 }), cup = kit.mat({ color, rough: 0.35 }), out = [], steps = 7;
  for (let i = 0; i < steps; i++) {                              // the band: a few flat links
    const a = Math.PI * (i + 0.5) / steps, link = kit.box(0.098, 0.016, 0.034, dark, [Math.cos(a) * 0.185, 0.02 + Math.sin(a) * 0.2, 0], { bevel: 0 });
    link.rotation.z = a - Math.PI / 2;
    out.push(link);
  }
  for (const s of [-1, 1]) {
    const pad = kit.cyl(0.062, 0.062, 0.05, dark, [s * 0.178, 0, 0], 8), lid = kit.cyl(0.046, 0.054, 0.03, cup, [s * 0.212, 0, 0], 8);
    pad.rotation.z = Math.PI / 2; lid.rotation.z = -s * Math.PI / 2;
    out.push(pad, lid);
  }
  return kit.join(kit.group(out));
}

function body(kit) {
  const [w, h, d] = TABLE.size, { x: bx, w: bw, d: bd } = TABLE.bed, y = TABLE.top;
  const enamel = kit.mat({ color: INK, rough: 0.3 }), wood = kit.mat({ color: EDGE, rough: 0.55 }), chrome = kit.mat({ color: CHROME, rough: 0.22, metal: 0.9 });
  const teal = kit.mat({ color: TEAL, glow: true, glowPower: 1.1 }), rose = kit.mat({ color: ROSE, glow: true, glowPower: 1.0 }), parts = [];
  parts.push(
    kit.box(1.75, 0.08, 0.86, enamel, [0, 0.04, 0]), kit.box(1.56, 0.56, 0.68, wood, [0, 0.36, 0], { bevel: 0.05 }),
    kit.box(w - 0.12, 0.24, d - 0.1, enamel, [0, 0.76, 0], { bevel: 0.06 }), kit.box(w, 0.07, d, enamel, [0, y - 0.035, 0], { bevel: 0.02 }),
  );
  for (const s of [-1, 1]) {
    // the edge the hands rest on, and a line of light under it
    parts.push(kit.box(w - 0.1, 0.03, 0.03, chrome, [0, y - 0.075, s * d / 2], { bevel: 0 }), kit.box(w - 0.4, 0.022, 0.02, s > 0 ? teal : rose, [0, 0.665, s * (d / 2 - 0.045)], { bevel: 0 }));
    // the frame around the lanes: turned with the side
    const x = s * bx;
    parts.push(kit.box(bw + 0.05, 0.012, bd + 0.05, enamel, [x, y + 0.002, 0], { bevel: 0 }));
    for (const e of [-1, 1]) parts.push(kit.box(0.022, 0.03, bd + 0.06, chrome, [x + e * (bw / 2 + 0.018), y + 0.01, 0], { bevel: 0 }), kit.box(bw + 0.05, 0.03, 0.022, chrome, [x, y + 0.01, e * (bd / 2 + 0.02)], { bevel: 0 }));
    // posts and the hook for the headphones
    parts.push(kit.cyl(0.028, 0.034, 1.26, chrome, [s * 1.14, y + 0.6, 0], 8), kit.cyl(0.055, 0.06, 0.04, chrome, [s * 1.14, y + 0.02, 0], 8));
    parts.push(kit.box(0.02, 0.02, 0.17, chrome, [s * 1.14, 1.62, s * 0.1], { bevel: 0 }), kit.box(0.02, 0.05, 0.02, chrome, [s * 1.14, 1.63, s * 0.18], { bevel: 0 }));
  }
  const top = h - 0.27;
  parts.push(kit.box(w, 0.5, 0.2, enamel, [0, top, 0], { bevel: 0.05 }), kit.box(w + 0.02, 0.03, 0.22, chrome, [0, top + 0.25, 0], { bevel: 0 }), kit.box(w + 0.02, 0.03, 0.22, chrome, [0, top - 0.25, 0], { bevel: 0 }));
  for (const s of [-1, 1]) {
    const sign = kit.sign('LANES', { color: s > 0 ? TEAL : ROSE, size: 0.4, font: 'bungee', glow: 1.05 }), k = Math.min(1, 0.76 / sign.userData.size[0]);
    sign.scale.setScalar(k);
    sign.position.set(s * -0.76, top, s * 0.106);
    if (s < 0) sign.rotation.y = Math.PI;
    parts.push(sign);
  }
  return kit.join(kit.group(parts));
}

/** What the screens say, two lines: [left, right, colour] each. */
function wordsFor(state) {
  if (!state) return [['TWO SIDES, ONE SONG', '', '#ffd27a'], ["YOU'VE GOT NEXT", '', '#8ff5df']];
  const song = songOf(state.song)?.title.toUpperCase() ?? '', seats = state.players.filter(Boolean), playing = state.phase === 'play';
  const line = p => [p.name.toUpperCase(), p.gone ? 'LEFT' : playing ? fmt(p.score) : p.ready ? 'READY' : p.played ? fmt(p.score) : 'CHOOSING', p.color];
  if (seats.length < 2) return [[song, playing ? 'ON AIR' : '', '#ffd27a'], seats[0] ? line(seats[0]) : ['', '', '#8ff5df']];
  return seats.map(line);
}

function createScreen(kit) {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = SCREEN.x; canvas.height = SCREEN.y;
  const map = new kit.THREE.CanvasTexture(canvas);
  map.colorSpace = kit.THREE.SRGBColorSpace; map.anisotropy = 4;
  const mat = kit.mat({ own: true, color: '#0b0d18', rough: 0.25, map, glow: '#ffffff', glowPower: 0.62 });
  let said = null;
  return {
    mat,
    say(state) {
      const words = wordsFor(state), key = JSON.stringify(words);
      if (key === said) return;
      said = key;
      pen.fillStyle = '#04100e'; pen.fillRect(0, 0, SCREEN.x, SCREEN.y);
      pen.fillStyle = 'rgba(143,245,223,0.05)';
      for (let y = 0; y < SCREEN.y; y += 6) pen.fillRect(0, y, SCREEN.x, 2);
      pen.textBaseline = 'middle'; pen.font = '400 112px VT323, monospace';
      words.forEach(([left, right, color], i) => {
        const y = SCREEN.y * (i ? 0.73 : 0.28), wide = right ? pen.measureText(right).width : 0;
        pen.fillStyle = color; pen.textAlign = right ? 'left' : 'center';
        pen.fillText(cut(pen, left, SCREEN.x - 70 - (wide ? wide + 40 : 0)), right ? 35 : SCREEN.x / 2, y);
        if (right) { pen.textAlign = 'right'; pen.fillStyle = '#f5ecdd'; pen.fillText(right, SCREEN.x - 35, y); }
      });
      map.needsUpdate = true;
    },
    dispose() { map.dispose(); mat.dispose(); },
  };
}

/** Every table in the room. own(): { id, side, run, shift } of the run somebody plays on this screen, or null. */
export function createTables(club, own) {
  const { app } = club, views = new Map(), stateOf = id => app.store.get('state')?.[`club.lanes.${id}`] ?? null;

  function attach(kit, prop, group) {
    const beds = [0, 1].map(side => {
      const bed = createBed(kit, app.engine.uniforms);
      bed.group.position.set(turnOf(side) * TABLE.bed.x, TABLE.top + 0.0125, 0);
      bed.group.rotation.y = side ? Math.PI : 0;
      group.add(bed.group);
      return bed;
    });
    const screen = createScreen(kit), pane = new kit.THREE.PlaneGeometry(SCREEN.w, SCREEN.h);
    for (const s of [1, -1]) {
      const m = new kit.THREE.Mesh(pane, screen.mat);
      m.position.set(s * 0.41, TABLE.size[1] - 0.27, s * 0.104);
      m.rotation.y = s > 0 ? 0 : Math.PI;
      group.add(m);
    }
    const phones = [0, 1].map(side => { const p = buildHeadphones(kit, side ? ROSE : TEAL); p.position.set(turnOf(side) * 1.14, 1.44, turnOf(side) * 0.13); p.rotation.y = Math.PI / 2; group.add(p); return p; });
    const laid = ['', ''];
    let state = null;

    const view = {
      prop, beds,
      show(next) {
        state = next;
        screen.say(state);
        for (let side = 0; side < 2; side++) { const p = state?.players[side]; phones[side].visible = !p || p.gone; }
      },
      update(dt) {
        const mine = own(), now = app.net.now();
        for (let side = 0; side < 2; side++) {
          const p = state?.phase === 'play' ? state.players[side] : null, me = mine?.id === prop.id && mine.side === side && mine.run === state?.run, key = p && !p.gone ? `${state.run}|${p.level}|${me}` : '';
          if (key !== laid[side]) { laid[side] = key; beds[side].lay(key ? chart(state.song, p.level) : null, me); }
          beds[side].tick(p ? now - state.startAt - (me ? mine.shift : 0) : 0, dt);
        }
      },
      dispose() { for (const b of beds) b.dispose(); screen.dispose(); },
    };
    return view;
  }

  const model = {
    build(kit, data, prop) {
      const group = new kit.THREE.Group();
      group.add(body(kit));
      if (!prop) {                                               // for the palette and the ghost of the builder: quiet lanes, no clockwork
        for (const s of [-1, 1]) {
          ['#ff7a3d', '#ffd27a', '#38d6c4', '#6aa8ff'].forEach((color, i) => group.add(kit.box(0.2, 0.012, 1.16, kit.mat({ color, glow: true, glowPower: 0.35 }), [s * (TABLE.bed.x + (i - 1.5) * 0.245), TABLE.top + 0.012, 0], { bevel: 0 })));
          group.add(kit.box(SCREEN.w, SCREEN.h, 0.01, kit.mat({ color: '#0f3b34', glow: true, glowPower: 0.3 }), [s * 0.41, TABLE.size[1] - 0.27, s * 0.103], { bevel: 0 }));
        }
        return group;
      }
      const view = attach(kit, prop, group);
      group.userData.lanes = view;
      views.set(prop.id, view);
      view.show(stateOf(prop.id));
      return group;
    },
    update(group, prop, dt) { group.userData.lanes?.update(dt); },
    data() { /* a table has no settings: nothing to build anew */ },
    dispose(group, prop) { const v = group.userData.lanes; v?.dispose(); if (v && views.get(prop.id) === v) views.delete(prop.id); },
  };
  return { model, stateOf, get: id => views.get(id) ?? null, changed(id, state) { views.get(id)?.show(state); } };
}
