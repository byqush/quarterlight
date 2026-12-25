// Companions: this file joins the parts and holds what happens between people, machines and lost things. Bodies are in pets/bodies.js, how they walk in
// pets/follow.js, the bench of Wren Tully in pets/bench.js. Owner: W19.3.
import { ORDER } from '../../../shared/constants.js';
import { PETS, lostOf } from '../shared/defs/pets.js';
import { personOf } from '../shared/people.js';
import { createBench } from './pets/bench.js';
import { BUILD, createBodies } from './pets/bodies.js';
import { createFollow } from './pets/follow.js';

const TAKE = 2.6;                              // metres from which a lost thing can be picked up; the server allows a little more
const GLINT = 1.15;                            // seconds between two glints where it lies
const HAND = 2400;                             // ms between two strokes, as long as it enjoys the last one
const CARD_MS = 11000;                         // how long the card of a find stays
const PERSON_UP = 2.3;
const SAY = 30;                                // metres from which a machine is heard

export function create(folk) {
  const { app } = folk, { h, icon } = app.ui, bodies = createBodies(app), { player } = app, meId = () => app.store.get('me')?.id;
  let scent = null, glint = 0, stroked = 0, taking = false, card = null, unmark = null, seek = null, unseek = null;
  const lost = { x: 0, y: 0, z: 0 }, at3 = [0, 0, 0], sound = { at: at3, volume: 1 };

  const follow = createFollow(folk, bodies, {
    scent: () => (scent ? lost : null),
    hop(f) { puff(f); play('folk:pet-hop', f, 0.7); },
  });
  const bench = createBench(folk, bodies);

  function play(id, f, volume = 1) { if (f.d > SAY) return; at3[0] = f.x; at3[1] = f.y + 0.3; at3[2] = f.z; sound.volume = volume; app.audio.play(id, sound); }
  function puff(f) { if (f.d < 25 && !folk.calm()) app.fx.burst('dust', [f.x, f.y + 0.1, f.z], { count: 6, scale: 0.5 }); }

  // ── a hand on its head ──────────────────────────────────────────────────
  function please(userId) {
    const f = follow.cheer(userId);
    if (!f || f.hidden) return;
    play(`folk:pet-${f.kind}`, f);
    if (f.d < 25) app.fx.burst('sparkle', [f.x, f.y + BUILD[f.kind].tall * 0.7, f.z], { color: BUILD[f.kind].warm, count: folk.calm() ? 3 : 8, scale: 0.6 });
  }
  async function stroke() {
    const f = follow.near(), now = performance.now();
    if (!f || now < stroked) return;
    stroked = now + HAND;
    please(f.p.id);                                                             // the hand is here, the news may take its time
    await folk.try('stroke', { user: f.p.id });
  }
  folk.hear('stroked', ({ user, by }) => {
    please(user);
    const who = user === meId() && app.players.get(by);
    if (who) app.tryUse('shell')?.caption?.(`${who.name} strokes ${follow.of(user)?.name ?? 'your companion'}`);
  });
  const hand = [0, 0, 0];
  app.interact.add({
    id: 'folk.pet', range: 3, priority: -2,                                      // everything else that can be used comes first
    at() { const f = follow.near(); if (!f) return null; hand[0] = f.x; hand[1] = f.y + (BUILD[f.kind].hover ? 0 : BUILD[f.kind].tall * 0.6); hand[2] = f.z; return hand; },
    label: () => `Stroke ${follow.near()?.name ?? 'it'}`,
    enabled: () => performance.now() > stroked && !folk.raid?.near?.(),        // beside a meter or a bag the key is for them
    run: stroke,
  });

  // ── what its owner does ─────────────────────────────────────────────────
  const how = id => (/dance|kickline|conveyor|lamplighter|swing/.test(id) ? 'dance' : /:sit$/.test(id) ? 'sit' : 'cheer');
  app.net.on('avatars.emote', ({ user, id }) => follow.copy(user, how(id)));
  app.net.on('avatars.still', ({ user }) => follow.copy(user, ''));

  // ── lost things ─────────────────────────────────────────────────────────
  let evening = false;                        // Every lamp at once: the lost thing waits until it is over
  function drop() { scent = null; unmark?.(); unmark = null; }
  function sign() {
    unmark?.(); unmark = null;
    if (scent && !evening) unmark = app.tryUse('shell')?.marker?.({ id: 'folk.scent', at: [lost.x, lost.y + 0.9, lost.z], label: 'Something lost', kind: 'lost' }) ?? null;
  }
  folk.hear('scent', d => {
    const again = scent && d.id === scent.id;
    if (!d.id) { drop(); return; }
    if (again) return;
    drop();
    scent = d; lost.x = d.x; lost.y = d.y; lost.z = d.z;
    glint = 0;
    sign();
    const f = follow.alarm(meId());
    if (f) play('folk:pet-alarm', f);
    if (!evening) app.tryUse('shell')?.hint?.('folk.scent', `${f?.name ?? 'Your companion'} smells something that somebody has lost. Follow it and pick the thing up.`, { ms: 9000 });
  });
  const place = [0, 0, 0];
  app.interact.add({
    id: 'folk.scent', range: TAKE + 0.6, priority: 3, label: 'Pick up the lost thing',
    at() { if (!scent) return null; place[0] = lost.x; place[1] = lost.y + 0.35; place[2] = lost.z; return place; },
    enabled: () => Boolean(scent) && !taking && !evening && Math.hypot(player.x - lost.x, player.z - lost.z) < TAKE,
    async run() {
      if (!scent || taking) return;
      taking = true;
      const spot = [lost.x, lost.y + 0.3, lost.z], found = await folk.try('find', { id: scent.id });
      taking = false;
      if (!found) return;
      drop();
      app.audio.play('folk:pet-find', { at: spot });
      app.fx.burst('sparkle', spot, { color: '#ffd27a', count: folk.calm() ? 4 : 14 });
      follow.cheer(meId(), 3);
      show(found);
    },
  });

  /** What it is, what is written on it, and whose it is: the one thing to do next. It waits its turn among the other signs. */
  function show(d) {
    const item = lostOf(d.item), owner = personOf(item?.owner), name = follow.of(meId())?.name ?? 'Your companion';
    if (!owner) return;
    app.ui.banner(({ layer, end }) => {
      const key = h('kbd', { 'aria-hidden': 'true', hidden: true }), picture = app.tryUse('economy')?.picture?.(d.item, 88) ?? icon('search', 40), more = d.left > 0 ? `${d.left} more today.` : 'That was the last one for today.';
      const el = h('section.folk-found', { role: 'status', 'aria-label': 'Something lost has been found' },
        h('div.folk-found-top', null, h('span.folk-found-picture', { 'aria-hidden': 'true' }, picture),
          h('div.grow', null, h('p.folk-found-who', null, `${name} has found something`), h('h3', null, d.title), h('blockquote', null, d.note)),
          d.coins ? h('strong.folk-found-coins', { 'aria-label': `${d.coins} coins` }, h('span.coins', { 'aria-hidden': 'true' }), `+${d.coins}`) : null),
        h('div.folk-found-next', null, h('p.grow', null, 'It belongs to ', h('b', null, owner.name), `, ${owner.trade.toLowerCase()}. ${more}`),
          h('button.primary', { onclick: () => leave(true) }, key, folk.inCity() ? 'Show me where' : 'Take it there')));
      let over = false, left = CARD_MS, last = performance.now();
      const clock = setInterval(() => {
        const now = performance.now(), mine = app.input.wins('folk.pet.next');
        if (!el.matches(':hover, :focus-within') && !app.ui.anyOpen()) left -= now - last;
        last = now;
        key.hidden = !mine || app.input.device === 'touch';
        if (mine) key.textContent = app.input.glyph('folk.pet.next');
        if (left <= 0) leave(false);
      }, 150);
      function leave(yes) {
        if (over) return;
        over = true;
        clearInterval(clock);
        card = null;
        el.classList.add('is-leaving');
        setTimeout(() => { el.remove(); end(); }, 260);
        if (yes) bring(item);
      }
      card = leave;
      layer.append(el);
    });
  }
  app.input.action('folk.pet.next', { label: 'Take a lost thing to its owner', group: 'Playing', keys: ['KeyY'], priority: -9, when: () => Boolean(card) && !app.ui.anyOpen() }, { down: () => card?.(true) });

  /** The way to whoever has lost it. The mark stays until the thing is given back, and comes back in the city when one was elsewhere. */
  async function bring(item) {
    seek = item;
    app.ui.closeAll();
    if (folk.inCity()) { point(); return; }
    try { await app.travel.home(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
  }
  const over = [0, 0, 0];
  function point() {
    unseek?.(); unseek = null;
    if (!seek || !folk.inCity() || evening) return;
    const { owner } = seek;
    unseek = app.tryUse('shell')?.marker?.({
      id: 'folk.owner', label: personOf(owner).name, kind: 'lost',
      at() { const p = folk.street?.where?.(owner); if (!p) return null; over[0] = p.x; over[1] = p.y + PERSON_UP; over[2] = p.z; return over; },
    }) ?? null;
  }
  app.store.on('items', items => { if (seek && !items.some(s => s.item === seek.id)) { seek = null; point(); } });

  app.bus.on('world:enter', () => point());
  app.bus.on('world:leave', () => { drop(); unseek = null; });                    // the shell clears its marks by itself, the server sends the scent again if it still lies there
  app.engine.onUpdate(dt => {
    if (folk.evening() !== evening) { evening = !evening; sign(); point(); }
    if (!scent) return;
    if (folk.now() > scent.until) { drop(); return; }
    if ((glint -= dt) > 0) return;
    glint = GLINT;
    app.fx.burst('sparkle', [lost.x, lost.y + 0.25, lost.z], { color: '#ffd27a', count: folk.calm() ? 2 : 5, scale: 0.7 });
  }, ORDER.UI);

  defineSounds(app);
  return {
    /** Opens the small machines of Wren Tully. */
    open: () => bench.open(),
    /** The companion of a player as it is drawn right now, or null: { kind, name, x, y, z }. */
    of: follow.of,
    get list() { return follow.list; },
    follow, bodies,
    start() { bench.looks(); },
  };
}

/** Every kind has a voice of two or three short tones. All of it is made here, nothing is a recording. */
function defineSounds(app) {
  const tone = (ctx, out, at, { f, to = f, t = 0, d = 0.12, gain = 0.3, type = 'triangle' }) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), from = at + t;
    o.type = type;
    o.frequency.setValueAtTime(f, from); o.frequency.exponentialRampToValueAtTime(to, from + d);
    g.gain.setValueAtTime(0.0001, from); g.gain.exponentialRampToValueAtTime(gain, from + 0.008); g.gain.exponentialRampToValueAtTime(0.0002, from + d);
    o.connect(g).connect(out);
    o.start(from); o.stop(from + d + 0.03);
  };
  const VOICES = {
    mutt: ['A tin bark', [{ f: 330, to: 190, d: 0.09, type: 'square', gain: 0.2 }, { f: 420, to: 220, t: 0.14, d: 0.11, type: 'square', gain: 0.24 }, { f: 1850, t: 0.14, d: 0.2, gain: 0.05 }]],
    moth: ['Paper wings', [{ f: 1320, to: 1560, d: 0.06, gain: 0.16 }, { f: 1480, to: 1760, t: 0.08, d: 0.06, gain: 0.16 }, { f: 1660, to: 2100, t: 0.16, d: 0.12, gain: 0.18 }]],
    kettle: ['A kettle purrs', [{ f: 74, d: 0.5, type: 'sawtooth', gain: 0.16 }, { f: 98, t: 0.05, d: 0.5, gain: 0.2 }, { f: 1180, to: 1460, t: 0.32, d: 0.34, type: 'sine', gain: 0.1 }]],
    radio: ['A radio finds its station', [{ f: 540, to: 1900, d: 0.16, type: 'sine', gain: 0.12 }, { f: 392, t: 0.18, d: 0.16, type: 'square', gain: 0.12 }, { f: 587, t: 0.3, d: 0.28, type: 'square', gain: 0.13 }]],
    crab: ['A till rings', [{ f: 180, to: 120, d: 0.05, type: 'square', gain: 0.24 }, { f: 2090, t: 0.07, d: 0.5, type: 'sine', gain: 0.2 }, { f: 3140, t: 0.07, d: 0.34, type: 'sine', gain: 0.1 }]],
    kite: ['Paper in the wind', [{ f: 700, to: 980, d: 0.16, type: 'sine', gain: 0.18 }, { f: 980, to: 820, t: 0.15, d: 0.22, type: 'sine', gain: 0.2 }]],
  };
  const all = (list, extra) => (ctx, out, at) => { for (const n of list) tone(ctx, out, at, n); extra?.(ctx, out, at); };
  for (const kind of Object.keys(PETS)) {
    const [caption, notes] = VOICES[kind];
    app.audio.define(`folk:pet-${kind}`, { bus: 'sfx', volume: 0.42, seconds: 0.8, variants: 2, jitter: 0.05, near: 3, far: SAY, caption, make: all(notes) });
  }
  app.audio.define('folk:pet-hop', { bus: 'sfx', volume: 0.26, seconds: 0.3, jitter: 0.08, near: 2, far: 20, make: all([{ f: 260, to: 620, d: 0.14, type: 'sine', gain: 0.3 }]) });
  app.audio.define('folk:pet-alarm', { bus: 'sfx', volume: 0.46, seconds: 0.8, near: 5, far: SAY, caption: 'Your companion has smelled something', make: all([{ f: 660, to: 880, d: 0.1 }, { f: 660, to: 990, t: 0.16, d: 0.12 }, { f: 1320, t: 0.32, d: 0.3, gain: 0.2 }]) });
  app.audio.define('folk:pet-find', { bus: 'sfx', volume: 0.5, seconds: 1.4, near: 6, far: SAY, caption: 'Something lost is found', make: all([{ f: 523, d: 0.3 }, { f: 659, t: 0.1, d: 0.3 }, { f: 988, t: 0.2, d: 0.9, gain: 0.28 }, { f: 1976, t: 0.2, d: 0.5, gain: 0.06 }]) });
  app.audio.define('folk:pet-new', { bus: 'ui', volume: 0.4, seconds: 1.6, make: all([{ f: 392, d: 0.2 }, { f: 494, t: 0.11, d: 0.2 }, { f: 587, t: 0.22, d: 0.2 }, { f: 784, t: 0.34, d: 1, gain: 0.32 }, { f: 1175, t: 0.34, d: 0.7, gain: 0.1 }]) });
}
