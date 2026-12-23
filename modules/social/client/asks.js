// Questions that another person asks you: an invitation, a Rally, a friend request. A card at the right edge with a fuse that burns down.
// Y says yes, N says no, both only to the card on top. Nobody ever has to open a panel to answer.

const MOST = 4;

export function createAsks(app) {
  const { h, icon } = app.ui, asks = [];
  let lane = null;

  app.ui.hud({
    id: 'social.asks', slot: 'right', order: 50,
    mount(el) { el.append(lane = h('div.social-asks', { role: 'region', 'aria-label': 'Questions for you', 'aria-live': 'polite' })); },
  });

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

  /** Only the card on top shows keys, because only it listens to them. */
  function front() {
    asks.forEach((a, i) => {
      a.el.classList.toggle('is-top', i === 0);
      a.yes.replaceChildren(...(i === 0 ? [h('kbd', { 'aria-hidden': 'true' }, app.input.glyph('social.yes'))] : []), a.d.yes ?? 'Yes');
      a.no?.replaceChildren(...(i === 0 ? [h('kbd', { 'aria-hidden': 'true' }, app.input.glyph('social.no'))] : []), a.d.no ?? 'No');
    });
  }

  /**
   * ask({ id, icon, title, text, tone, yes, no, seconds, sound, onYes, onNo, onGone }) -> close()
   * id: a second question with the same id replaces the first. tone: teal, bulb, ember, rose or sky. no: null leaves only the yes button.
   * seconds: after this the card goes away and onGone runs. close() takes it back without calling anything.
   */
  function ask(d) {
    const old = asks.find(a => a.d.id === d.id);
    if (old) end(old, 'taken');
    const seconds = d.seconds ?? 30, a = { d, el: null, yes: null, no: null, timer: 0 };
    a.yes = h('button.small.good', { onclick: () => end(a, 'yes') });
    a.no = d.no === null ? null : h('button.small.ghost', { onclick: () => end(a, 'no') });
    a.el = h('div.social-ask.takes-clicks', { style: { '--tone': `var(--${d.tone ?? 'teal'})`, '--fuse': `${seconds}s` }, data: { ask: d.id } },
      h('div.social-ask-head', null, d.face ?? icon(d.icon ?? 'message-circle', 22), h('div.grow', null, h('strong', null, d.title), d.text ? h('p', null, d.text) : null)),
      h('div.social-ask-keys', null, a.yes, a.no),
      h('i.social-fuse', { 'aria-hidden': 'true' }));
    a.timer = setTimeout(() => end(a, 'gone'), seconds * 1000);
    asks.push(a);
    lane?.append(a.el);
    if (asks.length > MOST) end(asks[0], 'gone');
    front();
    app.audio.play(d.sound ?? 'ui:notice');
    return () => end(a, 'taken');
  }

  const answer = how => () => { const a = asks[0]; if (a && (how === 'yes' || a.no)) end(a, how); };
  const when = () => asks.length > 0;
  app.input.action('social.yes', { label: 'Say yes to a question', group: 'People', keys: ['Y'], when }, { down: answer('yes') });
  app.input.action('social.no', { label: 'Say no to a question', group: 'People', keys: ['N'], when }, { down: answer('no') });

  return ask;
}
