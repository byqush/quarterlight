// "While you were away": one card on arrival with what happened in one's worlds meanwhile. The sentences come from server/away.js.
// Before it, a world that was made and never entered: the page was loaded anew while it was being built, and nobody has said that it is there.
const LOOK_MS = 9000;                    // so long the signs that wait in line, new badges above all, leave the card alone
const CARD_S = 75;                       // seconds the card stays. The guest book does not run away

export function setupAway(app, c) {
  const { ui, store } = app;
  let asked = false;

  function show(news, end) {
    const { world } = news, done = () => { clearTimeout(timer); end(); }, timer = setTimeout(done, LOOK_MS);
    const way = { book: ['Open the guest book', () => c.parts.atlas.page({ id: world.id, at: 'book' })], page: ['Open its page', () => c.parts.atlas.page({ id: world.id })], go: ['Go there', () => c.go({ id: world.id })] }[news.open];
    c.parts.keep.question({
      id: 'worlds:away', icon: news.open === 'go' ? 'hammer' : 'book-open', title: 'While you were away', text: news.text, tone: 'bulb', sound: 'worlds:keep-call',
      yes: way[0], no: 'Later', seconds: CARD_S, onYes: () => { done(); way[1](); }, onNo: done, onGone: done,
    });
    c.ask('away', { seen: news.at }).catch(err => app.log.debug('That the news was read could not be told:', err.message));      // it stands there: with that it is told, whatever people press
  }

  function ready(world, end) {
    c.parts.keep.question({
      id: 'worlds:ready', icon: 'sparkles', title: `${world.name} is ready`, text: 'You made it and have not been there yet.', tone: 'bulb', sound: 'worlds:keep-call',
      yes: 'Go there', no: 'Later', seconds: CARD_S, onYes: () => { end(); return c.go(world); }, onNo: () => { end(); return c.parts.wish.later(world); }, onGone: end,
    });
  }

  // The turn in the line of signs is taken before anybody else can ask for one, so the card comes first and the badges after it.
  const off = store.on('mode', mode => {
    if (asked || mode === undefined || mode === 'title') return;
    asked = true;
    queueMicrotask(() => off());
    let news = null, fresh = null;
    const loaded = new Promise(done => { app.bus.once('world:enter', done); }).then(() => Promise.all([c.ask('away').then(r => { news = r.news; }), c.ask('unseen').then(r => { fresh = r.world; })])).catch(err => { app.log.debug('What happened meanwhile could not be asked:', err.message); });
    ui.banner(({ end }) => { loaded.then(() => new Promise(next => { if (fresh) ready(fresh, next); else next(); })).then(() => { if (news) show(news, end); else end(); }); });
  });
}
