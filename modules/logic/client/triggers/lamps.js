// The lamps of the shelf at the end of a wire (shared/defs/lamps.js). They are things of other modules, with models of their own, so nothing is asked of those:
// a lamp that goes dark gets dark glass in place of what glows and throws no light, and the same back again when it is lit.
// What the server shows of them is { off: true }, and nothing at all for a lamp that has never been switched.
import { STATE } from '../../shared/ports.js';
import { pointOf } from '../gadgets.js';

const GLASS = 0.35;                      // how much of its colour a bulb keeps when it is off

export function lamps(app, tools, steady) {
  const { AdditiveBlending } = app.engine.THREE, dark = new Set(), twins = new WeakMap();        // ids of the lamps that are off; glowing material -> the same without its glow
  const isLamp = prop => !!prop && tools.gadgets.def(prop.type)?.lamp === true;
  const glows = m => { const g = m.isQL && m.uniforms.uGlow.value; return !!g && g.r + g.g + g.b > 0; };

  function twin(m) {
    let t = twins.get(m);
    if (!t) {
      twins.set(m, t = m.clone());
      t.uniforms.uReach = m.uniforms.uReach;             // where the fine world ends, one value for all things
      t.glowPower = 0;
      t.color.multiplyScalar(GLASS);
    }
    return t;
  }
  /** Changes the glass. Only a lamp that goes dark for the first time gets an object of its own for that, all others go on being drawn together. */
  function dress(id) {
    const off = dark.has(id);
    app.props.view(id)?.traverse(o => {
      if (!o.isMesh) return;
      const d = o.userData;
      if (off && !d.lampLit && glows(o.material)) { d.lampLit = o.material; o.material = twin(o.material); } else if (!off && d.lampLit) { o.material = d.lampLit; d.lampLit = null; }
      if (o.material.isQL || o.material.blending !== AdditiveBlending) return;
      if (off && o.visible) { o.visible = false; d.lampHid = true; } else if (!off && d.lampHid) { o.visible = true; d.lampHid = false; }      // a beam in the air
    });
  }
  /** The light it throws, under the name the kernel gave it (client/kernel/props.js). */
  function cast(id) {
    const prop = app.props.get(id), def = prop && app.reg.props.get(prop.type);
    if (def?.light) app.voxels.emitter(`prop:${id}`, dark.has(id) ? null : pointOf(prop, def.light.at ?? [0, def.size[1] * 0.7, 0]), def.light.rgb, { wave: false });
  }
  /** As it was when we came, or when it was put down again: no sound, and the light at once. */
  function settle(id) { steady.forget(id); dress(id); cast(id); }

  app.bus.on('state', ({ key, value }) => {
    if (!key.startsWith(STATE)) return;
    const id = key.slice(STATE.length), off = value?.off === true;
    if (off === dark.has(id)) return;
    const prop = app.props.get(id);
    if (!isLamp(prop)) return;
    if (off) dark.add(id); else dark.delete(id);
    dress(id);
    app.audio.play(off ? 'logic:lamp-off' : 'logic:lamp-on', { at: pointOf(prop, [0, app.reg.props.get(prop.type).size[1] * 0.7, 0]) });
    steady.flip(id, !off, () => cast(id));
  });
  function arrive(prop) { if (tools.gadgets.stateOf(prop.id).off === true && isLamp(prop)) { dark.add(prop.id); settle(prop.id); } }
  app.bus.on('world:enter', () => { dark.clear(); for (const prop of app.props.all()) arrive(prop); });
  app.bus.on('world:leave', () => { for (const id of dark) steady.forget(id); dark.clear(); });
  app.bus.on('prop:add', ({ prop }) => arrive(prop));
  app.bus.on('prop:update', ({ prop }) => { if (dark.has(prop.id)) settle(prop.id); });        // the kernel lights a thing anew that was moved or set
  app.bus.on('prop:remove', ({ prop }) => { dark.delete(prop.id); steady.forget(prop.id); });
}
