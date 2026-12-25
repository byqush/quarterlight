// The small coin on the screen, what is said after news, and the sign for a quarter one has earned. The book never opens by itself: the coin is lit until
// somebody has opened it, and says beside it which key does that. Owner: W13.1.
import { quarterOf } from '../../shared/ids.js';
import { coinDrawing } from '../coin.js';
import { announce } from './sign.js';

const SAY_MS = 20000;
const TAPE_MS = text => 2600 + text.length * 55;       // the first voice may finish before the next thing is said
const LOOK_MS = 400;
const TOO_LATE = 45000;                                // after that it would only interrupt: the coin is lit, that has to do
const BOOK = 'panel.hunt.journal';
const FREE_MS = 6000;                                  // so long the line under the compass has been empty before what had to wait is said

/** What stands in the journal, as one short word. As long as it is not the one that was read last, the coin is lit. */
const contents = page => [page.traces?.length ?? 0, (page.quarters ?? []).map(q => q.id).sort().join('+'), page.given ? 1 : 0, page.finale ? 1 : 0].join('.');

export function createPanes(hunt) {
  const { app } = hunt, { h } = app.ui;
  let button = null, tag = null, off = null, sayTimer = 0, first = 0, shown = '', open = false, read = null, signed = '';
  let owed = false, freeFrom = 0;             // is there a next thing that waits for the end of the first steps, and since when has nobody spoken?

  const hud = app.ui.hud({
    id: 'hunt.panes', slot: 'top-right', order: -80, modes: ['play', 'build'],
    mount(el) {
      button = h('button.hunt-journal-panes.takes-clicks', { title: 'Journal', 'aria-label': 'Open the journal', onclick: () => hunt.journal() });
      tag = h('span.hunt-journal-key', { hidden: true });
      el.append(h('div.hunt-journal-corner', null, tag, button));
    },
  });
  hud.show(false);

  // ── lit until it was opened ─────────────────────────────────────────────
  const key = () => `hunt.journal.read.${app.store.get('me')?.id ?? ''}`;
  function wasRead() { try { return localStorage.getItem(key()) ?? read; } catch { return read; } }
  function setRead(page) { read = contents(page); try { localStorage.setItem(key(), read); } catch { /* a private window: then it is known until the page closes */ } }

  function light() {
    const { page } = hunt;
    if (!button || !page?.started) return;
    if (open) setRead(page);
    const on = wasRead() !== contents(page);
    if (on && learning()) owed = true;
    button.classList.toggle('is-new', on);
    tag.hidden = !on;
    if (on) sign();
  }
  /** The key or the button in the hands right now, { cap } or { way }. A finger opens the book with the coin itself: null. */
  function caps() {
    const { device } = app.input, finger = device === 'touch' || (device === 'keys' && app.ui.root.dataset?.device === 'touch');
    return finger ? null : app.ui._sign?.(BOOK) ?? null;
  }
  /** For a finger only its name stands beside it. */
  function sign() {
    const s = caps(), now = s?.cap ?? s?.way ?? '';
    if (tag.firstChild && now === signed) return;
    signed = now;
    tag.replaceChildren(...(s?.way ? [s.way] : ['Journal', s?.cap ? h('kbd', null, s.cap) : null].filter(Boolean)));
  }
  setInterval(() => { if (tag && !tag.hidden) sign(); if (owed) wait(); }, 1000);        // somebody has taken up a gamepad, or put it down

  hunt.onPage(page => {
    hud.show(!!page?.started);
    const got = (page?.quarters ?? []).map(q => q.id), now = got.join();
    if (button && (!button.firstChild || now !== shown)) { shown = now; button.replaceChildren(coinDrawing(h, got, { size: 34 })); }
    light();
  });

  // ── the next thing in one line ──────────────────────────────────────────
  /** One guide at a time: while the first steps are told, the lit coin has to do. The shell says whether they are. */
  function learning() { return Boolean(app.tryUse('shell')?.learning?.()); }
  const guided = () => { const line = app.ui.root.querySelector?.('[data-hud="shell.objective"]'); return Boolean(line && !line.hidden); };
  function wait() {
    const now = performance.now(), place = hunt.page?.next?.go?.world;
    if (learning() || guided() || app.ui.occupied() || (place && app.store.get('world')?.slug !== place)) { freeFrom = now; return; }
    if (now - freeFrom >= FREE_MS) remind();
  }
  function hush() { off?.(); off = null; clearTimeout(sayTimer); clearInterval(first); }
  /** For a while, with its mark where it is in this world. During the first steps it waits until they are done or were sent away. */
  function remind() {
    hush();
    const { text, go } = hunt.page?.next ?? {}, shell = app.tryUse('shell');
    if (!text || !shell?.objective) return;
    if (learning()) { owed = true; freeFrom = performance.now(); return; }
    owed = false;
    const here = go?.point && app.store.get('world')?.slug === go.world;
    off = shell.objective(caps()?.cap ? `${text} More in the Journal:` : text, { id: 'hunt.next', priority: 5, keys: [BOOK], ...(here && { at: go.point, label: go.label }) });
    sayTimer = setTimeout(hush, SAY_MS);
  }
  /** After the first tape: once she has spoken, and nothing else is going on. */
  function remindAfter(text) {
    hush();
    const ready = performance.now() + TAPE_MS(text);
    first = setInterval(() => {
      const late = performance.now() - ready;
      if (late > TOO_LATE) clearInterval(first); else if (late > 0 && !app.ui.occupied()) remind();
    }, LOOK_MS);
  }
  app.bus.on('world:leave', () => clearInterval(first));       // whoever travels on is busy with something new
  app.bus.on('panel:open', ({ id }) => { if (id === 'hunt.journal') { open = true; owed = false; hush(); light(); } });
  app.bus.on('panel:close', ({ id }) => { if (id === 'hunt.journal') open = false; });

  hunt.onNews(news => {
    if (news.kind === 'clue') {
      if (news.first) remindAfter(hunt.page?.traces.find(t => t.id === news.id)?.text ?? ''); else remind();
      return;
    }
    if (news.kind !== 'quarter' || news.quarter === 'fourth') return;      // the fourth has its scene, see scene.js, and what was given away has one, too
    clearInterval(first);
    const def = quarterOf(news.quarter), got = (hunt.page?.quarters ?? []).map(q => q.id);
    announce(hunt, { title: `The quarter of ${def.title}`, sub: `One more pane is lit. ${got.length} of 4.`, got, pane: news.quarter, tone: def.tone }, { after: remind });
  });
  return { remind };
}
