// W07.3: the atlas (M), the page of a world, the world chooser.

export function setupAtlas(app, c) {
  const { ui } = app, { h } = ui;
  const cards = (el, tab, choose) => c.ask('list', { tab }).then(({ cards: all }) => el.append(h('div.cards', null, all.map(card => h('button.card', { onclick: () => choose(card) }, c.picture(card), h('div.card-title', null, card.name))))), c.say);

  const page = ui.panel({
    id: 'worlds-page', title: 'World', icon: 'orbit', size: 'md',
    mount(el, ref) {
      c.ask('card', { world: ref }).then(({ card }) => el.append(c.picture(card), h('h3', null, card.name), h('p', null, card.blurb), h('div.row', null, h('button.primary', { onclick: () => c.go(card) }, 'Go there'), c.heart(card))), c.say);
    },
  });
  const atlas = ui.panel({
    id: 'worlds-atlas', title: 'Atlas', icon: 'telescope', size: 'full', key: 'KeyM', menu: { label: 'Atlas', order: 10, group: 'play' },
    mount(el, tab = 'bright') { cards(el, tab, card => page.open(card.id)); },
  });
  return {
    atlas: tab => atlas.open(tab),
    page: ref => page.open(ref),
    pick: ({ title = 'Choose a world', mine = false } = {}) => new Promise(resolve => {
      const chooser = h('div'), done = card => { resolve(card); ui.closeAll(); };
      cards(chooser, mine ? 'mine' : 'bright', done);
      ui.dialog({ title, body: chooser, actions: [{ id: 'cancel', label: 'Cancel' }] }).then(() => resolve(null));
    }),
  };
}
