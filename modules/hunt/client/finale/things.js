// The bodies of the end: the plaque under the great coin, the last cabinet that comes up through it, the same cabinet in the world it made, and the stone with
// two names. The cabinet moves by the clock of the server, so everybody in the city sees the same. Owner: W13.5.
import { PROP, QUARTERS } from '../../shared/ids.js';
import { GIFT, HOLDER, PLAQUE, SHOW, THING } from '../../shared/defs/traces.js';
import { coinModel } from '../coin.js';
import { labelModel } from '../label.js';
import { lightOf, pointOf } from '../lib.js';
import { faces, fit, picture, tape } from '../traces/things.js';
import { SOUND } from '../traces/sounds.js';

const PLY = '#c49d68', PLY_HI = '#d6b27e', EDGE = '#7d5c36', STONE = '#8d8488', STONE_DARK = '#5d5660', BRASS = '#c89b4a', DARK = '#15121d', PHOSPHOR = '#7dffb0';
const SIGN = "'Bungee', 'Arial Black', sans-serif", TIGHT = "'Barlow Condensed', 'Barlow', 'Arial Narrow', sans-serif", SCREEN = "'VT323', monospace";
const HIGH = 2.05;                                       // metres the cabinet comes up
const FLIGHT = 900;                                      // ms a quarter needs to its slot
const PANE = 0.2, SLOT = [0.045, 0.15];                  // metres
const BLINK_MS = 530, NEAR = 26;

const clamp = v => Math.min(1, Math.max(0, v)), soft = v => { const t = clamp(v); return t * t * (3 - 2 * t); };
const all = QUARTERS.map(q => q.id);
/** A long line in two, cut at the space nearest to its middle: in one it would be too small to read from two metres. */
function halves(text) {
  if (text.length <= 44) return [text];
  const mid = text.length / 2, spaces = [...text.matchAll(/ /g)].map(m => m.index).filter(i => Math.abs(i - mid) < mid / 2);
  if (!spaces.length) return [text];
  const at = spaces.reduce((best, i) => (Math.abs(i - mid) < Math.abs(best - mid) ? i : best));
  return [text.slice(0, at), text.slice(at + 1)];
}

export const QUESTION = 'WHAT WOULD YOU BUILD?';

/** How many quarters lie in their slots at a moment of the show. */
export const inSlots = t => all.filter((_, i) => t >= SHOW.first + i * SHOW.each + FLIGHT).length;

export function registerThings(hunt, { use, typed }) {
  const { app } = hunt, { THREE } = app.engine, { props } = app;
  const cabinet = () => props.all(THING.last)[0] ?? null, since = p => app.net.now() - p.data.at;

  // ── the plaque ──────────────────────────────────────────────────────────
  const [PX, PW, PH] = PLAQUE.plate, W = 1024, SCALE = W / PW, H = Math.round(PH * SCALE), LOW = 0.24, STRIP = 80;
  const v = y => H - (y - LOW) * SCALE;                  // a height above the ground as a line of the picture

  function paintPlaque(pic, got, holder) {
    const { g, map } = pic, shade = g.createLinearGradient(0, 0, W, H);
    shade.addColorStop(0, '#d3a653'); shade.addColorStop(0.45, '#b98938'); shade.addColorStop(1, '#8f6526');
    g.fillStyle = shade; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#5e4016'; g.lineWidth = 6; g.strokeRect(26, 26, W - 52, H - 52);
    g.fillStyle = '#5e4016'; for (const [x, y] of [[52, 52], [W - 52, 52], [52, H - 52], [W - 52, H - 52]]) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); }
    const cut = (text, y, px, font, width = W - 150) => {       // engraved: a light edge below the dark letter
      g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, text, width, px, font);
      g.fillStyle = 'rgba(255,236,190,0.5)'; g.fillText(text, W / 2, y + 3); g.fillStyle = '#2e1d08'; g.fillText(text, W / 2, y);
    };
    cut('IDA ARKWRIGHT', v(1.515), 88, px => `${px}px ${SIGN}`);
    all.forEach((id, i) => {
      const x = W / 2 + PLAQUE.slots[i] * SCALE, on = got.includes(id), s = PANE * SCALE, y = v(PLAQUE.slotY + 0.2);
      g.fillStyle = '#2a1a12'; g.fillRect(x - s / 2 - 10, y - s / 2 - 10, s + 20, s + 20);
      g.fillStyle = on ? QUARTERS[i].color : '#1d1826'; g.fillRect(x - s / 2, y - s / 2, s, s);
      if (on) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - s / 2 + 8, y - s / 2 + 8, s - 16, s * 0.16); }
      const w = SLOT[0] * SCALE, h = SLOT[1] * SCALE, sy = v(PLAQUE.slotY - 0.03);
      g.fillStyle = '#6b4a1a'; g.fillRect(x - w, sy - h / 2 - 12, w * 2, h + 24);
      g.fillStyle = '#080509'; g.fillRect(x - w / 4, sy - h / 2, w / 2, h);
    });
    cut('BACK IN A MINUTE', v(holder?.id ? 0.86 : 0.66), holder?.id ? 74 : 104, px => `700 ${px}px ${TIGHT}`);
    if (holder?.id) {
      g.fillStyle = '#5e4016'; g.fillRect(W / 2 - 190, v(0.74), 380, 4);
      cut('THE COIN BELONGS TO', v(0.635), 50, px => `600 ${px}px ${TIGHT}`);
      cut(holder.name.toUpperCase(), v(0.485), 92, px => `700 ${px}px ${TIGHT}`);
    }
    tape(g, 'MIND YOUR FEET', 0, H + 4, 460, STRIP - 8);
    map.needsUpdate = true;
  }

  props.model(PROP.plaque, {
    build(kit) {
      const still = kit.group(), stone = kit.mat({ color: STONE, rough: 0.7 }), dark = kit.mat({ color: STONE_DARK, rough: 0.7 }), brass = kit.mat({ color: BRASS, rough: 0.35, metal: 0.75 });
      const F = PLAQUE.foot, D = PLAQUE.depth, hx = PLAQUE.hatch;
      still.add(kit.box(PLAQUE.wide, F, D, stone, [0, F / 2, 0], { bevel: 0.02 }), kit.box(PW + 0.16, 1.5, 0.2, dark, [PX, F + 0.75, -0.2], { bevel: 0.03 }));
      still.add(kit.box(PW + 0.06, PH + 0.06, 0.02, brass, [PX, LOW + PH / 2, -0.095]), kit.box(PW + 0.24, 0.05, 0.28, brass, [PX, 1.68, -0.2]));
      // The hatch: two leaves of dark metal in a frame of brass.
      still.add(kit.box(0.96, 0.012, 0.92, brass, [hx, F + 0.004, 0]), kit.box(0.43, 0.012, 0.86, dark, [hx - 0.218, F + 0.01, 0]), kit.box(0.43, 0.012, 0.86, dark, [hx + 0.218, F + 0.01, 0]));
      const pic = picture(THREE, W, H + STRIP), mat = kit.mat({ own: true, map: pic.map, rough: 0.42, metal: 0.25, glow: '#ffffff', glowPower: 0.3 });
      const view = kit.group(kit.join(still), faces(THREE, W, H + STRIP, [
        { at: [PX, LOW + PH / 2, -0.082], w: PW, h: PH, px: [0, 0, W, H] }, { at: [hx, F / 2, D / 2 + 0.004], w: 0.7, h: 0.11, px: [0, H + 4, 460, STRIP - 8] },
      ], mat));
      view.userData = { pic, shown: '', reach: 90 };
      return view;
    },
    update(view) {
      const u = view.userData, up = cabinet(), holder = app.store.get('state')?.[HOLDER] ?? null;
      const got = up && !up.data.down ? all.slice(0, inSlots(since(up))) : (hunt.page?.quarters ?? []).map(q => q.id), key = `${got.join()}|${holder?.id ?? ''}|${holder?.name ?? ''}`;
      if (key === u.shown) return;
      u.shown = key;
      paintPlaque(u.pic, got, holder);
    },
    use,
    dispose(view) { view.userData.pic.map.dispose(); },
  });

  // ── the cabinet ─────────────────────────────────────────────────────────
  const CW = 640, CH = 480;
  /** Words on the tube, broken into lines that fit. */
  function paintScreen(pic, name, cursor) {
    const { g, map } = pic;
    g.fillStyle = '#04120b'; g.fillRect(0, 0, CW, CH);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = PHOSPHOR;
    fit(g, QUESTION, CW - 70, 78, px => `${px}px ${SCREEN}`);
    g.fillText(QUESTION, CW / 2, 104);
    g.fillRect(CW / 2 - 200, 156, 400, 3);
    let px = 96, lines = [];
    do { px -= 8; g.font = `${px}px ${SCREEN}`; lines = broken(g, name, CW - 90); } while (px > 40 && (lines.length > 3 || lines.length * px > 260));
    g.fillStyle = '#dcffe9';
    const y0 = 312 - (lines.length - 1) * px * 0.45;
    lines.forEach((line, i) => g.fillText(line, CW / 2, y0 + i * px * 0.9));
    if (cursor) { const last = lines.at(-1) ?? '', x = CW / 2 + g.measureText(last).width / 2 + 6; g.fillRect(x, y0 + (Math.max(1, lines.length) - 1) * px * 0.9 - px * 0.3, px * 0.36, px * 0.6); }
    g.fillStyle = 'rgba(0,0,0,0.2)'; for (let y = 0; y < CH; y += 4) g.fillRect(0, y, CW, 1);
    map.needsUpdate = true;
  }
  function broken(g, text, width) {
    const out = [''];
    for (const word of text.split(' ')) {
      const longer = `${out.at(-1)} ${word}`.trim();
      if (g.measureText(longer).width <= width || !out.at(-1)) out[out.length - 1] = longer; else out.push(word);
    }
    return out;
  }

  /** Plain plywood, no picture, no name: only the tube says something. Three draw calls. */
  function body(kit) {
    const still = kit.group(), ply = kit.mat({ color: PLY, rough: 0.8 }), light = kit.mat({ color: PLY_HI, rough: 0.8 }), edge = kit.mat({ color: EDGE, rough: 0.8 }), dark = kit.mat({ color: DARK, rough: 0.8 });
    still.add(kit.box(0.74, 0.1, 0.7, dark, [0, 0.05, 0]), kit.box(0.76, 0.82, 0.66, ply, [0, 0.5, 0.01]), kit.box(0.76, 1.08, 0.4, ply, [0, 1.44, -0.17]));
    for (const s of [-1, 1]) {
      still.add(kit.box(0.04, 0.96, 0.8, light, [s * 0.4, 0.5, 0.01]), kit.box(0.04, 1.06, 0.56, light, [s * 0.4, 1.47, -0.11]));
      still.add(kit.box(0.044, 0.04, 0.8, edge, [s * 0.4, 0.98, 0.01]), kit.box(0.044, 0.03, 0.56, edge, [s * 0.4, 2.005, -0.11]));
    }
    const deck = kit.box(0.78, 0.06, 0.36, light, [0, 0.965, 0.24]);
    deck.rotation.x = 0.2;
    still.add(deck, kit.box(0.76, 0.17, 0.44, light, [0, 1.9, -0.1]), kit.box(0.76, 0.05, 0.12, edge, [0, 1.8, 0.07]), kit.box(0.76, 0.56, 0.06, dark, [0, 1.45, 0.02]), kit.box(0.3, 0.2, 0.02, edge, [0, 0.55, 0.345]));
    still.add(kit.cyl(0.018, 0.018, 0.1, dark, [-0.2, 1.05, 0.25], 8), kit.ball(0.04, dark, [-0.2, 1.11, 0.25]));
    for (const x of [0.08, 0.2]) still.add(kit.cyl(0.032, 0.032, 0.03, edge, [x, 1.0, 0.25], 10));
    const pic = picture(THREE, CW, CH), mat = kit.mat({ own: true, map: pic.map, rough: 0.25, glow: '#ffffff', glowPower: 1.15 });
    const tube = faces(THREE, CW, CH, [{ at: [0, 1.45, 0.054], w: 0.68, h: 0.51, px: [0, 0, CW, CH] }], mat);
    return { mesh: kit.group(kit.join(still), tube), pic };
  }

  /** A quarter of the coin with its pane, as it goes into its slot. */
  function piece(kit, i) {
    const q = QUARTERS[i], r = 0.14, gold = kit.mat({ color: '#d9a24a', rough: 0.3, metal: 0.8 }), slice = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 12, 1, false, 0, Math.PI / 2), gold);
    slice.rotation.x = Math.PI / 2;
    slice.position.set(-r * 0.42, r * 0.42, 0);
    const out = kit.join(kit.group(slice, kit.box(r * 0.46, r * 0.46, 0.038, kit.mat({ color: q.color, glow: true, glowPower: 1.8 }), [-r * 0.1, r * 0.1, 0])));
    slice.geometry.dispose();
    out.visible = false;
    return out;
  }

  const lamp = prop => `hunt.cabinet.${prop.id}`;
  props.model(THING.last, {
    build(kit) {
      const { mesh, pic } = body(kit), pieces = all.map((_, i) => piece(kit, i)), view = kit.group(mesh, pieces);
      mesh.visible = false;
      view.userData = { mesh, pic, pieces, shown: null, heard: 0, rose: false, lit: false, reach: 160 };
      return view;
    },
    update(view, prop) {
      const u = view.userData, d = prop.data, t = since(prop), calm = hunt.calm();
      const up = d.down ? 1 - soft((app.net.now() - d.down) / SHOW.sink) : calm ? (t > SHOW.rise ? 1 : 0) : soft((t - SHOW.rise) / (SHOW.up - SHOW.rise));
      u.mesh.visible = up > 0.002;
      u.mesh.position.y = (up - 1) * HIGH;
      if (!calm && up > 0.01 && up < 0.99) u.mesh.position.x = Math.sin(t * 0.09) * 0.004;
      // The view stands where the cabinet stands, the slots are beside it: hatch metres to the left, and a foot lower.
      u.pieces.forEach((p, i) => {
        const k = (t - SHOW.first - i * SHOW.each) / FLIGHT;
        p.visible = k > 0 && k < 1 && !d.down;
        if (!p.visible) return;
        const go = calm ? 1 : soft((k - 0.45) / 0.55), x = PLAQUE.slots[i] + PX - PLAQUE.hatch, y = PLAQUE.slotY - 0.03 - PLAQUE.foot;
        p.position.set(x, y + (1 - soft(k / 0.4)) * 0.22, 0.42 - go * 0.5);
        p.rotation.y = calm ? 0 : soft(k / 0.6) * Math.PI * 2.5;
      });
      const at = pointOf(prop, [PLAQUE.slots[0], 1, 0]);
      const n = d.down ? u.heard : inSlots(t);
      if (n > u.heard) { if (t < SHOW.rise - 400) app.audio.play(SOUND.quarter, { at }); u.heard = n; }
      if (!u.rose && t > SHOW.rise && !d.down) { u.rose = true; if (t < SHOW.up) app.audio.play(SOUND.rise, { at }); }
      const lit = up > 0.9;
      if (lit !== u.lit) { u.lit = lit; app.voxels.emitter(lamp(prop), lit ? pointOf(prop, [0, 1.5, 0.8]) : null, lightOf(PHOSPHOR, 11), { wave: false }); }
      if (!u.mesh.visible) return;
      const mine = d.id === app.store.get('me')?.id, name = (d.name || (mine ? typed() : '')).toUpperCase(), cursor = !d.name && (!hunt.flashes() || Math.floor(t / BLINK_MS) % 2 === 0), key = `${name}|${cursor}`;
      if (key !== u.shown) { u.shown = key; paintScreen(u.pic, name, cursor); }
    },
    dispose(view, prop) { app.voxels.emitter(lamp(prop), null); view.userData.pic.map.dispose(); },
  });

  props.model(THING.asked, {
    build(kit) {
      const { mesh, pic } = body(kit), view = kit.group(mesh, labelModel(kit, 'ASKED. ANSWERED.', { size: 0.07, at: [0, 1.865, 0.122] }));
      view.userData = { pic, shown: null, reach: NEAR * 3 };
      return view;
    },
    update(view) {
      const u = view.userData, name = (app.store.get('world')?.name ?? '').toUpperCase();
      if (name === u.shown) return;
      u.shown = name;
      paintScreen(u.pic, name, false);
    },
    dispose(view) { view.userData.pic.map.dispose(); },
  });

  // ── the stone ───────────────────────────────────────────────────────────
  props.model(THING.stone, {
    build(kit) {
      const stone = kit.mat({ color: STONE, rough: 0.75 }), dark = kit.mat({ color: STONE_DARK, rough: 0.75 }), slab = kit.box(2.1, 0.86, 0.2, stone, [0, 0.52, -0.04], { bevel: 0.04 });
      slab.rotation.x = -0.24;
      const pic = picture(THREE, 1024, 400), mat = kit.mat({ own: true, map: pic.map, rough: 0.7, glow: '#ffffff', glowPower: 0.12 });
      const view = kit.group(kit.join(kit.group(slab, kit.box(2.3, 0.14, 0.6, dark, [0, 0.07, 0], { bevel: 0.03 }))), faces(THREE, 1024, 400, [{ at: [0, 0.545, 0.064], w: 1.95, h: 0.762, px: [0, 0, 1024, 400], tilt: 0.24 }], mat));
      view.userData = { pic, shown: null, reach: 60 };
      return view;
    },
    update(view) {
      const u = view.userData, name = app.store.get('world')?.ownerName ?? '', gift = app.store.get('state')?.[GIFT] ?? null;
      if (name === u.shown && gift === u.gift) return;
      u.shown = name; u.gift = gift;
      const { g, map } = u.pic, up = gift ? 44 : 0;          // the giver of the fourth quarter stands below both, with what they said
      g.fillStyle = '#b9aeb0'; g.fillRect(0, 0, 1024, 400);
      g.strokeStyle = '#6c6268'; g.lineWidth = 6; g.strokeRect(20, 20, 984, 360);
      const cut = (text, y, px, font) => { g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, text, 880, px, font); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillText(text, 512, y + 3); g.fillStyle = '#2b2430'; g.fillText(text, 512, y); };
      cut('IDA ARKWRIGHT', name ? 122 - up : 200, 96 - up / 2, px => `${px}px ${SIGN}`);
      if (name) { cut('AND', 204 - up * 1.3, 44 - up / 4, px => `600 ${px}px ${TIGHT}`); cut(name.toUpperCase(), 288 - up * 1.7, 96 - up / 2, px => `${px}px ${SIGN}`); }
      if (name && gift) {
        const said = gift.line ? halves(`"${gift.line}"`) : [], two = said.length > 1, small = px => `600 ${px}px ${TIGHT}`;
        cut(`The fourth pane is from ${gift.from}${gift.line ? ':' : '.'}`, two ? 262 : gift.line ? 272 : 304, two ? 48 : 60, small);
        said.forEach((words, i) => cut(words, two ? 308 + i * 44 : 336, two ? 44 : 60, small));
      }
      map.needsUpdate = true;
    },
    dispose(view) { view.userData.pic.map.dispose(); },
  });

  /** Ida's coin, for the bag and for hands. */
  const coinLook = kit => { const m = coinModel(kit, all, 0.3); m.position.y = 0.3; return kit.group(m); };
  return { coinLook };
}
