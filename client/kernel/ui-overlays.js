// F1: every key the platform listens to right now, and the pages of the handbook (reg.kind('help')). F3: how fast this computer draws the world.
import { h, icon } from './ui-dom.js';
import { keyLabel } from './player-keys.js';
import { padName } from './ui-settings.js';
import { deviceOf, signOf } from './ui-signs.js';

const GRAPH = 120;             // frames shown in the little curve
const WALK = ['forward', 'left', 'back', 'right'], LOOK = ['look.up', 'look.left', 'look.down', 'look.right'];
const ROW_OF_KEYS = 3;         // so many actions that differ in nothing but a number are one line
const FIRST_GROUP = 'Start here';
const LAST_KEYS = ['Panels', 'Interface'];
const EVERYDAY = new Set(['Moving', 'Panels', 'Interface', 'People', 'Pictures']);        // groups that are there whatever one is doing
const NARROW = '(max-width: 760px)';
const PARTS = { engine: 'Drawing', kernel: 'Everything else' };
const DEVICE_LOOK = 400;       // ms between two looks at what the player holds in the hands

// ── the text of the handbook ──────────────────────────────────────────────

/** A body should be one text. Lists of paragraphs, numbers and functions are understood too; anything else is an empty page. */
function plain(body, deep = 0) {
  if (typeof body === 'string') return body;
  if (typeof body === 'number') return String(body);
  if (Array.isArray(body) && deep < 3) return body.map(b => plain(b, deep + 1)).filter(Boolean).join('\n\n');
  if (typeof body === 'function' && deep < 3) try { return plain(body(), deep + 1); } catch { return ''; }
  return '';
}

/** 'Press [[jump]].' -> ['Press ', { key: 'jump' }, '.'] */
export function parseInline(text) {
  const parts = [];
  let from = 0;
  for (const m of text.matchAll(/\[\[\s*([\w.:-]+)\s*\]\]/g)) {
    if (m.index > from) parts.push(text.slice(from, m.index));
    parts.push({ key: m[1] });
    from = m.index + m[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

/**
 * Plain text to blocks: { type: 'p', parts } and { type: 'list', items: [parts] }. An empty line starts a new paragraph, "- " a line of a list,
 * [[action.id]] stands for a key.
 */
export function parseHelp(body) {
  const blocks = [];
  let lines = null, list = null;                        // what is being collected: a paragraph, or the items of a list
  const close = () => {
    if (lines) blocks.push({ type: 'p', parts: parseInline(lines.join(' ')) });
    if (list) blocks.push({ type: 'list', items: list.map(item => parseInline(item.join(' '))) });
    lines = list = null;
  };
  for (const raw of plain(body).split(/\r\n?|\n/)) {
    const line = raw.trim(), item = /^[-*•]\s+(.*)$/.exec(line);
    if (!line) close();
    else if (item) { if (!list) { close(); list = []; } list.push([item[1]]); }
    else if (list) list.at(-1).push(line);
    else (lines ??= []).push(line);
  }
  close();
  return blocks;
}

const lastWord = id => id.split(/[.:]/).pop();

/** The registered pages in the order in which they are read, without those that have no title or nothing to say. nameOf(actionId): words for a key, for the search. */
export function helpPages(defs, nameOf = lastWord) {
  const groups = new Map([[FIRST_GROUP, []]]);
  for (const d of defs) {
    const title = typeof d?.title === 'string' ? d.title.trim() : '', blocks = parseHelp(d?.body);
    if (!title || !blocks.length) continue;
    const group = (typeof d.group === 'string' && d.group.trim()) || 'More';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ id: String(d.id), title, group, blocks, words: (Array.isArray(d.words) ? d.words : []).join(' '), text: plain(d.body).replace(/\[\[\s*([\w.:-]+)\s*\]\]/g, (_, id) => nameOf(id)).replace(/\s+/g, ' ').trim() });
  }
  return [...groups.values()].flat();
}

export const wordsOf = text => String(text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
const hasAll = (words, text) => { const low = text.toLowerCase(); return words.every(w => low.includes(w)); };

/** Pages that contain every word, those with the words in the title first. A page may name words that it is about without using them, `words: ['backup']`: they count like its title. */
export function searchPages(pages, words) {
  const inTitle = pages.filter(p => hasAll(words, `${p.title} ${p.words}`));
  return [...inTitle, ...pages.filter(p => !inTitle.includes(p) && hasAll(words, `${p.title} ${p.group} ${p.text} ${p.words}`))];
}

/** The sentence of a page in which the first word appears, or its beginning. */
export function excerpt(text, words, length = 110) {
  const at = Math.max(0, words.length ? text.toLowerCase().indexOf(words[0]) : 0), start = at < length * 0.6 ? 0 : text.lastIndexOf(' ', at - 30) + 1;
  const end = start + length >= text.length ? text.length : text.lastIndexOf(' ', start + length);
  return `${start > 0 ? '… ' : ''}${text.slice(start, end > start ? end : start + length)}${end < text.length ? ' …' : ''}`;
}

// ── the page Keys ─────────────────────────────────────────────────────────

/** What has to be pressed for an action on a gamepad or a keyboard, or '' when it has nothing there. */
const pressOf = (a, pad) => (pad ? (a.pad ? padName(a.pad) : '') : a.keys.length ? keyLabel(a.keys[0]) : '');

/** Families of numbered actions by the label of each member: 'Slot 3' -> { label: 'Slots 1 to 9', keys: '1 to 9' }. Modules hide all but the first of them. */
function families(actions, pad) {
  const all = new Map(), of = new Map();
  for (const a of actions) {
    const m = /^(.*?\S) (\d+)( .*)?$/.exec(a.label), key = m && pressOf(a, pad);
    if (!key) continue;
    const id = `${a.group}|${m[1]}|${m[3] ?? ''}`;
    if (!all.has(id)) all.set(id, { name: m[1], rest: m[3] ?? '', list: [] });
    all.get(id).list.push({ n: Number(m[2]), key, action: a.id });
  }
  for (const { name, rest, list } of all.values()) {
    list.sort((a, b) => a.n - b.n);
    const from = list[0], to = list.at(-1);
    if (list.length < ROW_OF_KEYS || to.n - from.n !== list.length - 1) continue;
    const line = [`${name}s ${from.n} to ${to.n}${rest}`, [`${from.key} to ${to.key}`]];
    for (const { action } of list) of.set(action, line);
  }
  return of;
}

/** [group, [[label, [keys]]]] of everything that can be pressed on the device in use. The same words on the same key are said once. */
export function keyLines(actions, pad = false) {
  const groups = new Map([['Moving', []], ['Playing', []]]), late = new Map(LAST_KEYS.map(name => [name, []])), said = new Set(), rows = families(actions, pad);
  const four = ids => ids.map(id => actions.find(a => a.id === id)).filter(Boolean).map(a => pressOf(a, false)).filter(Boolean), moving = groups.get('Moving');
  moving.push(['Walk', pad ? ['Left stick'] : four(WALK)], ['Look around', [pad ? 'Right stick' : 'Mouse']]);
  if (!pad && four(LOOK).length) moving.push(['Look around without a mouse', four(LOOK)]);
  for (const a of actions) {
    const key = pressOf(a, pad), line = rows.get(a.id) ?? [a.label, [key]], once = line.flat().join('|');
    if (!key || a.hidden || WALK.includes(a.id) || (!pad && LOOK.includes(a.id)) || said.has(once)) continue;
    said.add(once);
    const home = late.has(a.group) ? late : groups;
    if (!home.has(a.group)) home.set(a.group, []);
    home.get(a.group).push(line);
  }
  groups.get('Playing').push(['Menu, or one step back', [pad ? 'Menu' : 'Esc']]);
  const now = busyWith(actions), all = [...groups, ...late].filter(([, lines]) => lines.length);
  return [...all.filter(([name]) => now.has(name)), ...all.filter(([name]) => !now.has(name))];
}

/** The groups that belong to what the player is doing right now, such as building or driving: more than half of their keys work at this moment. */
export function busyWith(actions) {
  const count = new Map();
  for (const a of actions) {
    if (a.hidden || EVERYDAY.has(a.group)) continue;
    const [works, all] = count.get(a.group) ?? [0, 0];
    count.set(a.group, [works + (a.usable ? 1 : 0), all + 1]);
  }
  return new Set([...count].filter(([, [works, all]]) => works > all / 2).map(([name]) => name));
}

/**
 * The same for thumbs: the gestures, then every button that is on the glass. round: the words on the round buttons that are there, dock: [{ name, label }],
 * more: [[what it does, its picture]] of the buttons with a picture that the modules put there.
 */
export function touchLines(actions, { round = [], dock = [], more = [], building = false } = {}) {
  const what = { Jump: 'Jump, hold to glide', Use: 'Use what you look at', Down: 'Sink, or let go' };
  const gestures = [['Walk', ['Drag on the left']], ['Run', ['Drag further up']], ['Look around', ['Drag on the right']]];
  if (building) gestures.push(['Place, or pick', ['Tap']]);
  const does = word => { const of = actions.filter(a => a.touch?.label === word); return (of.find(a => a.usable) ?? of[0])?.label ?? what[word] ?? word; };
  const buttons = [...new Set(round)].map(word => [what[word] ?? does(word), [word]]);
  return [['With your thumbs', gestures], ['Buttons on the screen', [...buttons, ...more.map(([name, sign]) => [name, [sign]]), ...dock.map(k => [k.name, [k.label]])]]].filter(([, lines]) => lines.length);
}

// ── F1 ────────────────────────────────────────────────────────────────────

export function createHelp(app, ui) {
  let tab = 'keys', pageId = null;                      // stay where you left them

  const onTouch = () => deviceOf(app) === 'touch';
  const kbd = text => h('kbd', null, text);

  /** The keys of the walking directions, or the stick. */
  const walkKeys = () => (app.input.device === 'pad' ? ['Left stick'] : WALK.map(id => app.input.glyph(id)).filter(Boolean));

  /** A key inside a sentence, or the way there. What this device cannot do at all is called by its name. */
  function keyInText(id) {
    if (id === 'walk') return onTouch() ? h('b', null, 'the left thumb') : walkKeys().map((k, i) => [i ? ' ' : null, kbd(k)]);
    const sign = signOf(app, id);
    return sign?.cap ? kbd(sign.cap) : h('b', null, sign?.word ?? sign?.way ?? nameOf(id));
  }
  const nameOf = id => app.input.actions().find(a => a.id === id)?.label.split(',')[0] ?? lastWord(id);

  /** What a phone shows at this moment. It is read from the glass itself, so that no button is forgotten, whoever put it there. */
  function onGlass() {
    const round = [...ui.root.querySelectorAll('.touch-key')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.textContent);
    const more = [...ui.root.querySelectorAll('.layer.is-hud button[aria-label]:not(.shell-dock-key)')].filter(b => b.offsetWidth && b.querySelector('.icon')).map(b => [b.getAttribute('aria-label'), b.querySelector('.icon').cloneNode(true)]);
    return { round, more, dock: ui._dock(), building: app.store.get('mode') === 'build' };
  }
  const inline = parts => parts.map(p => (typeof p === 'string' ? p : keyInText(p.key)));

  /** [group, [[label, [keys]]]], only what has a key. */
  function keyGroups() {
    if (onTouch()) return touchLines(app.input.actions(), onGlass());       // letters would only confuse; with a keyboard the device changes, and the list with it
    return keyLines(app.input.actions(), app.input.device === 'pad');
  }
  /** Actions no button has been found for: with a gamepad in the hands one should know that there is more. */
  const without = () => (app.input.device === 'pad' && !onTouch() && app.input.actions().some(a => !a.pad && !a.hidden && a.keys.length)
    ? h('p.sub', { style: 'margin-top:var(--s4)' }, 'These are the buttons of your gamepad. Some things have a key on the keyboard only: the settings, under Keys, give them a button.') : null);
  const drawKeys = groups => h('div.help-groups', null, groups.map(([title, lines]) => h('section', null, h('h3', null, title),
    lines.map(([label, keys]) => h('div.help-line', null, h('span', null, label), h('span', null, keys.map(kbd)))))));

  const drawPage = page => h('article', { style: 'max-width:42rem;font-size:var(--t-lg);line-height:1.6;text-wrap:pretty' },
    h('h2.title', { style: 'margin-bottom:var(--s4);line-height:1.2', tabindex: '-1' }, page.title),
    page.blocks.map(b => (b.type === 'list'
      ? h('ul', { style: 'margin:0 0 var(--s4);padding-left:1.25rem;list-style:square' }, b.items.map(parts => h('li', { style: 'margin-bottom:var(--s2);padding-left:0.25rem' }, inline(parts))))
      : h('p', { style: 'margin-bottom:var(--s4)' }, inline(b.parts)))));

  function mount(el, data) {
    const pages = helpPages(app.reg.kind('help').all(), id => { const sign = signOf(app, id); return sign?.cap ?? sign?.word ?? sign?.way ?? nameOf(id); }), narrow = matchMedia(NARROW), find = id => pages.find(p => p.id === id) ?? null;
    let reading = false, device = deviceOf(app);      // reading: on a narrow window either the list or one page is shown
    if (find(data?.page)) { tab = 'pages'; pageId = data.page; reading = true; }
    else if (data?.tab === 'keys' || data?.tab === 'pages') { tab = data.tab; }
    if (!pages.length) tab = 'keys';

    const search = h('input', { type: 'search', placeholder: 'Search keys and pages', 'aria-label': 'Search keys and pages', oninput: () => draw() });
    const tabs = [['keys', 'Keys'], ['pages', 'Handbook']].map(([id, label]) => h('button', { role: 'tab', onclick: () => { tab = id; reading = false; search.value = ''; draw(); }, data: { tab: id }, hidden: id === 'pages' && !pages.length }, label));
    const view = h('div', { role: 'tabpanel', style: 'flex:1 1 0;min-height:0;overflow:auto' });
    el.append(h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
      h('div.tabs', { role: 'tablist', style: 'flex:none;align-items:center' }, tabs, h('label.search', { style: 'flex:1 1 13rem;max-width:26rem;margin:var(--s2) 0 var(--s2) auto' }, icon('search'), search)), view));

    function read(id) { pageId = id; tab = 'pages'; reading = true; search.value = ''; draw(); view.querySelector('h2')?.focus({ preventScroll: true }); }
    const pageButton = (p, sub) => h('button.item', { class: !sub && p.id === pageId && !narrow.matches ? 'is-on' : '', onclick: () => read(p.id), 'aria-current': !sub && p.id === pageId ? 'page' : null, style: sub ? null : 'min-height:2.6rem' },
      h('span.item-main', null, h('span.item-title', { style: 'display:block' }, p.title), sub ? h('span.item-sub', { style: 'display:block' }, sub) : null));

    function handbook() {
      const list = h('nav', { 'aria-label': 'Pages', style: narrow.matches ? null : 'flex:0 0 15rem;overflow:auto;padding-right:var(--s3);border-right:1px solid var(--line)' });
      for (const group of new Set(pages.map(p => p.group))) list.append(h('h3.label', { style: 'padding:var(--s3) var(--s3) var(--s2)' }, group), h('div', null, pages.filter(p => p.group === group).map(p => pageButton(p))));
      const page = find(pageId) ?? pages[0];
      if (!narrow.matches) return h('div', { style: 'display:flex;gap:var(--s6);height:100%' }, list, h('div', { style: 'flex:1 1 0;min-width:0;overflow:auto;padding:var(--s3) var(--s3) 0 0' }, drawPage(page)));
      return reading ? h('div', null, h('button.ghost.small', { style: 'margin:0 0 var(--s3) -0.7rem', onclick: () => { reading = false; draw(); } }, icon('arrow-left'), 'All pages'), drawPage(page)) : list;
    }

    function found(words) {
      const keys = keyGroups().map(([title, lines]) => [title, lines.filter(([label, glyphs]) => hasAll(words, `${label} ${title} ${glyphs.filter(g => typeof g === 'string').join(' ')}`))]).filter(([, lines]) => lines.length);
      const hits = searchPages(pages, words);
      if (!keys.length && !hits.length) return h('div.empty', null, icon('search'), h('p', null, `There is nothing about "${search.value.trim()}" here. Try a shorter word.`));
      return h('div', null, hits.length ? h('section', { style: 'margin-bottom:var(--s5)' }, h('h3.label', { style: 'margin-bottom:var(--s2)' }, 'Pages'), h('div.list', null, hits.map(p => pageButton(p, excerpt(p.text, words))))) : null,
        keys.length ? [h('h3.label', { style: 'margin-bottom:var(--s3)' }, 'Keys'), drawKeys(keys)] : null);
    }

    function draw() {
      const words = wordsOf(search.value);
      if (!find(pageId)) pageId = pages[0]?.id ?? null;
      for (const b of tabs) b.setAttribute('aria-selected', !words.length && b.dataset.tab === tab);
      view.replaceChildren(words.length ? found(words) : tab === 'pages' ? handbook()
        : h('div', null, h('p.help-lead', null, 'Walk up to anything and look at it: if it can be used, a sign tells you how. If you get lost, the menu has a way home, and continuing is always free.'), drawKeys(keyGroups()), without()));
      view.scrollTop = 0;
      view.querySelector('nav [aria-current=page]')?.scrollIntoView({ block: 'nearest' });       // opened at a page far down the list, one sees where it stands
    }
    draw();
    narrow.addEventListener('change', draw);
    const watch = setInterval(() => { if (deviceOf(app) !== device) { device = deviceOf(app); if (!view.contains(document.activeElement)) draw(); } }, DEVICE_LOOK);
    return () => { clearInterval(watch); narrow.removeEventListener('change', draw); };
  }

  /** open({ page: 'shell:start' }) goes straight to a page, open({ tab: 'pages' }) to the handbook. */
  return ui._help = ui.panel({ id: 'help', title: 'How to play', icon: 'circle-help', size: 'lg', key: 'F1', menu: { label: 'Help and keys', order: 90, group: 'system' }, mount });
}

// ── F3 ────────────────────────────────────────────────────────────────────

export function createPerf(app, ui) {
  const times = new Float32Array(GRAPH);
  let at = 0, last = 0, shown = false, part = null, ctx = null, cells = null, box = null, nextText = 0;

  function mount(el) {
    const canvas = h('canvas', { width: GRAPH * 2, height: 72, 'aria-hidden': 'true' });
    cells = {};
    const line = (key, label) => h('div', null, h('span', null, label), cells[key] = h('span'));
    box = h('section');
    el.append(h('div.perf', { 'aria-label': 'Performance' }, canvas, line('fps', 'Frames per second'), line('frame', 'Frame'), line('slow', 'Slowest 5%'), line('calls', 'Draw calls'), line('tris', 'Triangles'),
      line('memory', 'Meshes, textures'), line('ping', 'Server and back'), box));
    ctx = canvas.getContext('2d');
    nextText = 0;
  }

  const whole = v => Math.round(v).toLocaleString('en-US'), exact = v => `${v.toFixed(1)} ms`;
  const titleOf = id => app.modules?.get?.(id)?.title ?? PARTS[id] ?? id;
  function text() {
    const s = app.engine.stats();
    cells.fps.textContent = whole(s.fps);
    cells.frame.textContent = exact(s.frameMs);
    cells.slow.textContent = exact(s.p95);
    cells.calls.textContent = whole(s.calls);
    cells.tris.textContent = whole(s.triangles);
    cells.memory.textContent = `${whole(s.geometries)}, ${whole(s.textures)}`;
    cells.ping.textContent = app.net?.online ? `${whole(app.net.ping)} ms` : 'offline';
    const costs = (s.owners ?? []).slice(0, 6);
    box.replaceChildren(...costs.map(c => h('div.is-owner', null, h('span', null, titleOf(c.id)), h('span', null, `${c.ms.toFixed(2)} ms`))));
  }

  function draw() {
    const { width: w, height: hgt } = ctx.canvas, y = ms => hgt - Math.min(ms, 40) / 40 * hgt;
    ctx.clearRect(0, 0, w, hgt);
    for (let i = 0; i < GRAPH; i++) {
      const ms = times[(at + i) % GRAPH];
      ctx.fillStyle = ms > 33.4 ? '#ff4f7b' : ms > 18.5 ? '#ffd27a' : '#38d6c4';
      ctx.fillRect(i * 2, y(ms), 2, hgt);
    }
    ctx.fillStyle = 'rgba(245, 236, 221, 0.45)';         // the line of 60 frames per second lies on top, or it would drown in the bars
    ctx.fillRect(0, Math.round(y(16.7)), w, 1);
  }

  return {
    toggle() {
      shown = !shown;
      if (shown) part = ui.hud({ id: 'ui.perf', slot: 'left', order: 100, mount });
      else { part.remove(); part = null; }
    },
    frame() {
      const now = performance.now();
      times[at] = now - last;
      at = (at + 1) % GRAPH;
      last = now;
      if (!shown) return;
      draw();
      if (now > nextText) { nextText = now + 300; text(); }
    },
  };
}
