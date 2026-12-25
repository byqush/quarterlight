// What you have promised: a short list at the left edge, marks where it can be done, and one moment when it is done, with one next thing. Owner: W19.4.
// The server knows what is open and what is done; this file only shows it. The panel is in favours/panel.js, being asked while standing about in favours/idle.js.
import { ORDER } from '../../../shared/constants.js';
import { PROP } from '../shared/ids.js';
import { personOf } from '../shared/people.js';
import { meterAt } from '../shared/raid.js';
import { every } from './lib.js';
import { createIdle } from './favours/idle.js';
import { createPanel } from './favours/panel.js';

const NEXT = 'folk.next', DONE_MS = 9000;     // how long the moment after a favour stays
const LOOK_MS = 700;                          // between two looks at what the player is doing, and at which bench is the nearest
const PERSON_UP = 2.3, THING_UP = 2.2, DOOR_UP = 4.2, METER_UP = 3.3;        // metres above the feet at which a mark points
const TRACKED = 'folk.tracked', WANTED = 'folk.wanted', CHOSEN = 'folk.chosen';      // names in the session storage: F5 keeps them

const kept = { get: key => { try { return sessionStorage.getItem(key); } catch { return null; } }, set(key, v) { try { if (v) sessionStorage.setItem(key, v); else sessionStorage.removeItem(key); } catch { /* a browser without storage forgets it, nothing worse */ } } };

export function create(folk) {
  const { app } = folk, { h, icon } = app.ui, nameOf = id => folk.street?.named?.(id)?.name ?? personOf(id)?.name ?? folk.figures?.get(id)?.name ?? 'Somebody';
  let list = { open: [], today: 0, most: 0 }, heard = false, box = null, hud = null, small = false, form = '';
  let tracked = kept.get(TRACKED), wanted = kept.get(WANTED);       // the favour whose place is marked, and the person who has something to ask next
  let chosen = Boolean(kept.get(CHOSEN));     // did the player ask for that person? Then only a talk or another choice takes the mark away, and no suggestion does
  let marks = [], moment = null, evening = false;
  const waiting = [];                         // what was done while every lamp was at stake

  const cardOf = id => list.open.find(c => c.id === id) ?? null;
  const current = () => cardOf(tracked) ?? list.open.at(-1) ?? null;

  // ── where it can be done ────────────────────────────────────────────────
  /** A point over a person, wherever they walk. The array is reused, because a mark asks in every frame. */
  function overPerson(id) {
    const spot = [0, 0, 0];
    return () => { const p = folk.street?.where(id); if (!p) return null; spot[0] = p.x; spot[1] = p.y + PERSON_UP; spot[2] = p.z; return spot; };
  }
  /** The nearest thing of a kind; looked for again now and then, because the player walks. other: a point for as long as there is none. */
  function overNearest(fits, type, up, other = null) {
    let spot = null, next = 0;
    return () => {
      const now = performance.now();
      if (now < next) return spot;
      next = now + LOOK_MS;
      let best = null, least = Infinity;
      for (const p of app.props.all(type)) {
        if (fits && !fits(p)) continue;
        const d = Math.hypot(p.x - app.player.x, (p.y - app.player.y) * 3, p.z - app.player.z);
        if (d < least) { least = d; best = p; }
      }
      if (!best) return spot = other;
      const [x, , z] = type === PROP.meter ? meterAt(best) : [best.x, 0, best.z];      // it hangs beside its door, not in the doorway
      return spot = [x, best.y + up, z];
    };
  }
  /** Every place of a favour in this world as { at, label }. Empty when it is done somewhere else. */
  function placesOf(card) {
    const w = card?.where;
    if (!w || !folk.inCity()) return [];
    if (w.person) return card.to.map(id => ({ at: overPerson(id), label: nameOf(id) }));
    const m = w.mark ? folk.mark(w.mark) : null, there = m && [m.x, m.y + THING_UP, m.z];
    if (w.prop === PROP.meter) return [{ at: overNearest(p => !(w.door && p.data?.post), w.prop, METER_UP, there), label: card.title }];
    if (w.prop) return [{ at: overNearest(null, w.prop, Math.max(THING_UP, app.reg.props.get(w.prop)?.size?.[1] ?? 0)), label: card.title }];
    if (w.home) return [{ at: overNearest(p => p.data?.world === w.home.id, 'core:portal', DOOR_UP), label: w.home.name }];
    return there ? [{ at: there, label: card.title }] : [];
  }
  function remark() {
    for (const off of marks) off();
    marks = [];
    const put = app.tryUse('shell')?.marker;
    if (!put || evening) return;
    placesOf(current()).forEach(({ at, label }, i) => marks.push(put({ id: i ? `folk.favour.${i}` : 'folk.favour', at, label, kind: 'favour' })));
    if (wanted && folk.inCity()) marks.push(put({ id: NEXT, at: overPerson(wanted), label: nameOf(wanted), kind: marks.length ? 'place' : 'favour' }));
  }
  function track(id) { tracked = id; kept.set(TRACKED, id); draw(); }
  /** by: true when the player has asked for them. A suggestion never takes the place of somebody who was chosen. */
  function want(id, by = false) {
    if (id && !by && chosen && wanted) return;
    wanted = id; chosen = Boolean(id) && by;
    kept.set(WANTED, id); kept.set(CHOSEN, chosen ? '1' : null);
    remark();
  }

  /** Shows the way to a favour or a person, from anywhere: outside the city that begins with the way home. */
  async function show({ favour = null, who = null }) {
    app.ui.closeAll();
    const card = favour && cardOf(favour), home = card?.where?.home;
    if (card) track(card.id);
    if (who) want(who, true);
    if (home) { if (app.store.get('world')?.id !== home.id) await go(() => app.travel.to(home.id)); return; }
    if ((who || card?.where) && !folk.inCity()) await go(() => app.travel.home());
  }
  async function go(fn) { try { await fn(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } }

  // ── the list ────────────────────────────────────────────────────────────
  /** Hands and eyes are elsewhere: building, driving, fighting, in a game. Then one line is enough. */
  const busy = () => app.store.get('mode') === 'build' || app.player.mode === 'seat' || Boolean(app.store.get('logic.game')) || (app.players.get(app.store.get('me')?.id)?.extra?.hp ?? null) !== null;

  function carried(c) {
    if (!c.thing || !c.to.length) return null;
    return h('p.folk-carried', null, icon(c.thing.icon, 16), h('span', null, h('b', null, c.thing.title), c.to.length > 1 ? ` for ${c.to.length} people` : ` for ${nameOf(c.to[0])}`));
  }
  function row(c, on) {
    return h('li.folk-favour', { class: on ? 'is-on' : '' },
      h('div.folk-favour-line', null, h('b', null, c.title), c.goal > 1 ? h('span.num', { 'aria-label': `${c.n} of ${c.goal}` }, `${c.n}/${c.goal}`) : null),
      on && !small ? carried(c) ?? h('p', null, c.where?.home && app.store.get('world')?.id !== c.where.home.id ? `${c.hint} Yours is called ${c.where.home.name}.` : c.hint) : null);
  }
  function draw() {
    evening = folk.evening();
    remark();
    panel.refresh();
    if (!box) return;
    const now = current(), text = JSON.stringify([list.open, now?.id, small, evening, app.store.get('world')?.id]);
    if (text === form) return;
    form = text;
    box.classList.toggle('is-small', small);
    const shown = small ? list.open.filter(c => c === now) : [now, ...list.open.filter(c => c !== now)].filter(Boolean);
    box.replaceChildren(h('h3', null, 'Favours'), h('ul', null, ...shown.map(c => row(c, c === now))));
    hud.show(list.open.length > 0 && !evening);
  }
  function flash() { box?.classList.remove('is-new'); if (box && !folk.calm()) { void box.offsetWidth; box.classList.add('is-new'); } }

  function hear(next) {
    const before = list, fresh = heard ? next.open.findLast(c => !before.open.some(o => o.id === c.id)) : null;
    const further = next.open.find(c => c.n > (before.open.find(o => o.id === c.id)?.n ?? c.n));
    list = { ...next, people: next.people ?? list.people };
    heard = true;
    if (fresh) { tracked = fresh.id; kept.set(TRACKED, tracked); if (wanted === fresh.who) want(null); app.audio.play('folk:promise'); }
    else if (further) { tracked = further.id; kept.set(TRACKED, tracked); app.audio.play('folk:step'); }
    draw();
    if (fresh || further) flash();
  }
  const refresh = () => folk.ask('favours').then(hear, err => { if (!err.offline) app.log.warn('The list of favours did not arrive:', err.message); });

  // ── done ────────────────────────────────────────────────────────────────
  function nextWords(next) {
    if (next.kind === 'open') return [next.title, 'You have promised this, too.'];
    if (next.kind === 'talk') return [nameOf(next.who), 'You two should talk one day. Today is a day.'];
    return [nameOf(next.who), 'has something to ask, too.'];
  }
  function follow(next) {
    if (next.kind === 'open') show({ favour: next.id }); else show({ who: next.who });
  }
  /** One sign in the line of signs over the world: thanks, coins, one next thing. It waits while somebody still reads or talks. */
  function celebrate(d) {
    if (folk.evening()) { waiting.push(d); return; }
    app.ui.banner(({ layer, end }) => {
      const face = h('span.folk-face'), [title, words] = nextWords(d.next), key = h('kbd', { 'aria-hidden': 'true', hidden: true });
      const label = folk.inCity() || (d.next.kind === 'open' && d.next.where?.home) ? 'Show me' : 'Take me there', button = h('button.primary', { onclick: () => leave(true) }, key, label);
      const el = h('section.folk-done', { role: 'status', 'aria-label': 'A favour is done' },
        h('div.folk-done-top', null, face,
          h('div.grow', null, h('p.folk-done-what', null, `${d.title}: done`), h('blockquote', null, d.thanks), h('p.folk-done-who', null, nameOf(d.who))),
          d.coins ? h('strong.folk-done-coins', { 'aria-label': `${d.coins} coins` }, h('span.coins', { 'aria-hidden': 'true' }), `+${d.coins}`) : null),
        h('div.folk-done-next', null, h('p.grow', null, h('b', null, title), ` ${words}`), button));
      let over = false, left = DONE_MS, last = performance.now();
      const clock = setInterval(() => {
        const now = performance.now();
        if (!el.matches(':hover, :focus-within') && !app.ui.anyOpen()) left -= now - last;
        last = now;
        const mine = app.input.wins('folk.next');
        key.hidden = !mine || app.input.device === 'touch';
        if (mine) key.textContent = app.input.glyph('folk.next');
        if (left <= 0) leave(false);
      }, 150);
      function leave(yes) {
        if (over) return;
        over = true;
        clearInterval(clock);
        moment = null;
        el.classList.add('is-leaving');
        setTimeout(() => { el.remove(); end(); }, 260);
        if (yes) follow(d.next);
      }
      moment = leave;
      folk.face(d.who, 160).then(url => { if (url) face.replaceChildren(h('img', { src: url, alt: '', draggable: 'false' })); });
      layer.append(el);
      app.audio.play('folk:thanks');
      if (!folk.calm()) app.fx.burst('coin', [app.player.x, app.player.y + 1.9, app.player.z]);
    });
    // Whoever does not press anything still sees where it goes on.
    if (d.next.kind === 'open') track(d.next.id); else want(d.next.who);
  }
  app.input.action('folk.next', { label: 'Follow what comes next', group: 'Playing', keys: ['KeyY'], priority: -10, when: () => Boolean(moment) && !app.ui.anyOpen() }, { down: () => moment?.(true) });

  folk.hear('favours', hear);
  folk.hear('done', celebrate);
  app.bus.on('world:enter', refresh);
  app.bus.on('world:leave', () => { marks = []; form = ''; });              // the shell clears its marks by itself

  const panel = createPanel(folk, { get: () => list, current, show, refresh, nameOf, giveUp: async id => { const next = await folk.try('drop', { id }); if (next) hear(next); } });
  const idle = createIdle(folk, { get: () => list, nameOf, take: async id => { const next = await folk.try('take', { id }); if (next) hear(next); return Boolean(next); } });

  const look = every(LOOK_MS, () => {
    const now = busy(), dark = folk.evening();
    if (now !== small || dark !== evening) { small = now; evening = dark; draw(); }
    if (!evening) for (const d of waiting.splice(0)) celebrate(d);
    if (wanted && folk.talk?.with?.() === wanted) want(null);               // they are talking: the mark has done its work
  });

  return {
    start() {
      defineSounds(app);
      hud = app.ui.hud({ id: 'folk.favours', slot: 'top-left', order: 20, modes: ['play', 'build'], mount(el) { box = h('section.folk-favours', { 'aria-label': 'Favours' }); el.append(box); } });
      hud.show(false);
      app.engine.onUpdate(dt => { look(dt); idle.update(dt); }, ORDER.UI);
      if (app.store.get('world')) refresh();
    },
    /** Opens the panel with everything you have promised and everybody you know. */
    open: () => panel.open(),
    /** What the server said last: LIST of shared/ids.js. */
    list: () => list,
    /** Marks a person, for example from a letter: folk.favours.seek('juno'). */
    seek: who => show({ who }),
    idle,
  };
}

/** Small brass and paper sounds. Nothing here is a recording. */
function defineSounds(app) {
  const notes = (list, type, each) => (ctx, out, at) => {
    for (const [f, t, gain, d] of list) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, at + t);
      g.gain.exponentialRampToValueAtTime(gain, at + t + each);
      g.gain.exponentialRampToValueAtTime(0.0001, at + t + d);
      o.connect(g).connect(out);
      o.start(at + t);
      o.stop(at + t + d + 0.03);
    }
  };
  app.audio.define('folk:promise', { bus: 'ui', volume: 0.3, seconds: 0.7, make: notes([[392, 0, 0.3, 0.3], [523.3, 0.11, 0.3, 0.5]], 'triangle', 0.01) });
  app.audio.define('folk:step', { bus: 'ui', volume: 0.26, seconds: 0.4, make: notes([[659.3, 0, 0.3, 0.3]], 'triangle', 0.006) });
  app.audio.define('folk:thanks', { bus: 'ui', volume: 0.34, seconds: 1.8, make: notes([[392, 0, 0.26, 0.5], [493.9, 0.12, 0.26, 0.5], [587.3, 0.24, 0.26, 0.6], [784, 0.38, 0.3, 1.2], [1568, 0.38, 0.05, 0.7]], 'triangle', 0.012) });
  app.audio.define('folk:call', { bus: 'sfx', volume: 0.5, seconds: 0.5, near: 6, far: 45, caption: 'Somebody calls you', make: notes([[330, 0, 0.3, 0.16], [440, 0.15, 0.32, 0.24]], 'sawtooth', 0.02) });
}
