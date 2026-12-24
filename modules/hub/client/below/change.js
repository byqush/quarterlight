// Loose change. The server only tells of coins that lie within a few steps, so this file knows no place: it shows what it hears of, and picks it up. Owner: W12.5.
import { MSG } from '../../shared/ids.js';
import { ORDER } from '../../../../shared/constants.js';

const GOLD = '#ffc24d', LAMP = [9, 6, 2];
const REACH = 3, HIGH = 0.75;             // metres from which it can be taken, and how high it floats
const HINT_MS = 9000;

export function createChange({ app, calm, inBelow }) {
  const { THREE, scene } = app.engine, { kit } = app.props, shown = new Map(), tally = { got: 0, of: 12 };
  let shape = null;

  /** A coin with a rim and a Q in the middle, the money of the house. */
  function coin() {
    if (!shape) {
      const gold = kit.mat({ color: GOLD, metal: 0.7, rough: 0.25, glow: '#ffb03a', glowPower: 0.45 }), dark = kit.mat({ color: '#a8702a', metal: 0.7, rough: 0.3, glow: '#ff7a3d', glowPower: 0.15 }), g = new THREE.Group();
      const disc = kit.lathe([[0, -0.03], [0.3, -0.03], [0.3, -0.055], [0.38, -0.055], [0.38, 0.055], [0.3, 0.055], [0.3, 0.03], [0, 0.03]], gold);
      disc.rotation.x = Math.PI / 2;
      g.add(disc);
      for (const side of [1, -1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 20), dark), tail = kit.box(0.05, 0.14, 0.03, dark, [0.11 * side, -0.12, 0.04 * side]);
        ring.position.z = 0.035 * side; tail.rotation.z = 0.7 * side;
        g.add(ring, tail);
      }
      shape = kit.join(g);
    }
    return shape.clone();
  }

  function add(c) {
    const view = coin(), id = `hub.change:${c.id}`;
    view.position.set(c.x, c.y + HIGH, c.z);
    scene.add(view);
    app.engine.lit(view);
    app.voxels.emitter(id, [c.x, c.y + HIGH, c.z], LAMP);
    const off = app.interact.add({ id, at: [c.x, c.y + HIGH, c.z], range: REACH, label: 'Pick up the coin', priority: 2, run: () => take(c) });
    shown.set(c.id, { c, view, off, id, asked: false });
    app.audio.play('coin:one', { at: [c.x, c.y + HIGH, c.z], volume: 0.7 });
  }
  function remove(id) {
    const s = shown.get(id);
    if (!s) return;
    shown.delete(id);
    s.off();
    s.view.removeFromParent();
    app.voxels.emitter(s.id, null);
  }

  async function take(c) {
    const s = shown.get(c.id);
    if (!s || s.asked) return;
    s.asked = true;
    try {
      const a = await app.net.request(MSG.take, { id: c.id });
      remove(c.id);
      celebrate(a, c);
    } catch (err) { s.asked = false; app.ui.toast(err.message, { kind: 'warn', icon: 'hand-coins' }); }
  }
  function celebrate({ got, of, coins, hint }, c) {
    const at = [c.x, c.y + HIGH, c.z];
    Object.assign(tally, { got, of });
    app.fx.burst('coin', at, { scale: 1.6 });
    app.audio.play('coin:insert', { at });
    if (got < of) { app.ui.banner(`${got} of ${of}`, { sub: hint, tone: 'bulb', ms: HINT_MS }); return; }
    // the last one: the bill is settled
    app.audio.play('game:levelup');
    for (let i = 0; i < 5; i++) setTimeout(() => { if (app.store.get('mode') !== 'travel') app.fx.burst(i % 2 ? 'confetti' : 'coin', [app.player.x, app.player.y + 2.4, app.player.z], { scale: calm() ? 1 : 2 }); }, i * 450);
    const words = { title: 'All twelve', sub: `The machine owes you nothing any more: ${coins} coins, and your name goes over the city.${inBelow() ? ' The lever beside you lets them all run.' : ''}` };
    const shell = app.tryUse('shell');
    if (shell?.big) shell.big(words.title, words.sub, { tone: 'bulb', ms: 8000 }); else app.ui.banner(words.title, { sub: words.sub, ms: 8000 });
  }

  app.net.on(MSG.change, ({ got, of, near }) => {
    Object.assign(tally, { got, of });
    const ids = new Set(near.map(c => c.id));
    for (const id of [...shown.keys()]) if (!ids.has(id)) remove(id);
    for (const c of near) if (!shown.has(c.id)) add(c);
  });
  app.bus.on('world:leave', () => { for (const id of [...shown.keys()]) remove(id); });
  app.engine.onUpdate((dt, t) => { for (const { c, view } of shown.values()) { view.rotation.y = t * 1.8; view.position.y = c.y + HIGH + (calm() ? 0 : Math.sin(t * 2.2 + c.id) * 0.08); } }, ORDER.FX);

  return { tally };
}
