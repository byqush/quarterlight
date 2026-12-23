// Stub of W05.1: the Blocks tool and the bar. Clicking places and removes single blocks, the bar shows tools and slots.
import { TONE } from '../../shared/ids.js';

export function create(app, core) {
  const { aim } = core, { h, icon } = app.ui;

  core.addTool({
    id: 'blocks', title: 'Blocks', icon: 'blocks', order: 10, takes: 'block',
    exit() { core.frames.set('aim', null); app.voxels.ghost('build:place', null); },
    frame() {
      const cell = core.cell(), show = aim.inside && cell !== 0;
      core.frames.set('aim', aim.kind === 'block' ? { min: aim.cell, max: aim.cell } : null, { color: TONE.bulb });
      app.voxels.ghost('build:place', show ? [...aim.at, cell] : null);
    },
    pointer(e) {
      if (!e.down) return;
      if (e.button === 'main' && aim.inside) core.edit([...aim.at, core.cell()], { label: 'Placing' });
      if (e.button === 'alt' && aim.kind === 'block') core.edit([...aim.cell, 0], { label: 'Taking away' });
    },
    hud: () => [{ keys: ['build.main'], text: 'Place' }, { keys: ['build.alt'], text: 'Take away' }, { keys: ['build.shape'], text: core.shapeName() }],
  });

  app.bus.on('build:refused', ({ why }) => app.ui.toast(why, { kind: 'warn' }));

  app.ui.hud({
    id: 'build.bar', slot: 'bottom', order: 50, modes: ['build'],
    mount(el) {
      const tools = h('div.build-tools'), slots = h('div.build-slots');
      el.append(h('div.build-bar', null, tools, slots));
      const draw = () => {
        tools.replaceChildren(...core.tools().filter(t => !t.hidden).map(t => h('button.square', { title: t.title, class: t === core.tool() ? 'is-on' : '', onclick: () => core.setTool(t.id) }, icon(t.icon))));
        slots.replaceChildren(...core.slots().map((s, i) => h('button.build-slot', { class: i === core.slot ? 'is-on' : '', onclick: () => core.setSlot(i) },
          s && h('img', { alt: '', src: s.kind === 'prop' ? app.props.icon(s.id) : app.voxels.icon(app.reg.blocks.get(s.id).num, core.shape) }), h('kbd', null, String(i + 1)))));
      };
      const offs = ['build:mode', 'build:tool', 'build:tools', 'build:slots', 'build:style'].map(evt => app.bus.on(evt, draw));
      draw();
      return () => offs.forEach(off => off());
    },
  });
}
