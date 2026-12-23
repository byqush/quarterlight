/** The wiring tool, the inspector and the shelf of machines. */
export function wiring(app, tools) {
  app.ui.panel({
    id: 'logic.shelf', title: 'Machines and games', icon: 'cable', size: 'lg', key: 'KeyN', menu: { label: 'Machines and games', order: 32, group: 'Create' },
    when: () => app.player.can('build'),
    mount(el) {
      const { h } = app.ui, pick = fn => () => { shelf.close(); fn(); };
      el.append(h('div.row', null, tools.kits.all().map(kit => h('button', { onclick: pick(() => tools.kits.carry(kit.id)) }, kit.title))),
        h('div.row', null, app.reg.kind('gadgets').all().map(g => h('button', { onclick: pick(() => tools.placer.gadget(g.id)) }, g.title))));
    },
  });
  const shelf = { close: () => app.ui.closeAll() };
}
