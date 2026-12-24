// "While you were away": one card on arrival with what happened in one's worlds meanwhile. The sentences come from server/away.js.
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
  }

  // The turn in the line of signs is taken before anybody else can ask for one, so the card comes first and the badges after it.
  const off = store.on('mode', mode => {
    if (asked || mode === undefined || mode === 'title') return;
    asked = true;
    queueMicrotask(() => off());
    let news = null;
    const loaded = new Promise(done => { app.bus.once('world:enter', done); }).then(() => c.ask('away')).then(r => { news = r.news; }, err => { app.log.debug('What happened meanwhile could not be asked:', err.message); });
    ui.banner(({ end }) => { loaded.then(() => { if (news) show(news, end); else end(); }); });
  });
}
