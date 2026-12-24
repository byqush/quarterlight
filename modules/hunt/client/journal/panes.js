// The small coin on the screen, what is said after news, the sign for a quarter one has earned, and the book that opens by itself the first time. Owner: W13.1.
import { quarterOf } from '../../shared/ids.js';
import { coinDrawing } from '../coin.js';
import { announce } from './sign.js';

const GLOW_MS = 9000, SAY_MS = 20000;
const TAPE_MS = text => 2600 + text.length * 55;       // the first voice may finish before the book opens
const STILL_FOR = 25000;                               // after that a moment on the ground is enough
const LOOK_MS = 300;
const TOO_LATE = 45000;                                // and after that it would only interrupt: the coin on the screen glows, that has to do

export function createPanes(hunt) {
  const { app } = hunt, { h } = app.ui;
  let button = null, off = null, sayTimer = 0, glowTimer = 0, first = 0, shown = '';

  const hud = app.ui.hud({
    id: 'hunt.panes', slot: 'top-right', order: -80, modes: ['play', 'build'],
    mount(el) { button = h('button.hunt-journal-panes.takes-clicks', { title: 'Journal', 'aria-label': 'Open the journal', onclick: () => hunt.journal() }); el.append(button); },
  });
  hud.show(false);

  hunt.onPage(page => {
    hud.show(!!page?.started);
    const got = (page?.quarters ?? []).map(q => q.id), now = got.join();
    if (!button || (button.firstChild && now === shown)) return;
    shown = now;
    button.replaceChildren(coinDrawing(h, got, { size: 34 }));
  });

  function glow() {
    button.classList.add('is-new');
    clearTimeout(glowTimer);
    glowTimer = setTimeout(() => button.classList.remove('is-new'), GLOW_MS);
  }
  function hush() { off?.(); off = null; clearTimeout(sayTimer); }
  /** The next thing in one line, for a while. First steps speak louder than the Hunt and win by themselves. */
  function remind() {
    hush();
    const text = hunt.page?.next?.text, shell = app.tryUse('shell');
    if (!text || !shell?.objective) return;
    off = shell.objective(text, { id: 'hunt.next', priority: 5, keys: ['panel.hunt.journal'] });
    sayTimer = setTimeout(hush, SAY_MS);
  }

  // ── the first trace ─────────────────────────────────────────────────────
  const busy = () => app.ui.anyOpen() || app.travel.busy || app.store.get('mode') !== 'play' || ['cinema', 'has-banner'].some(c => app.ui.root.classList.contains(c));
  function firstTime(text) {
    const from = performance.now(), ready = from + TAPE_MS(text);
    clearInterval(first);
    first = setInterval(() => {
      const now = performance.now(), { player } = app;
      if (now - ready > TOO_LATE) { clearInterval(first); return; }
      if (now < ready || busy() || !player.grounded || (now - ready < STILL_FOR && Math.hypot(player.vx, player.vz) > 0.4)) return;
      clearInterval(first);
      hunt.journal('traces');
    }, LOOK_MS);
  }
  app.bus.on('world:leave', () => clearInterval(first));       // whoever travels on is busy with something new
  app.bus.on('panel:open', ({ id }) => { if (id === 'hunt.journal') { clearInterval(first); hush(); button.classList.remove('is-new'); } });

  hunt.onNews(news => {
    glow();
    clearInterval(first);
    if (news.kind === 'clue') {
      if (news.first) firstTime(hunt.page?.traces.find(t => t.id === news.id)?.text ?? ''); else remind();
      return;
    }
    if (news.kind !== 'quarter' || news.quarter === 'fourth') return;      // the fourth has its scene, see scene.js, and what was given away has one, too
    const def = quarterOf(news.quarter), got = (hunt.page?.quarters ?? []).map(q => q.id);
    announce(hunt, { title: `The quarter of ${def.title}`, sub: `One more pane is lit. ${got.length} of 4.`, got, pane: news.quarter, tone: def.tone }, { after: remind });
  });
  return { remind };
}
