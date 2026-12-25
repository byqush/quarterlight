// Plates and bubbles over the heads of people nobody plays. A plate is enamel with a lip and carries a trade; the name of a player has neither.
// Per frame only transforms are written. How large a plate is, the browser tells us by itself (ResizeObserver), so the layout is never asked for.
const PLATE = 16, HEARD = 26;                 // metres from which a plate, and what somebody says, can be read
const GONE = 1.2;                             // metres: the camera is almost inside the head
const LIFT = 0.28;                            // metres over the head
const STEPS = [6.5, 11], STICKY = 0.7;        // metres at which a plate gets one step smaller; how much has to change before it changes back
const CROWD = 3;                              // from so many on, those behind show only their name
const SAID_MOST = 2;                          // bubbles at once: two people talking are a scene, three are noise
const GAP = 5, EDGE = 8, HIGHEST = 64;        // pixels between two plates, to the edge of the window, and the farthest one is lifted: higher up nobody knows whose it is, so it goes out
const ROOF = 10;                              // pixels between what somebody says and the compass or the line of the guide above it
const NAMES = 10;                             // names of players that are kept clear
const MEASURE = 1500;                         // ms between two looks at how far down the HUD reaches while somebody speaks
const PEEK = 0.09;                            // seconds between two looks for a wall: a ray through the city is the dearest thing here

export function createPlates(folk) {
  const { app } = folk, { h, root } = app.ui;
  const layer = h('div.layer.is-hud.folk-layer', { 'aria-hidden': 'true' }), sizes = new Map(), from = [0, 0, 0], dir = [0, 0, 0], spot = { x: 0, y: 0, d: 0, front: false };
  const boxes = Array.from({ length: 24 }, () => ({ l: 0, r: 0, t: 0, b: 0 }));
  let list = [], turn = 0, wide = innerWidth, high = innerHeight, used = 0, asleep = false, roof = ROOF, people = [], peek = 0, measured = -MEASURE;
  root.prepend(layer);
  const resized = () => { wide = innerWidth; high = innerHeight; };
  addEventListener('resize', resized);

  const watch = new ResizeObserver(all => {
    for (const e of all) { const s = sizes.get(e.target), b = e.borderBoxSize?.[0]; if (s && b && b.inlineSize) { s.w = b.inlineSize; s.h = b.blockSize; } }
  });

  function make(def) {
    const words = h('div.folk-said', null, h('p')), sign = h('div.folk-sign', null, h('b', null, def.name), h('span', null, def.trade ?? '')), el = h('div.folk-plate', { data: { kind: def.kind ?? 'folk', step: 0 } }, words, sign);
    const p = { el, words, sign, text: words.firstChild, plate: { w: 0, h: 0 }, bubble: { w: 0, h: 0 }, on: false, said: false, step: 0, seen: false, looked: false, up: 0, x: NaN, y: NaN, side: 0, spot: { x: 0, y: 0, d: 0, front: false } };
    sizes.set(sign, p.plate); sizes.set(words, p.bubble);
    watch.observe(sign); watch.observe(words);
    layer.append(el);
    return p;
  }
  function remove(p) { watch.unobserve(p.sign); watch.unobserve(p.words); sizes.delete(p.sign); sizes.delete(p.words); p.el.remove(); }

  /** Is a wall between the camera and the head? */
  function look(f, eye) {
    const { pose, sign: p } = f, dx = pose.x - eye.x, dy = pose.y + 1.75 - eye.y, dz = pose.z - eye.z, d = Math.hypot(dx, dy, dz) || 1;
    from[0] = eye.x; from[1] = eye.y; from[2] = eye.z; dir[0] = dx / d; dir[1] = dy / d; dir[2] = dz / d;
    p.seen = d < GONE || !app.physics.ray(from, dir, d - 0.45);
    p.looked = true;
  }

  /** A few times a second: who has a plate, how large, and whose words are shown. order: everybody, the nearest first; players: everybody who is played. */
  function choose(order, players) {
    const mode = app.store.get('mode'), talking = folk.talk?.with?.() ?? null;
    people = players;
    asleep = root.classList.contains('hidden-hud') || mode === 'photo' || mode === 'travel' || mode === 'title';
    list = asleep ? [] : order.filter(f => f.d < (f.said ? HEARD : f.kind === 'stranger' ? 0 : PLATE) && f.id !== talking).sort((a, b) => a.d - b.d);
    let said = 0;
    list.forEach((f, i) => {
      const p = f.sign;
      f.loud = Boolean(f.said) && p.seen && said < SAID_MOST;
      if (f.loud) said++;
      let step = f.d < STEPS[0] ? 0 : f.d < STEPS[1] ? 1 : 2;
      if (step !== p.step && p.step < 3 && Math.abs(f.d - STEPS[Math.min(step, p.step)]) < STICKY) step = p.step;
      if (list.length > CROWD && i >= 2) step = 2;
      if (step !== p.step) { p.step = step; p.el.dataset.step = step; }
    });
    if (said && performance.now() - measured > MEASURE) { measured = performance.now(); roof = ceiling(); }
    for (const f of order) if (!list.includes(f)) { f.loud = false; f.sign.looked = false; show(f, false); }
  }

  /** The lower edge of what the HUD shows in the middle at the top. The slot itself is as high as its whole row, so its children are asked. */
  function ceiling() {
    let low = 0;
    for (const el of root.querySelector('.hud-slot.at-top')?.children ?? []) { const b = el.getBoundingClientRect(); if (b.height > 0) low = Math.max(low, b.bottom); }
    return low + ROOF;
  }

  function show(f, on) {
    const p = f.sign;
    if (on !== p.on) { p.on = on; p.el.classList.toggle('on', on); if (!on) p.up = 0; }
    const said = on && f.loud;
    if (said !== p.said) { p.said = said; p.words.classList.toggle('on', said); }
  }

  function keep(l, r, t, b) { if (used === boxes.length) return; const q = boxes[used++]; q.l = l; q.r = r; q.t = t; q.b = b; }

  /** The names of players come from another module and stand still: ours make room. */
  function names() {
    let n = 0;
    for (let i = 0; i < people.length && n < NAMES; i++) {
      const q = people[i];
      if (q.me || !(q.distance < PLATE + 4)) continue;
      folk.project(q.x, q.y + (q.avatar?.height ?? 1.83) + LIFT, q.z, spot);
      if (!spot.front) continue;
      const half = q.name.length * 4.6 + 20;
      keep(spot.x - half, spot.x + half, spot.y - 30, spot.y); n++;
    }
  }

  /** Every frame. eye: the place of the camera. */
  function layout(dt, eye) {
    if (!list.length) return;
    used = 0;
    names();
    let next = null;
    for (let i = 0; i < list.length && !next; i++) if (!list[i].sign.looked) next = list[i];
    if (next || (peek -= dt) <= 0) { peek = PEEK; look(next ?? list[turn = (turn + 1) % list.length], eye); }
    // First every place is read, then everything is written: asking for the size of the window after a change would make the browser lay out the page each time.
    for (let i = 0; i < list.length; i++) {
      const f = list[i], { pose } = f;
      folk.project(pose.x, pose.y + (f.close && f.avatar ? f.avatar.height : 1.83 * (f.look.tall ?? 1)) + LIFT, pose.z, f.sign.spot);
    }
    for (let i = 0; i < list.length; i++) {
      const f = list[i], p = f.sign, { spot } = p, loud = f.loud, w = p.plate.w, ph = p.plate.h, bw = loud ? p.bubble.w : 0, bh = loud ? p.bubble.h + 9 : 0;
      if (!spot.front || !p.seen || !p.looked || spot.d < GONE || (!w && f.kind !== 'stranger') || spot.x < -20 || spot.x > wide + 20 || spot.y < 0 || spot.y - ph > high) { show(f, false); continue; }
      // The words stay in the window even when the head is at its edge; the plate stays with the head.
      const side = loud ? Math.max(EDGE + bw / 2, Math.min(wide - EDGE - bw / 2, spot.x)) - spot.x : 0, l = Math.min(spot.x - w / 2, spot.x + side - bw / 2), r = Math.max(spot.x + w / 2, spot.x + side + bw / 2);
      let y = loud ? Math.max(spot.y, roof + ph + bh) : spot.y, moved = true;
      for (let round = 0; moved && round < 6; round++) {
        moved = false;
        for (let q = 0; q < used; q++) { const b = boxes[q]; if (l < b.r + GAP && r > b.l - GAP && y > b.t - GAP + 0.01 && y - ph - bh < b.b + GAP) { y = b.t - GAP; moved = true; } }
      }
      const up = spot.y - y;
      if (moved || up > HIGHEST + (loud ? 60 : 0) || (up > 0 && y - ph - bh < roof - ROOF) || (loud ? y - ph - bh < 0 : y - ph < 4)) { show(f, false); continue; }
      keep(l, r, y - ph - bh, y);
      p.up = p.on ? p.up + (up - p.up) * Math.min(1, dt * 16) : up;
      const x = Math.round(spot.x), py = Math.round(spot.y - p.up), s = Math.round(side);
      if (x !== p.x || py !== p.y) { p.x = x; p.y = py; p.el.style.transform = `translate3d(${x}px,${py}px,0) translate(-50%,-100%)`; }
      if (s !== p.side) { p.side = s; p.words.style.setProperty('--side', `${s}px`); }
      show(f, true);
    }
  }

  return { make, remove, choose, layout };
}
