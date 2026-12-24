// Carrying something and putting it down: the ghost follows your look, one click places it. Used for single gadgets and for whole games.
//
//   placer.start({ title, reach, ghost(at) {}, commit(at) -> Promise, end() {}, again: true })
//     at = { x, y, z, yaw, rot, ok, hit }    point under the crosshair, yaw in steps of 45 degrees facing you, rot the same in quarter turns
//     ghost(null) hides it. commit may throw a sentence. again: keep carrying after a click. end: it was put away.
import { ORDER } from '../../../shared/constants.js';
import { cap } from './caps.js';

const TURN = Math.PI / 4;
const AHEAD = { thing: [4, 2.5], game: [14, 9, 5] };       // metres in front of you, for a look that meets no ground: the first with ground in sight
const STEEP = 4;                           // metres above or below your feet; what lies deeper is behind an edge, where nobody sees it
const TELL_MS = 2500;                      // the same refusal is not said more often
const snap = (v, step) => Math.round(v / step) * step;

export function createPlacer(app) {
  let job = null, at = null, turned = 0, sending = false, bar = null, toldAt = -Infinity;

  const facing = () => Math.round(app.player.yaw / TURN) * TURN;

  /** Somebody who looks at the horizon sees what they carry all the same: on the ground a few steps ahead. */
  function below(opts) {
    const [x, , z] = app.player.eye(), { yaw, y } = app.player;
    for (const far of job.cells ? AHEAD.game : AHEAD.thing) {
      const hit = app.physics.ray([x - Math.sin(yaw) * far, y + STEEP, z - Math.cos(yaw) * far], [0, -1, 0], STEEP * 2, opts);
      if (hit && hit.normal[1] > 0.5) return hit;
    }
    return null;
  }

  /** Where a thing would stand. Things for walls turn their back to the wall they hang on. */
  function aim() {
    const opts = { props: job.onProps ?? true }, hit = app.physics.ray(app.player.eye(), app.player.look(), job.reach ?? 14, opts) ?? below(opts);
    if (!hit) return null;
    const [x, y, z] = hit.point, [nx, ny, nz] = hit.normal, wall = job.wall && Math.abs(ny) < 0.5;
    if (wall) return { x: nx ? x : snap(x, 0.25), y: snap(y, 0.25), z: nz ? z : snap(z, 0.25), yaw: Math.atan2(nx, nz), rot: 0, ok: true, hit };
    if (ny < 0.5 && !job.cells) return { x, y, z, yaw: facing(), rot: 0, ok: false, hit };
    const yaw = facing() + turned * (job.cells ? TURN * 2 : TURN), rot = ((Math.round(yaw / (TURN * 2)) % 4) + 4) % 4;
    return { x: snap(x, 0.5), y, z: snap(z, 0.5), yaw, rot, ok: true, hit };
  }

  function stop() {
    if (!job) return;
    const old = job;
    job = at = null;
    old.ghost(null);
    old.end?.();
    bar?.show(null);
  }

  async function commit() {
    if (sending || !job) return;
    if (!at?.ok) {
      app.audio.play('ui:error');
      if (performance.now() - toldAt > TELL_MS) { toldAt = performance.now(); app.ui.toast(at ? 'It needs level ground. Look at the floor.' : 'Too far away. Look at the ground in front of you.', { kind: 'warn' }); }
      return;
    }
    const mine = job;
    sending = true;
    try {
      await mine.commit({ ...at });
      if (!mine.again && job === mine) stop();
    } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } finally { sending = false; }
  }

  function turn() { turned++; app.audio.play('ui:tab'); }

  const when = () => !!job;
  app.input.action('logic.place', { label: 'Put it down', group: 'Machines', keys: ['Mouse0'], pad: 'RT', when }, { down: commit });
  app.input.action('logic.turn', { label: 'Turn it', group: 'Machines', keys: ['KeyR'], pad: 'RB', when }, { down: turn });
  app.input.action('logic.away', { label: 'Put it away', group: 'Machines', keys: ['Mouse2', 'KeyQ'], pad: 'B', when }, { down: stop });
  app.bus.on('world:leave', stop);

  app.engine.onUpdate(() => {
    if (!job || app.ui.anyOpen()) return;
    at = aim();
    job.ghost(at);
    bar?.refresh();
  }, ORDER.UI);

  app.ui.hud({
    id: 'logic.carry', slot: 'bottom', order: 40,
    mount(el) {
      const { h } = app.ui, name = h('strong'), keys = h('div.logic-carry-keys'), box = h('div.logic-carry', { hidden: true }, name, keys);
      const button = (id, text, run) => h('button.logic-hint', { type: 'button', tabindex: '-1', onclick: e => { e.currentTarget.blur(); run(); } }, cap(app, id), h('span', null, text));
      let device = null;
      el.append(box);
      bar = {
        show(title) { box.hidden = !title; name.textContent = title ?? ''; if (title) this.refresh(); },
        /** Keys for whatever is in the hands now, on a phone buttons for a thumb. */
        refresh() {
          if (device === app.input.device) return;
          device = app.input.device;
          box.classList.toggle('is-touch', device === 'touch');
          keys.replaceChildren(button('logic.place', 'Put down', commit), button('logic.turn', 'Turn', turn), button('logic.away', 'Put away', stop));
        },
      };
      return () => { bar = null; };
    },
  });

  return {
    get active() { return job !== null; },
    start(next) {
      stop();
      const build = app.tryUse('build');
      if (build?.active) build.stop();
      job = next;
      turned = 0;
      bar?.show(next.title);
    },
    stop,

    /** Carries one gadget. */
    gadget(type, data) {
      const def = app.reg.props.get(type);
      if (!def) return;
      this.start({
        title: def.title, wall: def.mount === 'wall', again: true,
        ghost: p => app.props.ghost(p ? type : null, p && { ...p, data }),
        async commit(p) {
          await app.props.place({ type, x: p.x, y: p.y, z: p.z, yaw: p.yaw, data });
          app.audio.play('place:metal', { at: [p.x, p.y, p.z] });
          app.fx.burst('place', [p.x, p.y + 0.1, p.z]);
        },
      });
    },
  };
}
