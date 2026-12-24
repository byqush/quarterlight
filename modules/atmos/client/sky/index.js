// 'Paint the sky': the editor for the world one stands in. It shows every change at once over one's own head; the others see it when it is kept.
import { roleAtLeast } from '../../../../shared/constants.js';
import { LAYER } from '../../shared/messages.js';
import { handsOn } from '../photo/camera.js';
import { createEditor } from './editor.js';

const LOOK = 0.0028;                         // radians per pixel
const HIGHEST = 1.45;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function setupSky(app, a) {
  const { ui, store, engine, bus, net } = app, { h, icon } = ui;
  let live = null;                           // the open panel: { refresh() }

  /** Why the player may not paint here, or null. The server decides in the end, by the same rule. */
  function whyNot() {
    const world = store.get('world'), staff = roleAtLeast(store.get('me')?.role ?? 'guest', world?.system ? 'admin' : 'mod');
    if (!world || !a.inWorld()) return 'There is no sky over you yet. Try again when you have arrived.';
    if (staff || store.get('role') === 'owner') return null;
    if (world.system) return 'This sky belongs to everybody, so nobody can repaint it. In a world of your own you can.';
    return `Only ${world.ownerName || 'the owner'} can repaint the sky of ${world.name}. In a world of your own you can.`;
  }

  const panel = ui.panel({
    id: 'atmos.sky', title: 'Paint the sky', icon: 'cloud-sun', side: 'right', menu: { label: 'Paint the sky', order: 33, group: 'Create' }, when: () => whyNot() === null,
    mount(el) {
      const world = store.get('world'), { player } = app;
      let draft = {}, layer = null, saving = false;
      const undo = h('button.ghost', { onclick: () => { draft = {}; show(0.8); editor.set(world.env); foot(); } }, 'Put it back');
      const keep = h('button.primary', { onclick: save }, 'Keep this sky');
      const note = h('p.atmos-sky-note', null, 'Only you see this until you keep it. Drag the view to look around.');

      function show(fade) {
        layer?.();
        layer = Object.keys(draft).length ? engine.env.override('atmos.editor', draft, { priority: LAYER.editor, fade }) : null;
      }
      function foot() {
        const some = Object.keys(draft).length > 0;
        undo.disabled = saving || !some;
        keep.disabled = saving || !some;
      }
      function change(patch) {
        draft = { ...draft, ...patch };
        for (const key of Object.keys(draft)) if (same(draft[key], world.env[key])) delete draft[key];
        show(Object.keys(patch).length > 4 ? 0.8 : 0.15);              // a whole new sky takes its time, a slider does not
        foot();
      }
      async function save() {
        const patch = { ...draft };
        saving = true;
        foot();
        try {
          await net.request('world.settings', { id: world.id, patch: { env: patch } });
          app.audio.play('relay:click');
          ui.toast('The sky stays like this, for everybody.', { kind: 'good', icon: 'cloud-sun' });
          if (live !== mine) return;
          engine.env.set(patch, { fade: 0 });                          // the news may still be on its way, and nothing may flicker in between
          for (const key of Object.keys(patch)) if (same(draft[key], patch[key])) delete draft[key];
          show(0);
        } catch (err) { ui.toast(err.message, { kind: 'bad' }); } finally { saving = false; if (live === mine) foot(); }
      }

      const body = h('div'), editor = createEditor(app, a, body, world.env, change);
      el.append(note, body, h('div.foot', null, undo, keep));
      foot();
      const hands = handsOn(engine.canvas, { touch: true, turn(dx, dy) { player.yaw -= dx * LOOK; player.pitch = Math.min(HIGHEST, Math.max(-HIGHEST, player.pitch - dy * LOOK)); } });
      const mine = live = {
        /** Somebody else changed this sky, or what I kept has arrived. */
        refresh() { change({}); editor.set({ ...world.env, ...draft }); },
      };
      return () => { live = null; hands(); editor(); layer?.(); };
    },
  });

  bus.on('world:update', ({ patch }) => { if (patch?.env) live?.refresh(); });
  store.on('role', () => {
    const why = live && whyNot();
    if (why) { panel.close(); ui.toast(why, { icon: 'cloud-off' }); }
  });

  return {
    /** Puts the editor into an element, see the service in client/index.js. */
    editor: (el, env, onChange) => createEditor(app, a, el, env, onChange),
    /** Opens the panel for the world the player is in, or says why not. */
    open() {
      const why = whyNot();
      if (why) { ui.toast(why, { icon: 'cloud-off' }); return; }
      panel.open();
    },
  };
}
