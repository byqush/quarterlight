// W07.2: the settings of a world (L), roles, invitations, history, numbers.

export function setupKeep(app, c) {
  const panel = app.ui.panel({
    id: 'worlds-keep', title: 'This world', icon: 'sliders-horizontal', size: 'lg', key: 'KeyL', menu: { label: 'World settings', order: 20, group: 'play' },
    when: () => ['owner', 'editor'].includes(app.store.get('role')),
    mount(el) { c.ask('keep', { world: app.store.get('world').id }).then(({ card }) => el.append(app.ui.h('p', null, card.name)), c.say); },
  });
  return { settings: worldId => panel.open(worldId) };
}
