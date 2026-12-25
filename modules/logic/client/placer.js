// Carrying something and putting it down: the ghost follows your look, one click places it. Used for single gadgets and for whole games.
//
//   placer.start({ title, reach, ghost(at) {}, commit(at) -> Promise, end() {}, again: true })
//     at = { x, y, z, yaw, rot, ok, hit }    point under the crosshair, yaw in steps of 45 degrees facing you, rot the same in quarter turns
//     ghost(null) hides it. commit may throw a sentence. again: keep carrying after a click. end: it was put away.
//
// Whoever builds goes on building: there it is a tool of the build mode, with its bar, its keys and its way of taking back, and putting it away
// gives back the tool from before. Everywhere else the three keys below do it.
import { ORDER } from '../../../shared/constants.js';
import { cap } from './caps.js';

const TURN = Math.PI / 4;
export const REACH = 48;                   // metres, as far as the tool Things of the build module
export const TOOL = 'logic.place';
const AHEAD = { thing: [4, 2.5], game: [14, 9, 5] };       // metres in front of you, for a look that meets no ground: the first with ground in sight
const STEEP = 4;                           // metres above or below your feet; what lies deeper is behind an edge, where nobody sees it
const DEEP = 24;                           // but whoever flies looks down on everything
const TELL_MS = 2500;                      // the same refusal is not said more often
const DOWN = [0, -1, 0];
const snap = (v, step) => Math.round(v / step) * step;

export function createPlacer(app, later) {
  let job = null, at = null, turned = 0, sending = false, bar = null, toldAt = -Infinity, inside = false, before = null;      // inside: carried as a tool of the build mode, before: the tool from before

  const facing = () => Math.round(app.player.yaw / TURN) * TURN;

  /** Somebody who looks at the horizon sees what they carry all the same: on the ground a few steps ahead. */
  function below(opts) {
    const [x, , z] = app.player.eye(), { yaw, y, mode } = app.player, deep = mode === 'fly' ? DEEP : STEEP;
    for (const far of job.cells ? AHEAD.game : AHEAD.thing) {
      const hit = app.physics.ray([x - Math.sin(yaw) * far, y + STEEP, z - Math.cos(yaw) * far], DOWN, STEEP + deep, opts);
      if (hit && hit.normal[1] > 0.5) return hit;
    }
    return null;
  }

  /** Where a thing would stand. Things for walls turn their back to the wall they hang on, all others stand on the ground in front of it. */
  function aim() {
    const opts = { props: job.onProps ?? true };
    let hit = app.physics.ray(app.player.eye(), app.player.look(), job.reach ?? REACH, opts) ?? below(opts);
    if (!hit) return null;
    const [nx, ny, nz] = hit.normal;
    if (job.wall && Math.abs(ny) < 0.5) {
      const [x, y, z] = hit.point;
      return { x: nx ? x : snap(x, 0.25), y: snap(y, 0.25), z: nz ? z : snap(z, 0.25), yaw: Math.atan2(nx, nz), rot: 0, ok: true, hit };
    }
    if (ny < 0.5 && !job.cells) {
      const [x, y, z] = hit.point, ground = ny > -0.5 && app.physics.ray([x + nx * job.deep, y, z + nz * job.deep], DOWN, DEEP, opts);
      if (!ground || ground.normal[1] < 0.5) return { x, y, z, yaw: facing(), rot: 0, ok: false, hit };
      hit = ground;
    }
    const [x, y, z] = hit.point, yaw = facing() + turned * (job.cells ? TURN * 2 : TURN), rot = ((Math.round(yaw / (TURN * 2)) % 4) + 4) % 4;
    return { x: snap(x, 0.5), y, z: snap(z, 0.5), yaw, rot, ok: true, hit };
  }

  function take(next) { job = next; turned = 0; toldAt = -Infinity; if (!inside) bar?.show(next.title); }
  function drop() {
    if (!job) return;
    const old = job;
    job = at = null;
    old.ghost(null);
    old.end?.();
    bar?.show(null);
  }
  /** Puts it away. Whoever builds has the tool from before in the hand again. */
  function stop() {
    const back = inside;
    inside = false;
    drop();
    if (back) app.tryUse('build')?.use(before ?? 'blocks');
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

  function turn(by = 1) { turned += by; app.audio.play('ui:tab'); }

  const when = () => !!job && !inside;
  app.input.action('logic.place', { label: 'Put it down', group: 'Machines', keys: ['Mouse0'], pad: 'RT', when }, { down: commit });
  app.input.action('logic.turn', { label: 'Turn it', group: 'Machines', keys: ['KeyR'], pad: 'RB', when }, { down: () => turn() });
  app.input.action('logic.away', { label: 'Put it away', group: 'Machines', keys: ['Mouse2', 'KeyQ'], pad: 'B', when }, { down: stop });
  app.bus.on('world:leave', stop);
  app.bus.on('build:mode', ({ active }) => { if (active && !inside) drop(); });          // two hands, one thing: whoever begins to build puts it away
  app.bus.on('build:tool', ({ tool }) => { if (tool && !tool.hidden) before = tool.id; });

  later(() => app.tryUse('build')?.tool({
    id: TOOL, title: 'Put a machine down', icon: 'cable', order: 111, hidden: true,
    enter(next) { if (next) { inside = true; take(next); } },
    exit() { inside = false; drop(); },
    pointer({ button, down }) { if (!down) return; if (button === 'main') commit(); else if (button === 'alt') stop(); },
    key(name, down) {
      if (name !== 'turn' && name !== 'turnBack') return false;
      if (down) turn(name === 'turn' ? 1 : -1);
      return true;
    },
    doing: () => job?.title ?? '', shelf: () => placer.shelf?.() ?? null,
    hud: () => (job ? [{ keys: ['build.main'], text: 'Put down' }, { keys: ['build.turn'], text: 'Turn' }, { keys: ['build.alt'], text: 'Put away' }] : []),
  }));

  app.engine.onUpdate(() => {
    if (!job || app.ui.anyOpen()) return;
    at = aim();
    job.ghost(at);
    if (!inside) bar?.refresh();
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
          keys.replaceChildren(button('logic.place', 'Put down', commit), button('logic.turn', 'Turn', () => turn()), button('logic.away', 'Put away', stop));
        },
      };
      return () => { bar = null; };
    },
  });

  const placer = {
    shelf: null,                         // set by wiring.js: the shelf Q opens while a machine is carried in build mode
    get active() { return job !== null; },
    /** Is it carried as a tool of the build mode? */
    get inside() { return inside; },
    start(next) {
      const build = app.tryUse('build');
      if (build?.active) { build.use(TOOL, next); return; }          // also when another one is carried there: that is put away first
      stop();
      take(next);
    },
    stop,

    /** Carries one gadget. */
    gadget(type, data) {
      const def = app.reg.props.get(type);
      if (!def) return;
      this.start({
        title: def.title, wall: def.mount === 'wall', again: true, deep: Math.min(def.size[0], def.size[2]) / 2 + 0.02,
        ghost: p => app.props.ghost(p ? type : null, p && { ...p, data }),
        async commit(p) {
          const thing = { type, x: p.x, y: p.y, z: p.z, yaw: p.yaw, data }, build = app.tryUse('build');
          if (build?.active) { await build.things.place(thing, { label: `Placing: ${def.title}` }); return; }       // it can be taken back there, and it has a sound and a word for every refusal
          await app.props.place(thing);
          app.audio.play('place:metal', { at: [p.x, p.y, p.z] });
          app.fx.burst('place', [p.x, p.y + 0.1, p.z]);
        },
      });
    },
  };
  return placer;
}
