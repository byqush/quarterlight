// The plate at the right edge while one stands near a Raising: what it will be, how far it is, and whose hands were in it.
import { ORDER } from '../../../../shared/constants.js';
import { REACH } from '../../shared/raising.js';

const NEAR = 30;                         // metres at which the plate appears
const NAMES = 5;
const number = n => n.toLocaleString('en-US');

export function createPlate(app, sites) {
  const { h, icon } = app.ui;
  const title = h('h3'), by = h('p'), bar = h('div.build-raise-bar', null, h('i')), count = h('b.num'), rest = h('span'), names = h('ul'), hint = h('p.build-raise-hint');
  const el = h('section.build-raise', { hidden: true, 'aria-label': 'Raising' }, h('header', null, title, by), bar, h('p.build-raise-count', null, count, rest), names, hint);
  app.ui.hud({ id: 'build.raising', slot: 'right', order: 25, modes: ['play', 'build'], mount(slot) { slot.append(el); } });
  let clock = 0, drawn = '';

  function draw(near) {
    const s = near?.view, state = !s ? '' : near.rising ? 'rising' : near.pouring ? 'pouring' : app.store.get('mode') === 'build' ? 'build' : near.gap <= REACH - 1 ? 'here' : 'far';
    const next = s ? `${s.id}|${s.left}|${s.count}|${s.helpers.map(p => p.name + p.n)}|${state}|${app.input.glyph('interact.use')}` : '';
    if (next === drawn) return;
    drawn = next;
    el.hidden = !s;
    if (!s) return;
    const done = s.total - s.left;
    title.textContent = s.title;
    by.textContent = `${s.by.name} started this Raising`;
    bar.style.setProperty('--done', String(done / Math.max(1, s.total)));
    count.textContent = number(done);
    rest.textContent = ` of ${number(s.total)} blocks`;
    names.replaceChildren(...s.helpers.slice(0, NAMES).map(p => h('li', null, h('span', null, p.name), h('b.num', null, number(p.n)))), ...(s.count > NAMES ? [h('li.is-more', null, `and ${number(s.count - NAMES)} more`)] : []));
    names.hidden = !s.helpers.length;
    hint.replaceChildren(...({
      rising: [icon('sparkles', 16), 'It is complete. Look up.'],
      pouring: [icon('sparkles', 16), 'It flows. Move along the light.'],
      build: ['Stop building, then you can pour. Or place its blocks by hand.'],
      here: app.input.device === 'touch' ? ['Tap "Pour blocks". No tools needed.'] : ['Hold', h('kbd', null, app.input.glyph('interact.use')), 'and pour. No tools needed.'],
      far: ['Come closer to help.'],
    }[state]));
  }
  app.engine.onUpdate(dt => {
    clock += dt;
    if (clock < 0.15) return;
    clock = 0;
    draw(sites.nearest(NEAR));
  }, ORDER.UI);
}
