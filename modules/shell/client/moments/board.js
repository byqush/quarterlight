// Who is here: a board that stands there as long as Tab is held. It takes neither the mouse nor the keys, so one can walk and look on meanwhile.
// Other squads add columns with shell.column(); the first one with "sort" turns the board into a ranking.
import { HUD, MSG } from '../../shared/ids.js';
import { FLAGS } from '../../../../shared/constants.js';

const REFRESH = 500;               // ms between two looks while it is open
const COMPANY_AGE = 15000;         // ms after which friends and party are asked for again
const ONE_LIST = 16;               // up to this many people stand in one list
const MOST_COLUMNS = { wide: 5, half: 3, small: 2 };

/** A value as it is written on the board. */
export function cellText(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v === true) return '✓';
  if (typeof v === 'number') return Number.isFinite(v) ? (Math.round(v * 100) / 100).toLocaleString('en-US') : '';
  return String(v).slice(0, 24);
}

/** Compares two values of a column; what is missing always comes last. sort: 'high' or 'low' comes first. */
export function compareValues(a, b, sort) {
  const none = v => v === null || v === undefined || v === '' || Number.isNaN(v);
  if (none(a) || none(b)) return none(a) - none(b);
  const d = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en', { numeric: true });
  return sort === 'low' ? d : -d;
}

/**
 * Puts people in order and gives them a rank. people: [{ id, name, me, friend, party, values }], columns: those that are shown, in their order.
 * Without a sorted column you come first, then your party, your friends and everybody else by name.
 */
export function orderPeople(people, columns) {
  const at = columns.findIndex(c => c.sort === 'high' || c.sort === 'low'), byName = (a, b) => a.name.localeCompare(b.name, 'en') || (a.id < b.id ? -1 : 1);
  if (at < 0) {
    const nearness = p => (p.me ? 0 : p.party ? 1 : p.friend ? 2 : 3);
    return people.map(p => ({ ...p, rank: null })).sort((a, b) => nearness(a) - nearness(b) || byName(a, b));
  }
  const { sort } = columns[at], out = people.map(p => ({ ...p, rank: null })).sort((a, b) => compareValues(a.values[at], b.values[at], sort) || byName(a, b));
  out.forEach((p, i) => {
    if (cellText(p.values[at]) === '') return;
    p.rank = i > 0 && out[i - 1].rank !== null && compareValues(out[i - 1].values[at], p.values[at], sort) === 0 ? out[i - 1].rank : i + 1;      // equal scores share a place
  });
  return out;
}

/** The columns to show now: in order, those whose when() holds, at most `most`. The one that decides the ranking is never left out. */
export function pickColumns(defs, most, report = () => {}) {
  const on = defs.filter(d => { try { return !d.when || !!d.when(); } catch (err) { report(d, err); return false; } }).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const key = on.find(d => d.sort), cut = on.slice(0, most);
  if (key && !cut.includes(key)) cut[cut.length - 1] = key;
  return cut;
}

export function createBoard({ app, device }) {
  const { h, icon } = app.ui, [slot, order] = HUD.moment, columns = new Map(), broken = new Set();
  let part = null, view = null, drawn = '', timer = 0, company = { party: null, friends: [] }, askedAt = -Infinity;

  /**
   * column({ id: 'race.laps', title: 'Laps', value: p => p.extra.lap, sort: 'high', order: 0, when: () => racing }) adds a column and returns a function that
   * takes it away. value gets a player of app.players and answers with a number, a text or null.
   */
  function column(d) {
    if (!d?.id || !d.title || typeof d.value !== 'function') throw new Error('shell.column needs id, title and value(player).');
    const own = { ...d };
    columns.set(d.id, own);
    broken.delete(d.id);
    return () => { if (columns.get(d.id) === own) columns.delete(d.id); };
  }
  function report(d, err) { if (!broken.has(d.id)) { broken.add(d.id); app.log.error(`The column "${d.id}" of the people board failed`, err); } }
  const valueOf = (d, p) => { try { return d.value(p) ?? null; } catch (err) { report(d, err); return null; } };

  function askCompany() {
    if (performance.now() - askedAt < COMPANY_AGE) return;
    askedAt = performance.now();
    app.net.request(MSG.company, {}).then(meet, err => app.log.debug('Friends are not known right now:', err.message));
  }
  function meet(c) { if (c && typeof c === 'object') { company = { party: c.party ?? null, friends: c.friends ?? [] }; if (part) refresh(); } }

  // ── what is on it ───────────────────────────────────────────────────────
  function model() {
    const all = app.players.all(), small = device.small, lists = !small && all.length > ONE_LIST ? 2 : 1;
    const cols = pickColumns([...columns.values()], small ? MOST_COLUMNS.small : lists > 1 ? MOST_COLUMNS.half : MOST_COLUMNS.wide, report);
    // brief: on a phone with columns names matter more than initials
    const world = app.store.get('world'), party = new Set((company.party?.members ?? []).map(m => m.id ?? m)), friends = new Set(company.friends);
    const people = orderPeople(all.map(p => ({
      id: p.id, name: String(p.name), me: p.me, color: p.color, initials: p.initials ?? '???', party: party.has(p.id) && party.size > 1, friend: friends.has(p.id), owner: !!world && world.ownerId === p.id,
      away: !p.me && (p.flags & FLAGS.AWAY) !== 0, talks: (p.flags & FLAGS.TALKING) !== 0, builds: (p.flags & FLAGS.BUILDING) !== 0, values: cols.map(c => valueOf(c, p)),
    })), cols);
    return { people, lists, cols, brief: small && cols.length > 0, name: world?.name ?? '', most: world?.rules?.maxPlayers ?? 0 };
  }

  const sign = (kind, name, text) => h('span.shell-board-sign', { class: `is-${kind}`, title: text }, icon(name, 14), h('span', null, text));

  function row(p, m) {
    const tone = /^#[0-9a-f]{6}$/i.test(p.color ?? '') ? p.color : null, key = m.cols.findIndex(c => c.sort);
    return h('div.shell-board-row', { class: [p.me && 'is-me', p.away && 'is-away', p.rank === 1 && 'is-first'].filter(Boolean), role: 'row', data: { player: p.id } },
      key >= 0 ? h('span.shell-board-rank', { role: 'cell' }, p.rank ?? '') : null,
      m.brief ? null : h('span.shell-board-initials', { role: 'cell', style: { '--tone': tone } }, p.initials),
      h('span.shell-board-name', { role: 'cell' }, p.name),
      h('span.shell-board-signs', { role: 'cell' }, p.talks ? sign('talks', 'mic', 'Talking') : null, p.builds ? sign('builds', 'hammer', 'Building') : null, p.away ? sign('away', 'moon', 'Away') : null,
        p.owner ? sign('wright', 'crown', 'Owner') : null, p.party ? sign('party', 'users', 'Party') : p.friend ? sign('friend', 'heart', 'Friend') : null,
        p.me ? [sign('me', 'user', 'You'), m.brief ? null : h('span.shell-board-ping', null, app.net.online ? `${Math.round(app.net.ping)} ms` : 'offline')] : null),
      m.cols.map((c, i) => h('span.shell-board-value', { role: 'cell', class: i === key ? 'is-key' : '' }, cellText(p.values[i]))));
  }

  function draw(m) {
    const n = m.people.length, per = Math.ceil(n / m.lists), key = m.cols.findIndex(c => c.sort), ranked = key >= 0, full = m.most > 0 && n >= m.most;
    const head = () => (m.cols.length ? h('div.shell-board-row.is-head', { role: 'row' }, ranked ? h('span') : null, m.brief ? null : h('span'), h('span'), h('span'),
      m.cols.map((c, i) => h('span.shell-board-value', { role: 'columnheader', class: i === key ? 'is-key' : '' }, c.title))) : null);
    const top = view.querySelector('.shell-board-lists')?.scrollTop ?? 0;
    view.className = 'shell-board';
    view.classList.add(m.lists > 1 ? 'is-double' : 'is-single');
    view.style.setProperty('--rows', String(Math.max(1, per + (m.cols.length ? 1 : 0))));
    const lists = h('div.shell-board-lists', null, Array.from({ length: m.lists }, (_, i) => h('div.shell-board-list', { role: 'table', style: { '--signs': `${ranked ? 'auto ' : ''}${m.brief ? '' : 'auto '}minmax(4rem, 1fr) auto${' auto'.repeat(m.cols.length)}` } },
      head(), m.people.slice(i * per, (i + 1) * per).map(p => row(p, m)))));
    view.replaceChildren(
      h('header.shell-board-head', null, h('strong.shell-board-title', null, m.name),
        h('span.shell-board-count', null, h('b', null, n), n === 1 ? ' person here' : ' people here', m.most ? h('span', null, full ? ', and no room for more' : `, ${m.most} at most`) : null)),
      lists, ...(device.kind === 'touch' ? [h('p.shell-board-foot', null, 'Tap to close')] : []),
    );
    lists.scrollTop = top;
  }

  function refresh() {
    if (!view) return;
    const m = model(), key = JSON.stringify([m, app.net.online && Math.round(app.net.ping), device.kind, device.small]);
    if (key === drawn) return;
    drawn = key;
    draw(m);
  }

  // ── showing it ──────────────────────────────────────────────────────────
  /** When a crowd does not fit, the wheel moves the lists, and nothing else gets the wheel meanwhile. */
  function onWheel(e) {
    const lists = view?.querySelector('.shell-board-lists');
    if (!lists || lists.scrollHeight <= lists.clientHeight + 2) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    lists.scrollTop += e.deltaY * (e.deltaMode === 0 ? 1 : 33);
  }

  function open() {
    if (part) return;
    drawn = '';
    part = app.ui.hud({ id: 'shell.board', slot, order: order + 1, mount(el) { el.append(view = h('div.shell-board', { 'aria-label': 'People here', onclick: () => { if (device.kind === 'touch') close(); } })); } });
    refresh();
    const mine = view.querySelector('.is-me'), lists = mine?.closest('.shell-board-lists');
    if (lists) lists.scrollTop = mine.offsetTop - lists.clientHeight / 2;           // in a long ranking your own line is what you look for
    timer = setInterval(refresh, REFRESH);
    addEventListener('wheel', onWheel, { capture: true, passive: false });
    app.audio.play('ui:tab', { volume: 0.7 });
    askCompany();
  }
  function close() {
    if (!part) return;
    clearInterval(timer);
    removeEventListener('wheel', onWheel, { capture: true });
    part.remove();
    part = view = null;
  }

  function start(opened) {
    // Held on a keyboard or a gamepad. A thumb cannot hold a button and read at the same time, so there one tap opens and the next one closes.
    app.input.action('shell.people', { label: 'See who is here, hold', group: 'People', keys: ['Tab'], pad: 'Back' }, {
      down() { if (part) close(); else { open(); opened(); } },
      up() { if (device.kind !== 'touch') close(); },
    });
    app.net.on(MSG.company, meet);
    app.bus.on('world:leave', close);
    app.bus.on('panel:open', close);
  }
  return { column, start, get isOpen() { return part !== null; } };
}
