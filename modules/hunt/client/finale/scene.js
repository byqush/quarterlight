// What the one who answers sees: four quarters go in, each with its name, the cabinet rises, and it asks. The world shows the same to everybody else.
// One may skip the way there, step back from the question, and come back to it: the words are kept. Owner: W13.5.
import { LINE, MSG, QUARTERS } from '../../shared/ids.js';
import { PLAQUE, SHOW, TRACE } from '../../shared/defs/traces.js';
import { nth } from '../journal/place.js';
import { pointOf } from '../lib.js';
import { SOUND } from '../traces/sounds.js';
import { QUESTION } from './things.js';

const SEE_ALL = { at: [-0.05, 1.62, 2.75], look: [-0.05, 1.02, 0], fov: 52 };       // metres before the plaque: slots and hatch
const SEE_TUBE = { at: [PLAQUE.hatch, 1.72, 2.05], look: [PLAQUE.hatch, 1.16, 0], fov: 52 };
const NAMES = [2, 40], SCREEN = 'hunt-question';

export function createScene(hunt) {
  const { app } = hunt, { h } = app.ui, { THREE } = app.engine;
  let now = null;                          // { plaque, prop, at, asking, done, offs: [], box, view, end }
  let text = '';                           // what is being typed: the tube shows it

  // ── words that are kept ─────────────────────────────────────────────────
  const key = () => `hunt.answer.${app.store.get('me')?.id ?? ''}`;
  const load = () => { try { const d = JSON.parse(localStorage.getItem(key()) ?? '{}'); return { name: String(d.name ?? ''), line: String(d.line ?? '') }; } catch { return { name: '', line: '' }; } };
  const save = d => { try { if (d) localStorage.setItem(key(), JSON.stringify(d)); else localStorage.removeItem(key()); } catch { /* a private window: then they are kept as long as the page is open */ } };
  let draft = null;

  // ── the eye ─────────────────────────────────────────────────────────────
  function eye(plaque, { at, look, fov }, blend) {
    const from = new THREE.Vector3(...pointOf(plaque, at)), to = new THREE.Vector3(...pointOf(plaque, look));
    let hidden = null;                       // the own figure: it stands where the eye is, and its head would fill the picture
    const off = app.camera.push('hunt.finale', { update(cam) {
      const me = app.player.avatar;
      if (me && (me !== hidden || me.object.visible)) { me.visible(false); hidden = me; }
      // A tall picture shows less to the sides: then it steps back until everything is in it.
      const back = Math.max(1, 1.15 / cam.aspect);
      cam.position.copy(from).sub(to).multiplyScalar(back).add(to);
      cam.lookAt(to);
      cam.fov = fov;
    } }, { blend: hunt.calm() ? 0 : blend, priority: 30 });
    return () => { off(); hidden?.visible(true); hidden = null; };
  }

  function say(id) {
    const q = hunt.page?.quarters.find(x => x.id === id), def = QUARTERS.find(x => x.id === id), given = id === 'fourth' && q?.from?.name;
    now.name?.remove();
    now.name = h('div.hunt-finale-name', { role: 'status', style: { '--tone': `var(--${def.tone})` } }, h('strong', null, given ? `From ${q.from.name}` : def.title), given && q.line ? h('q', null, q.line) : null);
    now.box.append(now.name);
  }

  // ── the way to the question ─────────────────────────────────────────────
  function start(plaque, { prop, at }) {
    if (now) return;
    app.ui.closeAll();
    const glyph = app.input.device === 'touch' ? '' : app.input.glyph('hunt.finale.skip');
    const skip = h('button.small.ghost.hunt-journal-skip', { onclick: () => ask() }, glyph ? h('kbd', { 'aria-hidden': 'true' }, glyph) : null, 'Skip');
    now = { plaque, prop, at, asking: false, done: false, offs: [], box: h('div.hunt-finale-scene', null, skip), skip, name: null, view: null, end: hunt.scene('finale') };
    const left = ms => at + ms - app.net.now(), later = (ms, fn) => { const t = setTimeout(fn, Math.max(0, left(ms))); now.offs.push(() => clearTimeout(t)); };
    app.ui.root.append(now.box);
    if (left(SHOW.ask) < 300) { ask(); return; }                     // they came back to it: it is up already
    now.view = eye(plaque, SEE_ALL, 650);
    QUARTERS.forEach((q, i) => { if (left(SHOW.first + i * SHOW.each) > -SHOW.each) later(SHOW.first + i * SHOW.each, () => say(q.id)); });
    later(SHOW.rise + 500, () => { now.name?.remove(); now.name = null; });
    later(SHOW.ask, ask);
  }

  function ask() {
    if (!now || now.asking) return;
    now.asking = true;
    for (const off of now.offs.splice(0)) off();
    now.name?.remove(); now.name = null;
    now.skip.remove();
    now.view?.();
    now.view = eye(now.plaque, SEE_TUBE, 700);
    draft ??= load();
    text = draft.name;
    app.ui.screen(SCREEN, form);
  }

  function form(el) {
    const mine = now, error = h('p.hunt-finale-error', { role: 'alert' });
    const name = h('input', { type: 'text', maxlength: NAMES[1], value: draft.name, autocomplete: 'off', spellcheck: 'false', data: { autofocus: '' }, 'aria-label': 'What would you build? Its name' });
    const line = h('input.is-small', { type: 'text', maxlength: LINE, value: draft.line, autocomplete: 'off', placeholder: 'You may leave this empty' });
    const go = h('button.primary.big', { type: 'submit' }, 'Build it'), back = h('button', { type: 'button', onclick: () => leave() }, 'Step back');
    const keep = () => { draft = { name: name.value, line: line.value }; save(draft); };
    name.addEventListener('input', () => { keep(); text = name.value; error.textContent = ''; app.audio.play(SOUND.type); });
    line.addEventListener('input', () => { keep(); error.textContent = ''; });
    const busy = on => { go.disabled = back.disabled = name.readOnly = line.readOnly = on; go.textContent = on ? 'Building' : 'Build it'; };
    async function send(e) {
      e.preventDefault();
      if (go.disabled) return;
      if (name.value.trim().length < NAMES[0]) { error.textContent = 'The name needs at least two letters. What is it called?'; name.focus(); return; }
      busy(true);
      try {
        const done = await app.net.request(MSG.finale, { name: name.value.trim(), line: line.value.trim() });
        draft = null; save(null);
        if (now === mine) finish(done);
      } catch (err) {
        if (now !== mine) return;
        busy(false);
        error.textContent = err.message;
        name.focus();
      }
    }
    el.append(h('form.hunt-finale-ask', { onsubmit: send, 'aria-labelledby': 'hunt-finale-title' },
      h('h2', { id: 'hunt-finale-title' }, QUESTION), h('label', null, 'Its name', name), h('label', null, 'A line about it', line),
      // Both have the same place: a message that comes moves no field.
      h('div.hunt-finale-below', null, error, h('p.hunt-finale-note', null, 'It becomes a world that is open to everybody, with her name and yours on it. Everything in it can be changed later, by you.')),
      h('div.hunt-finale-row', null, go, back)));
    // Escape steps back and loses nothing. While the world is being built there is nothing to step back from.
    const escape = e => { e.preventDefault(); if (!go.disabled) leave(); };
    el.addEventListener('escape', escape);
    // A click beside the fields takes the cursor out of them. Whoever goes on typing means the name, and not the panels those keys open elsewhere.
    const letters = e => {
      const at = document.activeElement;
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || (e.altKey && !e.getModifierState('AltGraph')) || at === name || at === line || name.readOnly) return;
      if (e.key === ' ' && el.contains(at) && at.matches('button')) return;
      name.focus();
      name.setSelectionRange(name.value.length, name.value.length);
    };
    window.addEventListener('keydown', letters, true);
    return () => { el.removeEventListener('escape', escape); window.removeEventListener('keydown', letters, true); };
  }

  /** The tube shows the name. The server opens the door in a moment. */
  function finish(done) {
    now.done = true;
    text = done.name;
    app.ui.screen(SCREEN, null);
    app.audio.play('game:success');
    now.name = h('div.hunt-finale-name', { role: 'status', style: { '--tone': 'var(--phosphor)' } }, h('strong', null, done.name), h('span', null, `${done.place === 1 ? 'You were the first.' : `You are the ${nth(done.place)}.`}${done.first ? ' The coin on the glass is yours.' : ''}`));
    now.box.append(now.name);
    now.offs.push((t => () => clearTimeout(t))(setTimeout(stop, SHOW.leave + 6000)));       // a way that does not open must not keep anybody
  }

  /** Gives back the body, the eye and the interface. */
  function stop() {
    if (!now) return;
    const old = now;
    now = null; text = '';
    for (const off of old.offs) off();
    app.ui.screen(SCREEN, null);
    old.view?.();
    old.box.remove();
    old.end();
  }
  function leave() {
    if (!now || now.done) return;
    stop();
    app.net.request(TRACE.leave).catch(() => { /* it goes down by itself when nobody stands before it */ });
    app.tryUse('shell')?.hint?.('hunt.later', 'The question can wait. What you wrote is kept.', { once: false });
  }

  app.input.action('hunt.finale.skip', { label: 'Skip the way to the question', group: 'The Hunt', keys: ['KeyE'], priority: 50, when: () => now !== null && !now.asking }, { down: ask });
  app.bus.on('world:leave', stop);
  app.bus.on('net:lost', stop);
  app.bus.on('prop:remove', ({ prop }) => { if (now && prop?.id === now.prop && !now.done) { stop(); app.ui.toast('The cabinet has gone down again. Look at the four slots, and it comes back.'); } });

  return { start, stop, typed: () => text, get running() { return now !== null; } };
}
