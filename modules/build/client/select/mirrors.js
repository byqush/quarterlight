// Symmetry: planes of light in the world. While they stand, everything that is built appears on their other side as well.
import { SYMMETRIES, reflector, snapCentre, splits } from '../../shared/transform.js';
import { FAR, TONE } from '../../shared/ids.js';

const REACH = 20, HIGH = 9;            // metres a plane is seen to each side of its centre, and upwards; it works in the whole world
const NAMES = { x: 'One mirror', z: 'One mirror', xz: 'Two mirrors', turn: 'Four round a centre' };
const TIMES = { x: 'twice', z: 'twice', xz: 'four times', turn: 'four times, turned' };

/** A soft sheet of light: strongest at the ground in the middle, gone at its edges. */
function sheet(THREE) {
  const w = 256, h = 128, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), image = ctx.createImageData(canvas.width = w, canvas.height = h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const side = 1 - Math.abs((x + 0.5) / w * 2 - 1), low = (y + 0.5) / h, i = (y * w + x) * 4;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
    image.data[i + 3] = 255 * Math.min(1, side * 1.8) * (0.1 + 0.9 * low * low) * Math.min(1, low * 4);
  }
  ctx.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createMirrors(app, core, label) {
  const { aim, frames } = core, { THREE, scene } = app.engine, group = new THREE.Group(), box = { min: [0, 0, 0], max: [0, 0, 0] }, lo = [0, 0, 0], hi = [0, 0, 0];
  let on = null, kind = 'x', chosen = false, floor = 0, planes = null;
  group.name = 'build mirrors';
  group.visible = false;
  scene.add(group);

  function build() {
    const mat = app.engine.material({ color: TONE.paper, glow: true, glowPower: 0.35, map: sheet(THREE), opacity: 0.27, transparent: true, side: THREE.DoubleSide }), geo = new THREE.PlaneGeometry(REACH * 2, HIGH).translate(0, HIGH / 2, 0);
    mat.depthWrite = false;
    planes = ['x', 'z'].map(axis => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 6;
      mesh.rotation.y = axis === 'x' ? Math.PI / 2 : 0;           // the plane that swaps x runs along z
      group.add(mesh);
      return mesh;
    });
  }

  /** The line in which a mirror meets the ground, as a frame without thickness. */
  function line(id, axis, a, b, y, long, high) {
    const x = a / 2, z = b / 2;
    box.min[0] = axis === 'x' ? x : x - long; box.max[0] = axis === 'x' ? x : x + long;
    box.min[2] = axis === 'x' ? z - long : z; box.max[2] = axis === 'x' ? z + long : z;
    box.min[1] = y; box.max[1] = y + high;
    frames.set(id, box, { color: TONE.paper, exact: true, width: 0.8 });
  }
  const has = (k, axis) => k === axis || k === 'xz' || k === 'turn';

  function draw() {
    const seen = !!on && core.active;
    if (seen && !planes) build();
    group.visible = seen;
    for (const [i, axis] of ['x', 'z'].entries()) {
      const plane = seen && has(on.kind, axis);
      if (planes) planes[i].visible = plane;
      if (plane) line(`select.mirror.${axis}`, axis, on.a, on.b, floor, REACH * 0.75, 0); else frames.set(`select.mirror.${axis}`, null);
    }
    if (seen) group.position.set(on.a / 2, floor, on.b / 2);
  }

  function set(next) {
    on = next;
    core.symmetry = on && app.voxels.world ? reflector(on, app.voxels.world.size) : null;
    draw();
    news();
    for (const fn of watchers) fn();
  }
  const watchers = new Set(), news = () => app.bus.emit('build:selection', { box: core.selection });      // the line with the keys is written anew
  const snap = () => ({ kind, ...snapCentre(kind, aim.point[0], aim.point[2], app.voxels.world.size) });

  app.bus.on('build:mode', draw);
  app.bus.on('world:leave', () => { if (on) set(null); chosen = false; });

  core.addTool({
    id: 'symmetry', title: 'Symmetry', icon: 'flip-horizontal-2', order: 35, through: true, glass: { hold: 'carry', tells: () => 'Tap where the mirror shall stand.' },
    enter() { if (on) kind = on.kind; else if (!chosen) kind = Math.abs(aim.dir[0]) > Math.abs(aim.dir[2]) ? 'z' : 'x'; },
    exit() { frames.set('select.aim.x', null); frames.set('select.aim.z', null); label.hide(); },
    frame() {
      const show = aim.kind !== 'none' && aim.inside;
      let a = 0, b = 0, y = 0;
      if (show) { ({ a, b } = snap()); y = aim.normal[1] > 0 ? aim.point[1] : aim.at[1]; }
      for (const axis of ['x', 'z']) if (show && has(kind, axis)) line(`select.aim.${axis}`, axis, a, b, y, 1.5, 3); else frames.set(`select.aim.${axis}`, null);
      if (!show) { label.hide(); return; }
      lo[0] = lo[2] = hi[0] = hi[2] = 0;
      lo[0] = hi[0] = a / 2; lo[2] = hi[2] = b / 2; lo[1] = y; hi[1] = y + 3;
      label.show(lo, hi, NAMES[kind], splits({ kind, a, b }) ? 'through the middle of a block' : 'between two blocks', 'paper');
    },
    pointer(e) {
      if (!e.down) return;
      if (e.button === 'alt') {
        if (!on) { core.say('No mirror stands here yet.'); return; }
        set(null);
        app.audio.play('ui:close');
        app.ui.toast('The mirrors are gone. What you build now appears only once.');
      } else if (e.button === 'main' && !(aim.kind !== 'none' && aim.inside)) core.say(aim.kind === 'none' ? FAR.place : FAR.edge);
      else if (e.button === 'main') {
        const first = !on;
        floor = aim.normal[1] > 0 ? aim.point[1] : aim.at[1];
        set(snap());
        app.audio.play('ui:confirm');
        if (first) app.ui.toast(`Everything you build now appears ${TIMES[kind]}. Take a block and try it.`, { kind: 'good' });
      } else if (e.button === 'pick') core.pick?.();
    },
    key(name, down) {
      if (name !== 'turn' && name !== 'turnBack' && name !== 'extra') return false;
      if (!down) return true;
      kind = SYMMETRIES[(SYMMETRIES.indexOf(kind) + (name === 'turnBack' ? 3 : 1)) % SYMMETRIES.length];
      chosen = true;
      app.audio.play('ui:tab');
      if (on) set({ kind, ...snapCentre(kind, on.a / 2, on.b / 2, app.voxels.world.size) }); else news();
      return true;
    },
    hud: () => [
      { keys: ['build.main'], text: on ? 'Move the centre' : 'Set the centre', press: 'build.main' }, { keys: ['build.turn'], text: kind === 'x' ? 'Turn the mirror' : `Next: ${NAMES[SYMMETRIES[(SYMMETRIES.indexOf(kind) + 1) % 4]]}`, press: 'build.turn' },
      ...(on ? [{ keys: ['build.alt'], text: 'End it', press: 'build.alt' }] : []),
    ],
  });

  // A reminder on the screen, because mirrors that somebody forgot are a riddle.
  app.ui.hud({
    id: 'build.symmetry', slot: 'right', order: 20, modes: ['build'],
    mount(el) {
      const { h, icon } = app.ui, name = h('b'), text = h('span'), sign = h('div.build-sel-sign', { hidden: true }, icon('flip-horizontal-2'), h('div', null, name, text));
      el.append(sign);
      const fresh = () => { sign.hidden = !on; if (on) { name.textContent = NAMES[on.kind]; text.textContent = `Everything appears ${TIMES[on.kind]}`; } };
      watchers.add(fresh);
      fresh();
      return () => watchers.delete(fresh);
    },
  });

  return { get on() { return on; }, off() { if (on) set(null); } };
}
