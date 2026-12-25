// The plaque, the last cabinet, and the first minute in the world that came out of it, in the browser. Owner: W13.5.
import { QUARTERS } from '../shared/ids.js';
import { COIN, HOLDER, TRACE } from '../shared/defs/traces.js';
import { quarterDrawing } from './coin.js';
import { createScene } from './finale/scene.js';
import { registerPlace } from './finale/place.js';
import { registerThings } from './finale/things.js';
import { nth } from './journal/place.js';

const NEXT_MS = 25000;                     // how long the next thing stands on the screen
const TITLE_MS = 5200, TAPE_MS = 700;      // both names; then a breath before she speaks
const REST_MS = 4200;                      // after her last word nothing is awarded or asked for a while. One turn in the line of the signs has 30 seconds, and she needs 25

export function create(hunt) {
  const { app } = hunt, { h, icon } = app.ui;
  let asking = false;
  const things = registerThings(hunt, { use, typed: () => scene.typed() }), scene = createScene(hunt);
  let speaking = false;                    // her tape at the first arrival: the recorder does not talk over it
  registerPlace(hunt, { speaking: () => speaking });

  // ── the plaque ──────────────────────────────────────────────────────────
  async function use(prop) {
    if (asking || scene.running) return;
    asking = true;
    try {
      const r = await app.props.use(prop.id);
      if (r.kind === 'cabinet') scene.start(prop, r);
      else if (r.kind === 'wait') app.ui.toast(`${r.name} is thinking before the last cabinet. Stay in the city, and you will hear when it is free.`, { ms: 7000 });
      else panel.open(r);
    } finally { asking = false; }
  }

  /** What fits, in one sentence. */
  function fits(got) {
    if (!got.length) return 'Four slots. You have nothing that fits them yet.';
    const names = got.map(id => (id === 'fourth' ? 'the fourth quarter' : QUARTERS.find(q => q.id === id).title));
    const list = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    return got.length < QUARTERS.length ? `${list[0].toUpperCase()}${list.slice(1)} ${names.length > 1 ? 'fit' : 'fits'}. ${['', 'Three slots stay', 'Two slots stay', 'One slot stays'][got.length]} empty.` : 'All four fit.';
  }
  function draw(el, r) {
    const page = hunt.page, mine = page?.quarters ?? [], got = QUARTERS.filter(q => mine.some(x => x.id === q.id)).map(q => q.id), holder = app.store.get('state')?.[HOLDER];
    const done = r?.kind === 'done', me = app.store.get('me')?.id;
    el.replaceChildren(h('div.hunt-finale-plaque', null,
      h('ul.hunt-finale-slots', { 'aria-label': 'The four slots' }, QUARTERS.map(q => {
        const has = mine.find(x => x.id === q.id);
        return h('li', { class: has ? 'is-lit' : '' }, quarterDrawing(h, q.id, { size: 64, lit: !!has }), h('span', null, !has ? 'Empty' : q.id === 'fourth' && has.from?.name ? `From ${has.from.name}` : q.title));
      })),
      h('p.hunt-finale-say', null, done ? (r.name ? `Your four quarters are in. ${r.name} came out of them.` : 'Your four quarters are in. You have answered her question.') : fits(got)),
      done ? h('p.hunt-finale-next', null, r.place === 1 ? 'You were the first.' : `You were the ${nth(r.place)}.`) : page?.next?.text ? h('p.hunt-finale-next', null, page.next.text) : null,
      holder?.id ? h('p.hunt-finale-holder', null, holder.id === me ? 'The coin belongs to you.' : `The coin belongs to ${holder.name}.`) : null,
      h('div.hunt-finale-row', null,
        done && r.world ? h('button.primary', { onclick: () => { app.ui.closeAll(); app.travel.to(r.world).catch(err => app.log.warn('The way was not open:', err.message)); } }, icon('footprints'), 'Go there') : null,
        h('button', { class: done && r.world ? '' : 'primary', onclick: () => { panel.close(); hunt.journal('quarters'); } }, icon('book-open'), 'Open the journal'))));
  }
  const panel = app.ui.panel({
    id: 'hunt.plaque', title: 'Four slots', icon: 'coins', size: 'sm',
    mount(el, r) {
      draw(el, r);
      hunt.refresh().catch(err => app.log.warn('The plaque shows what it knew before:', err.message));      // who is online and could give theirs has changed
      return hunt.onPage(() => draw(el, r));
    },
  });
  app.net.on(TRACE.turn, () => { app.ui.toast('The last cabinet is free. Look at the four slots, and it comes up for you.', { ms: 7000 }); app.audio.play('ui:confirm'); });

  // ── the new world ───────────────────────────────────────────────────────
  let off = null, timer = 0, edits = null, turn = null, visit = 0;
  function clear() { speaking = false; off?.(); off = null; edits?.(); edits = null; clearTimeout(timer); visit++; turn?.(); turn = null; }
  function line(text, opts) { off?.(); off = app.tryUse('shell')?.objective?.(text, { id: 'hunt.answer', priority: 12, ...opts }) ?? null; }
  /** One thing after the other: both names, her last tape, the first block, then whatever the journal says. Whoever builds at once is not told to.
   *  The tape waits in the line of the signs: none of them hangs over her words, however many the server has in store for this evening. */
  function arrive(r) {
    clear();
    const now = visit;
    app.ui.banner(r.name, { sub: `Ida Arkwright and ${app.store.get('me')?.name ?? 'you'}`, tone: 'teal', ms: TITLE_MS });
    const first = () => { if (now === visit && edits) line('The rest is empty. Place the first block.', { keys: ['build.toggle'] }); };
    speaking = !!r.tape;
    turn = app.ui.banner(({ end }) => {
      timer = setTimeout(() => {
        const over = () => { if (now === visit) { speaking = false; end(); first(); } };
        if (!r.tape) { over(); return; }
        hunt.say(r.tape, { after() {
          if (now !== visit) return;
          app.net.request(TRACE.told).catch(err => app.log.warn('Her last tape will play once more:', err.message));
          timer = setTimeout(over, REST_MS);
        }, cut: over });                   // she plays again at the next visit, but nothing here waits for a tape that has stopped
      }, TAPE_MS);
    });
    edits = app.voxels.onEdit(e => {
      if (!e.mine) return;
      edits(); edits = null;
      if (!off) return;                    // she is still speaking, or has not begun: what comes next stands in the journal
      app.audio.play('game:success');
      const next = hunt.page?.next?.text;
      if (!next) { clear(); return; }
      line(next, { keys: ['panel.hunt.journal'] });
      timer = setTimeout(clear, NEXT_MS);
    });
  }
  app.net.on(TRACE.done, r => {
    if (r.here) { arrive(r); return; }
    app.ui.toast(r.name ? `${r.name} is built and open. The journal takes you there.` : 'You have answered her question. The journal knows the rest.', { ms: 9000 });
  });
  app.bus.on('world:leave', clear);

  return { start() { app.tryUse('economy')?.look?.(COIN, things.coinLook); } };
}
