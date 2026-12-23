// Carrying something and putting it down: the ghost follows your look, one click places it. Used for single gadgets and for whole games.
//
//   placer.start({ title, reach, ghost(at) {}, commit(at) -> Promise, end() {}, again: true })
//     at = { x, y, z, yaw, rot, ok, hit }    point under the crosshair, yaw in steps of 45 degrees facing you, rot the same in quarter turns
//     ghost(null) hides it. commit may throw a sentence. again: keep carrying after a click. end: it was put away.
import { ORDER } from '../../../shared/constants.js';

const TURN = Math.PI / 4;
const snap = (v, step) => Math.round(v / step) * step;

export function createPlacer(app) {
  let job = null, at = null, turned = 0, sending = false, bar = null;

  const facing = () => Math.round(app.player.yaw / TURN) * TURN;

  /** Where a thing would stand. Things for walls turn their back to the wall they hang on. */
  function aim() {
    const hit = app.physics.ray(app.player.eye(), app.player.look(), job.reach ?? 14, { props: job.onProps ?? true });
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
    if (!at?.ok || sending) { if (at && !sending) app.audio.play('ui:error'); return; }
    const mine = job;
    sending = true;
    try {
      await mine.commit({ ...at });
      if (!mine.again && job === mine) stop();
    } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } finally { sending = false; }
  }

  const when = () => !!job;
  app.input.action('logic.place', { label: 'Put it down', group: 'Machines', keys: ['Mouse0'], pad: 'RT', when }, { down: commit });
  app.input.action('logic.turn', { label: 'Turn it', group: 'Machines', keys: ['KeyR'], pad: 'RB', when }, { down: () => { turned++; app.audio.play('ui:tab'); } });
  app.input.action('logic.away', { label: 'Put it away', group: 'Machines', keys: ['Mouse2', 'KeyQ'], pad: 'B', when }, { down: stop });
  app.bus.on('world:leave', stop);

  app.engine.onUpdate(() => {
    if (!job || app.ui.anyOpen()) return;
    at = aim();
    job.ghost(at);
  }, ORDER.UI);

  app.ui.hud({
    id: 'logic.carry', slot: 'bottom', order: 40,
    mount(el) {
      const { h } = app.ui, name = h('strong'), key = id => h('kbd', { data: { action: id } });
      const box = h('div.logic-carry', { hidden: true }, name, h('span', null, key('logic.place'), 'put down'), h('span', null, key('logic.turn'), 'turn'), h('span', null, key('logic.away'), 'put away'));
      el.append(box);
      bar = {
        show(title) {
          box.hidden = !title;
          name.textContent = title ?? '';
          for (const k of box.querySelectorAll('kbd')) k.textContent = app.input.glyph(k.dataset.action);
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
