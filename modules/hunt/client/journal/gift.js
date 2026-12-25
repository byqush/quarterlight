// Holding out one's quarter, and being offered one. What happens after a yes is in scene.js. Owner: W13.1.
import { LINE, MSG, TRIALS } from '../../shared/ids.js';
import { EXTRA, GIFT } from '../../shared/defs/journal.js';
import { quarterDrawing } from '../coin.js';
import { quarterModel } from './quarter.js';

export function createGift(hunt, { place }) {
  const { app } = hunt, { h, icon } = app.ui;
  let out = null;                            // { id, name } the person I am holding mine out to
  const asked = new Map();                   // id of an offer -> { offer, until, close }

  // ── my hand ─────────────────────────────────────────────────────────────
  let card = null;
  const hud = app.ui.hud({ id: 'hunt.out', slot: 'bottom', order: 0, modes: ['play', 'build'], mount(el) { card = h('div.hunt-journal-out.takes-clicks', { role: 'status' }); el.append(card); } });
  hud.show(false);
  app.input.action('hunt.back', { label: 'Take your quarter back', group: 'The Hunt', keys: ['KeyN'], priority: -10, when: () => !!out }, { down: () => back() });

  function show(p, seconds, line) {
    out = { id: p.id, name: p.name };
    const g = app.input.device === 'touch' ? '' : app.input.glyph('hunt.back');
    card.replaceChildren(quarterDrawing(h, 'fourth', { size: 44, label: '' }), h('div.grow', null, h('strong', null, `You hold it out to ${p.name}`), h('span', null, line ? 'Stay close. They are reading your line.' : 'Stay close until they answer.')),
      h('button.small', { onclick: back }, g ? h('kbd', { 'aria-hidden': 'true' }, g) : null, 'Take it back'), h('i.hunt-journal-fuse', { 'aria-hidden': 'true', style: { '--fuse': `${seconds}s` } }));
    hud.show(true);
  }
  function done() { out = null; hud.show(false); }
  function back() {
    if (!out) return;
    const { name } = out;
    done();
    app.net.request(MSG.back).then(() => app.ui.toast(`You took it back from ${name}. You still hold yours.`), err => app.ui.toast(err.message, { kind: 'warn' }));
  }

  /** How many of the three that can be won somebody has. */
  const won = p => (p.extra?.[EXTRA.has] ?? []).filter(id => TRIALS.includes(id)).length;
  const COUNT = ['none of the other three yet', 'one of the other three', 'two of the other three', 'the other three already'];
  /** Whoever has not heard the tape has a quarter, too, and does not know it yet: they learn where it begins, and the mark hangs there. */
  async function unheard() {
    const { go } = hunt.page.next, far = go && !place.here(go);
    if (!go) { app.ui.toast('First answer the telephone on the terrace.'); return; }
    if (far && !await app.ui.confirm('First answer the telephone on the terrace of Overglass.', { yes: 'Take me there', no: 'Not now' })) return;
    if (!far) app.ui.toast('First answer the telephone on the terrace.', { ms: 7000 });
    place.go(go);
  }
  async function give(p) {
    if (!hunt.page?.started) { unheard(); return; }
    const now = app.players.get(p.id);
    if (!now) { app.ui.toast(`${p.name} is not here any more.`, { kind: 'warn' }); return; }
    if (now.distance > GIFT.reach) { app.ui.toast(`${p.name} is too far away. A quarter goes from hand to hand.`, { kind: 'warn' }); return; }
    let line = '', error;
    for (;;) {
      const body = h('div.hunt-journal-give', null, quarterDrawing(h, 'fourth', { size: 72, label: 'Your quarter' }),
        h('div', null, h('p', null, 'For ', h('strong.hunt-journal-to', null, p.name)), h('p', null, 'Nobody can win this one, and nobody can finish without it. It is the only one you can ever give, and your name stays on it for good.'),
          h('p.hunt-journal-give-far', null, `They hold ${COUNT[won(now)]}.`)));
      const answer = await app.ui.dialog({
        title: 'Give your quarter', body,
        fields: [{ key: 'line', label: 'A line to engrave, if you like', type: 'text', max: LINE, value: line, error }],
        actions: [{ id: 'no', label: 'Not yet' }, { id: 'yes', label: 'Hold it out', primary: true }],
      });
      if (answer?.action !== 'yes') return;
      line = String(answer.values.line ?? '').trim();
      try {
        const { seconds } = await app.net.request(MSG.give, { to: p.id, line });
        app.ui.closeAll();
        show(p, seconds, line);
        return;
      } catch (err) { error = err.message; }
    }
  }
  app.ui.playerMenu({
    id: 'hunt.give', label: 'Give your quarter', icon: 'hand-heart', order: 35, group: p => (won(p) === TRIALS.length ? 'greet' : 'do'),
    when: p => !p.me && !!hunt.page?.holds && !out && !(p.extra?.[EXTRA.has] ?? []).includes('fourth'),
    run: give,
  });

  // It is over, one way or the other. A yes goes on in scene.js.
  app.net.on(MSG.handover, m => {
    if (m.from && m.from.id !== app.store.get('me')?.id) return;
    done();
    if (m.refused && m.text) app.ui.toast(m.text);
  });

  // ── somebody else's hand ────────────────────────────────────────────────
  function forget(id) { const a = asked.get(id); asked.delete(id); a?.close?.(); return a; }

  async function answer(id, yes) {
    const a = asked.get(id);
    if (!a) return;
    a.close = null;                          // the card is gone already
    try {
      await app.net.request(MSG.answer, { id, yes });
      asked.delete(id);
      if (!yes) app.ui.toast(`You said not yet. ${a.offer.from.name} still holds theirs.`);
    } catch (err) {
      app.ui.toast(err.message, { kind: 'warn' });
      if (asked.has(id) && a.until - app.net.now() > 1500) ask(a); else asked.delete(id);      // too far away is no answer: the hand is still there
    }
  }
  function ask(a) {
    const { offer } = a, { id, from, line } = offer, seconds = (a.until - app.net.now()) / 1000, title = `${from.name} holds out a quarter`;
    const text = line ? `“${line}” It is the only one they can ever give.` : 'It is the only one they can ever give.', social = app.tryUse('social');
    if (social?.ask) {
      a.close = social.ask({ id: `hunt.offer.${id}`, face: h('span.hunt-journal-face', { 'aria-hidden': 'true' }, quarterDrawing(h, 'fourth', { size: 40, label: '' })), title, text, tone: 'rose', yes: 'Take it', no: 'Not yet', seconds, onYes: () => answer(id, true), onNo: () => answer(id, false) });
      return;
    }
    let shut = false;                        // no cards at the edge on this server: a question in the middle does it, too
    a.close = () => { shut = true; app.ui.closeAll(); };
    app.ui.dialog({ title, body: text, actions: [{ id: 'no', label: 'Not yet' }, { id: 'yes', label: 'Take it', primary: true }] }).then(d => { if (!shut) answer(id, d?.action === 'yes'); });
  }
  app.net.on(MSG.offer, offer => {
    if (offer.gone) { if (forget(offer.id) && offer.text) app.ui.toast(offer.text); return; }
    const a = { offer, until: app.net.now() + offer.seconds * 1000, close: null };
    asked.set(offer.id, a);
    ask(a);
  });

  // ── everybody sees the quarter in the hand ──────────────────────────────
  const hands = new Map();                   // user id -> { avatar, model }
  function look(p) {
    const old = hands.get(p.id), holds = !!p.extra?.[EXTRA.out];
    if (old && (!holds || old.avatar !== p.avatar)) { old.avatar.hold(null, 'R'); app.engine.dispose(old.model); hands.delete(p.id); }
    if (!holds || hands.has(p.id) || !p.avatar) return;
    const model = quarterModel(app.props.kit);
    model.position.set(0, 0.02, -0.09);
    app.engine.lit(model);
    p.avatar.hold(model, 'R');
    hands.set(p.id, { avatar: p.avatar, model });
  }
  app.bus.on('player:update', ({ player }) => look(player));
  app.bus.on('player:join', ({ player }) => look(player));
  app.bus.on('player:leave', ({ player }) => { const o = hands.get(player.id); if (o) { hands.delete(player.id); app.engine.dispose(o.model); } });
  app.bus.on('world:leave', () => { for (const o of hands.values()) app.engine.dispose(o.model); hands.clear(); });

  function clear() { done(); for (const id of [...asked.keys()]) forget(id); }
  app.bus.on('world:leave', clear);
  app.bus.on('net:lost', clear);

  return { done };
}
