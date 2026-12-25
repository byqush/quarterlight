// The shelf: ready-made games on top, below them every machine by group. One press and the thing is in your hands.
import { createPlan } from '../../shared/kit.js';
import { maquette } from './maquette.js';
import { matches } from './words.js';

const GROUPS = ['Triggers', 'Answers', 'Lamps', 'Movers', 'Circuits', 'Games'];       // machines of other squads follow
const HINTS = {
  Triggers: 'They notice people', Answers: 'Light, sound and words', Lamps: 'They shine until a wire says otherwise', Movers: 'Doors, lifts and moving ground', Circuits: 'Little boxes that think', Games: 'Rules, points and finish lines',
};
const PICTURE = [440, 260];
const REST_MS = 1000;                      // a button that names another game now is not pressed by the second half of a double click

export function createShelf(app, tools, { carried }) {
  const { ui, reg } = app, { h, icon } = ui;
  const models = new Map();                 // kit id -> canvas with its drawing
  const pictures = new Map();               // prop type -> address of its picture
  let tab = 'all', query = '';

  /** What was chosen is in the hands now, so everything makes way for the world, the menu one may have come from included. */
  const take = (run, game = false) => () => { ui.closeAll(); carried(run, game); };

  // ── pictures arrive one after another, so that the shelf itself opens at once ──
  function artist() {
    const queue = [];
    let timer = 0, open = true;
    const next = () => {
      timer = 0;
      const job = queue.shift();
      if (!job || !open) return;
      try { job(); } catch (err) { app.log.warn('A picture of the shelf could not be drawn', err); }
      timer = setTimeout(next, 0);
    };
    return { add(job) { queue.push(job); if (!timer) timer = setTimeout(next, 30); }, stop() { open = false; clearTimeout(timer); } };
  }

  function kitCard(kit, paint) {
    let canvas = models.get(kit.id);
    if (!canvas) {
      canvas = h('canvas', { width: PICTURE[0], height: PICTURE[1], 'aria-hidden': 'true' });
      paint.add(() => { maquette(canvas, createPlan(kit, reg), reg); models.set(kit.id, canvas); });
    }
    return h('button.card.logic-kit', { onclick: take(() => tools.kits.carry(kit.id), true) },
      h('span.logic-kit-picture', null, canvas),
      h('strong.logic-kit-title', null, kit.title),
      h('span.card-meta', null, kit.blurb),
      h('span.logic-kit-facts', null, h('span', null, icon('users', 15), kit.players), h('span', null, icon('clock', 15), `${kit.minutes} min`)));
  }

  function machineCard(g, paint) {
    const img = h('img', { alt: '', width: 64, height: 64 });
    if (pictures.has(g.id)) img.src = pictures.get(g.id);
    else paint.add(() => { pictures.set(g.id, img.src = app.props.icon(g.id)); });
    return h('button.logic-machine', { onclick: take(() => tools.placer.gadget(g.id)) },
      h('span.logic-machine-picture', null, img), h('span.logic-machine-text', null, h('strong', null, g.title), h('span', null, g.blurb)));
  }

  function groups() {
    const by = new Map(GROUPS.map(g => [g, []]));
    for (const g of reg.kind('gadgets').all()) {
      if (!reg.props.has(g.id) || reg.props.get(g.id).hidden) continue;
      const name = g.group ?? 'More';
      if (!by.has(name)) by.set(name, []);
      by.get(name).push(g);
    }
    return [...by].filter(([, list]) => list.length);
  }

  const panel = ui.panel({
    id: 'logic.shelf', title: 'Machines and games', icon: 'cable', size: 'lg', menu: { label: 'Machines and games', order: 32, group: 'Create' },
    when: () => app.player.can('build'),
    mount(el) {
      const paint = artist(), all = groups(), names = ['all', 'ready', ...all.map(([name]) => name)], titles = { all: 'Everything', ready: 'Ready games', Games: 'Rules' };
      if (!names.includes(tab)) tab = 'all';
      const box = h('input', { type: 'search', placeholder: 'Search: door, light, race …', 'aria-label': 'Search machines and games', value: query, 'data-autofocus': true, autocomplete: 'off', spellcheck: 'false', oninput: () => { query = box.value.trim(); if (query) choose('all'); fill(); } });
      const tabs = h('div.tabs', { role: 'tablist' }, names.map(name => h('button', { role: 'tab', data: { tab: name }, onclick: () => { choose(name); query = box.value = ''; fill(); } }, titles[name] ?? name)));
      const list = h('div.logic-shelf'), undo = h('button.ghost.small.logic-undo', { hidden: true, onclick: async () => {
        undo.disabled = true;
        try { await tools.kits.undo(); } catch (err) { ui.toast(err.message, { kind: 'warn' }); }
        await offer();                                             // the one before it can go as well
        setTimeout(() => { undo.disabled = false; }, REST_MS);
      } });
      const offer = () => tools.kits.last().then(name => { undo.hidden = !name; if (name) undo.replaceChildren(icon('undo-2', 16), `Take back ${name}`); });
      offer();
      el.classList.add('logic-shelf-body');
      el.append(h('div.logic-shelf-top', null, h('label.search', null, icon('search'), box), undo), tabs, list);

      function choose(name) {
        tab = name;
        for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === name));
      }
      function fill() {
        const section = (title, hint, body) => h('section', null, h('h3', null, title, hint ? h('span', null, hint) : null), body), parts = [];
        if (tab === 'all' || tab === 'ready') {
          const kits = tools.kits.all().filter(kit => !query || matches(query, kit.title, kit.blurb, 'game ready'));
          if (kits.length) parts.push(section('Ready games', 'Put one down, play it, then change it', h('div.logic-kits', null, kits.map(kit => kitCard(kit, paint)))));
        }
        if (tab !== 'ready') for (const [name, items] of all) {
          if (tab !== 'all' && tab !== name) continue;
          const fits = items.filter(g => !query || matches(query, g.title, g.blurb, name, reg.props.get(g.id).tags ?? []));
          if (fits.length) parts.push(section(titles[name] ?? name, HINTS[name], h('div.logic-machines', null, fits.map(g => machineCard(g, paint)))));
        }
        list.replaceChildren(...(parts.length ? parts : [h('div.empty', null, icon('search-x'), h('p', null, `Nothing here is called “${query}”. Try what it should do: open, count, jump.`))]));
        list.scrollTop = 0;
      }
      choose(tab);
      fill();
      return () => { paint.stop(); el.classList.remove('logic-shelf-body'); };
    },
  });

  return { open: () => panel.open(), close: () => panel.close(), get isOpen() { return panel.isOpen; } };
}
