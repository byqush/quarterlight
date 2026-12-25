// W07.2: the settings of a world (L). A panel at the right edge, so that the world stays in sight while its sky and rules change.
// This file holds the panel, its rail of tabs and `s`, the session every tab works with:
//   s.app s.c s.d          the module's tools, and what the server said about this world (verb 'keep')
//   s.here()               true while I stand in the world the panel is about
//   s.ask(verb, more)      a verb about this world; what comes back is merged into s.d
//   s.patch(patch)         the kernel's 'world.settings' for this world
//   s.try(fn, button)      runs an async fn, shows its error as a toast, holds the button meanwhile; true when it worked
//   s.draft                changes not saved yet, by tab. They wait for the next time this world's settings are opened, until the page is loaded anew
//   s.draw() s.load()      draw the open tab again; fetch s.d anew and draw
//   s.onClose(fn)          clean-up when the panel closes      s.onPage(fn)   clean-up when the tab is left
import { worldTab, skyTab, rulesTab, removeTab } from './general.js';
import { peopleTab } from './people.js';
import { statesTab, visitorsTab } from './history.js';
import { invitesTab, setupInvites } from './invites.js';
import { setupAsks } from './asks.js';
import { addressFor, createDoor } from './address.js';

const TABS = [
  { id: 'world', title: 'World', icon: 'orbit', draw: worldTab },
  { id: 'sky', title: 'Sky', icon: 'cloud-sun', draw: skyTab, when: may => may.settings },
  { id: 'rules', title: 'Rules', icon: 'scale', draw: rulesTab, when: may => may.settings },
  { id: 'people', title: 'People', icon: 'users-round', draw: peopleTab },
  { id: 'invites', title: 'Invitations', icon: 'ticket', draw: invitesTab, when: (may, d) => !d.world.system },
  { id: 'states', title: 'Saved states', icon: 'history', draw: statesTab, when: (may, d) => !d.world.system },
  { id: 'visitors', title: 'Visitors', icon: 'chart-column', draw: visitorsTab },
  { id: 'remove', title: 'Take down', icon: 'power-off', draw: removeTab, when: (may, d) => may.manage && !d.world.system },
];
const LIVE = new Set(['people', 'invites']);                 // tabs that follow who comes and goes

export function setupKeep(app, c) {
  const { ui, store } = app, { h, icon } = ui;
  const door = createDoor(app);
  let last = 'world';                                        // the tab somebody looked at last opens first
  const drafts = new Map();                                  // world id -> what was typed there and not saved

  /** Do I look after the world I am in? Staff may too, but only an admin changes what belongs to the house. */
  function keeper() {
    const world = store.get('world'), staff = store.get('me')?.role;
    return !!world && (['owner', 'editor'].includes(store.get('role')) || staff === 'admin' || (staff === 'mod' && !world.system));
  }
  function whose(world) {
    if (world.system || !world.ownerName) return `${world.name} belongs to the house. In a world of your own, this key opens its settings.`;
    return `${world.ownerName} looks after ${world.name}. Ask to become a builder if you want to help.`;
  }

  function mount(el, data) {
    const ref = (typeof data === 'object' ? data?.world : data) ?? store.get('world')?.id;
    const closers = [], pagers = [], sheet = el.closest('.panel'), head = sheet.querySelector('h2');
    let tab = data?.tab ?? last, closed = false, timer = 0, asked = 0, before = '{}';
    const run = list => { while (list.length) { try { list.pop()(); } catch (err) { app.log.error('The world settings did not clean up', err); } } };

    const rail = h('div.worlds-keep-rail', { role: 'tablist', 'aria-label': 'World settings', onkeydown: walk });
    const page = h('div.worlds-keep-page', { role: 'tabpanel' });
    el.classList.add('worlds-keep');
    el.append(rail, page);
    page.append(h('p.sub', { role: 'status' }, 'One moment.'));

    const s = {
      app, c, ui, h, icon, d: null, draft: {}, page,
      here: () => store.get('world')?.id === s.d.card.id,
      onClose: fn => closers.push(fn), onPage: fn => pagers.push(fn),
      open: () => !closed,
      async ask(verb, more = {}) {
        const got = await c.ask(verb, { world: s.d.card.id, ...more });
        if (!closed) Object.assign(s.d, got);
        return got;
      },
      async patch(patch) {
        const { world } = await app.net.request('world.settings', { id: s.d.card.id, patch });
        Object.assign(s.d, { env: world.env, rules: world.rules, spawn: world.spawn });
        await s.fresh();
      },
      /** The card of this world has news: fetch it, tell everybody who shows it. */
      async fresh(card) {
        card ??= (await c.ask('card', { world: s.d.card.id })).card;
        s.d.card = card;
        head.textContent = card.name;
        c.changed(card);
      },
      async try(fn, button) {
        if (button?.disabled) return false;
        if (button) button.disabled = true;
        try { await fn(); return true; } catch (err) { c.say(err); return false; }
        finally { if (button) button.disabled = false; }
      },
      draw, load, paintRail,
    };

    const shown = () => TABS.filter(t => !t.when || t.when(s.d.may, s.d));
    function paintRail() {
      rail.replaceChildren(...shown().map(t => h('button', {
        role: 'tab', 'aria-selected': t.id === tab, tabindex: t.id === tab ? '0' : '-1', data: { tab: t.id }, class: t.id === 'remove' ? 'is-last' : '',
        onclick: () => { if (tab !== t.id) { tab = last = t.id; paintRail(); draw(); rail.querySelector('[aria-selected=true]').focus(); page.scrollTop = 0; } },
      }, icon(t.icon, 21), h('span', null, t.title), s.draft[t.id] ? h('i.worlds-keep-unsaved', { title: 'Not saved yet' }, h('span.sr-only', null, 'not saved yet')) : null)));
    }
    function walk(e) {
      const step = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      const all = [...rail.children], next = all[(all.findIndex(b => b.getAttribute('aria-selected') === 'true') + step + all.length) % all.length];
      next.click();
    }
    function draw() {
      if (closed) return;
      const scroll = page.scrollTop;
      run(pagers);
      page.replaceChildren();
      const now = shown().find(t => t.id === tab) ?? shown()[0];
      tab = now.id;
      page.setAttribute('aria-label', now.title);
      now.draw(s, page);
      page.scrollTop = scroll;
    }
    async function load() {
      const turn = ++asked;
      try {
        const [d, way] = await Promise.all([c.ask('keep', { world: ref }), door()]);
        d.door = way;
        if (closed || turn !== asked) return;
        if (!s.d && drafts.has(d.card.id)) {
          s.draft = drafts.get(d.card.id);
          before = JSON.stringify(s.draft);
          if (!data?.tab && !s.draft[tab]) tab = Object.keys(s.draft)[0];
        }
        s.d = d;
        head.textContent = d.card.name;
        sheet.classList.toggle('worlds-keep-house', d.card.house);
        paintRail();
        draw();
      } catch (err) {
        if (closed || turn !== asked) return;
        rail.replaceChildren();
        page.replaceChildren(h('div.empty', null, icon('lock'), h('p', null, err.message)));
      }
    }
    /** Somebody came, went or got another role: lists follow, unless a hand is on them. */
    function follow() {
      clearTimeout(timer);
      timer = setTimeout(() => { if (s.d && LIVE.has(tab) && !page.querySelector('input:focus, select:focus')) load(); }, 500);
    }
    for (const evt of ['player:join', 'player:leave']) closers.push(app.bus.on(evt, follow));
    closers.push(app.bus.on('player:update', ({ patch }) => { if ('worldsBuilder' in (patch.extra ?? {})) follow(); }));          // a yes on the card that asked, or from the menu of a player
    /** My own part in this world has changed while I look: other tabs, other fields. Whoever is typing is left in peace until the hand goes. */
    function promoted() {
      if (closed || !s.d || !s.here()) return;
      const field = page.querySelector('input:focus, textarea:focus, select:focus');
      if (field) field.addEventListener('blur', () => setTimeout(promoted), { once: true }); else load();
    }
    closers.push(store.on('role', promoted));
    /** Closing throws nothing away. What is new says so once. */
    function shelve() {
      if (!s.d) return;
      const { id, name } = s.d.card, now = JSON.stringify(s.draft);
      if (now === '{}') { drafts.delete(id); return; }
      drafts.set(id, s.draft);
      if (now !== before) ui.toast(`Not saved yet: ${Object.keys(s.draft).map(t => ({ world: 'what you wrote', sky: 'the new sky' })[t]).join(' and ')} for ${name}. It waits in the world settings.`, { kind: 'warn', icon: 'sliders-horizontal' });
    }
    load();
    return () => { closed = true; clearTimeout(timer); shelve(); run(pagers); run(closers); };
  }

  const panel = ui.panel({
    id: 'worlds-keep', title: 'World settings', icon: 'sliders-horizontal', size: 'lg', side: 'right', key: 'KeyL',
    menu: { label: 'World settings', order: 20, group: 'create' }, when: keeper, mount,
  });
  app.input.action('worlds.keep-other', { label: 'World settings', group: 'Panels', keys: ['KeyL'], hidden: true, when: () => !keeper() && !!store.get('world') },
    { down: () => ui.toast(whose(store.get('world')), { icon: 'sliders-horizontal' }) });

  const { code, question } = setupInvites(app, c);
  return {
    ...setupAsks(app, c, question), question,
    /** Opens the settings of a world, without an id those of this one. */
    settings: (worldId, tab) => panel.open({ world: worldId ?? store.get('world')?.id, tab }),
    /** The address of a world for somebody who shall come: promise of { url, note }, see address.js. */
    address: async card => addressFor(card.slug, await door(), location),
    /** Opens the place where an invitation code is typed. */
    code,
  };
}
