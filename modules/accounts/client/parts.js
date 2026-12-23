// Small things several parts of this module need: the picture of a person, rows of people, buttons that wait for the server.
import { ago } from '../shared/time.js';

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

  /** Runs a request while its button is asleep. A refusal becomes a toast, or goes to fail(message). Resolves with the answer, or null. */
  async function attempt(button, fn, fail = message => ui.toast(message, { kind: 'bad' })) {
    if (button?.disabled) return null;
    if (button) button.disabled = true;
    try { return (await fn()) ?? {}; } catch (err) { fail(err.message); return null; } finally { if (button) button.disabled = false; }
  }

  /** Fills el with what load() brings: a quiet line while waiting, a sentence and a button when it fails. draw(data) returns nodes. */
  async function fill(el, load, draw) {
    const slow = setTimeout(() => el.replaceChildren(h('p.dim', { role: 'status' }, 'One moment...')), 250);
    try {
      const data = await load();
      clearTimeout(slow);
      if (el.isConnected) el.replaceChildren(...[draw(data)].flat(Infinity).filter(Boolean));
    } catch (err) {
      clearTimeout(slow);
      if (el.isConnected) el.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, err.message), h('button', { onclick: () => fill(el, load, draw) }, 'Try again')));
    }
  }

  return {
    face, person, attempt, fill, colour,
    /** "2 hours ago" by the clock of the server. */
    ago: at => ago(at, app.net.now()),
    /** Heading and explanation above a group of controls in a tab. */
    section: (title, sub, ...children) => h('section.accounts-section', null, h('h3', null, title), sub ? h('p.sub', null, sub) : null, children),
  };
}
