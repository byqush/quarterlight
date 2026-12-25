// The journal: a maintenance book. The left page has the coin and one next thing, the right page what has been earned, what is open and what was found. Owner: W13.1.
import { quarterOf } from '../../shared/ids.js';
import { coinDrawing, quarterDrawing } from '../coin.js';
import { dateOf, nth } from './place.js';
import { SOUND } from './sounds.js';

const TABS = [['quarters', 'Quarters'], ['trials', 'Trials'], ['traces', 'What I found']];
const KIND_ICON = { tape: 'cassette-tape', note: 'sticky-note', label: 'tag' };

export function createBook(hunt, { place }) {
  const { app } = hunt, { h, icon } = app.ui;
  const open = new Set();                    // traces that are unfolded; they stay so until the page is reloaded
  let tab = 'quarters', view = null;

  const tape = (text, tag = 'span') => h(`${tag}.hunt-journal-tape`, null, text);
  const press = id => { const g = app.input.device === 'touch' ? '' : app.input.glyph(id); return g ? [', press ', h('kbd', null, g)] : []; };

  // ── left page ───────────────────────────────────────────────────────────
  function left(page) {
    // The list of who is here is worth opening only when somebody is on it.
    const { text, go, people: others } = page.next, people = app.players.all().some(p => !p.me) && app.tryUse('social')?.people;
    const button = go ? h('button.primary.big', { data: { keep: 'go', autofocus: '' }, onclick: () => place.go(go) }, icon(place.here(go) ? 'map-pin' : 'footprints'), place.here(go) ? 'Show me the way' : 'Take me there')
      : others && people ? h('button.big', { data: { keep: 'go', autofocus: '' }, onclick: () => people('here') }, icon('users'), 'Who is here') : null;
    return h('section.hunt-journal-page.is-left', { 'aria-label': 'What comes next' },
      h('div.hunt-journal-coin', null, coinDrawing(h, page.quarters.map(q => q.id), { size: 200 })),
      h('div.hunt-journal-next', null, tape('Next', 'h3'), h('p.hunt-journal-text', null, text || 'The journal could not be read just now. Close it and open it again.'),
        button ? h('div.hunt-journal-go', null, button, go?.label ? h('span.hunt-journal-where', null, go.label) : null) : null),
      h('p.hunt-journal-owner', { 'aria-hidden': 'true' }, 'Maintenance book. I. Arkwright'));
  }

  // ── right page: quarters ────────────────────────────────────────────────
  function earned(q) {
    const def = quarterOf(q.id), when = h('span.hunt-journal-when', null, dateOf(q.at));
    if (q.id === 'fourth') {
      return h('li.hunt-journal-quarter.is-gift', null, quarterDrawing(h, 'fourth', { size: 84 }),
        h('div', null, h('strong.hunt-journal-from', null, `From ${q.from?.name ?? 'somebody'}`), q.line ? h('q.hunt-journal-line', null, q.line) : null, when));
    }
    return h('li.hunt-journal-quarter', null, quarterDrawing(h, q.id, { size: 60 }),
      h('div', null, h('strong.hunt-journal-name', null, def?.title ?? q.id), h('span.hunt-journal-when', null, `${dateOf(q.at)}. The ${nth(q.place)} on this server.`)));
  }
  function own(page) {
    if (page.given) {
      return h('div.hunt-journal-own', null, quarterDrawing(h, 'fourth', { size: 60, lit: false, label: 'An empty coin case' }),
        h('div', null, h('strong.hunt-journal-name', null, `${page.given.to.name} holds your quarter`), page.given.line ? h('q.hunt-journal-line', null, page.given.line) : null,
          h('span.hunt-journal-when', null, `Given on ${dateOf(page.given.at)}. Your name stays on it.`)));
    }
    return h('div.hunt-journal-own', null, quarterDrawing(h, 'fourth', { size: 60, label: 'The quarter you can give away' }),
      h('div', null, h('strong.hunt-journal-name', null, 'One is yours to give'),
        h('span.hunt-journal-when', null, 'You can never use it yourself, only give it away, once. Stand beside somebody', press('interact.use'), ' and choose Give your quarter.')));
  }
  function quarters(page) {
    const list = [...page.quarters].sort((a, b) => a.at - b.at);
    return [list.length ? h('ol.hunt-journal-list', null, list.map(earned)) : h('p.hunt-journal-none', null, 'No pane is lit yet. Each trial lights one.'), own(page)];
  }

  // ── right page: trials ──────────────────────────────────────────────────
  function trials(page) {
    return h('ul.hunt-journal-list', null, page.trials.map(t => h('li.hunt-journal-trial', { class: t.solved ? 'is-solved' : t.missing ? 'is-missing' : '' },
      quarterDrawing(h, t.id, { size: 48, lit: t.solved, label: t.solved ? 'Solved' : 'Open' }),
      h('div', null,
        h('strong.hunt-journal-name', null, t.title), t.riddle ? h('p.hunt-journal-riddle', null, t.riddle) : null,
        t.solved ? h('span.hunt-journal-when', null, 'Solved.') : t.missing ? h('p.hunt-journal-missing', null, icon('unplug', 18), h('span', null, t.missing)) : null,
        !t.solved && t.hints.length ? h('ul.hunt-journal-hints', { 'aria-label': 'What you have noticed' }, t.hints.map(x => h('li', null, x))) : null))));
  }

  // ── right page: traces ──────────────────────────────────────────────────
  function trace(t) {
    const is = open.has(t.id), id = `hunt-journal-trace-${t.id}`;
    const flip = () => { if (is) open.delete(t.id); else open.add(t.id); draw(); };
    return h('li.hunt-journal-trace', { class: is ? 'is-open' : '' },
      h('button.hunt-journal-fold', { data: { keep: `trace.${t.id}` }, 'aria-expanded': is, 'aria-controls': id, onclick: flip },
        icon(KIND_ICON[t.kind] ?? 'file-text', 20), h('span.grow', null, h('strong', null, t.title), t.place ? h('span', null, t.place) : null), icon(is ? 'chevron-up' : 'chevron-down', 18)),
      is ? h('div.hunt-journal-paper', { id }, h('p', null, t.text),
        t.kind === 'tape' ? h('button.small', { data: { keep: `play.${t.id}` }, onclick: () => hunt.say(t.text) }, icon('play', 16), 'Play the tape') : null) : null);
  }
  function traces(page) {
    return [page.of > page.traces.length ? h('p.hunt-journal-count', null, `${page.traces.length} of ${page.of} found.`) : h('p.hunt-journal-count', null, `All ${page.of} found.`),
      h('ul.hunt-journal-list', null, [...page.traces, page.finale?.tape].filter(Boolean).reverse().map(trace))];
  }

  // ── the whole book ──────────────────────────────────────────────────────
  const FILL = { quarters, trials, traces };
  function pick(id) { if (tab === id) return; tab = id; app.audio.play(SOUND.page); draw(); }
  function right(page) {
    return h('section.hunt-journal-page.is-right', { 'aria-label': 'What the journal holds' },
      h('div.tabs', { role: 'tablist', 'aria-label': 'Pages of the journal' }, TABS.map(([id, label]) => h('button', { role: 'tab', id: `hunt-journal-tab-${id}`, 'aria-selected': id === tab, 'aria-controls': 'hunt-journal-leaf', data: { keep: `tab.${id}` }, onclick: () => pick(id) }, label))),
      h('div.hunt-journal-leaf', { id: 'hunt-journal-leaf', role: 'tabpanel', 'aria-labelledby': `hunt-journal-tab-${tab}`, data: { tab } }, FILL[tab](page)));
  }
  /** Nothing was found yet: one sentence, and the way to the ringing. */
  function empty(page) {
    const { text, go } = page.next;
    return h('section.hunt-journal-page.is-empty', null, coinDrawing(h, [], { size: 200 }), h('p.hunt-journal-text', null, text),
      go ? h('button.primary.big', { data: { keep: 'go', autofocus: '' }, onclick: () => place.go(go) }, icon(place.here(go) ? 'map-pin' : 'footprints'), place.here(go) ? 'Show me the way' : 'Take me there') : null);
  }

  function draw() {
    if (!view) return;
    const { page } = hunt, kept = view.contains(document.activeElement) ? document.activeElement.dataset.keep : null, leaf = view.querySelector('.hunt-journal-leaf'), at = leaf?.dataset.tab === tab ? leaf.scrollTop : 0;
    if (!page) { view.replaceChildren(h('section.hunt-journal-page.is-empty', null, h('p.hunt-journal-text', null, 'One moment. The journal is on its way.'))); return; }
    view.classList.toggle('is-single', !page.started);
    view.replaceChildren(...(page.started ? [left(page), right(page)] : [empty(page)]));
    const now = view.querySelector('.hunt-journal-leaf');
    if (now) now.scrollTop = at;
    if (kept) view.querySelector(`[data-keep="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
  }

  const panel = app.ui.panel({
    id: 'hunt.journal', title: 'Journal', icon: 'book-open', size: 'lg', key: 'KeyJ', menu: { label: 'Journal', order: 15, group: 'yours' },
    mount(el, data) {
      if (FILL[data]) tab = data;
      if (hunt.page?.traces.length === 1) open.add(hunt.page.traces[0].id);      // the first one lies open
      view = h('div.hunt-journal');
      el.append(view);
      draw();
      let last = JSON.stringify(hunt.page);
      const off = hunt.onPage(page => { const now = JSON.stringify(page); if (now !== last) { last = now; draw(); } });
      hunt.refresh().catch(err => app.log.warn('The journal shows what it knew before:', err.message));      // who is online changes without any news
      return () => { off(); view = null; };
    },
  });
  hunt.journal = page => (panel.isOpen && FILL[page] ? pick(page) : panel.open(page));
  return panel;
}
