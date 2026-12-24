// The punch card itself, drawn once for the menu, for the edge of the screen and for its last moment. It knows how it looks, not what anything means.
import { RING, fieldOf } from '../../shared/tonight.js';

const CALM_MS = 0, BITE_MS = 90;       // ms between the clack and the hole

/** ids in rows of three. A last row that is not full stands in the middle. */
export const rowsOf = ids => { const out = []; for (let i = 0; i < ids.length; i += 3) out.push(ids.slice(i, i + 3)); return out; };

/** The place where the machine bites: a printed ring with the sign in it, later a hole with light behind it. */
function spot(app, id, open) {
  const { h, icon } = app.ui, f = fieldOf(id);
  return h('span.shell-card-spot', { 'aria-hidden': 'true' }, f.icon && open ? icon(f.icon, 26) : null, h('i.shell-card-hole'));
}

/** How a field is read aloud. The middle has no name, and says so. */
const spoken = (id, done) => { const f = fieldOf(id); return id === RING ? (done ? 'A hole, and light behind it' : 'An empty ring') : `${f.title}, ${done ? 'done' : 'open'}`; };

/**
 * create(shell, { fields, done, small, action }) -> { el, punch(id), holes }
 *   done    ids that are holes already       small   only the rings and holes, no words
 *   action  id -> an element that stands under the words of an open field, or null
 */
export function createCard(shell, { fields, done, small = false, action = () => null }) {
  const { app } = shell, { h } = app.ui, cells = new Map(), holes = new Set(done);

  function words(id) {
    const f = fieldOf(id), punched = holes.has(id);
    if (id === RING) return null;
    return h('div.shell-card-words', null, h('h3', null, f.title), h('p', null, punched ? f.done : f.line), punched ? null : action(id));
  }
  function fill(cell, id) {
    const punched = holes.has(id);
    cell.className = `shell-card-field${id === RING ? ' is-ring' : ''}${punched ? ' is-punched' : ''}`;
    if (small) { cell.replaceChildren(spot(app, id, !punched)); return; }
    cell.replaceChildren(...[spot(app, id, !punched), id === RING ? h('span.sr-only', null, spoken(id, punched)) : words(id)].filter(Boolean));
  }

  const rows = rowsOf(fields).map(row => h('div.shell-card-row', { role: small ? null : 'list' }, row.map(id => {
    const cell = h('div', { role: small ? null : 'listitem', data: { field: id } });
    cells.set(id, cell);
    fill(cell, id);
    return cell;
  })));
  // North stands on it only as long as the card really lies like the city.
  const head = small ? null : h('header.shell-card-head', null, h('b', null, 'TONIGHT'), fields.length === 9 ? h('span.shell-card-north', { 'aria-hidden': 'true' }, h('i'), 'N') : null, h('span', null, 'OVERGLASS, ADMIT ONE'));
  const el = h('div.shell-card', { class: small ? 'is-small' : '', 'aria-hidden': small ? 'true' : null }, h('div.shell-card-print', null, head, ...rows));

  return {
    el, holes,
    /** The clack, and a moment later the hole. The disc of paper falls out of it. */
    punch(id) {
      const cell = cells.get(id);
      if (!cell || holes.has(id)) return;
      app.audio.play('shell:punch');
      setTimeout(() => {
        holes.add(id);
        fill(cell, id);
        if (shell.calm()) return;
        cell.classList.add('is-new');
        el.classList.remove('is-hit');
        void el.offsetWidth;
        el.classList.add('is-hit');
        cell.querySelector('.shell-card-spot').append(h('b.shell-card-chad'));
      }, shell.calm() ? CALM_MS : BITE_MS);
    },
  };
}
