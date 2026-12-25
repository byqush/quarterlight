// Hints: one quiet sentence with the right key, at the moment it is useful, and never twice. Below the queue are the hints of the shell itself.
import { actionOn, inRound, keycaps, readingTime, signOf } from '../lib.js';
import { HUD } from '../../shared/ids.js';
import { stepOf } from '../../shared/steps.js';
import { KEYS } from '../small/dock.js';

const PLACES = 3;                    // sentences that may wait
const STALE = 12000;                 // ms after which a waiting sentence is no longer worth saying
const READ = 1200;                   // ms on screen until it counts as seen
const PAUSE = 700;                   // ms between two sentences
const LOOK = 0.2;                    // s between two looks at the situation
const QUIET = 26000;                 // ms after the last sentence until the shell says something that can wait
const SETTLE = 7;                    // s after an arrival before the calm ones may speak
const GAP = 10000;                   // ms after anybody's last sentence until something that can wait is said
const HUB = 'overglass';
const SMALL = { id: 'shell.hint.small', slot: 'top', order: 35 };        // on a small screen: right under whatever hangs at the upper edge, and never where one looks
const HOOD = 4;                      // metres around a door: a meter of Amalgam that hangs there
const TOKEN = /\[\[([\w.:-]+)\]\]/g;

/** Can a thumb find this action: a button of its own, the menu, or the dock? */
const onGlass = a => !!a.touch || ['jump', 'crouch', 'interact.use'].includes(a.id) || a.id.startsWith('panel.') || KEYS.some(k => a.defaults.includes(k.key));

/** Ids of the actions a sentence names. */
export const named = text => [...String(text).matchAll(TOKEN)].map(m => m[1]);

/** True while the first steps teach the same thing: two teachers never talk at once. */
export function taughtNow(tour, actions, step = null) {
  const now = tour?.state === 'on' ? stepOf(tour.step) : null;
  if (!now) return false;
  return step === now.id || (actions.length > 0 && now.keys.length > 0 && actions.every(id => now.keys.includes(id)));
}

/** One sentence at a time. seen(id) and remember(id) keep what the player has read; time stands still for a sentence while the screen belongs to something else. */
export class HintQueue {
  constructor({ seen, remember }) { this.seen = seen; this.remember = remember; this.waiting = []; this.now = null; this.last = 0; this.freeAt = 0; }

  /** hint: { id, text, keys, once, ms, soon, polite, still }. polite: it lets others finish first. still() false means that the situation is over. Returns whether it will be shown. */
  offer(hint, time) {
    if (hint.once && this.seen(hint.id)) return false;
    if (this.now?.id === hint.id) {
      if (hint.once) return true;
      this.now = { ...hint, shown: 0, since: time };
      return true;
    }
    const at = this.waiting.findIndex(w => w.id === hint.id), entry = { ...hint, since: time, shown: 0 };
    if (at >= 0) { this.waiting[at] = entry; return true; }
    if (!hint.soon && this.waiting.length >= PLACES) return false;
    if (hint.soon) this.waiting.unshift(entry); else this.waiting.push(entry);
    if (hint.soon && this.now && !this.now.soon) { this.now = null; this.freeAt = time; }       // falling does not wait for small talk
    return true;
  }

  /** Moves on and returns the sentence to show, or null. blocked: the screen belongs to something else. crowded: somebody has just said something. small: it lies on what one is doing, so it goes the moment it is of no use. */
  tick(time, blocked, crowded = false, small = false) {
    const passed = Math.min(1000, Math.max(0, time - this.last)), c = this.now;
    this.last = time;
    this.waiting = this.waiting.filter(w => time - w.since < STALE && w.still?.() !== false);
    if (c) {
      if (blocked) { if ((c.hidden = (c.hidden ?? 0) + passed) > STALE) this.end(time); return null; }
      c.shown += passed;
      if (c.once && c.shown >= READ) this.remember(c.id);
      if (c.shown < c.ms && !((small || c.shown > 2500) && c.still?.() === false)) return c;
      this.end(time);
      return null;
    }
    if (blocked || time < this.freeAt) return null;
    const next = this.waiting.findIndex(w => !crowded || !w.polite);
    return next < 0 ? null : this.now = this.waiting.splice(next, 1)[0];
  }

  end(time) { this.now = null; this.freeAt = time + PAUSE; }
  /** The player can do it already, so nobody has to say it. */
  drop(id) { this.waiting = this.waiting.filter(w => w.id !== id); if (this.now?.id === id && this.now.shown < READ) this.now = null; }
  clear() { this.waiting = []; this.now = null; }
}

// ── the shell's own hints ─────────────────────────────────────────────────
// text: a sentence, or a function that returns one or null. touch: the same for thumbs; without it nothing is said on a touch screen. pad: the same for a
// gamepad, where the sentence names something that has no button there.
// when(s): the situation. knows(s): the player just did it. step: the first step that teaches the same. after: a first step that comes before it. soon: it cannot wait.
// live: it goes away with the situation.
const LOST = 'Lost? Open the menu: there is a way home, and Help and keys.';
const MOVING = new Set(['shell.glide', 'shell.sprint', 'shell.slide']);      // whoever builds has other things on their mind
export const OWN = [
  {
    id: 'shell.sofa', after: 'walk', text: () => null, pad: 'Far from the screen? The text can be larger: Menu, then Settings, Interface.',       // for a gamepad only: whoever holds one often sits on a sofa
    when: s => s.here > SETTLE, knows: s => s.app.settings.get('ui.textSize') !== 1,
  },
  {
    id: 'shell.glide', soon: true, text: 'Falling? Hold [[jump]] in the air and you glide.', touch: 'Falling? Hold Jump in the air and you glide.',
    when: s => s.mode === 'air' && s.vy < -11 && s.app.player.can('glide'), knows: s => s.mode === 'glide',
  },
  { id: 'shell.swim', soon: true, live: true, text: '[[jump]] takes you up, [[crouch]] takes you down.', touch: 'Hold Jump to come up, and Down to dive.', when: s => s.mode === 'swim' && s.modeFor > 0.6 },
  { id: 'shell.seat', soon: true, live: true, text: '[[jump]], or a step in any direction, and you are up again.', touch: 'Walk, and you are up again.', when: s => s.mode === 'seat' && !!s.app.player.seat && s.modeFor > 3 },
  {
    id: 'shell.build', step: 'block', text: s => { const id = actionOn(s.app, 'KeyB'); return id && `This world is yours. Press [[${id}]] and build.`; },
    when: s => s.app.store.get('role') === 'owner' && s.here > 3 && s.app.player.can('build'), knows: s => s.screen === 'build',
  },
  {
    id: 'shell.fly', text: '[[fly]] lifts you off the ground here. Two quick jumps do the same.', touch: 'You can fly here. Tap Jump twice, quickly.',
    when: s => s.here > SETTLE + 4 && s.app.player.can('fly'), knows: s => s.mode === 'fly',
  },
  { id: 'shell.door', step: 'door', live: true, text: 'A lit door leads into somebody\'s world. Walk up to it and press [[interact.use]].', touch: 'A lit door leads into somebody\'s world. Walk up to it and tap Use.', when: s => s.door },
  {
    id: 'shell.people', text: 'You are not alone here. Look at somebody close by and press [[interact.use]].', touch: 'You are not alone here. Walk up to somebody and tap Use.',
    when: s => s.nearFor > 1.2 && !s.met() && (!!s.app.tryUse('social') || s.app.interact.current()?.id === 'ui.player'),
  },
  { id: 'shell.sprint', text: 'In a hurry? Hold [[sprint]].', touch: 'In a hurry? Push your thumb further up.', when: s => s.walkFor > 7, knows: s => s.runFor > 1 },
  { id: 'shell.slide', text: 'Hold [[crouch]] while you run, and you slide.', when: s => s.runFor > 6 && s.mode === 'walk', knows: s => s.mode === 'slide' },
  { id: 'shell.view', text: '[[view]] switches between your own eyes and a look over your shoulder.', when: s => s.played > 60 && s.mode === 'walk', knows: s => s.turnedView },
  { id: 'shell.board', text: 'Hold [[shell.people]] to see everybody who is here.', when: s => s.others > 1 && s.here > SETTLE + 10, knows: s => s.board },
  { id: 'shell.lost', text: 'Lost? [[panel.help]] knows every key.', touch: LOST, pad: LOST, when: s => s.idleFor > 45, knows: s => s.helped },
];

/** parts: tour() what the first steps teach, busy() true while a big moment, a countdown or the board has the screen. */
export function createHints(shell, parts) {
  const { app, device, memory, floor } = shell, { h } = app.ui, [slot, order] = HUD.hint, { tour } = parts;
  const queue = new HintQueue({
    seen: id => memory.get('hints', []).includes(id),
    remember(id) { const all = memory.get('hints', []); if (!all.includes(id)) memory.set('hints', [...all, id].slice(-400)); },
  });
  let part = null, box = null, drawn = null, lastSaid = -Infinity, small = false;

  app.settings.define('shell.hints', { label: 'Hints', group: 'Interface', type: 'toggle', default: true, help: 'One sentence when something is new. Most of them appear only once.' });
  app.settings.on('shell.hints', on => { if (!on) { queue.clear(); draw(null); } });

  // ── the plate ───────────────────────────────────────────────────────────
  /** "Jump, hold to glide" is a line of a list; inside a sentence only its first words fit. */
  const labelOf = id => (app.input.actions().find(a => a.id === id)?.label ?? '').split(',')[0];
  const cap = id => { const caps = device.kind === 'touch' ? [] : keycaps(app, [id]); return caps.length ? caps : h('b', null, signOf(app, id)?.word ?? labelOf(id)); };

  function sentence(text) {
    const out = [];
    let from = 0;
    for (const m of text.matchAll(TOKEN)) { out.push(text.slice(from, m.index), cap(m[1])); from = m.index + m[0].length; }
    return [...out, text.slice(from)];
  }
  function draw(hint) {
    if (hint === drawn && (!hint || small === device.small)) return;
    drawn = hint;
    if (!hint || small !== device.small) { part?.remove(); part = box = null; }
    if (!hint) return;
    small = device.small;
    part ??= app.ui.hud({ ...(small ? SMALL : { id: 'shell.hint', slot, order }), mount(el) { el.append(box = h('div.shell-hint', { role: 'status' })); } });
    paint();
  }
  function paint() {
    if (!drawn || !box) return;
    const caps = keycaps(app, drawn.keys);
    box.replaceChildren(...(caps.length ? [h('span.shell-hint-keys', null, caps)] : []), h('span.shell-hint-text', null, sentence(drawn.text)));
  }
  device.on(paint);

  // ── saying something ────────────────────────────────────────────────────
  /** Every action must exist and have something to press, otherwise the sentence would send people looking for a key that is not there. */
  function pressable(ids) {
    const all = app.input.actions(), glass = device.kind === 'touch';        // a phone that nobody has touched yet still answers with letters
    return ids.every(id => { const a = all.find(x => x.id === id); return id === 'walk' || (!!a && (glass ? onGlass(a) : !!signOf(app, id)?.cap)); });
  }

  function offer(d) {
    const ids = [...d.keys, ...named(d.text)];
    if (!d.text || app.settings.get('shell.hints') === false || !pressable(ids) || taughtNow(tour(), ids, d.step)) return false;
    return queue.offer(d, performance.now());
  }

  /** In the city everybody wants to tell something. In a race or a fight a sentence is worth something only at once. */
  const inCity = () => app.store.get('world')?.slug === HUB;

  /** hint('race.drift', 'Hold it in a bend and you drift.', { keys: ['race.drift'] }). A key may also stand inside the sentence: 'Hold [[race.drift]] in a bend.' still() false means that the situation is over. */
  function hint(id, text, { keys = [], once = true, ms = 7000, still } = {}) {
    return offer({ id: String(id), text: String(text ?? '').trim(), keys: Array.isArray(keys) ? keys : [keys], once: once !== false, ms: Math.max(2000, Number(ms) || 7000, readingTime(text)), still: typeof still === 'function' ? still : undefined, polite: inCity() });
  }

  // ── watching ────────────────────────────────────────────────────────────
  const s = { app, mode: '', modeFor: 0, vy: 0, screen: '', here: 0, played: 0, walkFor: 0, runFor: 0, idleFor: 0, nearFor: 0, others: 0, met: () => Boolean(app.tryUse('social')?.inParty?.()), door: false, board: false, turnedView: false, helped: false };
  let wait = 0, slow = 0, yaw = 0;

  /** While Amalgam has come, or as long as its hood hangs over a door, nobody is told to walk in there. The door itself keeps working. */
  const raided = () => ['warn', 'on'].includes(app.store.get('state')?.['folk.raid']?.phase);
  const hooded = door => app.props.all('folk:meter').some(m => Math.hypot(m.x - door.x, m.z - door.z) < HOOD);

  function look(dt) {
    const { player } = app, now = app.store.get('mode');
    s.modeFor = player.mode === s.mode ? s.modeFor + dt : 0;
    s.mode = player.mode; s.vy = player.vy; s.screen = now;
    s.here += dt; s.played += dt;
    const speed = Math.hypot(player.vx, player.vz), walking = player.mode === 'walk' && speed > 3;
    s.runFor = walking && player.sprinting ? s.runFor + dt : 0;
    s.walkFor = walking && !player.sprinting && app.input.move.z < -0.5 ? s.walkFor + dt : 0;
    s.idleFor = speed < 0.2 && Math.abs(player.yaw - yaw) < 0.002 && !app.input._captured?.() ? s.idleFor + dt : 0;
    yaw = player.yaw;
    if ((slow += dt) < 0.8) return;
    slow = 0;
    let near = false, others = 0;
    for (const p of app.players.all()) if (!p.me) { others++; near ||= Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z) < 5; }
    s.others = others;
    s.nearFor = near ? s.nearFor + 0.8 : 0;
    const near9 = p => Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z) < 9;
    s.door = player.mode === 'walk' && !raided() && app.props.all('core:portal').some(p => p.data?.world && near9(p) && !hooded(p));
  }

  /** The first hint of the shell that fits right now. */
  function think(time) {
    const round = inRound(shell), crowded = !floor.free(GAP);
    const known = memory.get('hints', []), done = tour()?.done ?? [], touch = device.kind === 'touch', quiet = time - lastSaid;       // lastSaid: when something stood there last
    for (const d of OWN) {
      if (known.includes(d.id)) continue;
      if (d.knows?.(s) || (d.step && done.includes(d.step))) { queue.remember(d.id); queue.drop(d.id); continue; }
      if (round || (crowded && !d.soon) || (MOVING.has(d.id) && s.app.player.building)) continue;
      if (d.soon ? queue.now?.soon : quiet < QUIET || s.here < SETTLE || queue.now || queue.waiting.length) continue;
      if (!d.when(s) || (d.after && tour()?.state === 'on' && !done.includes(d.after))) continue;
      const text = touch && 'touch' in d ? d.touch : touch ? null : device.kind === 'pad' && d.pad ? d.pad : typeof d.text === 'function' ? d.text(s) : d.text;
      if (text && offer({ id: d.id, text, keys: [], once: true, ms: 7500, soon: !!d.soon, step: d.step, still: d.live ? () => d.when(s) : d.knows ? () => !d.knows(s) : undefined })) return;       // done: nobody has to read it any longer
    }
  }

  /** On a small screen one message at a time: a question of somebody else stands where the hint would, and a notice hangs right below. Only what helps at once does not wait for a notice. */
  const urgent = () => !!(queue.now ?? queue.waiting[0])?.soon;
  const asked = () => device.small && !!app.ui.root.querySelector(urgent() ? '.social-ask' : '.social-ask, .toast');
  const blocked = () => parts.busy() || asked() || app.ui.root.classList.contains('folk-called') || app.ui.anyOpen() || app.ui.root.classList.contains('hidden-hud') || app.ui.root.classList.contains('has-banner') || app.ui._filming?.() || app.player.alive === false || app.store.get('mode') === 'watch';

  function tick(dt) {
    if ((wait += dt) < LOOK) return;
    const passed = Math.min(1, wait), time = performance.now(), mode = app.store.get('mode');
    wait = 0;
    if (mode === 'title' || mode === 'travel') return;
    const shut = blocked();
    if (!shut) { look(passed); if (app.settings.get('shell.hints') !== false) think(time); }
    floor.look();
    const now = queue.tick(time, shut, !floor.free(GAP), device.small);
    if (now) { lastSaid = time; floor.take(); }
    draw(now);
  }

  function start() {
    app.engine.onUpdate(tick, 720);
    app.settings.on('camera.view', () => { s.turnedView = true; });
    app.bus.on('panel:open', e => { if (e.id === 'help') s.helped = true; });
    app.bus.on('world:leave', () => { queue.clear(); draw(null); s.here = s.walkFor = s.runFor = s.idleFor = s.nearFor = 0; s.door = false; });
  }
  return { hint, start, situation: s };
}
