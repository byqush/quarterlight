// Stub of W05.3: a searchable shelf of blocks and things, the eyedropper, and a tool that puts a thing down.
import { cellNum, cellShape } from '../../../../shared/cells.js';

export function create(app, core) {
  const { aim } = core, { h } = app.ui;

  const panel = app.ui.panel({
    id: 'build.shelf', title: 'The shelf', icon: 'library-big', side: 'right', size: 'md', key: 'KeyQ', when: () => core.active,
    mount(el) {
      const list = h('div.build-shelf'), find = h('input', { type: 'search', placeholder: 'Find a block or a thing', oninput: () => draw() });
      const draw = () => {
        const q = find.value.trim().toLowerCase(), fits = d => !d.hidden && `${d.title} ${d.category ?? ''} ${(d.tags ?? []).join(' ')}`.toLowerCase().includes(q);
        const tile = (kind, d) => h('button.build-tile', { title: d.title, onclick: () => core.putSlot(core.slot, { kind, id: d.id }) },
          h('img', { alt: '', loading: 'lazy', src: kind === 'prop' ? app.props.icon(d.id) : app.voxels.icon(d.num, 0) }), h('span', null, d.title));
        list.replaceChildren(...app.reg.blocks.where(fits).slice(0, 60).map(d => tile('block', d)), ...app.reg.props.where(fits).slice(0, 30).map(d => tile('prop', d)));
      };
      el.append(h('div.search', null, find), list);
      draw();
    },
  });
  app.bus.on('build:shelf', () => panel.toggle());

  /** Shared with the other tools: takes what the crosshair rests on into the hand. True when there was something. */
  core.pick = () => {
    if (aim.kind === 'prop') return core.putSlot(core.slot, { kind: 'prop', id: aim.prop.type });
    const def = aim.kind === 'block' && app.voxels.info.defs[cellNum(aim.value)];
    if (!def) return false;
    core.setStyle({ shape: cellShape(aim.value) });
    return core.putSlot(core.slot, { kind: 'block', id: def.id });
  };

  core.addTool({
    id: 'things', title: 'Things', icon: 'armchair', order: 40, takes: 'prop',
    exit() { app.props.ghost(null); },
    frame() {
      const s = core.selected();
      if (s?.kind === 'prop' && aim.inside) app.props.ghost(s.id, { x: aim.point[0], y: aim.point[1], z: aim.point[2], yaw: core.turn * Math.PI / 2, ok: true }); else app.props.ghost(null);
    },
    pointer(e) {
      if (!e.down) return;
      const s = core.selected();
      if (e.button === 'main' && s?.kind === 'prop' && aim.inside) core.things.place({ type: s.id, x: aim.point[0], y: aim.point[1], z: aim.point[2], yaw: core.turn * Math.PI / 2, scale: 1, data: {} });
      if (e.button === 'alt' && aim.kind === 'prop') core.things.remove([aim.prop.id]);
      if (e.button === 'pick') core.pick();
    },
    hud: () => [{ keys: ['build.main'], text: 'Put down' }, { keys: ['build.alt'], text: 'Take away' }, { keys: ['build.turn'], text: 'Turn' }],
  });
}
