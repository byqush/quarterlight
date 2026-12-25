// The card at the edge of the screen: it slides out, the machine bites, light falls through, one line says what is near, and it is gone again.
// And the short flight to where it lives, so that everybody sees where that is.
import { HUD } from '../../shared/ids.js';
import { RING, fieldOf, firstWords } from '../../shared/tonight.js';
import { readingTime } from '../lib.js';
import { createCard } from './card.js';

const IN_MS = 420, EACH_MS = 330, STAY_MS = 2500, OUT_MS = 260;
const FIRST_MS = 5000;             // the first time it stays so long, and as long as its words need to be read
const FLY_MS = 620, LIVES_MS = 4200;

export function createSlip(shell, { card, line, open }) {
  const { app } = shell, { h } = app.ui, [slot, order] = HUD.card;
  let part = null, box = null, timers = [];

  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  function gone() { for (const t of timers) clearTimeout(t); timers = []; part?.remove(); part = box = null; }
  function leave() { box?.classList.add('is-leaving'); later(shell.calm() ? 0 : OUT_MS, gone); }
  function hang(el) {
    shell.floor.take();                                      // hints wait for it, as for everything that is said
    gone();
    box = el;
    part = app.ui.hud({ id: 'shell.card', slot, order, mount(place) { place.append(el); } });
  }

  /** How somebody gets to the card, with the sign of the device in the hand. Esc is no action, so nobody can be asked for its sign. */
  const menuKey = () => (app.input.device === 'pad' ? [h('kbd', null, 'Menu')] : [h('kbd', null, 'Esc'), ' Menu']);
  /** The small card with its words. On glass it is a button, and a finger opens the big one. */
  function hold(paper, words, read) {
    const touch = shell.device.kind === 'touch';
    return h(touch ? 'button.shell-slip' : 'div.shell-slip', { role: touch ? null : 'status', ...(touch ? { 'aria-label': 'Open the card', onclick: () => { gone(); read?.(); open(); } } : {}) }, paper.el, words.length ? h('p.shell-slip-words', null, words) : null);
  }

  /** The first time: it says that there is a card and how one gets to it, and covers nothing. What has been done already is punched before their eyes. read(): it has hung there long enough, or somebody has taken it. */
  function first(done, bitten, read) {
    const { fields } = card(), paper = createCard(shell, { fields, done: [], small: true }), text = firstWords(fields.length);
    const way = shell.device.kind === 'touch' ? ['Tap the card to look at it.'] : [...menuKey(), ', then Tonight'];
    hang(hold(paper, [h('strong', null, 'Tonight'), h('span', null, text), h('span', null, way)], read));
    app.audio.play('shell:card', { volume: 0.6 });
    done.forEach((id, i) => later(IN_MS + i * EACH_MS, () => paper.punch(id)));
    later(IN_MS + done.length * EACH_MS, bitten);
    later(IN_MS + done.length * EACH_MS + FIRST_MS + readingTime(text), () => { read(); leave(); });
  }

  /** Shows these fields being punched, all in one go. bitten(): the holes are there, it has been seen. */
  function punch(ids, bitten) {
    const { fields, done } = card(), paper = createCard(shell, { fields, done: done.filter(id => !ids.includes(id)), small: true });
    const names = ids.filter(id => id !== RING).map(id => fieldOf(id).title), next = line();
    // The ring in the middle has no name, not even now.
    const words = [names.length ? h('strong', null, names.join(', ')) : null, next ? h('span', null, next) : null].filter(Boolean);
    hang(hold(paper, words));
    app.audio.play('shell:card', { volume: 0.6 });
    ids.forEach((id, i) => later(IN_MS + i * EACH_MS, () => paper.punch(id)));
    later(IN_MS + ids.length * EACH_MS, bitten);
    later(STAY_MS + (ids.length - 1) * EACH_MS, leave);
  }

  /** The card flies into the menu. There is no key for it on the screen, so a small sign says which one it is; on a touch screen the key itself lights up. */
  function goHome() {
    const { fields, done } = card(), dock = shell.device.kind === 'touch' ? app.ui.root.querySelector('.shell-dock-key[data-key=menu]') : null;
    const paper = createCard(shell, { fields, done, small: true }).el;
    if (dock?.checkVisibility()) {
      const r = dock.getBoundingClientRect(), ghost = h('div.shell-flight', null, paper);
      app.ui.root.append(ghost);
      const done = () => { ghost.remove(); dock.classList.add('is-home'); setTimeout(() => dock.classList.remove('is-home'), LIVES_MS); };
      if (shell.calm()) { done(); return; }
      const g = ghost.getBoundingClientRect(), dx = r.left + r.width / 2 - (g.left + g.width / 2), dy = r.top + r.height / 2 - (g.top + g.height / 2);
      ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(0.16) rotate(8deg)`, opacity: 0.9 }], { duration: FLY_MS, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }).finished.then(done, done);
      return;
    }
    hang(h('div.shell-slip.is-home', { role: 'status' }, paper, h('p.shell-slip-words', null, h('strong', null, menuKey()), h('span', null, 'The card lives in there.'))));
    if (!shell.calm()) {
      const r = box.getBoundingClientRect(), dx = innerWidth / 2 - (r.left + r.width / 2), dy = innerHeight / 2 - (r.top + r.height / 2);
      box.animate([{ transform: `translate(${dx}px,${dy}px) scale(2.1)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: FLY_MS, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
    }
    later(LIVES_MS, leave);
  }

  return { first, punch, goHome, gone, get showing() { return part !== null; } };
}
