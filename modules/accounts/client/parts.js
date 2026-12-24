// Small things several parts of this module need: the picture of a person, rows of people, buttons that wait for the server.
import { ago } from '../shared/time.js';

const TWICE_MS = 1000;                    // so long after something was done the second half of a double click counts for nothing
export const TONE = /^#[0-9a-f]{6}$/i;
/** Text beside a name. Staff should be recognisable, everybody else is simply a player. */
export const ROLE = { mod: 'Moderator', admin: 'Runs this place' };

export function createParts(app) {
  const { ui } = app, { h, icon } = ui;
  const colour = c => (TONE.test(c ?? '') ? c : null);

  /** Head and shoulders of a person, size in pixels. Shows the three initials until the picture is there, and for good without the avatars module. */
  function face(person, size = 44) {
    const el = h('span.accounts-face', { style: { '--tone': colour(person?.color), '--size': `${size / 16}rem` }, 'aria-hidden': 'true' }, person?.initials ?? '???');
    const avatars = app.tryUse('avatars');
    if (avatars?.portrait && person) {
      // Who has not chosen a look yet gets the one that follows from the name, as in the world.
      Promise.resolve().then(() => avatars.portrait(person.avatar ?? null, Math.round(size * Math.min(2, devicePixelRatio || 1)), { name: person.name }))
        .then(url => { if (url) el.replaceChildren(h('img', { src: url, alt: '', draggable: 'false' })); })
        .catch(err => app.log.debug('no portrait:', err.message));
    }
    return el;
  }

  /** A row for lists of people: face, name, a line below, and whatever stands at the end. onclick makes the whole row a button. */
  function person(p, { sub = null, end = null, onclick = null, size = 40 } = {}) {
    return h(onclick ? 'button.item' : 'div.item', onclick ? { onclick } : null, face(p, size),
      h('span.item-main', null, h('span.item-title.truncate', { style: { display: 'block' } }, p.name, p.online ? h('i.dot.on.accounts-here', { title: 'Here now' }) : null), sub ? h('span.item-sub', { style: { display: 'block' } }, sub) : null), end);
  }

  // ── the focus ─────────────────────────────────────────────────────────
  const lost = () => !document.activeElement || document.activeElement === document.body;
  /** The focus goes to a place, not to a button in it: whoever presses Enter once more must not do the next thing without having read it. */
  function land(el) {
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  /** Draws the inside of el anew. Whoever had the focus in there goes on from the same place. */
  function swap(el, ...nodes) {
    const had = el.contains(document.activeElement);
    el.replaceChildren(...nodes);
    if (had && lost()) land(el);
  }
  /** Call it before a button falls asleep or away. What it returns brings the focus back: to the button, or when that is gone to what is left around it. */
  function home(button) {
    if (!button || document.activeElement !== button) return () => {};
    const around = [];
    for (let el = button.parentElement; el; el = el.matches('.panel, .dialog') ? null : el.parentElement) around.push(el);
    return () => {
      if (!lost()) return;                                 // somebody has gone on already
      const seen = el => el.isConnected && el.checkVisibility();
      if (seen(button) && !button.disabled) button.focus({ preventScroll: true });
      else { const el = around.find(seen); if (el) land(el); }
    };
  }

  // ── asking the server ─────────────────────────────────────────────────
  let done = { at: -Infinity };
  /** The second half of a double click: by now another row, or another word, stands under the pointer. The same button with the same word may be pressed as fast as anybody likes. */
  const isEcho = button => window.event?.type === 'click' && window.event.detail > 1 && performance.now() - done.at < TWICE_MS && (button !== done.button || button.textContent !== done.word);

  /** Runs a request while its button is asleep. A refusal becomes a toast, or goes to fail(message). Resolves with the answer, or null. */
  async function attempt(button, fn, fail = message => ui.toast(message, { kind: 'bad' })) {
    if (button?.disabled || (button && isEcho(button))) return null;
    const back = home(button), word = button?.textContent;
    if (button) button.disabled = true;
    try {
      const answer = (await fn()) ?? {};
      done = { at: performance.now(), button, word };
      return answer;
    } catch (err) { fail(err.message); return null; } finally {
      if (button) button.disabled = false;
      back();
      setTimeout(back);                                    // whoever asked may draw anew as soon as the answer is there
    }
  }

  /** Fills el with what load() brings: a quiet line while waiting, a sentence and a button when it fails. draw(data) returns nodes. */
  async function fill(el, load, draw) {
    const slow = setTimeout(() => swap(el, h('p.dim', { role: 'status' }, 'One moment...')), 250);
    try {
      const data = await load();
      clearTimeout(slow);
      if (el.isConnected) swap(el, ...[draw(data)].flat(Infinity).filter(Boolean));
    } catch (err) {
      clearTimeout(slow);
      if (el.isConnected) swap(el, h('div.empty', null, icon('unplug'), h('p', null, err.message), h('button', { onclick: () => fill(el, load, draw) }, 'Try again')));
    }
  }

  return {
    face, person, attempt, fill, colour, swap, home, land,
    /** "2 hours ago" by the clock of the server. */
    ago: at => ago(at, app.net.now()),
    /** Heading and explanation above a group of controls in a tab. */
    section: (title, sub, ...children) => h('section.accounts-section', null, h('h3', null, title), sub ? h('p.sub', null, sub) : null, children),
  };
}
