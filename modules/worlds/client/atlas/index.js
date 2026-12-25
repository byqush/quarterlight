// W07.3: the atlas (M), the page of a world, the world chooser.
//   sky.js   the night sky     layout.js   where a light stands     list.js   the same worlds as a list     page.js   the page of one world
import { houseAt } from '../../shared/house.js';
import { TABS } from '../../shared/messages.js';
import { OFFLINE, createList, count, madeBy } from './list.js';
import { createSky, defineSounds } from './sky.js';
import { mountPage } from './page.js';

const VIEW = 'worlds.atlas';                            // the setting that remembers how the atlas opens
const FRESH = [20000, 45000];                          // ms between two looks at the sky, for a small and for a full one
const WORD_MS = 350;                                   // M closes the atlas, and music and maze begin with it: so long it waits for a second letter

/** The letter a key press writes, or '' when it writes none, when the key is only held down since before, or when it is meant for a field of its own. keys: letters that already do something. */
export function letterOf(e, keys = []) {
  if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || !/^[\p{L}\p{N}]$/u.test(e.key ?? '')) return '';
  if (['input', 'textarea', 'select'].includes(e.target?.localName) || e.target?.isContentEditable) return '';
  return keys.some(k => k?.toLowerCase() === e.key.toLowerCase()) ? '' : e.key;
}

export function setupAtlas(app, c) {
  const { ui } = app, { h, icon } = ui;
  const memory = { tab: 'bright', search: '', tag: null, sort: null };       // tab, kind and order stay for the next time, the word somebody searched for does not
  let flip = null;                                                           // changes the view while the atlas is open
  defineSounds(app);
  app.settings.define(VIEW, { label: 'The atlas opens as', group: 'Interface', type: 'choice', default: 'sky', options: [{ value: 'sky', label: 'Night sky' }, { value: 'list', label: 'List' }] });

  // ── the page ──────────────────────────────────────────────────────────────
  const find = patch => atlas.open({ tab: 'bright', search: '', tag: null, sort: null, ...patch });
  const page = ui.panel({
    id: 'worlds-page', title: 'World', icon: 'orbit', size: 'lg',
    mount: (el, ref) => mountPage(app, c, el, (typeof ref === 'object' ? ref?.id : ref) ?? app.store.get('world')?.id ?? 'overglass', { find, at: ref?.at }),
  });

  // ── the atlas ─────────────────────────────────────────────────────────────
  /** The words beside a light. */
  function about(l) {
    const place = houseAt(l.slug), lines = [h('b', null, l.name), h('span', { class: l.mine || l.builds ? 'is-mine' : l.house ? 'is-house' : '' }, l.hub ? 'The city. Everybody arrives here' : place?.does ?? madeBy(l))];
    if (place?.line) lines.push(h('span', null, place.line));
    if (l.closed) lines.push(h('span.dim', null, l.closed === 'private' ? 'Private' : 'Unlisted', l.lit ? '' : ', not lit yet'));
    else if (!l.lit) lines.push(h('span.dim', null, 'Not lit yet'));
    if (l.friends) lines.push(h('span.is-friend', null, l.friends.length === 1 ? `${l.friends[0]} is there` : `${l.friends.join(', ')} are there`));
    if (l.people) lines.push(h('span.is-people', null, `${count(l.people, 'person', 'people')} there now`));
    return lines;
  }

  function mountSky(el) {
    const stage = h('div.worlds-atlas-sky'), mark = (kind, words) => h('span', null, h('i', { class: `worlds-atlas-mark is-${kind}`, 'aria-hidden': 'true' }), words);
    const line = h('p.worlds-atlas-motto', null, 'Every light is a world somebody made.'), make = h('button.small', { onclick: () => c.parts.wish.create() }, icon('plus', 16), 'Make yours');
    const button = (name, label, run) => h('button.square.small', { 'aria-label': label, title: label, onclick: run }, icon(name, 18));
    const trouble = h('div.worlds-atlas-trouble', { hidden: true });
    el.append(stage);
    const sky = createSky(app, stage, { about, open: l => page.open(l.id) });
    stage.append(trouble, h('div.worlds-atlas-foot', null,
      h('div.worlds-atlas-words', null, line, make),
      h('div.worlds-atlas-legend', null, mark('mine', 'Yours'), mark('friend', 'Friends inside'), mark('house', 'Built by the house'), mark('dark', 'Not lit yet')),
      h('div.worlds-atlas-zoom', null, button('minus', 'Further away', () => sky.zoom(1 / 1.5)), button('plus', 'Closer', () => sky.zoom(1.5)), button('locate-fixed', 'Back to Overglass', () => { sky.home(); sky.focus(); }))));
    let timer = 0, closed = false, turn = 0;
    async function look() {
      clearTimeout(timer);
      const mine = ++turn;
      let pause = FRESH[0];
      if (!app.net.online) { if (!sky.size) { trouble.hidden = false; trouble.replaceChildren(h('p', { role: 'status' }, OFFLINE)); } return; }      // net:back looks again
      try {
        const { lights } = await c.ask('sky');
        if (closed || mine !== turn) return;
        trouble.hidden = true;
        sky.set(lights);
        if (lights.length > 500) pause = FRESH[1];
      } catch (err) {
        if (closed || mine !== turn) return;
        if (!app.net.online) { look(); return; }
        if (!sky.size) { trouble.hidden = false; trouble.replaceChildren(h('p', null, err.message), h('button', { onclick: look }, 'Try again')); }
        else app.log.debug('The sky could not be brought up to date:', err.message);
      }
      timer = setTimeout(look, pause);
    }
    const soon = () => { clearTimeout(timer); timer = setTimeout(look, 400); };
    const offs = [app.bus.on('worlds:card', soon), app.bus.on('net:back', look), app.bus.on('panel:close', ({ id }) => { if (id.startsWith('worlds-') && id !== 'worlds-atlas') soon(); })];
    look();
    return { focus: () => sky.focus(), stop() { closed = true; clearTimeout(timer); for (const off of offs) off(); sky.stop(); } };
  }

  function mountList(el) {
    const box = h('div.worlds-atlas-list');
    el.append(box);
    const list = createList(app, c, box, { state: memory, tabs: TABS, choose: card => page.open(card.id), make: true, guide: true });
    return {
      search: list.search,
      /** The cursor goes into the search. On a phone that would push the keyboard over the worlds, and a pad cannot write. */
      focus: () => (app.input?.device === 'keys' ? list.search : box.querySelector('.tabs [aria-selected=true]'))?.focus(),
      stop: list.stop,
    };
  }

  /** data: nothing, 'sky', one of TABS, or { tab, search, tag, sort } for the list. */
  function mount(el, data) {
    const wanted = typeof data === 'string' ? data : data ? data.tab ?? 'bright' : null;
    if (data && typeof data === 'object') Object.assign(memory, { search: '', tag: null, sort: null }, data);
    if (TABS.includes(wanted)) { memory.tab = wanted; if (typeof data === 'string') Object.assign(memory, { search: '', tag: null }); }
    let view = wanted === 'sky' ? 'sky' : TABS.includes(wanted) ? 'list' : app.settings.get(VIEW), part = null;
    const seg = h('div.seg.worlds-atlas-view', { role: 'group', 'aria-label': 'View' }, [['sky', 'Sky', 'moon-star'], ['list', 'List', 'layout-grid']].map(([id, words, name]) => h('button', { data: { view: id }, onclick: () => turn(id, true) }, icon(name, 16), words)));
    const turnKey = app.input?.glyph('worlds.view') || 'V', key = h('kbd.worlds-atlas-key', { title: 'Changes between sky and list' }, turnKey), panel = el.closest('.panel');
    panel?.querySelector('.panel-tools')?.append(key, seg);
    el.classList.add('worlds-atlas');
    function turn(next, keep = false) {
      part?.stop();
      el.replaceChildren();
      view = next;
      if (keep) app.settings.set(VIEW, view);                                // only a choice of one's own is remembered
      el.classList.toggle('is-sky', view === 'sky');
      for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.view === view));
      part = view === 'sky' ? mountSky(el) : mountList(el);
      if (keep) { part.focus(); untouched = part.search === document.activeElement ? part.search : null; }
    }
    // Whoever types in the atlas looks for something, wherever the focus is. Only the two keys that turn and close the atlas stay what they are,
    // and the second one waits a moment for the rest of a word.
    let untouched = null;                                                    // the search, while the cursor stands in it only because the view was turned
    let held = null;                                                         // { letter, timer }: the key that closes the atlas, as long as it may still be the first letter of a word
    const letGo = () => { clearTimeout(held?.timer); held = null; }, closeKey = () => app.input?.glyph('panel.worlds-atlas');
    function type(e) {
      if (untouched && e.target === untouched && !untouched.value && !e.repeat && e.key?.toLowerCase() === turnKey.toLowerCase()) { e.preventDefault(); e.stopPropagation(); turn('sky', true); return; }
      const shuts = letterOf(e) !== '' && !letterOf(e, [closeKey()]), letter = letterOf(e, held ? [closeKey()] : [turnKey, closeKey()]);
      if (!letter && !shuts) return;
      e.preventDefault();
      e.stopPropagation();
      if (shuts) {
        const close = () => panel.querySelector('.panel-close').click();
        if (held) close(); else held = { letter: e.key, timer: setTimeout(close, WORD_MS) };
        return;
      }
      const word = (held?.letter ?? '') + letter;
      letGo();
      if (view === 'sky') { Object.assign(memory, { tab: 'bright', tag: null, search: word }); turn('list'); }      // the sky shows all worlds, so all are searched
      else { part.search.value += word; part.search.dispatchEvent(new Event('input', { bubbles: true })); }
      part.search.focus();
      part.search.setSelectionRange(part.search.value.length, part.search.value.length);
    }
    const touched = () => { untouched = null; };
    panel?.addEventListener('keydown', type);
    for (const what of ['input', 'pointerdown', 'focusout']) el.addEventListener(what, touched);
    turn(view);
    flip = () => turn(view === 'sky' ? 'list' : 'sky', true);
    return () => { letGo(); flip = null; part?.stop(); part = null; memory.search = ''; key.remove(); seg.remove(); panel?.removeEventListener('keydown', type); for (const what of ['input', 'pointerdown', 'focusout']) el.removeEventListener(what, touched); };        // the head stays when the open atlas is opened once more, for example by More worlds
  }

  const atlas = ui.panel({ id: 'worlds-atlas', title: 'Atlas', icon: 'telescope', size: 'full', key: 'KeyM', menu: { label: 'Atlas', order: 10, group: 'play' }, mount });
  // V turns the camera in the world and the view in here; the two never want the key at the same time.
  app.input?.action('worlds.view', { label: 'Atlas: sky or list', group: 'Panels', keys: ['KeyV'], pad: 'Y', allowInUi: true, when: () => !!flip && !!document.querySelector('#panel-worlds-atlas:not([hidden])') && !document.querySelector('.dialog') }, { down: () => flip?.() });

  // ── the chooser ───────────────────────────────────────────────────────────
  /** Lets somebody choose a world. A dialog, because it is asked from inside the forms of other squads, which must stay as they are. */
  function pick({ title = 'Choose a world', mine = false } = {}) {
    return new Promise(resolve => {
      const body = h('div.worlds-pick');
      let chosen = null;
      const list = createList(app, c, body, {
        state: { tab: mine ? 'mine' : 'bright', search: '', tag: null, sort: null }, tabs: mine ? ['mine'] : ['bright', 'friends', 'mine', 'liked'], autofocus: true,
        choose(card) { chosen = card; [...body.closest('.dialog').querySelectorAll('.dialog-actions button')].at(-1).click(); },
      });
      ui.dialog({ title, body, actions: [{ id: 'cancel', label: 'Cancel' }] }).then(() => { list.stop(); resolve(chosen); });
      body.closest('.dialog')?.classList.add('worlds-pick-dialog');
    });
  }

  return {
    atlas: tab => atlas.open(tab === 'sky' || TABS.includes(tab) || (tab && typeof tab === 'object' && !(tab instanceof Event)) ? tab : undefined),
    page: ref => page.open(ref ?? app.store.get('world')?.id),
    pick,
  };
}
