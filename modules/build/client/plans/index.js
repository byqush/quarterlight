// Stub of W05.4: the starter blueprints can be put down from a plain list.
import { unpackClip } from '../../shared/clip.js';

export function create(app, core) {
  const { h } = app.ui;
  const starters = () => app.reg.kind('blueprints').all();

  const panel = app.ui.panel({
    id: 'build.plans', title: 'Blueprints', icon: 'drafting-compass', side: 'right', size: 'md', when: () => core.active,
    mount(el) {
      el.append(...starters().map(b => h('button', { onclick: () => { panel.close(); core.setTool('stamp', { clip: unpackClip(b.clip()), title: b.title }); } }, b.title)));
    },
  });

  core.addTool({
    id: 'plans', title: 'Blueprints', icon: 'drafting-compass', order: 50,
    enter() { panel.open(); },
    pointer(e) { if (e.down) panel.open(); },
    hud: () => [{ keys: ['build.main'], text: 'Choose a blueprint' }],
  });

  core.blueprints = { starters, open: () => panel.open() };
}
