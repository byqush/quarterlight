// W07.1: the world maker and the guest book.

export function setupWish(app, c) {
  const { ui } = app;

  async function create() {
    const answer = await ui.dialog({ title: 'Make a world', fields: [{ key: 'name', label: 'What is it called?', type: 'text', max: 40 }], actions: [{ id: 'cancel', label: 'Not now' }, { id: 'ok', label: 'Make it', primary: true }] });
    if (answer?.action !== 'ok' || !answer.values.name.trim()) return;
    try {
      const { card } = await c.ask('create', { name: answer.values.name.trim(), template: 'core:meadow', seed: Math.floor(Math.random() * 1e9) });
      await c.go(card);
    } catch (err) { c.say(err); }
  }

  return {
    create,
    /** Puts the guest book of a world into an element. Returns the clean-up. */
    book(el, card) {
      const list = ui.h('div.list');
      el.append(list);
      c.ask('book', { world: card.id }).then(({ entries }) => list.append(...entries.map(e => ui.h('div.item', null, ui.h('div.item-main', null, e.text), ui.h('div.item-sub', null, e.name)))), c.say);
      return () => list.remove();
    },
  };
}
