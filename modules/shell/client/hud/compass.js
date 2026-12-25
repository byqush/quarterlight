// The strip at the top: which way you look, and in which direction doors, friends and goals lie. Owner: W18.1.
//
// It shows half a turn. North is -Z; yaw 0 looks there and grows to the left, so west is a quarter turn of yaw.
// Marks that crowd together become one, with a number when they are of the same kind. Whatever stands in the middle is named below the strip.
import { HUD, LEADS } from '../../shared/ids.js';
import { RANK, far, shapeOf } from './marks.js';

const TURN = Math.PI * 2;
const TICKS = 24;                  // little lines in a full turn
const SLOW = 6;                    // frames between two looks at who merges with whom
const CROWD = [14, 19];            // px: marks closer than the first become one, and part again beyond the second
const AIM = [0.09, 0.12];          // radians from the middle at which a mark is named, and beyond which its name goes away
const DOOR_RANGE = 320;
const PEOPLE_LABEL = 34;           // metres: up to here people carry their name plate, further away the mark says it
const FADE = [50, 260, 0.45];      // full strength up to the first distance, the last value from the second on

/** Brings an angle into -PI .. PI. */
const wrap = a => { a %= TURN; return a > Math.PI ? a - TURN : a < -Math.PI ? a + TURN : a; };

const HIDDEN_Y = -50000;             // metres: below this stands only who is not shown on this screen

export function createCompass(shell, marks) {
  const { app } = shell, { h } = app.ui, [slot, order] = HUD.compass;
  const doorNames = new Map(), doors = new Map(), people = new Map();
  const leaders = [], sorted = [];
  let company = { party: null, friends: [] }, frame = 0, feed = true, width = 0, half = 0, perRad = 0, tapeX = NaN, aimed = null, said = '', on = true, aside = false;

  app.settings.define('shell.compass', { label: 'Compass', group: 'Interface', type: 'toggle', default: true, help: 'The strip at the top with doors, friends and your next goal.' });

  // ── the strip ─────────────────────────────────────────────────────────
  // Letters for one and a half turns, from three quarters before north to three quarters after it: the half that is seen always lies inside.
  const letters = ['E', 'S', 'W', 'N', 'E', 'S', 'W'].map((text, i) => h('b', { class: text === 'N' ? 'is-north' : '', style: { left: `calc(var(--turn) * ${i / 4})` } }, text));
  const tape = h('div.shell-tape', null, letters), dots = h('div.shell-ticks');
  const strip = h('div.shell-strip', null, tape, dots), readout = h('div.shell-aim');
  const root = h('div.shell-compass', { 'aria-hidden': 'true' }, h('div.shell-compass-plate', null, strip, h('i.shell-notch')), readout);
  const part = app.ui.hud({ id: 'shell.compass', slot, order, mount(el) { el.append(root); } });

  new ResizeObserver(([e]) => {
    width = e.contentRect.width;
    if (!width) return;
    half = width / 2;
    const turn = Math.round(width * 2 / TICKS) * TICKS;               // every little line falls on a whole pixel
    perRad = turn / TURN;
    root.style.setProperty('--turn', `${turn}px`);
    tapeX = NaN;
    for (const m of marks.list) if (m.tick) m.tick.x = NaN;
  }).observe(strip);
  app.settings.on('shell.compass', v => { on = v; part.show(on && !aside); }, true);

  // ── where the marks come from ─────────────────────────────────────────
  function sync(known, wanted, make) {
    for (const [id, off] of known) if (!wanted.has(id)) { off(); known.delete(id); }
    for (const id of wanted) if (!known.has(id)) known.set(id, make(id));
  }

  const doorLabel = prop => doorNames.get(prop.data.world)?.name ?? 'Doorway';
  const door = id => {
    const prop = app.props.get(id);
    return marks.add({ id: `~door:${id}`, at: prop, label: doorLabel(prop), kind: 'door', range: DOOR_RANGE, world: false });
  };
  function person(key) {
    const [kind, id] = key.split('|'), p = app.players.get(id), party = kind === 'party';
    return marks.add({
      id: `~person:${id}`, at: () => seenBody(id), label: p?.name ?? '', kind, world: party,
      lift: (p?.avatar?.height ?? 1.75) + 0.28, plain: true, labelFrom: PEOPLE_LABEL,
    });
  }

  /** Whoever is blocked stands far below everything; no sign may tell where. */
  const seenBody = id => { const p = app.players.get(id); return p && p.y > HIDDEN_Y ? p : null; };

  /** Doors with a world behind them, and the friends and party members who are in this room. */
  function gather() {
    feed = false;
    const lit = new Set(), seen = new Set(), known = new Set();
    for (const prop of app.props.all('core:portal')) if (prop.data?.world && doorNames.get(prop.data.world) !== null) lit.add(prop.id);
    sync(doors, lit, door);
    for (const [kind, ids] of [['party', company.party?.members.map(m => m.id) ?? []], ['friend', company.friends]]) {
      for (const id of ids) {
        const p = seenBody(id);
        if (p && !p.me && !known.has(id)) { known.add(id); seen.add(`${kind}|${id}`); }
      }
    }
    sync(people, seen, person);
  }
  const again = () => { feed = true; };
  function rename(id, label) { const m = marks.get(id); if (m) m.label = label; }

  app.net.on('core.doors', ({ doors: news }) => {                     // the names over the doors, as the module core tells them to the room
    for (const [ref, info] of Object.entries(news ?? {})) doorNames.set(ref, info);
    for (const id of doors.keys()) { const prop = app.props.get(id); if (prop) rename(`~door:${id}`, doorLabel(prop)); }
    again();
  });
  for (const evt of ['prop:add', 'prop:remove']) app.bus.on(evt, ({ prop }) => { if (prop.type === 'core:portal') again(); });
  app.bus.on('prop:update', ({ prop }) => {
    if (prop.type !== 'core:portal') return;
    rename(`~door:${prop.id}`, doorLabel(prop));
    again();
  });
  for (const evt of ['player:join', 'player:leave', 'world:enter']) app.bus.on(evt, again);
  app.bus.on('player:update', ({ player, patch }) => {                // a new name is written on a new sign
    if (!('name' in patch)) return;
    for (const [key, off] of people) if (key.endsWith(`|${player.id}`)) { off(); people.delete(key); }
    again();
  });

  // ── who is seen, and who disappears in the crowd ──────────────────────
  const strength = m => (LEADS.has(m.kind) || m.d < FADE[0] ? 1 : 1 - (1 - FADE[2]) * Math.min(1, (m.d - FADE[0]) / (FADE[1] - FADE[0])));
  const weight = m => RANK[m.kind] * 1e5 + m.d * (m.lead === m ? 0.8 : 1);      // whoever leads keeps leading unless another is clearly closer

  function build(m) {
    const count = h('span.shell-tick-n.num'), el = h('div.shell-tick', { data: { kind: m.kind }, hidden: true }, shapeOf(h, m.kind), count);
    m.tick = { el, count, n: 1, x: NaN, alpha: -1, shown: false };
    dots.append(el);
  }

  function crowd() {
    sorted.length = leaders.length = 0;
    for (let i = 0; i < marks.list.length; i++) {
      const m = marks.list[i];
      if (!m.compass || !m.here || m.near <= 0) { if (m.tick) hide(m); m.lead = null; continue; }
      m.bearing = Math.atan2(m.x - app.player.x, app.player.z - m.z);
      const heavy = weight(m);
      let j = sorted.length;
      while (j > 0 && weight(sorted[j - 1]) > heavy) { sorted[j] = sorted[j - 1]; j--; }
      sorted[j] = m;
    }
    for (let i = 0; i < sorted.length; i++) {
      const m = sorted[i], before = m.lead;
      m.lead = m;
      m.count = 1;
      for (let j = 0; j < leaders.length; j++) {
        const l = leaders[j];
        if (Math.abs(wrap(m.bearing - l.bearing)) * perRad >= (before === l ? CROWD[1] : CROWD[0])) continue;
        m.lead = l;
        if (l.kind === m.kind) l.count++;
        break;
      }
      if (m.lead === m) leaders.push(m); else if (m.tick) hide(m);
    }
    for (let i = 0; i < leaders.length; i++) {
      const m = leaders[i];
      if (!m.tick) build(m);
      const t = m.tick, alpha = Math.round(strength(m) * m.near * 10) / 10;
      if (alpha !== t.alpha) { t.alpha = alpha; t.el.style.opacity = alpha; }
      if (m.count !== t.n) { t.n = m.count; t.count.textContent = m.count > 1 ? m.count : ''; }
    }
  }

  function hide(m) { if (m.tick.shown) { m.tick.shown = false; m.tick.el.hidden = true; } }

  /** Names what stands in the middle. */
  function name() {
    let best = null, least = AIM[0];
    for (let i = 0; i < leaders.length; i++) {
      const m = leaders[i], off = Math.abs(m.rel) - (m === aimed ? AIM[1] - AIM[0] : 0);
      if (m.near >= 1 && off < least) { least = off; best = m; }
    }
    aimed = best;
    const text = !best ? '' : `${best.label}${best.count > 1 ? ` +${best.count - 1}` : ''}  ${far(best.d + best.more)}`.trim();
    if (text === said) return;
    said = text;
    if (text) readout.textContent = text;
    readout.classList.toggle('is-on', !!text);
  }

  // ── every frame ───────────────────────────────────────────────────────
  function update() {
    if (feed) gather();
    if (!on || !width) return;
    const { yaw } = app.player, slow = frame++ % SLOW === 0;
    if (slow) crowd();
    const x = Math.round(half - (wrap(-yaw) + TURN * 0.75) * perRad);
    if (x !== tapeX) { tapeX = x; tape.style.transform = `translateX(${x}px)`; }
    const edge = half * 0.8;
    for (let i = 0; i < leaders.length; i++) {
      const m = leaders[i], t = m.tick;
      if (!t) continue;                                               // taken away since the last look
      m.rel = wrap(Math.atan2(m.x - app.player.x, app.player.z - m.z) + yaw);
      let off = m.rel * perRad;
      const out = Math.abs(off) > half + 8;
      if (LEADS.has(m.kind)) off = off < -edge ? -edge : off > edge ? edge : off;       // the next goal never leaves the strip
      else if (out) { hide(m); continue; }
      if (!t.shown) { t.shown = true; t.el.hidden = false; }
      const px = Math.round(half + off);
      if (px !== t.x) { t.x = px; t.el.style.transform = `translateX(${px}px)`; }
    }
    if (slow) name();
  }

  return {
    update,
    /** A race or a fight needs the upper edge for itself. */
    aside(v) { aside = v; part.show(on && !aside); },
    company(next) { company = next; again(); },
    clear() { doors.clear(); people.clear(); doorNames.clear(); leaders.length = sorted.length = 0; aimed = null; name(); again(); },
  };
}
