// The pages People, Running and Log of the Front desk, and the forms with which staff decide. Owner: W09.4.
import { MEASURES, REASON, REPORT_REASONS } from '../shared/messages.js';
import { left, month, span } from '../shared/time.js';

const HOUR = 60, DAY = 1440;
const TIMES = {
  mute: [[10, '10 minutes'], [HOUR, '1 hour'], [DAY, '1 day'], [7 * DAY, '1 week'], [0, 'Until lifted']],
  ban: [[DAY, '1 day'], [7 * DAY, '1 week'], [30 * DAY, '1 month'], [0, 'For good']],
};
const OWN = 'They play on this computer, and nobody is ever kept out from here: they can come back under another name. A mute, closing that browser, or a password on the computer helps more.';
const ICON = { warn: 'message-circle-warning', mute: 'mic-off', kick: 'door-open', ban: 'ban' };
const EFFECT = {
  warn: name => `${name} reads this in a window and can play on.`,
  mute: (name, time) => `${name} cannot speak or write${time}, but can play on.`,
  kick: name => `${name} is sent out now and may come back at once.`,
  ban: (name, time) => `${name} is signed out now and cannot come back under this name${time}.`,
};
const ACT = {
  warn: 'warned', mute: 'muted', kick: 'sent out', ban: 'banned', lift: 'lifted a mute or ban of', settle: 'settled a report about', hide: 'took out of the atlas:', show: 'put back into the atlas:', role: 'changed the role of',
  password: 'set a new password for', back: 'went back to an earlier copy of everything',
};
const ROLES = [['user', 'Player'], ['mod', 'Moderator'], ['admin', 'Admin']];
const BADGE = { mod: 'Moderator', admin: 'Admin', guest: 'Guest' };

const two = n => String(n).padStart(2, '0');
/** "14:05", by the clock on the wall of whoever reads it. */
export const clock = at => { const d = new Date(at); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const stamp = at => `${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${clock(at)}`;

/** Arrow keys walk through a list and choose, Enter goes on to what can be done. mark(id) shows the chosen row, focus() puts the focus on it. */
export function walkList(box, choose, enter) {
  const rows = () => [...box.querySelectorAll('[data-id]')], at = () => rows().findIndex(r => r.getAttribute('aria-selected') === 'true');
  function mark(id) {
    for (const r of rows()) { const on = r.dataset.id === String(id); r.setAttribute('aria-selected', String(on)); r.classList.toggle('is-on', on); r.tabIndex = on ? 0 : -1; if (on) r.scrollIntoView({ block: 'nearest' }); }
  }
  const focus = () => rows()[at()]?.focus({ preventScroll: true });
  box.addEventListener('keydown', e => {
    const list = rows(), now = at(), to = { ArrowDown: now + 1, ArrowUp: now - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined && e.key !== 'Enter') return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Enter') { const on = document.activeElement?.dataset?.id; if (on !== undefined && on !== list[now]?.dataset.id) choose(on); enter?.(); return; }
    const next = list[Math.max(0, Math.min(list.length - 1, to))];
    if (next) { choose(next.dataset.id); focus(); }
  });
  return { mark, focus };
}

/** A row of choices of which one holds: arrows walk, options = [[id, ...content]], pick(id) hears about it. */
export const radios = (h, label, options, value, pick) => {
  const box = h('div.seg.accounts-desk-seg', { role: 'radiogroup', 'aria-label': label, onkeydown: e => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault(); e.stopPropagation();
    const list = [...box.children], next = list[(list.findIndex(b => b.tabIndex === 0) + step + list.length) % list.length];
    next.click(); next.focus();
  } }, options.map(([id, ...content]) => h('button', { role: 'radio', 'aria-checked': String(id === value), tabindex: id === value ? '0' : '-1', onclick: e => {
    for (const b of box.children) { const on = b === e.currentTarget; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
    pick(id);
  } }, content)));
  return box;
};

// ── deciding ──────────────────────────────────────────────────────────────
/** Warn, mute, send out, ban. first = the measure to begin with, report = the report it settles, beside = another button in the same row. */
export function measureForm(d, { person, whyNot = null, reach = null, first = null, reason = '', report, beside = null }) {
  const { app, parts } = d.a, { ui } = app, { h, icon } = ui;
  if (whyNot) return h('section.accounts-desk-form', null, h('p.sub', null, whyNot), beside ? h('div.accounts-desk-actions', null, beside) : null);
  let kind = first?.kind ?? 'warn', minutes = first?.minutes ?? null;
  const times = h('div.accounts-desk-times'), effect = h('p.sub'), problem = h('p.field-error', { role: 'alert' }), address = h('div');
  const why = h('input', { type: 'text', maxlength: REASON.max, value: reason, placeholder: 'What did they do?', 'aria-label': `The reason, which ${person.name} will read`, oninput: () => paint() });
  const keepOut = h('input#accounts-desk-address', { type: 'checkbox', role: 'switch' });
  const act = h('button.primary', { data: { first: '' }, onclick: run });
  why.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!act.disabled) run(); } });

  function pick(next) {
    kind = next;
    const options = TIMES[kind];
    if (options && !options.some(([m]) => m === minutes)) minutes = options[1][0];
    times.replaceChildren(...(options ? [radios(h, 'How long', options, minutes, m => { minutes = m; paint(); })] : []));
    address.replaceChildren(...(kind !== 'ban' ? [] : [reach?.known && !reach.own
      ? h('div.field.is-toggle.accounts-desk-address', null, h('label', { for: keepOut.id }, h('b', null, 'Keep the address out too'), h('span', null, 'Without it a guest comes back under another name. Others who share that address, often in the same home, are sent out and kept out too.')), keepOut)
      : h('p.dim', null, reach?.own ? OWN : 'Their address is not known, because they have not been here since the server started. A guest can come back under another name.')]));
    paint();
  }
  const length = () => (TIMES[kind] ? (minutes ? ` for ${span(minutes * 60000)}` : ' until it is lifted') : '');
  function paint() {
    act.replaceChildren(icon(ICON[kind], 17), h('span.truncate', null, `${MEASURES[kind].label} ${person.name}${length()}`));
    act.classList.toggle('danger', kind === 'ban');
    act.disabled = why.value.trim().length < REASON.min;
    // On a low screen the field with the reason may be scrolled away behind the buttons. Nobody decides without seeing what will be read.
    effect.replaceChildren(EFFECT[kind](person.name, length()), h('span.accounts-desk-echo', null, act.disabled ? ' Give a reason first.' : ` They read: ${why.value.trim()}`));
  }
  async function run() {
    const text = why.value.trim();
    problem.textContent = '';
    if (kind === 'ban' && !await ui.confirm(`Ban ${person.name}${length()}?\nThey have to leave now, in every browser where they are signed in.${reach?.own ? ' They play on this computer, so they can come back under another name.' : ''}\nThey read: ${text}`, { yes: 'Ban', no: 'Back', danger: true })) return;
    const order = { id: person.id, kind, reason: text, ...(TIMES[kind] && { minutes }), ...(report && { report }), ...(kind === 'ban' && keepOut.checked && { address: true }) };
    const answer = await parts.attempt(act, () => d.ask('accounts.punish', order), message => { problem.textContent = message; });
    if (answer) d.done(`${person.name} was ${MEASURES[kind].past}${length()}.${answer.address ? ` The address is kept out too${answer.others ? `, and ${answer.others === 1 ? 'one more person' : `${answer.others} more people`} from there had to go` : ''}.` : ''}`);
  }

  const form = h('section.accounts-desk-form', null, h(report ? 'h4.sr-only' : 'h4', null, report ? 'What to do' : 'What you can do'),
    radios(h, 'What to do', Object.entries(MEASURES).map(([id, m]) => [id, icon(ICON[id], 16), m.label]), kind, pick), times,
    h('label.field', null, h('span.field-label', null, `The reason, which ${person.name} will read`), why), address, problem,
    h('div.accounts-desk-actions', null, effect, beside, act));
  pick(kind);
  return form;
}

/** Takes a world off the map. */
export function hideForm(d, { world, whyNot = null, reason = '', report, beside = null }) {
  const { parts, app } = d.a, { h, icon } = app.ui;
  if (whyNot) return h('section.accounts-desk-form', null, h('p.sub', null, whyNot), beside ? h('div.accounts-desk-actions', null, beside) : null);
  const problem = h('p.field-error', { role: 'alert' }), why = h('input', { type: 'text', maxlength: REASON.max, value: reason, placeholder: 'What is wrong with it?', oninput: () => { act.disabled = why.value.trim().length < REASON.min; } });
  const act = h('button.primary', { data: { first: '' }, disabled: reason.length < REASON.min, onclick: async () => {
    problem.textContent = '';
    if (await parts.attempt(act, () => d.ask('accounts.hide', { world: world.id, reason: why.value.trim(), ...(report && { report }) }), message => { problem.textContent = message; })) d.done(`${world.name} is out of the atlas.`);
  } }, icon('map-pin-off', 17), 'Take out of the atlas');
  return h('section.accounts-desk-form', null, h(report ? 'h4.sr-only' : 'h4', null, report ? 'What to do' : `Take ${world.name} out of the atlas`),
    h('label.field', null, h('span.field-label', null, `The reason, which ${world.by || 'its owner'} will read`), why),
    problem, h('div.accounts-desk-actions', null, h('p.sub', null, 'It stays as it is, but the atlas does not show it any more. Its owner cannot put it back, staff can.'), beside, act));
}

const lengthOf = s => (MEASURES[s.kind]?.timed ? (s.until ? ` for ${span(s.until - s.at)}` : ' until lifted') : '');
const capital = text => text[0].toUpperCase() + text.slice(1);

/** Measures of a person as rows, newest first. */
export function historyRows(a, list, end = () => null) {
  const { app, parts } = a, { h, icon } = app.ui, now = app.net.now();
  return h('ul.accounts-desk-history', null, list.map(s => {
    const timed = MEASURES[s.kind]?.timed, running = timed && !s.liftedAt && (!s.until || s.until > now);
    const state = s.liftedAt ? `lifted by ${s.liftedBy}` : running ? 'running' : timed ? 'over' : null;
    return h('li', { class: running ? 'is-running' : '' }, icon(ICON[s.kind] ?? 'flag', 17),
      h('div.grow', null, h('p', null, h('b', null, `${capital(MEASURES[s.kind]?.past ?? s.kind)}${lengthOf(s)}`), state ? h('span.badge', { class: running ? 'bad' : '' }, state) : null, s.address ? h('span.badge', null, 'address too') : null),
        h('p.sub', null, s.reason)),
      h('span.accounts-desk-when', { title: stamp(s.at) }, h('span', null, s.byName), h('span', null, parts.ago(s.at))), end(s, running));
  }));
}

function liftButton(d, s, name) {
  const { h, icon } = d.a.app.ui;
  return h('button.small', { onclick: async e => {
    if (await d.a.parts.attempt(e.currentTarget, () => d.ask('accounts.lift', { id: s.id }))) d.done(`The ${s.kind} of ${name} is lifted.`);
  } }, icon('undo-2', 15), 'Lift');
}

// ── people ────────────────────────────────────────────────────────────────
export function peoplePage(d, el, startId) {
  const { a } = d, { app, parts } = a, { ui } = app, { h, icon } = ui;
  let chosen = startId ?? null, timer = 0, run = 0, reads = 0, touched = false, shown = null;       // shown: the parts of the open page that tell the role, { role, head, body }
  const rows = h('div.accounts-desk-list', { role: 'listbox', 'aria-label': 'People' }), detail = h('div.accounts-desk-detail', { tabindex: '-1', oninput: () => { touched = true; }, onclick: () => { touched = true; } }), note = h('p.accounts-desk-keys');
  const input = h('input', { type: 'search', maxlength: 40, placeholder: 'Find a name', 'aria-label': 'Find a name', data: { autofocus: '' }, oninput: () => { clearTimeout(timer); timer = setTimeout(find, 180); } });
  el.append(h('div.accounts-desk-split', null, h('div.accounts-desk-side', null, h('label.search', null, icon('search'), input), rows, note), detail));
  const walk = walkList(rows, id => choose(id), () => detail.querySelector('[data-first], button')?.focus());
  input.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'Enter') return;
    e.preventDefault(); e.stopPropagation();
    const first = rows.querySelector('[data-id]');
    if (first) { choose(first.dataset.id); walk.focus(); }
  });

  async function find() {
    const mine = ++run, text = input.value.trim();
    let answer;
    try { answer = await d.ask('accounts.find', { text }); } catch (err) { if (mine === run) note.textContent = err.message; return; }
    if (mine !== run || !el.isConnected) return;
    const hadFocus = rows.contains(document.activeElement);
    rows.replaceChildren(...answer.people.map(p => h('button.item', { role: 'option', tabindex: '-1', data: { id: p.id }, onclick: () => choose(p.id) }, parts.face(p, 34),
      h('span.item-main', null, h('span.item-title.truncate', null, p.name), h('span.item-sub.truncate', null, [p.banned ? 'Banned' : p.muted ? 'Muted' : null, BADGE[p.role], p.online ? 'here now' : `here ${parts.ago(p.seen)}`].filter(Boolean).join(', '))),
      p.online ? h('i.dot.on') : null)));
    note.textContent = answer.here ? 'Everybody who is here now' : answer.more ? 'There are more. Type more of the name.' : answer.people.length ? '' : 'Nobody has a name like that.';
    const firstRow = rows.querySelector('[data-id]');
    if (firstRow && !answer.people.some(p => p.id === chosen)) firstRow.tabIndex = 0;
    walk.mark(chosen);
    if (hadFocus) walk.focus();
  }

  function choose(id) {
    chosen = id;
    walk.mark(id);
    read(true);
  }
  async function read(fresh, own = false) {
    const mine = ++reads, id = chosen;
    if (!id) { detail.replaceChildren(h('div.empty', null, icon('users'), h('p', null, 'Choose somebody to see what has happened so far.'))); return; }
    let page;
    try { page = await d.ask('accounts.person', { id }); } catch (err) { if (mine === reads) detail.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, err.message))); return; }
    if (mine !== reads || !el.isConnected) return;
    const top = detail.scrollTop;
    detail.replaceChildren(...personView(page));
    detail.scrollTop = fresh ? 0 : top;
    touched = false;
    if (own && document.activeElement === document.body) walk.focus();
  }

  /** The person whose page is being worked on has another role now, for example because the guest has just got a password. Only what says so changes, and the form stays. */
  async function renew() {
    const mine = reads, page = shown && await d.ask('accounts.person', { id: chosen }).catch(() => null);
    if (!page || mine !== reads || !el.isConnected || page.person.role === shown.role) return;
    const { head, body } = shown;
    shown = { role: page.person.role, head: headOf(page), body: body && roleOf(page.person) };
    head.replaceWith(shown.head);
    body?.replaceWith(shown.body);
  }

  function headOf({ person, place }) {
    const isMe = app.store.get('me').id === person.id;
    return h('header.accounts-desk-head', null, parts.face(person, 60),
      h('div.grow', null, h('h3.accounts-desk-name', null, h('span.truncate', null, person.name), BADGE[person.role] ? h('span.badge', { class: person.role === 'guest' ? '' : 'warn' }, BADGE[person.role]) : null),
        h('p.sub', null, `${person.online ? (place ? `Here now, in ${place.name}` : 'Here now') : `Last here ${parts.ago(person.seen)}`}. Came first in ${month(person.created)}.`)),
      place && !isMe ? h('button.small', { onclick: () => { ui.closeAll(); app.travel.to(place.id).catch(() => {}); } }, icon('map-pinned', 16), 'Go there') : null,
      h('button.small', { onclick: () => a.cards.open(person.id) }, icon('id-card', 16), 'Card'));
  }
  const roleOf = person => (person.role === 'guest' ? h('p.sub', null, `${person.name} is a guest. Guests cannot be moderators: they have to give their name a password first, in the menu under You and your account.`) : roleChoice(person));

  function personView(page) {
    const { person, history, reports, worlds, whyNot, reach } = page, me = app.store.get('me'), isMe = me.id === person.id;
    shown = { role: person.role, head: headOf(page), body: me.role === 'admin' && !isMe ? roleOf(person) : null };
    const out = [shown.head];
    if (person.bio) out.push(h('blockquote.accounts-desk-quote', null, person.bio));
    if (!isMe) out.push(measureForm(d, { person, whyNot, reach }));
    out.push(h('h4', null, 'What happened so far'), history.length ? historyRows(a, history, (s, running) => (running && !whyNot ? liftButton(d, s, person.name) : null)) : h('p.dim', null, 'Never warned, muted, sent out or banned.'));
    if (reports.length) {
      out.push(h('h4', null, 'Reports about them'), h('ul.accounts-desk-history', null, reports.map(r => h('li', null, icon('flag', 17),
        h('div.grow', null, h('p', null, h('b', null, REPORT_REASONS.find(x => x.id === r.reason)?.label ?? r.reason), h('span.badge', { class: r.doneAt ? '' : 'warn' }, r.doneAt ? (r.outcome === 'acted' ? 'dealt with' : 'nothing to do') : 'waiting'))),
        h('span.accounts-desk-when', { title: stamp(r.at) }, h('span', null, `by ${r.byName}`), h('span', null, parts.ago(r.at)))))));
    }
    if (worlds.length) out.push(h('h4', null, worlds.length === 1 ? 'Their world' : `Their ${worlds.length} worlds`), h('ul.accounts-desk-history', null, worlds.map(w => worldRow(w, whyNot))));
    if (shown.body) out.push(h('h4', null, 'Role'), shown.body);
    return out;
  }

  function worldRow(w, whyNot) {
    const li = h('li', null, icon('globe', 17), h('div.grow', null,
      h('p', null, h('b', null, w.name), h('span.badge', { class: w.hidden ? 'bad' : '' }, w.hidden ? `out of the atlas, by ${w.hidden.by}` : w.visibility)), w.hidden ? h('p.sub', null, w.hidden.reason) : w.blurb ? h('p.sub.truncate', null, w.blurb) : null));
    if (!whyNot && w.hidden) li.append(h('button.small', { onclick: async e => { if (await parts.attempt(e.currentTarget, () => d.ask('world.settings', { id: w.id, patch: { visibility: 'public' } }))) d.done(`${w.name} is in the atlas again.`); } }, icon('undo-2', 15), 'Allow again'));
    else if (!whyNot && w.visibility === 'public') li.append(h('button.small', { onclick: e => { e.currentTarget.remove(); const form = hideForm(d, { world: w }); li.after(h('li.is-form', null, form)); form.querySelector('input').focus(); } }, icon('map-pin-off', 15), 'Take out of the atlas'));
    return li;
  }

  function roleChoice(person) {
    const word = Object.fromEntries(ROLES), box = h('div');
    const draw = () => box.replaceChildren(radios(h, 'Role', ROLES, person.role, async role => {
      const what = { user: 'They no longer see the Front desk.', mod: 'They see every report except those about themselves, and can warn, mute, send out and ban players.', admin: 'They can do everything here, also take this role away from you.' }[role];
      if (role === person.role) return;
      if (await ui.confirm(`Make ${person.name} ${role === 'user' ? 'a player again' : role === 'mod' ? 'a moderator' : 'an admin'}?\n${what}`, { yes: word[role], no: 'Back', danger: role === 'admin' })
        && await parts.attempt(null, () => d.ask('accounts.role', { id: person.id, role }))) d.done(`${person.name}: ${word[role]}.`);
      else draw();
    }));
    draw();
    return box;
  }

  find();
  read(true);
  return {
    // Somebody may be in the middle of choosing a measure: then news of others only renew the list and the role, and nothing changes under the pointer.
    refresh(own) { find(); if (own || !touched) read(false, own); else renew(); },
    end() { clearTimeout(timer); run++; reads++; },
  };
}

// ── running ───────────────────────────────────────────────────────────────
export function runningPage(d, el) {
  const { a } = d, { app, parts } = a, { h, icon } = app.ui, box = h('div.accounts-desk-wide');
  el.append(box);
  // The button that was pressed is gone with its row. fill() leaves the keyboard on the table, never on the next Lift.
  const refresh = () => parts.fill(box, () => d.ask('accounts.desk', {}), ({ running }) => {
    if (!running.length) return h('div.empty', null, icon('hourglass'), h('p', null, 'Nobody is muted or banned.'));
    const now = app.net.now(), me = app.store.get('me');
    return h('table.table.accounts-desk-table', null, h('thead', null, h('tr', null, ['Who', 'What', 'Reason', 'By', ''].map(t => h('th', null, t)))),
      h('tbody', null, running.map(s => h('tr', null,
        h('td', null, s.person ? h('button.accounts-desk-link', { onclick: () => d.go('people', s.userId) }, parts.face(s.person, 26), h('span.truncate', null, s.person.name)) : h('span.dim', null, 'Has left')),
        h('td', null, h('span.accounts-desk-kind', null, icon(ICON[s.kind], 16), h('span', null, h('b', null, capital(MEASURES[s.kind].past)), h('span.sub', null, left(s.until, now))))),
        h('td', null, s.reason), h('td', { title: stamp(s.at) }, s.byName, h('span.sub', null, parts.ago(s.at))),
        h('td.end', null, s.userId !== me.id && (me.role === 'admin' || !BADGE[s.person?.role] || s.person.role === 'guest') ? liftButton(d, s, s.person?.name ?? 'somebody') : null)))));
  });
  refresh();
  return { refresh };
}

// ── log ───────────────────────────────────────────────────────────────────
export function logPage(d, el) {
  const { a } = d, { parts, app } = a, { h, icon } = app.ui;
  const body = h('tbody'), older = h('button', { hidden: true, onclick: () => more() }, 'Older'), empty = h('div.empty', { hidden: true }, icon('scroll-text'), h('p', null, 'Nothing has happened yet.'));
  let last, first = 0;
  el.append(h('div.accounts-desk-wide', { tabindex: '0', 'aria-label': 'Log' }, h('p.sub.accounts-desk-lead', null, 'Everything staff have done. Nobody can change or delete a line; only going back to an earlier copy takes the later ones away, and then the log says so. What would tell you of a report about yourself is left out.'),
    h('table.table.accounts-desk-table.is-log', null, h('thead', null, h('tr', null, ['When', 'Who did what', 'Detail'].map(t => h('th', null, t)))), body), empty, h('div.accounts-desk-actions', null, older)));

  const row = e => h('tr', null, h('td.num', { title: parts.ago(e.at) }, stamp(e.at)),
    h('td', null, h('b', null, e.byName), ` ${ACT[e.action] ?? e.action} `, e.targetId?.startsWith('u_') ? h('button.accounts-desk-link', { onclick: () => d.go('people', e.targetId) }, e.targetName) : h('b', null, e.targetName)),
    h('td', null, e.detail));
  async function more() {
    const answer = await parts.attempt(older, () => d.ask('accounts.log', last ? { before: last } : {}));
    if (!answer?.entries) return;
    body.append(...answer.entries.map(row));
    last = answer.entries.at(-1)?.id ?? last;
    first = Math.max(first, answer.entries[0]?.id ?? 0);
    older.hidden = !answer.more;
    empty.hidden = body.childElementCount > 0;
  }
  async function refresh() {                              // only what is new comes on top, so the reader keeps the place
    const { entries } = await d.ask('accounts.log').catch(() => ({ entries: [] })), fresh = entries.filter(e => e.id > first);
    if (!fresh.length) return;
    first = fresh[0].id;
    last ??= fresh.at(-1).id;
    empty.hidden = true;
    body.prepend(...fresh.map(row));
  }
  more();
  return { refresh };
}
