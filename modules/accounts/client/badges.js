// Badges in the browser: what you have, the moment one falls into your hand, and the way to the tab. Owner: W09.3.
import { TELL } from '../shared/messages.js';
import { drawPin } from './badge-art.js';
import { createBadgeTab } from './badge-tab.js';

const SHOW_MS = 4200, BUSY_MS = 2600;         // one pin, and one pin while others are waiting: at least so long
const WORD_MS = 330;                          // and never shorter than its words need
const FALL_MS = 330;                          // from the top of the sign until it lands
const ONE_BY_ONE = 4;                         // more than this at once and the rest comes on one sign
const HANDFUL = 7;                            // pins on that sign
const PATIENCE = 400;                         // ms between two looks whether there is room for a sign
const HANDS_FULL = 3500;                      // ms after the last block, and after two people have met for a handshake

const COIN = [[1, 0.9, 1], [1.48, 0.5, 0.75], [2.11, 0.42, 0.55], [2.58, 0.24, 0.4], [3.42, 0.12, 0.25]];

/** A pin lands on enamel: a dull knock, a clink, a smaller one as it settles. Tuned to the D of the city. */
function clink(ctx, out, at) {
  const strike = (t, f, gain, d) => {
    for (const [ratio, level, decay] of COIN) {
      const osc = ctx.createOscillator(), g = ctx.createGain(), end = at + t + d * decay;
      osc.frequency.value = f * ratio;
      g.gain.setValueAtTime(0, at + t);
      g.gain.linearRampToValueAtTime(gain * level, at + t + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(g).connect(out);
      osc.start(at + t);
      osc.stop(end + 0.01);
    }
  };
  strike(0, 294, 0.3, 0.09);
  strike(0, 2349, 0.3, 0.55);
  strike(0.085, 3136, 0.13, 0.3);
  strike(0.15, 3520, 0.16, 0.8);
}

export function createBadges(a) {
  const { app } = a, { ui } = app, { h } = ui, defs = app.reg.kind('badges'), secrets = new Map(), watchers = new Set();
  /** What the server said last. mine: id -> when. */
  const own = { mine: new Map(), progress: {}, holders: {}, pins: [], known: false };

  const def = id => defs.get(id) ?? secrets.get(id) ?? null;
  const running = d => { const m = d.needs ? app.modules.get(d.needs) : true; return Boolean(m) && !m.failed; };
  /** The steps of the ladder a badge belongs to, lowest first. */
  const ladder = d => (d?.key ? defs.where(x => x.key === d.key).sort((x, y) => x.goal - y.goal) : []);
  function step(d) {
    const all = ladder(d);
    return all.length > 1 ? [all.findIndex(x => x.id === d.id) + 1, all.length] : null;
  }

  /** The enamel pin of a badge as an element. badge: an id or a definition. size in pixels. */
  function icon(badge, size = 48, { blank = false } = {}) {
    const d = (typeof badge === 'string' ? def(badge) : def(badge?.id) ?? badge) ?? null;      // your own secrets have names, also on a card
    return drawPin(ui, d, { size, blank, step: step(d) });
  }

  const changed = what => { for (const fn of watchers) fn(what); };
  function learn(answer) {
    for (const d of answer.secrets) secrets.set(d.id, d);
    own.mine = new Map(answer.mine.map(b => [b.id, b.at]));
    own.progress = answer.progress; own.holders = answer.holders; own.pins = answer.pins; own.known = true;
  }

  const state = {
    own, def, running,
    all: () => defs.all().filter(running),
    secrets: () => [...secrets.values()].filter(d => own.mine.has(d.id)),
    /** Asks the server. Resolves when `own` is right. */
    load: async () => learn(await app.net.request('accounts.badges')),
    /** ids: what your card shows from now on, at most three. */
    async wear(ids) { own.pins = (await app.net.request('accounts.pins', { ids })).pins; changed('pins'); },
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },
  };

  // ── the moment ──────────────────────────────────────────────────────────
  app.audio.define('accounts:pin', { bus: 'sfx', volume: 0.5, seconds: 1.1, variants: 2, jitter: 0.02, caption: 'a pin drops', make: clink });
  const waiting = [];
  let signs = 0, later = 0;

  /** Hangs a small sign under the top edge. ui.banner(fn) keeps all signs of the platform in one line, one after another, and waits while travelling. */
  function sign(build, ms) {
    signs++;
    ui.banner(({ layer, end }) => {
      const el = build(), calm = ui.root.classList.contains('calm');
      const land = setTimeout(() => { el.classList.add('is-down'); app.audio.play('accounts:pin'); }, calm ? 0 : FALL_MS);
      layer.append(el);
      const long = Math.max(ms(), (el.innerText.match(/\S+/g)?.length ?? 0) * WORD_MS);
      setTimeout(() => el.classList.add('is-leaving'), long);
      setTimeout(() => { clearTimeout(land); el.remove(); signs--; end(); next(); }, long + 260);
    });
  }
  const plate = (label, pins, title, text) => h('div.accounts-award', { role: 'status' }, h('div.accounts-award-pins', { 'aria-hidden': 'true' }, pins),
    h('div.accounts-award-text', null, h('span.accounts-award-label', null, label), h('strong', null, title), text ? h('span.accounts-award-line', null, text) : null));

  function one({ def: d, away }) {
    const label = d.group === 'secret' ? 'SECRET BADGE' : away ? 'WHILE YOU WERE AWAY' : 'NEW BADGE';
    return plate(label, icon(d, 84), d.title, d.blurb);
  }
  const many = list => plate('NEW BADGES', list.slice(0, HANDFUL).map(b => icon(b.def, 52)), `${list.length} more at once`,
    `${list.slice(0, 3).map(b => b.def.title).join(', ')}${list.length > 3 ? ' and others' : ''}. They hang under You, Badges.`);

  let handsFull = 0;                          // until when somebody is in the middle of something
  for (const evt of ['build:edit', 'build:thing']) app.bus.on(evt, () => { handsFull = performance.now() + HANDS_FULL; });
  app.net.on('avatars.duo', d => { const me = app.store.get('me')?.id; if (d.a === me || d.b === me) handsFull = performance.now() + HANDS_FULL; });
  const badMoment = () => ui.anyOpen() || Boolean(app.store.get('logic.game')) || ui.root.matches('.is-racing, .arena-fights, .arena-asks, .motion-runs, .hunt-traces-reading') || performance.now() < handsFull;

  /** One sign at a time is asked for, so whatever arrives meanwhile can still be put together. A sign never hangs over a panel somebody is reading, a game or a wall that is just going up. */
  function next() {
    clearTimeout(later);
    if (signs || !waiting.length) return;
    if (badMoment()) { later = setTimeout(next, PATIENCE); return; }
    const list = shown >= ONE_BY_ONE - 1 && waiting.length > 1 ? waiting.splice(0) : [waiting.shift()];
    shown = waiting.length ? shown + 1 : 0;
    sign(() => (list.length > 1 ? many(list) : one(list[0])), () => (waiting.length ? BUSY_MS : SHOW_MS));
  }
  let shown = 0;                              // how many came one by one since the last quiet moment

  app.net.on(TELL.badge, news => {
    const { def: d, at } = news;
    if (!defs.has(d.id)) secrets.set(d.id, d);
    if (own.known && !own.mine.has(d.id) && own.holders[d.id] !== undefined) own.holders[d.id]++;
    own.mine.set(d.id, at);
    changed('badge');
    waiting.push(news);
    next();
  });
  app.net.on(TELL.progress, ({ progress }) => { Object.assign(own.progress, progress); changed('progress'); });

  createBadgeTab(a, state, icon);
  return { icon, def };
}
