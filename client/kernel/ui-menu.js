// The Esc menu: a small upright cabinet. Marquee on top, a line of phosphor text, every registered panel in its group,
// and a control deck with the four ways out. Also here: the menu that opens on another player.
import { h, icon, fmt } from './ui-dom.js';

const HOME = 'overglass';
const GROUPS = [['play', 'Play'], ['people', 'People'], ['me', 'Me'], ['system', 'System']];

export function createMenu(app, ui, panels) {
  function goodbye() {
    ui.closeAll();
    ui.fade(1, 260).then(() => location.assign(location.pathname));       // a fresh page is the cleanest way back to the title
  }

  async function savePassword() {
    let wrong = '';
    for (;;) {
      const answer = await ui.dialog({
        title: `Keep the name ${app.store.get('me').name}`, body: 'With a password this name is yours. You can come back to it from any browser.',
        fields: [{ key: 'password', label: 'Password, at least 8 characters', type: 'password', autocomplete: 'new-password', max: 200, error: wrong }],
        actions: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Save password', primary: true }],
      });
      if (answer?.action !== 'ok') return false;
      try {
        const { me } = await app.http.post('/api/claim', { password: answer.values.password });
        app.store.set('me', me);
        ui.toast(`${me.name} is yours now.`, { kind: 'good' });
        return true;
      } catch (err) { wrong = err.message; }
    }
  }

  async function signOut() {
    const me = app.store.get('me');
    if (me?.guest) {
      const answer = await ui.dialog({
        title: `Sign out and lose ${me.name}?`, body: 'You are playing as a guest. Without a password nobody can sign in under this name again, not even you.',
        actions: [{ id: 'out', label: 'Sign out anyway', danger: true }, { id: 'stay', label: 'Stay' }, { id: 'keep', label: 'Set a password', primary: true }],
      });
      if (answer?.action === 'keep') { await savePassword(); return; }
      if (answer?.action !== 'out') return;
    }
    try { await app.http.post('/api/logout'); app.net._stop(); goodbye(); } catch (err) { ui.toast(err.message, { kind: 'bad' }); }
  }

  // Leaving a world leads back to the one you came from, step by step, and to the city when there is none.
  const trail = [];
  app.bus.on('world:enter', ({ world }) => {
    if (trail.at(-2)?.id === world.id) trail.pop();
    else if (trail.at(-1)?.id !== world.id) trail.push({ id: world.id, name: world.name });
    if (trail.length > 30) trail.shift();
  });
  const go = what => { ui.closeAll(); what().catch(err => app.log.warn('Travel did not work:', err.message)); };       // travel tells the player itself

  // A label, so that the words under a button press it too.
  const deckButton = (cls, name, label, run, { disabled = false, hint = label } = {}) => h('label.deck-key', null,
    h(`button.round.${cls}`, { onclick: run, disabled, 'aria-label': hint, title: hint === label ? null : hint }, icon(name, 20)), h('span', { 'aria-hidden': 'true' }, label));

  function mount(el) {
    const me = app.store.get('me'), world = app.store.get('world'), here = app.players?.all?.().length ?? 1;
    const hour = new Date().getHours();
    const groups = new Map(GROUPS.map(([id, title]) => [id, { title, items: [] }]));
    for (const e of panels.menuEntries()) {
      if (!groups.has(e.group)) groups.set(e.group, { title: e.group[0].toUpperCase() + e.group.slice(1), items: [] });
      groups.get(e.group).items.push(e);
    }
    const shown = [...groups.values()].filter(g => g.items.length);
    const inHub = world?.slug === HOME, before = trail.at(-2);

    el.append(
      h('div.cab-marquee', null, h('i.bulbs.chase', { 'aria-hidden': 'true' }), h('strong', null, 'QUARTERLIGHT'), h('i.bulbs.chase', { 'aria-hidden': 'true' })),
      h('div.cab-glass.screen', null,
        h('p', null, h('span.truncate', null, me ? `${hour < 5 ? 'STILL UP' : 'YOU\'VE GOT NEXT'}, ${me.name}` : 'YOU\'VE GOT NEXT'), h('span.cab-coins', null, `◎ ${fmt(app.store.get('coins', 0))}`)),
        world ? h('p.cab-where', null, h('span.truncate', null, world.name), h('span', null, here === 1 ? 'JUST YOU HERE' : `${here} PEOPLE HERE`)) : null),
      h('nav.cab-groups', { 'aria-label': 'Menu', class: shown.length < 2 ? 'is-single' : '' }, h('div.cab-columns', null, shown.map(g => h('section', null, h('h3.label', null, g.title),
        g.items.map(e => h('button.cab-entry', { onclick: e.run, data: { panel: e.id } }, e.icon ? icon(e.icon) : icon('square'), h('span.grow', null, e.label),
          e.action && app.input ? h('kbd', { 'aria-hidden': 'true' }, app.input.glyph(e.action)) : null)))))),
      h('div.cab-deck', null,
        deckButton('is-ember', 'play', 'Resume', () => ui.closeAll()),
        deckButton('is-teal', 'house', 'Go home', () => go(() => app.travel.home()), { disabled: inHub }),
        deckButton('is-bulb', 'door-open', 'Leave world', () => go(() => app.travel.to(before?.id ?? HOME)), { disabled: inHub && !before, hint: before ? `Leave world, back to ${before.name}` : 'Leave world' }),
        deckButton('is-ash', 'log-out', 'Sign out', signOut),
        deckButton('is-rose', 'power', 'Quit to title', goodbye)),
    );
    el.querySelector('.is-ember').dataset.autofocus = '';
  }

  return ui.panel({ id: 'menu', title: 'Menu', size: 'md', bare: true, mount });
}

/** Actions on another player, collected from all modules. It opens with E on somebody, or from any list through the bus event "ui:player". */
export function createPlayerMenu(app, ui) {
  const entries = new Map();

  function playerMenu(e) {
    if (!e?.id || !e.label || typeof e.run !== 'function') throw new Error('ui.playerMenu needs id, label and run');
    if (entries.has(e.id)) throw new Error(`The player action "${e.id}" is already registered`);
    entries.set(e.id, e);
    return () => { if (entries.get(e.id) === e) entries.delete(e.id); };
  }
  const usable = p => [...entries.values()].filter(e => { try { return !e.when || e.when(p); } catch (err) { app.log.error(`The player action "${e.id}" failed`, err); return false; } })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const panel = ui.panel({
    id: 'player', title: 'Player', icon: 'user', size: 'sm',
    mount(el, p) {
      if (!p) return;
      const list = usable(p);
      el.closest('.panel').querySelector('h2').textContent = p.name;
      el.append(
        h('div.row.player-card', null, h('span.initials', { style: { '--tone': /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : null } }, p.initials ?? '???'),
          h('div', null, h('div.item-title', null, p.name), h('div.item-sub', null, ({ guest: 'Guest', user: 'Wright', mod: 'Moderator', admin: 'Runs this place' })[p.role] ?? 'Wright'))),
        list.length ? h('div.list', null, list.map((e, i) => h('button.item', {
          data: i === 0 ? { autofocus: '' } : {},
          onclick: () => { panel.close(); try { Promise.resolve(e.run(p)).catch(err => ui.toast(err.message, { kind: 'bad' })); } catch (err) { app.log.error(`The player action "${e.id}" failed`, err); ui.toast('That did not work. Try again.', { kind: 'bad' }); } },
        }, icon(e.icon ?? 'chevron-right'), h('span.item-main', null, typeof e.label === 'function' ? e.label(p) : e.label)))) : h('p.sub', null, 'There is nothing to do here yet.'),
      );
    },
  });
  const open = p => { if (p && !p.me) panel.open(p); };

  /** The person in front of you, close enough to talk to, or null. */
  function facing() {
    const { player, players } = app, dir = player.look(), at = player.eye();
    let best = null, bestDot = 0.93;
    for (const p of players.all()) {
      if (p.me) continue;
      const x = p.x - at[0], y = p.y + 1.1 - at[1], z = p.z - at[2], d = Math.hypot(x, y, z);
      if (d > 3.6 || d < 0.01) continue;
      const dot = (x * dir[0] + y * dir[1] + z * dir[2]) / d;
      if (dot > bestDot) { bestDot = dot; best = p; }
    }
    return best;
  }

  return {
    playerMenu,
    /** Called once every part of the app exists. */
    bind() {
      app.bus.on('ui:player', e => open(e?.player ?? app.players?.get(e?.id)));
      if (!app.interact || !app.players || !app.player) return;
      let who = null;
      app.interact.add({
        id: 'ui.player', priority: -10, range: 4,
        at: () => { who = entries.size ? facing() : null; return who ? [who.x, who.y + 1.2, who.z] : null; },
        enabled: () => entries.size > 0 && !ui.anyOpen(),
        label: () => who?.name ?? '', run: () => open(who),
      });
    },
  };
}
