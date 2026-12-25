// What stays of a great evening: the brass plaque at the foot of the coin with the names of everybody who helped, and the small lamp they may wear. Owner: L19.
import { GREAT } from '../../shared/great.js';
import { every } from '../lib.js';

const AWAY = 4.6;                             // metres from the plaque at which the page closes
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const nth = n => (ORDINAL[n] ? `The ${ORDINAL[n]} evening` : `Evening ${n}`);

/** To be worn: a lantern as small as a thumb on a string, and it burns. client/kernel/avatars-pieces.js explains the pen. */
const PIECE = {
  slot: 'neck',
  build(m, { c }, { B, chest, darker }) {
    const y = 1.12, z = chest(0, y, 0.03)[2];
    m.bone(B.chest).paint(c[2], { rough: 0.8 }).both(() => m.tube([[0, 1.322, 0.104], [0.084, 1.33, 0.05], [0.106, 1.322, -0.03], chest(0.09, 1.27, 0.012), chest(0.05, 1.2, 0.012), [0, y + 0.05, z]], Array(6).fill([0.0045, 0.0045]), { seg: 6 }));
    m.place([0, y, z], [0.03, 0, 0], 1, () => {
      m.paint(c[0], { rough: 0.35, metal: 0.6 }).block([0, 0.034, 0], [0.056, 0.012, 0.05], 0.003);
      m.paint(c[0], { rough: 0.35, metal: 0.6 }).block([0, -0.046, 0], [0.056, 0.012, 0.05], 0.003);
      m.paint(c[1], { rough: 0.4, glow: 2 }).block([0, -0.034, 0], [0.036, 0.066, 0.034], 0.008);
      m.paint(darker(c[0], 0.6), { rough: 0.4 });
      for (const x of [-0.023, 0.023]) m.block([x, -0.034, -0.02], [0.006, 0.068, 0.006], 0.001);
    });
  },
};

export function createPlaque(folk) {
  const { app } = folk, { h } = app.ui;
  let open = null;                            // { el, prop, before }
  if (typeof app.avatars?.piece === 'function') app.avatars.piece(GREAT.lamp, PIECE);

  app.props.model(GREAT.plaque, {
    build(kit) {
      const brass = kit.mat({ color: '#d09a4e', rough: 0.36, metal: 0.55 }), dark = kit.mat({ color: '#2b2736', rough: 0.5 });
      const slab = kit.join(kit.group(kit.box(1.5, 0.95, 0.07, brass, [0, 0.98, 0], { bevel: 0.03 }), kit.box(1.62, 1.07, 0.05, dark, [0, 0.98, -0.035], { bevel: 0.03 }), kit.box(0.1, 1, 0.1, dark, [-0.55, 0.5, -0.05]), kit.box(0.1, 1, 0.1, dark, [0.55, 0.5, -0.05]), kit.box(1.5, 0.08, 0.42, dark, [0, 0.04, -0.03])));
      const words = kit.sign('EVERY LAMP, FOR ONE MINUTE', { color: '#2b2130', size: 0.13, font: 'bungee' });
      words.position.set(0, 1.3, 0.042);
      const lines = kit.join(kit.group([0.18, 0.08, -0.02, -0.12, -0.22].map((y, i) => kit.box(1.2 - (i * 0.37) % 0.5, 0.025, 0.01, dark, [0, 0.96 + y, 0.036]))));
      const view = kit.group(slab, words, lines);
      view.userData = { words, lines };
      return view;
    },
    /** From the terrace nobody can see it, so there it costs nothing. Lines stand on it once there are names. */
    update(view, prop) {
      const d = Math.hypot(app.player.x - prop.x, app.player.z - prop.z), { words, lines } = view.userData;
      view.visible = d < 55; words.visible = d < 20; lines.visible = d < 20 && api.written;
    },
    use(prop) { read(prop); },
  });

  function close() { open?.el.remove(); open = null; }
  /** before: the evening from which one goes on reading backwards, or nothing for the newest page. The same key turns the page and puts it away at the end. */
  async function read(prop, before) {
    let a;
    try { a = await app.net.request(GREAT.names, before ? { before } : {}); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); return; }
    close();
    if (!prop) return;
    const left = a.left === 1 ? 'One more door' : `${a.left} more doors`, last = a.evenings.at(-1)?.n ?? 1;
    const el = h('div.folk-letter.folk-plaque', { role: 'status', onclick: next },
      h('h2', null, 'Every lamp, for one minute'),
      ...(a.evenings.length ? a.evenings.map(row) : [h('p', null, 'Nothing stands here yet but a line in pencil: "Reserved for whoever helps. O. W."')]),
      h('small', null, a.left ? `${left} to free, and Amalgam loses its patience.` : api.rest > folk.now() ? 'All doors are counted. The Amalgam office rests a little, then its bell can be rung again.' : 'All doors are counted. Ring the bell of the Amalgam office.'));
    app.ui.root.append(el);
    app.audio.play('folk:paper');
    open = { el, prop, before: last > 1 ? last : 0 };
  }
  function next() { if (open?.before) read(open.prop, open.before); else close(); }
  const row = ({ n, names }) => h('section', null, h('h3', null, nth(n)), h('p', null, names.join(', ') || 'Nobody wanted to be named.'));

  const watch = every(250, () => { const { prop } = open, { player } = app; if (Math.hypot(player.x - prop.x, player.z - prop.z) > AWAY || app.ui.anyOpen()) close(); });
  app.engine.onUpdate(dt => { if (open) watch(dt); });
  app.interact.add({ id: 'folk:plaque-shut', priority: 6, range: 3, at: () => (open ? app.player.eye() : null), label: () => (open?.before ? 'Earlier evenings' : 'Step back'), run: next });
  app.bus.on('world:leave', close);
  const api = { written: false, rest: 0 };                                  // are there names already, and until when the office rests
  return api;
}
