// The page "Row" of the People panel: what a Row is, founding one, and mine with its people, its worlds and the Rally. Owner: W10.4.
import { DEFAULT_LOOK, brightest } from '../shared/banner.js';
import { MOST } from '../shared/messages.js';
import { drawBanner } from './banner-draw.js';
import { createBannerEditor, surprise } from './banner-editor.js';

const SETTLE = 60;                       // ms: news that arrive together redraw the page once
const AGAIN = 20000;                     // ms between two looks at how many people are in the worlds of the Row
const RANK = { captain: 'Captain', keeper: 'Keepers', member: 'Members' };
const EXAMPLES = [
  { field: 'waves', a: '#1f4f8a', b: '#38d6c4', sign: 'bird', c: '#f5ecdd' },
  { field: 'sunrise', a: '#a8322f', b: '#ff7a3d', sign: 'cabinet', c: '#ffd27a' },
  { field: 'chevron', a: '#241a38', b: '#7c3f98', sign: 'moon', c: '#ffd27a' },
];

/** rows: { get, yours, load, request, invite, mayInvite, welcome, watch } of rows.js. */
export function createRowPage(c, rows) {
  const { app, kit } = c, { h, icon } = app.ui;
  let draft = null;                      // what was typed for a new Row, kept while the panel is closed
  let view = 'page';                     // 'page' or 'form'

  const picture = (look, height, name) => drawBanner(h('canvas', name ? { role: 'img', 'aria-label': `The banner of ${name}` } : { 'aria-hidden': 'true' }), look, height);
  const many = (n, one, more) => (n === 1 ? `1 ${one}` : `${n} ${more}`);

  // ── without a Row ───────────────────────────────────────────────────────
  async function addPassword() {
    const { name } = app.store.get('me');
    let body = 'With a password this name is yours, on every computer. Then you can found a Row.';
    for (;;) {
      const answer = await app.ui.dialog({
        title: `Keep the name ${name}`, body, fields: [{ key: 'password', label: 'Password, at least 8 characters', type: 'password', autocomplete: 'new-password', max: 200 }],
        actions: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Save password', primary: true }],
      });
      if (answer?.action !== 'ok') return;
      try {
        const { me } = await app.http.post('/api/claim', { password: answer.values.password });
        app.store.set('me', me);
        app.ui.toast(`The name ${me.name} belongs to you now.`, { kind: 'good' });
        return;
      } catch (err) { body = err.message; }
    }
  }

  function pitch(open) {
    const guest = app.store.get('me')?.guest;
    return h('div.social-row-pitch', null,
      h('div.social-row-line', { 'aria-hidden': 'true' }, EXAMPLES.map(look => h('span', null, picture(look, 400)))),
      h('h3', null, 'Nobody stands alone in a Row'),
      h('p', null, 'A Row is a team that lasts, with a banner, a tag on every name and up to six worlds of its own. Call a Rally, and everybody in it can be at your side with one press.'),
      guest ? h('div.social-row-guest', null, icon('key-round', 22), h('p', null, 'You are playing as a guest. A Row needs a captain who can come back, so add a password to your name first.'),
        h('button.primary', { onclick: addPassword, data: { keep: 'password' } }, 'Add a password'))
        : h('button.primary.big', { onclick: () => open('form'), data: { keep: 'found' } }, icon('flag', 20), 'Found a Row'),
      h('p.dim', null, 'You can also join one: its captain or a keeper has to invite you.'));
  }

  // ── founding and changing: the same form ────────────────────────────────
  function form(open) {
    const row = rows.get(), start = row ?? (draft ??= { name: '', tag: '', motto: '', look: surprise() });
    const now = { name: start.name, tag: start.tag, motto: start.motto, look: start.look ?? DEFAULT_LOOK };
    const canvas = h('canvas', { role: 'img', 'aria-label': 'Your banner' }), name = h('strong.social-row-name'), tag = h('span'), error = h('p.field-error', { role: 'alert' });

    function show() {
      if (!row) draft = { ...now };
      name.textContent = now.name.trim() || 'Your Row';
      name.classList.toggle('is-empty', !now.name.trim());
      tag.replaceChildren(kit.tag({ name: now.name, tag: now.tag.trim().toUpperCase() || 'TAG', color: brightest(now.look) }));
    }
    const input = (key, label, attrs, help) => {
      const el = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', value: now[key], ...attrs, data: { key }, oninput: () => { now[key] = el.value; error.textContent = ''; show(); } });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save.click(); } });
      return h('label.field', null, h('span.field-label', null, label), el, help ? h('span.field-help', null, help) : null);
    };
    const fields = h('div.social-row-fields', null,
      input('name', 'Name', { maxlength: 24, placeholder: 'The Night Shift', ...(row ? {} : { 'data-autofocus': '' }) }), input('tag', 'Tag, 2 to 4 letters', { maxlength: 4, placeholder: 'NITE', class: 'social-row-tagfield' }),
      input('motto', 'Motto', { maxlength: 80, placeholder: 'What you say when somebody asks who you are' }));
    const editor = createBannerEditor(app, { look: now.look, onChange(look) { now.look = look; drawBanner(canvas, look, 560); show(); } });

    async function send() {
      const say = (text, key) => { error.replaceChildren(icon('circle-alert', 16), text); fields.querySelector(`[data-key=${key}]`)?.focus(); };
      if (now.name.trim().length < 3) { say('A Row needs a name of at least 3 characters.', 'name'); return; }
      if (now.tag.trim().length < 2) { say('A tag has 2 to 4 letters or digits.', 'tag'); return; }
      save.disabled = true;
      try {
        await rows.request(row ? 'change' : 'found', { name: now.name.trim(), tag: now.tag.trim(), motto: now.motto.trim(), look: now.look });
        draft = null;
        open('page');
        if (row) app.ui.toast('The Row has been changed.', { kind: 'good', icon: 'flag' });
        else { c.people.close(); rows.welcome('Your Row stands', 'social:row-found'); }
      } catch (err) { save.disabled = false; say(err.message, /\btag\b/i.test(err.message) ? 'tag' : 'name'); }
    }
    const save = h('button.primary', { onclick: send }, icon(row ? 'check' : 'flag', 18), row ? 'Save' : 'Found this Row');
    drawBanner(canvas, now.look, 560);
    show();
    return h('div.social-row-form', null,
      h('aside', null, h('div.social-row-hang', null, canvas), name, tag, editor.dice),
      h('div.social-row-side', null, h('h3', null, row ? 'Change your Row' : 'Found a Row'), fields, editor.el),
      h('footer.foot', null, error, h('button.ghost', { onclick: () => open('page') }, 'Back'), save));
  }

  // ── my Row ──────────────────────────────────────────────────────────────
  function placeText(m) {
    if (m.id === kit.me()) return 'You';
    if (m.place.state === 'here') return 'Here with you';
    if (m.place.state === 'offline') return `Away, last seen ${kit.ago(m.place.seen)}`;
    return m.place.world ? `In ${m.place.world.name}` : 'Online';
  }
  const markOf = m => ({ here: 'here', offline: 'off' })[m.place.state] ?? 'on';
  const keep = (el, key) => { el.dataset.keep = key; return el; };

  async function manage(m) {
    const row = rows.get(), mine = row.rank === 'captain', actions = [];
    if (mine) {
      actions.push({ id: 'kick', label: 'Send away', danger: true }, { id: 'captain', label: 'Hand over the Row' });
      actions.push(m.rank === 'member' ? { id: 'keeper', label: 'Make a keeper', primary: true } : { id: 'member', label: 'Make a member' });
    } else actions.push({ id: 'cancel', label: 'Cancel' }, { id: 'kick', label: 'Send away', danger: true });
    const what = { keeper: 'Keepers invite people, link their worlds and can send members away.', member: `${m.name} joined ${kit.ago(m.since)}.` };
    const answer = await app.ui.dialog({ title: m.name, body: mine ? `${what.member}\n${what.keeper}` : what.member, actions });
    const id = answer?.action;
    if (id === 'kick') {
      if (await app.ui.confirm(`Send ${m.name} away?\n${m.name} leaves ${row.name}, and so do the worlds ${m.name} has linked.`, { yes: 'Send away', no: 'Keep', danger: true })) await rows.request('kick', { id: m.id });
    } else if (id === 'captain') {
      if (await app.ui.confirm(`Hand ${row.name} to ${m.name}?\n${m.name} becomes the captain and you become a keeper. Only ${m.name} can give it back.`, { yes: 'Hand it over', no: 'Keep it' })) await rows.request('rank', { id: m.id, rank: 'captain' });
    } else if (id === 'keeper' || id === 'member') await rows.request('rank', { id: m.id, rank: id });
  }

  function memberRow(row, m) {
    const self = m.id === kit.me(), actions = [];
    if (!self && m.place.join) actions.push(keep(kit.button('Join', () => app.net.request('social.join', { id: m.id }), { kind: 'good', title: `Go to ${m.name}` }), `join ${m.id}`));
    if (!self && (row.rank === 'captain' || (row.rank === 'keeper' && m.rank === 'member'))) {
      actions.push(keep(kit.button(null, () => manage(m), { icon: 'ellipsis', kind: 'ghost', title: `Rank of ${m.name}, or send away` }), `manage ${m.id}`));
    }
    const el = kit.personRow({ ...m, row: null }, { mark: markOf(m), sub: placeText(m), actions });       // the tag says nothing here: it is the same for all
    keep(el.querySelector('.social-link'), `name ${m.id}`);
    return el;
  }

  /** People who could be asked: friends who are online and everybody around, without a Row as far as one can see. */
  function candidates() {
    const found = new Map(), row = rows.get();
    for (const f of c.friends.list()) if (f.place && f.place.state !== 'offline' && !f.row) found.set(f.id, { ...f, sub: 'Friend' });
    for (const p of kit.around()) if (!p.extra?.row && !found.has(p.id)) found.set(p.id, { ...kit.personOf(p), sub: 'Here with you' });
    return [...found.values()].filter(p => !row.members.some(m => m.id === p.id));
  }
  async function askSomebody() {
    const people = candidates();
    const list = people.map(p => {
      const b = kit.button('Invite', async () => { await rows.invite(p.id, p.name); b.replaceWith(h('span.badge.warn', null, 'Asked')); }, { kind: 'good', icon: 'flag' });
      return kit.personRow(p, { sub: p.sub, actions: [b] });
    });
    await app.ui.dialog({
      title: 'Who should stand in your Row?',
      body: people.length ? h('div.list.social-row-pick', null, list) : `Nobody without a Row is around, and none of your friends are online. Walk up to somebody, ${app.input.device === 'touch' ? 'tap Use' : `press ${app.input.glyph('interact.use')}`}, and choose Invite into your Row.`,
      actions: [{ id: 'ok', label: 'Done', primary: true }],
    });
  }

  function people(row) {
    const out = [], full = row.members.length >= MOST.rowMembers;
    for (const rank of Object.keys(RANK)) {
      const group = row.members.filter(m => m.rank === rank);
      if (group.length) out.push(h('h4.label', null, RANK[rank]), h('div.list', null, group.map(m => memberRow(row, m))));
    }
    return h('section', null,
      h('header.social-row-head', null, h('h3', null, 'People ', h('span.dim.num', null, row.members.length)),
        row.rank !== 'member' && !full ? keep(kit.button('Invite somebody', askSomebody, { icon: 'user-round-plus' }), 'invite') : null), out);
  }

  const thumbs = new Map();              // world id -> element, so that pictures do not blink when the page is drawn again
  function thumb(id) {
    let el = thumbs.get(id);
    if (!el) {
      thumbs.set(id, el = h('span.social-row-thumb', null, icon('globe', 20)));
      Promise.resolve(app.tryUse('worlds')?.thumb?.(id)).then(url => { if (url) el.replaceChildren(h('img', { src: url, alt: '', draggable: 'false' })); }, () => {});
    }
    return el;
  }
  async function link(yours) {
    const answer = await app.ui.dialog({
      title: 'Link one of your worlds', body: 'Everybody in the Row finds it on this page. You can take it off the list at any time.',
      fields: [{ key: 'world', label: 'Your worlds', type: 'choice', value: yours[0].id, options: yours.map(w => ({ value: w.id, label: w.name })) }],
      actions: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'Link it', primary: true }],
    });
    if (answer?.action !== 'ok') return;
    await rows.request('link', { world: answer.values.world, on: true });
    await rows.load();
  }
  function worlds(row) {
    const staff = row.rank !== 'member', yours = rows.yours().filter(w => !row.worlds.some(x => x.id === w.id)), room = row.worlds.length < MOST.rowWorlds, here = app.store.get('world')?.id;
    const list = row.worlds.map(w => {
      const actions = [];
      if (w.id === here) actions.push(h('span.badge.good', null, 'You are here'));
      else if (w.open) actions.push(keep(kit.button('Go', async () => { await rows.request('go', { world: w.id }); c.people.close(); }, { kind: 'good', title: `Go to ${w.name}` }), `go ${w.id}`));
      else actions.push(h('span.badge', null, icon('lock', 13), 'Private'));
      if (staff || w.own) {
        actions.push(keep(kit.button(null, async () => {
          if (await app.ui.confirm(`Take ${w.name} off the list?\nThe world itself stays as it is.`, { yes: 'Take it off', no: 'Keep' })) { await rows.request('link', { world: w.id, on: false }); await rows.load(); }
        }, { icon: 'unlink', kind: 'ghost', title: `Take ${w.name} off the list` }), `unlink ${w.id}`));
      }
      const page = app.tryUse('worlds')?.page;
      return h('div.item', null, thumb(w.id), h('div.item-main', null,
        page ? keep(h('button.social-link', { onclick: () => page(w.id) }, w.name), `world ${w.id}`) : h('div.item-title.truncate', null, w.name),
        h('div.item-sub', null, `By ${w.by || 'nobody'}, ${w.people ? `${many(w.people, 'person', 'people')} there now` : 'nobody there right now'}`)), h('div.social-actions', null, actions));
    });
    const make = app.tryUse('worlds')?.create;
    return h('section', null,
      h('header.social-row-head', null, h('h3', null, 'Worlds ', h('span.dim.num', null, `${row.worlds.length} of ${MOST.rowWorlds}`)),
        staff && room && yours.length ? keep(kit.button('Link a world', () => link(yours), { icon: 'link' }), 'link') : null),
      list.length ? h('div.list', null, list) : h('p.social-row-note', null, !staff ? 'No worlds yet. The captain and the keepers can link theirs.' : yours.length ? 'No worlds yet. Link one of yours, and everybody here finds the way.' : 'No worlds yet. Make a world of your own, then link it here.',
        staff && !yours.length && make ? keep(h('button.small', { onclick: () => make() }, icon('plus', 18), 'Make a world'), 'make') : null));
  }

  /** The Rally button counts down by itself while the Row rests. */
  function rally(row) {
    const others = row.members.filter(m => m.id !== kit.me() && m.place.state !== 'offline').length, word = h('span'), note = h('p.sub');
    const el = keep(h('button.primary.big', { onclick: () => { c.people.close(); app.bus.emit('social:rally:call'); } }, icon('megaphone', 20), word), 'rally');
    function tick() {
      const rest = Math.max(0, Math.ceil(((row.rallyAt || 0) - app.net.now()) / 1000));
      el.disabled = rest > 0 || !others;
      word.textContent = rest ? `Next Rally in ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}` : 'Call a Rally';
      note.textContent = rest ? 'Your Row was called a moment ago.' : others ? `${others === 1 ? 'One other person is' : `${others} others are`} online and can be at your side with one press.` : 'Nobody else is online right now.';
    }
    tick();
    return { el: h('div.social-row-rally', null, el, note), tick };
  }

  async function leave(row) {
    const alone = row.members.length === 1, heir = row.rank === 'captain' ? row.members.find(m => m.id !== kit.me()) : null;
    const text = alone ? `Dissolve ${row.name}?\nYou are the last one in it. The name, the tag and the banner are given up.`
      : `Leave ${row.name}?\n${heir ? `${heir.name} becomes the captain. ` : ''}Worlds you have linked go with you. To come back, somebody has to invite you.`;
    if (await app.ui.confirm(text, { yes: alone ? 'Dissolve' : 'Leave', no: 'Stay', danger: true })) await rows.request('leave');
  }

  let drawn = { key: '', canvas: null };
  function mine(row, open) {
    const key = JSON.stringify(row.look), call = rally(row);
    if (drawn.key !== key) drawn = { key, canvas: picture(row.look, 560, row.name) };
    const el = h('div.social-row-mine', null,
      h('header.social-row-top', null, h('div.social-row-hang', null, drawn.canvas),
        h('div.grow', null,
          h('div.social-row-title', null, h('strong.social-row-name', null, row.name), kit.tag(row)),
          row.motto ? h('p.social-row-motto', null, row.motto) : null,
          h('p.dim', null, `Founded ${kit.ago(row.created)}. ${{ captain: 'You are the captain.', keeper: 'You are a keeper.', member: 'You are a member.' }[row.rank]}`),
          call.el,
          h('div.row.wrap.gap-s', null, row.rank === 'captain' ? keep(h('button.small', { onclick: () => open('form') }, icon('paintbrush', 18), 'Name and banner'), 'edit') : null,
            keep(kit.button(row.members.length === 1 ? 'Dissolve' : 'Leave', () => leave(row), { icon: 'log-out', kind: 'ghost' }), 'leave')))),
      people(row), worlds(row));
    return { el, tick: call.tick };
  }

  // ── the page ────────────────────────────────────────────────────────────
  c.people.tab({
    id: 'row', title: 'Row', icon: 'flag', order: 40,
    mount(el) {
      let timer = 0, tick = null, had = Boolean(rows.get());
      if (view === 'form' && had) view = 'page';                  // an edit that was left alone starts afresh, a new Row keeps its draft
      function open(next) { view = next; draw(); el.parentElement?.scrollTo?.(0, 0); (el.querySelector('[data-autofocus]') ?? el.querySelector('button, input'))?.focus({ preventScroll: true }); }
      function draw() {
        const row = rows.get(), held = el.contains(document.activeElement) ? document.activeElement.dataset.keep : null;
        tick = null;
        if (view === 'form' && (!row || row.rank === 'captain') && !(app.store.get('me')?.guest && !row)) el.replaceChildren(form(open));
        else if (row) { const m = mine(row, open); tick = m.tick; el.replaceChildren(m.el); } else el.replaceChildren(pitch(open));
        if (held) [...el.querySelectorAll('[data-keep]')].find(b => b.dataset.keep === held)?.focus({ preventScroll: true });
      }
      /** News redraw the page, but never a form somebody is typing in, unless the Row itself came or went. */
      function news() {
        const has = Boolean(rows.get());
        if (view === 'form' && has === had) return;
        if (has !== had) view = 'page';
        had = has;
        timer ||= setTimeout(() => { timer = 0; draw(); }, SETTLE);
      }
      const load = () => rows.load().catch(err => app.log.warn('The Row could not be asked for:', err.message));
      const offs = [rows.watch(news), app.store.on('me', (me, old) => { if (me?.guest !== old?.guest) news(); }), app.bus.on('world:enter', news)];
      const clock = setInterval(() => tick?.(), 1000), again = setInterval(() => { if (view === 'page' && rows.get()?.worlds.length) load(); }, AGAIN);
      draw();
      load();
      return () => { clearTimeout(timer); clearInterval(clock); clearInterval(again); for (const off of offs) off(); };
    },
  });
}
