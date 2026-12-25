// Questions that another person asks you: an invitation, a Rally, a friend request. A card at the right edge with a fuse that burns down.
// Y says yes, N says no, both only to the card on top, and on top is the one that runs out first: a trip in six seconds cannot wait behind
// a friend request. Nobody ever has to open a panel to answer.

const MOST = 4;
const SETTLE = 450;                      // ms after another card has come to the top in which keys count for nothing: they were meant for the one before

export function createAsks(app, kit) {
  const { h, icon } = app.ui, asks = [];     // in the order they came
  let lane = null, over = null, top = null, since = 0;

  app.ui.hud({
    id: 'social.asks', slot: 'right', order: 50,
    mount(el) { el.append(lane = h('div.social-asks', { role: 'region', 'aria-label': 'Questions for you', 'aria-live': 'polite' })); },
  });

  /** Where a card stands. A panel lies above the HUD, and a journey that begins by itself in six seconds must not hide behind it. */
  function stand(a) {
    const open = Boolean(a.d.urgent) && app.ui.anyOpen();
    if (open && !over) app.ui.root.append(over = h('div.social-asks.is-over', { data: { over: '' }, role: 'region', 'aria-label': 'Questions for you', 'aria-live': 'polite' }));
    const place = open ? over : lane;
    if (!place || a.el.parentElement === place) return;
    a.el.style.setProperty('--late', `${(a.from - performance.now()) / 1000}s`);        // the fuse goes on where it was
    place.append(a.el);
  }
  const shift = () => { if (!asks.length) return; for (const a of asks) stand(a); front(); };
  for (const e of ['panel:open', 'panel:close', 'dialog:open', 'dialog:close']) app.bus.on(e, () => queueMicrotask(shift));

  function end(a, how) {
    const i = asks.indexOf(a);
    if (i < 0) return;
    asks.splice(i, 1);
    clearTimeout(a.timer);
    a.el.remove();
    front();
    const fn = how === 'yes' ? a.d.onYes : how === 'no' ? a.d.onNo : how === 'gone' ? a.d.onGone : null;
    if (!fn) return;
    Promise.resolve().then(fn).catch(err => app.ui.toast(err.message, { kind: 'bad' }));
  }

  /** Somebody stands in front of you with a hand held out: that question is shorter, so Y and N belong to it meanwhile. */
  const elsewhere = () => Boolean(app.store.get('avatars.asked'));

  /** Only the card on top shows keys, because only it listens to them, and only while no panel has the keyboard. A phone has none to show. */
  function front() {
    const first = asks.reduce((a, b) => (a && a.due <= b.due ? a : b), null);
    if (first !== top && top) since = performance.now();
    top = first;
    for (const a of asks) {
      const key = id => (a === top && !elsewhere() && !app.ui.anyOpen() && !kit.byTouch() ? [h('kbd', { 'aria-hidden': 'true' }, app.input.glyph(id))] : []);
      a.el.classList.toggle('is-top', a === top);
      a.yes.replaceChildren(...key('social.yes'), a.d.yes ?? 'Yes');
      a.no?.replaceChildren(...key('social.no'), a.d.no ?? 'No');
    }
  }

  /**
   * ask({ id, icon, title, text, tone, yes, no, seconds, sound, urgent, onYes, onNo, onGone }) -> close()
   * id: a second question with the same id replaces the first. tone: teal, bulb, ember, rose or sky. no: null leaves only the yes button.
   * seconds: after this the card goes away and onGone runs. close() takes it back without calling anything.
   * urgent: something happens by itself when it runs out, so it is seen above an open panel too.
   */
  function ask(d) {
    const old = asks.find(a => a.d.id === d.id);
    if (old) end(old, 'taken');
    const seconds = d.seconds ?? 30, a = { d, el: null, yes: null, no: null, timer: 0, from: performance.now(), due: performance.now() + seconds * 1000 };
    a.yes = h('button.small.good', { onclick: () => end(a, 'yes') });
    a.no = d.no === null ? null : h('button.small.ghost', { onclick: () => end(a, 'no') });
    a.el = h('div.social-ask.takes-clicks', { style: { '--tone': `var(--${d.tone ?? 'teal'})`, '--fuse': `${seconds}s` }, data: { ask: d.id } },
      h('div.social-ask-head', null, d.face ?? icon(d.icon ?? 'message-circle', 22), h('div.grow', null, h('strong', null, d.title), ' ', d.text ? h('p', null, d.text) : null)),
      h('div.social-ask-keys', null, a.yes, a.no),
      h('i.social-fuse', { 'aria-hidden': 'true' }));
    a.timer = setTimeout(() => end(a, 'gone'), seconds * 1000);
    asks.push(a);
    stand(a);
    if (asks.length > MOST) end(asks.find(x => x !== top) ?? asks[0], 'gone');
    front();
    app.audio.play(d.sound ?? 'ui:notice');
    return () => end(a, 'taken');
  }

  const answer = how => () => { if (top && (how === 'yes' || top.no) && performance.now() - since > SETTLE) end(top, how); };
  const when = () => asks.length > 0 && !elsewhere();
  app.store.on('avatars.asked', () => { since = performance.now(); front(); });
  app.input.action('social.yes', { label: 'Say yes to a question', group: 'People', keys: ['Y'], pad: 'Right', when }, { down: answer('yes') });
  app.input.action('social.no', { label: 'Say no to a question', group: 'People', keys: ['N'], pad: 'Left', when }, { down: answer('no') });

  return ask;
}
