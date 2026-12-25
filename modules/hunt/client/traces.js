// Ida's traces and her voice, in the browser: bodies for the things, the ringing on the terrace, the tape, the paper, and the label on one's own marquee.
// The words come from the server, and only when somebody stands before the thing. Owner: W13.5.
import { MSG } from '../shared/ids.js';
import { TRACE } from '../shared/defs/traces.js';
import { labelModel } from './label.js';
import { pointOf } from './lib.js';
import { createPaper } from './traces/paper.js';
import { createRing } from './traces/ring.js';
import { defineSounds } from './traces/sounds.js';
import { registerTraces } from './traces/things.js';
import { createVoice } from './traces/voice.js';

const STUCK = 'hunt.stuck';                              // id of the prompt on the marquee
const BAND = [0.83, 0.735], TAPE = 0.085;                 // where the two lines of the label stick on the coin box of the marquee, and how high the tape is
const BOX = 0.264;                                       // metres from its middle to its front

export function create(hunt) {
  const { app } = hunt;
  defineSounds(app.audio);
  const voice = createVoice(hunt), paper = createPaper(hunt), ring = createRing(hunt, voice);
  const asking = new Set();

  /** What the server has told: a tape is played, everything else is held up. */
  function present(t, at) {
    if (t.kind === 'tape') { paper.close(); hunt.say(t.text); } else { voice.hush(); paper.open(t, at); }
  }
  async function read(prop) {
    const id = prop.data.trace;
    if (paper.shows(id)) { paper.close(); return; }
    if (asking.has(id)) return;                          // a second press before the first one was answered
    asking.add(id);
    try {
      ring.quiet();
      present(await app.props.use(prop.id), prop);
    } finally { asking.delete(id); }
  }
  registerTraces(hunt, { ringing: ring.striking, read });
  // Somebody of the party has started a tape, and one stands beside it.
  app.net.on(TRACE.heard, t => { ring.quiet(); present(t); });

  // ── the label on the marquee ────────────────────────────────────────────
  let stuck = null;                                      // { id, prop, lines, object, off }
  function peel() {
    if (!stuck) return;
    stuck.off?.();
    stuck.object.removeFromParent();
    app.engine.dispose(stuck.object);
    stuck = null;
  }
  function stick({ id, prop: propId, lines }) {
    peel();
    const prop = app.props.get(propId);
    if (!prop) return;
    const { kit } = app.props, object = kit.group(...lines.map((line, i) => labelModel(kit, line, { size: TAPE, at: [i ? 0.02 : -0.16, BAND[i], BOX] })));
    object.position.set(prop.x, prop.y, prop.z);
    object.rotation.y = prop.yaw;
    object.scale.setScalar(prop.scale || 1);
    app.engine.scene.add(object);
    app.engine.lit(object);
    const known = () => !!hunt.page?.traces.some(t => t.id === id), at = pointOf(prop, [0, 0.9, 0.3]);
    const off = app.interact.add({
      id: STUCK, at, range: 3.4, label: 'Read the label', priority: 1, enabled: () => !known() && app.player.mode !== 'seat',
      run: async () => {
        if (asking.has(id)) return;
        asking.add(id);
        try { present(await app.net.request(MSG.trace, { id }), prop); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } finally { asking.delete(id); }
      },
    });
    if (!known()) app.audio.play('tape:click', { at, volume: 0.7 });
    stuck = { id, prop: propId, lines, object, off };
  }
  app.net.on(TRACE.stuck, stick);
  app.bus.on('prop:update', ({ prop }) => { if (stuck?.prop === prop.id) stick(stuck); });
  app.bus.on('prop:remove', ({ prop }) => { if (stuck && stuck.prop === prop?.id) peel(); });
  app.bus.on('world:leave', peel);

  return {};
}
