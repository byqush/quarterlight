// The card after the light went out: what it was, one word of advice for exactly that, and the next step. Continuing is always free.
import { ARMS } from '../../shared/arms.js';
import { FOES } from '../../shared/foes.js';
import { createPlace } from './place.js';

const WAIT_MS = 900;                                          // first the burst and the way up, then the card
const LINE_MS = 6000;                                         // how long the short form stays, in a fight that goes on
const REST_MS = 900;                                          // after the buttons have moved a click counts for nothing: it was meant for the one that stood there before
const SHORT = new Set(['ring', 'lot', 'court']);              // here a round follows, or their own result: a card would stand in the way

/** By kind of blow. A sentence is only here when the machine or the arm really behaves like that (shared/foes.js, shared/arms.js). A blow may bring its own as `word`. */
const ADVICE = {
  meter: 'It strikes where it looks. When the floor lights up, step to its side.',
  till: 'It keeps its distance and spits tokens in a straight line. Walk at it in a curve.',
  clamp: 'It lines up, then charges. One step aside, and its back is yours.',
  stamp: 'It comes straight down. Leave the lit circle, then hit it while it stands.',
  turnstile: 'Nothing gets through its front. Walk round it.',
  lever: 'It is quick, and the third strike in a row is the strong one. Have your shield up before it.',
  board: 'It swings wide and slowly. Step back, let it pass, then go in.',
  plunger: 'It reaches far, but it is narrow. Stand beside it, not in front.',
  slinger: 'Blank coins fly fast and flat. Never stand still, or hold up your shield.',
  bulb: 'The bulb comes down in a high arc and bursts. Look where it falls and be elsewhere.',
};
const COMMON = 'The floor tells the truth: a shape lights up before a blow lands. When it is full, be somewhere else.';

export function createOut(arena) {
  const { app } = arena, { h, icon } = app.ui, advice = new Map(Object.entries(ADVICE)), steps = new Map();
  let timer = 0, strip = null, stripTimer = 0, last = null;

  const FURTHER = { text: 'You stand again, with full health.', label: 'Continue' };

  /** What to say about a blow: { title, how, word }. */
  function words(d) {
    const arm = ARMS[d.kind]?.title, name = d.name ?? 'The yard', machine = FOES[d.kind] || !d.by || !app.players.get(d.by);
    return {
      title: `${machine && d.name && !/^(the|a|an) /i.test(name) ? 'The ' : ''}${name} got you`,
      how: arm ? `With the ${arm}.` : '',
      word: d.word ?? advice.get(d.kind) ?? COMMON,
    };
  }

  const line = h('div.arena-out-line', { role: 'status' });
  strip = createPlace(app, 'arena.out', line, { low: 10, high: 11.5 });
  function brief(d) {
    const w = words(d);
    line.replaceChildren(icon('lightbulb-off', 22), h('span', null, h('b', null, `${w.title}. `), w.word));
    strip.show(true);
    clearTimeout(stripTimer);
    stripTimer = setTimeout(() => strip.show(false), LINE_MS);
  }

  const step = () => ({ ...FURTHER, ...steps.get(last.bout)?.(last) }), said = next => [next.text, next.label, next.other?.label].join('|');
  let body = null, shown = '', other = false, restUntil = 0;       // other: a second way to go on stands there
  const card = app.ui.panel({ id: 'arena.out', title: 'Your light went out', icon: 'lightbulb-off', size: 'sm', bare: true, mount(el) { if (last) { body = el; restUntil = 0; draw(step()); } return () => { body = null; }; } });
  /** The friends who are still down there may come up while somebody reads: the card says what is true now. */
  app.bus.on('state', ({ key }) => { if (body && key.startsWith('arena.')) queueMicrotask(follow); });        // the parts that know the next step hear of it first
  function follow() {
    if (!body) return;
    const next = step();
    if (said(next) === shown) return;
    if (!!next.other !== other) restUntil = performance.now() + REST_MS;
    draw(next);
  }
  function draw(next) {
    const w = words(last), held = body.contains(document.activeElement);
    shown = said(next); other = !!next.other;
    // Enter and a gamepad press the button that has the light, wherever it stands now (detail 0). Two friends press at the same moment, and both go down.
    const go = async (e, run) => {
      if (e.detail > 0 && performance.now() < restUntil) return;
      app.ui.closeAll();
      try { await run?.(); } catch (err) { app.ui.toast(err.message, { kind: 'warn', ms: 4000 }); }
    };
    body.replaceChildren(h('div.arena-out', null,
      h('div.arena-out-glass', null, h('span', null, 'CONTINUE?'), h('span', null, '0 COINS, ALWAYS')),
      h('div.arena-out-body', null,
        h('h2', null, w.title),
        w.how ? h('p.arena-out-how', null, w.how) : null,
        h('p.arena-out-word', null, icon('lightbulb', 22), h('span', null, w.word)),
        h('p.arena-out-next', null, next.text),
        h('div.arena-out-row', null,
          next.run ? h('button.ghost', { onclick: () => app.ui.closeAll() }, next.other ? 'Stay up' : 'Stay up here') : null,
          next.other ? h('button', { onclick: e => go(e, next.other.run) }, next.other.label) : null,
          h('button.primary', { onclick: e => go(e, next.run), data: { autofocus: '' } }, next.label)))));
    if (held) body.querySelector('.primary').focus();
  }

  function show(d) {
    last = d;
    clearTimeout(timer);
    if (SHORT.has(d.bout)) { brief(d); return; }
    const look = () => {
      if (app.ui.root.classList.contains('has-banner') || app.ui.root.classList.contains('cinema') || app.ui.anyOpen()) { timer = setTimeout(look, 300); return; }
      if (arena.me().bout) brief(d); else card.open();        // back in already: the card would only be in the way
    };
    timer = setTimeout(look, WAIT_MS);
  }
  app.bus.on('world:leave', () => { clearTimeout(timer); clearTimeout(stripTimer); strip.show(false); if (card.isOpen) card.close(); last = null; });

  return {
    show,
    /** A better sentence for a kind of blow. */
    advice: (kind, sentence) => { advice.set(kind, sentence); },
    /** What comes next after a kind of bout: fn(out) -> { text, label, run?, other? }. other: { label, run } a second way to go on. */
    next: (kind, fn) => { steps.set(kind, fn); },
  };
}
