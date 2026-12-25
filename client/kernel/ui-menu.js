// The Esc menu: a small upright cabinet. Marquee on top, a line of phosphor text, every registered panel in its group,
// and a control deck with the ways out. Also here: the menu that opens on another player.
import { h, icon, fmt } from './ui-dom.js';
import { deviceOf, signOf } from './ui-signs.js';
import { passes } from './interact.js';

const HOME = 'overglass';
const GROUPS = [['play', 'Go'], ['yours', 'Yours'], ['create', 'Create'], ['people', 'People'], ['system', 'System']];
const MANY = 14;                // entries from which the cabinet gets wider and stands in three columns
const LOW = 40;                 // fewer lines of text than this fit on the screen, because it is small or the text is big: the list needs the room of the sign
const fits = name => name.length <= 16 && name.split(' ').every(word => word.length <= 8);        // on two lines under a round button of a phone
const DEVICE_LOOK = 400;        // ms between two looks at what the player holds in the hands
const LIST_LOOK = 1000;         // and at what belongs into the list
const TRAIL = 'ql.trail';       // the way back survives F5, but not the tab

export function createMenu(app, ui, panels) {
  function goodbye() {
    ui.closeAll();
    ui.fade(1, 260).then(() => location.replace(location.pathname));      // a fresh page is the cleanest way back to the title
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
        await kept(me);
        return true;
      } catch (err) { wrong = err.message; }
    }
  }

  /** The moment after: the one thing that still can go wrong is a forgotten password, and nobody here can send a new one. */
  async function kept(me) {
    const you = app.tryUse('accounts')?.you;
    if (!you) { ui.toast(`${me.name} is yours now.`, { kind: 'good' }); return; }
    const answer = await ui.dialog({
      title: `${me.name} is yours now.`, body: 'Nobody can send you a forgotten password. A recovery code on paper lets you in without it.',
      actions: [{ id: 'later', label: 'Not now' }, { id: 'print', label: 'Print a recovery code', primary: true }],
    });
    if (answer?.action === 'print') you('account');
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
  let trail = null, stepping = false;                    // stepping: the way back was chosen, so the last step is taken off again
  function recall() {
    try { const was = JSON.parse(sessionStorage.getItem(TRAIL)); if (was?.me === app.store.get('me')?.id && Array.isArray(was.list)) return was.list.filter(w => typeof w?.id === 'string' && typeof w.name === 'string'); } catch { /* then it begins here */ }
    return [];
  }
  const keep = () => { try { sessionStorage.setItem(TRAIL, JSON.stringify({ me: app.store.get('me')?.id, list: trail })); } catch { /* only F5 forgets it */ } };
  app.bus.on('world:enter', ({ world }) => {
    trail ??= recall();
    if (stepping && trail.at(-2)?.id === world.id) trail.pop();
    else if (trail.at(-1)?.id !== world.id) trail.push({ id: world.id, name: world.name, city: world.slug === HOME });
    stepping = false;
    if (trail.length > 30) trail.shift();
    keep();
  });
  /** A world that gets a new name while we stand in it, or that the shell knows by a newer one, is called by that from then on. */
  function rename(id, name) {
    const old = trail?.filter(w => w.id === id && w.name !== name) ?? [];
    for (const w of old) w.name = name;
    if (old.length) keep();
  }
  app.bus.on('world:update', ({ patch }) => { const world = app.store.get('world'); if (patch?.name && world) rename(world.id, world.name); });
  const go = what => { ui.closeAll(); what().catch(err => app.log.warn('Travel did not work:', err.message)); };       // travel tells the player itself

  /** To the world before this one it is a step back, to any other a step on. */
  const leadTo = id => go(() => { stepping = trail?.at(-2)?.id === id; return app.travel.to(id).finally(() => { stepping = false; }); });

  /** In the city, home is the pad on the terrace where everybody arrives. */
  function goHome(inHub) {
    if (!inHub) { go(() => app.travel.home()); return; }
    ui.closeAll();
    if (app.net.online) app.player.respawn('home');
    else ui.toast('There is no connection right now. Try again as soon as it is back.', { kind: 'warn' });
  }

  // A label, so that the words under a button press it too. brief: what stands there where the whole label would end in dots.
  const deckButton = (cls, name, label, run, brief = label) => h('label.deck-key', null, h(`button.round.${cls}`, { onclick: run, 'aria-label': label, title: label }, icon(name, 20)), h('span', { 'aria-hidden': 'true' }, brief));

  /** A sign at the lower edge while the list goes on below it. */
  function moreSign(list) {
    const panel = list.closest('.panel'), low = () => panel.classList.toggle('is-low', innerHeight < LOW * parseFloat(getComputedStyle(document.documentElement).fontSize));
    const sign = h('button.cab-more', { tabindex: '-1', 'aria-hidden': 'true', onclick: () => list.scrollBy({ top: list.clientHeight * 0.8, behavior: ui._calm() ? 'auto' : 'smooth' }) }, icon('chevron-down', 18), 'More');
    const look = () => { sign.style.visibility = list.scrollHeight - list.scrollTop - list.clientHeight > 10 ? 'visible' : 'hidden'; }, sizes = new ResizeObserver(() => { low(); look(); });
    low();
    list.append(sign);
    list.addEventListener('scroll', look, { passive: true });
    sizes.observe(list); sizes.observe(list.firstElementChild);
    look();
    return () => sizes.disconnect();
  }

  function fill(el) {
    const me = app.store.get('me'), world = app.store.get('world'), here = app.players?.all?.().length ?? 1;
    const hello = new Date().getHours() < 5 ? 'STILL UP' : 'YOU\'VE GOT NEXT', phone = Math.min(innerWidth, innerHeight) <= 480;         // on a phone, upright or not, a long name has no room beside other words
    const groups = new Map(GROUPS.map(([id, title]) => [id, { title, items: [] }]));
    for (const e of panels.menuEntries()) {
      const id = e.group.toLowerCase();
      if (!groups.has(id)) groups.set(id, { title: e.group[0].toUpperCase() + e.group.slice(1), items: [] });
      groups.get(id).items.push(e);
    }
    const shown = [...groups.values()].filter(g => g.items.length), count = shown.reduce((n, g) => n + g.items.length, 0);
    const mine = app.tryUse?.('shell')?.home?.() ?? null;                                  // the own world, { id, name }
    if (mine) rename(mine.id, mine.name);
    const inHub = world?.slug === HOME, before = trail?.at(-2), brief = (name, words) => (phone && !fits(name) ? words : undefined);
    el.closest('.panel').classList.toggle('is-many', count > MANY);

    const keys = [];
    // Only what the hands can press: on a gamepad one chooses with the stick, and most panels have no button of their own there.
    const entry = e => {
      const key = h('kbd', { 'aria-hidden': 'true', hidden: true });
      if (e.action && app.input) keys.push(device => { const cap = signOf(app, e.action, device)?.cap; key.hidden = !cap; key.textContent = cap ?? ''; });
      return h('button.cab-entry', { onclick: e.run, data: { panel: e.id } }, e.icon ? icon(e.icon) : icon('square'), h('span.grow', null, e.label), key);
    };

    el.append(
      h('div.cab-marquee', null, h('i.bulbs.chase', { 'aria-hidden': 'true' }), h('strong', null, 'QUARTERLIGHT'), h('i.bulbs.chase', { 'aria-hidden': 'true' })),
      h('div.cab-glass.screen', null,
        h('p', null, h('span.truncate', null, !me ? 'YOU\'VE GOT NEXT' : phone && me.name.length > 9 ? me.name : `${hello}, ${me.name}`), h('span.cab-coins', null, `◎ ${fmt(app.store.get('coins', 0))}`)),
        world ? h('p.cab-where', null, h('span.truncate', null, world.name), company(here)) : null),
      h('nav.cab-groups', { 'aria-label': 'Menu', class: shown.length < 2 ? 'is-single' : '' }, h('div.cab-columns', null, shown.map(g => h('section', null, h('h3.label', null, g.title), g.items.map(entry))))),
      h('div.cab-deck', null,
        deckButton('is-ember', 'play', 'Resume', () => ui.closeAll()),
        inHub ? deckButton('is-teal', 'map-pin', 'Back to the terrace', () => goHome(true), phone ? 'To the terrace' : undefined) : deckButton('is-teal', 'house', 'Go home', () => goHome(false)),
        mine && mine.id !== world?.id ? deckButton('is-bulb', 'store', `Go to ${mine.name}`, () => leadTo(mine.id), brief(mine.name, 'Your world') ?? mine.name) : null,
        before && !before.city && before.id !== mine?.id ? deckButton('is-bulb', 'door-open', `Back to ${before.name}`, () => leadTo(before.id), brief(before.name, 'Go back') ?? (phone ? before.name : undefined)) : null,       // from the city the way back would be the way home
        deckButton('is-ash', 'log-out', 'Sign out', signOut),
        deckButton('is-rose', 'power', 'Quit to title', goodbye)),
    );
    el.querySelector('.is-ember').dataset.autofocus = '';
    let device = null;
    const look = () => { const now = deviceOf(app); if (now !== device) { device = now; for (const show of keys) show(now); } };
    look();
    const watch = setInterval(look, DEVICE_LOOK), off = moreSign(el.querySelector('.cab-groups'));
    return () => { clearInterval(watch); off(); };
  }
  /** Who is here, and as soon as it is known how many are somewhere else: two friends in two worlds must not both believe to be alone. */
  function company(here) {
    const line = h('span', null, here === 1 ? 'JUST YOU HERE' : `${here} PEOPLE HERE`);
    const ask = async () => { const n = await app.tryUse?.('social')?.elsewhere?.(); if (n) line.textContent = here === 1 ? `JUST YOU, ${n} ELSEWHERE` : `${here} HERE, ${n} ELSEWHERE`; };
    ask().catch(() => {});                       // the line is down: what stands there stays
    return line;
  }
  /** What stands in it may change while it is open, also behind another page: whoever has just given their name a password looks after the place, and finds the control room. */
  function mount(el) {
    const list = () => panels.menuEntries().map(e => e.id).join(' ');
    let were = list(), off = fill(el);
    const watch = setInterval(() => {
      const now = list();
      if (now === were) return;
      const on = el.contains(document.activeElement) ? document.activeElement.dataset.panel : null;
      were = now;
      off();
      el.replaceChildren();
      off = fill(el);
      if (on) el.querySelector(`[data-panel="${on}"]`)?.focus();
    }, LIST_LOOK);
    return () => { clearInterval(watch); off(); };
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

  /** Where an action stands: 'greet' for two together, 'do', or 'more' for what one wants rarely and never by accident. group may be a function too. */
  function groupOf(e, p) {
    let g = e.group;
    if (typeof g === 'function') try { g = g(p); } catch (err) { app.log.error(`The player action "${e.id}" failed`, err); }
    return g === 'greet' || g === 'more' ? g : 'do';
  }
  function act(e, p) {
    panel.close();
    const wrong = err => { app.log.error(`The player action "${e.id}" failed`, err); ui.toast('That did not work. Try again.', { kind: 'bad' }); };
    try { Promise.resolve(e.run(p)).catch(err => ui.toast(err.message, { kind: 'bad' })); } catch (err) { wrong(err); }
  }

  const panel = ui.panel({
    id: 'player', title: 'Player', icon: 'user', size: 'sm',
    mount(el, p) {
      if (!p) return;
      const groups = { greet: [], do: [], more: [] };
      for (const e of usable(p)) groups[groupOf(e, p)].push(e);
      const words = e => (typeof e.label === 'function' ? e.label(p) : e.label), row = e => h('button.item', { onclick: () => act(e, p) }, icon(e.icon ?? 'chevron-right'), h('span.item-main', null, words(e)));
      el.closest('.panel').querySelector('h2').textContent = p.name;
      el.append(
        h('div.row.player-card', null, h('span.initials', { style: { '--tone': /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : null } }, p.initials ?? '???'),
          h('div', null, h('div.item-title', null, p.name), h('div.item-sub', null, ({ guest: 'Guest', user: 'Player', mod: 'Moderator', admin: 'Runs this place' })[p.role] ?? 'Player'))));
      if (groups.greet.length) el.append(h('div.player-greet', { role: 'group', 'aria-label': `With ${p.name}` }, groups.greet.map(e => h('button', { onclick: () => act(e, p) }, icon(e.icon ?? 'hand', 26), h('span', null, words(e))))));
      if (groups.do.length) el.append(h('div.list', null, groups.do.map(row)));
      if (groups.more.length) {
        const list = h('div.list.player-rest', { hidden: true, id: 'player-rest' }, groups.more.map(row));
        const more = h('button.item.player-more', { 'aria-expanded': false, 'aria-controls': list.id, onclick: () => {
          list.hidden = !list.hidden;
          more.setAttribute('aria-expanded', !list.hidden);
          if (!list.hidden) list.lastElementChild.scrollIntoView({ block: 'nearest' });
        } }, icon('ellipsis'), h('span.item-main', null, 'More'), icon('chevron-down', 18));
        el.append(more, list);
      }
      const first = el.querySelector('.list:not([hidden]) > .item') ?? el.querySelector('.player-greet > button, .player-more');
      if (first) first.dataset.autofocus = ''; else el.append(h('p.sub', null, 'There is nothing to do here yet.'));
    },
  });
  const open = p => { if (p && !p.me) panel.open(p); };

  let mx = 0, mz = 0, seenAt = 0;
  /** Sitting in something that drives: whoever races past a friend wants the road, not a menu. */
  function driving(player) {
    const now = performance.now(), gone = Math.hypot(player.x - mx, player.z - mz), ms = now - seenAt;
    mx = player.x; mz = player.z; seenAt = now;
    return player.mode === 'seat' && ms > 0 && ms < 1000 && gone / ms > 0.003;          // metres per ms: faster than walking pace
  }
  const BODY = [0.3, 0.9, 0.3], middle = [0, 0, 0], line = { miss: 0, depth: 0 };
  /** The person in front of you, close enough to talk to, or null. Of two side by side it is the one the look really meets, and of those the nearer one. */
  function facing() {
    const { player, players } = app, dir = player.look(), at = player.eye();
    if (driving(player) || ui.root.classList.contains('arena-fights')) return null;
    let best = null, bestDot = 0.93;
    for (const p of players.all()) {
      if (p.me) continue;
      const x = p.x - at[0], y = p.y + 1.1 - at[1], z = p.z - at[2], d = Math.hypot(x, y, z);
      if (d > 3.6 || d < 0.01) continue;
      const dot = (x * dir[0] + y * dir[1] + z * dir[2]) / d;
      middle[0] = p.x; middle[1] = p.y + 0.9; middle[2] = p.z;
      passes(at, dir, middle, BODY, 0, line);
      const rank = line.miss < 0.05 ? 9 - line.depth : dot;
      if (rank > bestDot) { bestDot = rank; best = p; }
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
