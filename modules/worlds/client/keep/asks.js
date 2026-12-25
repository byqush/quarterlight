// Building together, asked for or offered: "Ask Ann whether I may build", the card the owner gets, "Let Bob build here" in the menu of a player,
// and what somebody sees who has just become a builder. The server decides: server/asks.js.

/** question: shows a card with yes and no, see setupInvites() in invites.js. */
export function setupAsks(app, c, question) {
  const { ui, store } = app, cards = new Map();       // ask -> takes the card away
  const mine = () => { const w = store.get('world'); return !!w?.ownerId && w.ownerId === store.get('me')?.id; };

  function host() {
    const w = store.get('world');
    if (!w?.ownerId || w.system || store.get('role') !== 'visitor' || w.rules?.build === 'none' || app.player.can('build')) return null;
    const p = app.players.get(w.ownerId);
    return p && !p.me && !p.extra?.lost ? { id: p.id, name: p.name } : null;
  }
  async function askToBuild() {
    const owner = host();
    if (!owner) throw new Error('The owner of this world is not here to ask.');
    await c.ask('ask', { world: store.get('world').id });
    ui.toast(`${owner.name} has your question.`, { icon: 'hammer' });
  }

  c.on('asked', d => {
    cards.get(d.ask)?.();
    cards.delete(d.ask);
    if (d.off) return;
    const gone = () => { cards.delete(d.ask); }, answer = yes => async () => {
      gone();
      await c.ask('grant', { ask: d.ask, yes });
      if (yes) ui.toast(`${d.from.name} can build here now.`, { kind: 'good', icon: 'hammer' });
    };
    cards.set(d.ask, question({
      id: `worlds:${d.ask}`, icon: 'hammer', face: null, title: `${d.from.name} would like to build here`, text: 'Yes makes them a builder of this world.', tone: 'bulb', sound: 'worlds:keep-call',
      yes: 'Yes', no: 'Not now', seconds: Math.max(2, (d.until - app.net.now()) / 1000), onYes: answer(true), onNo: answer(false), onGone: gone,
    }));
  });
  app.bus.on('net:lost', () => { for (const close of cards.values()) close(); cards.clear(); });

  // ── somebody has become a builder ───────────────────────────────────────
  const news = new Map();                                    // world -> { by, close } of the cards that invite somebody over
  function startHere(by) {
    const { cap, word } = ui._sign?.('build.toggle') ?? {}, starts = cap ?? (word && `"${word}"`);            // a key, or what stands on the button on a phone
    ui.toast(`${by} lets you build here from now on.${starts ? ` ${starts} starts it.` : ''}`, { kind: 'good', icon: 'hammer', ms: 7000 });
    app.audio.play('coin:one');
  }
  // Whoever gets there another way, with a builder's code above all, is not asked any more whether they would like to go.
  app.bus.on('world:enter', ({ world, role }) => {
    const n = news.get(world.id);
    if (!n) return;
    news.delete(world.id);
    n.close();
    if (role === 'editor') startHere(n.by);
  });
  c.on('welcomed', d => {
    c.changed(d.card);
    const by = d.by || 'The owner', { id } = d.card, gone = () => { news.delete(id); };
    if (d.here || store.get('world')?.id === id) { startHere(by); return; }
    news.get(id)?.close();
    const close = question({
      id: `worlds:builder:${id}`, face: ui.h('div.worlds-call-face', { 'aria-hidden': 'true' }, c.picture(d.card)), title: d.card.name, text: `${by} made you a builder. Come and see.`, tone: 'bulb', sound: 'worlds:keep-call',
      yes: 'Go there', no: 'Later', seconds: 60, onYes: () => c.go(d.card), onGone: gone,
      onNo: () => { gone(); ui.toast(`${d.card.name} is in your atlas, under Mine.`, { icon: 'orbit' }); },
    });
    news.set(id, { by, close });
  });

  // ── in the menu of a player ─────────────────────────────────────────────
  ui.playerMenu({
    id: 'worlds.let', icon: 'hammer', order: 26, label: p => `Let ${p.name} build here`, when: p => mine() && store.get('world').rules.build !== 'everyone' && !!app.players.get(p.id) && !p.extra?.worldsBuilder,
    async run(p) {
      await c.ask('role', { world: store.get('world').id, who: p.id, role: 'editor' });
      ui.toast(store.get('world').rules.build === 'none' ? `${p.name} is a builder now, but nobody can build at the moment. That is set under Rules.` : `${p.name} can build here now.`, { kind: 'good', icon: 'hammer' });
    },
  });
  ui.playerMenu({ id: 'worlds.ask', icon: 'hammer', order: 26, label: 'Ask to build here', when: p => host()?.id === p.id, run: askToBuild });

  return { host, askToBuild };
}
