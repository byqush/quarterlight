// The plates of the four regulars who have a name: enamel with a lip and a trade, as people of the house wear them everywhere, so nobody takes them for a
// player. Real text over the picture, no draw calls. Not while they fly: nothing is written over the best moment.
const SEEN = 11, BACK = 1.5, CLOSE = 1.3;                // metres from the lens to read one, a little more to lose it again, and too near
const OVER = 0.3;                                        // metres over the head

export function createPlates(club) {
  const { app } = club, { h, root } = app.ui, { THREE, camera } = app.engine, at = new THREE.Vector3(), layer = h('div.layer.is-hud.club-float-layer', { 'aria-hidden': 'true' }), plates = new Map();
  root.prepend(layer);

  function make(f) {
    const el = h('div.club-float-plate', null, h('b', null, f.who.name), h('span', null, f.who.trade)), p = { el, on: false, x: NaN, y: NaN };
    layer.append(el);
    plates.set(f, p);
    return p;
  }
  function show(p, on) { if (p.on !== on) { p.on = on; p.el.classList.toggle('on', on); } }

  return {
    layout(figures) {
      const wide = innerWidth, high = innerHeight;
      for (const f of figures) {
        if (!f.who.name) continue;
        const p = plates.get(f) ?? make(f), { me } = f;
        const d = f.avatar && f.there === 1 ? at.set(f.x, f.y + 1.98 * f.size + OVER, f.z).distanceTo(camera.position) : Infinity;
        if (d > SEEN + (p.on ? BACK : 0) || d < CLOSE || me.act === 'hush' || me.act === 'air') { show(p, false); continue; }
        at.project(camera);
        if (at.z > 1 || Math.abs(at.x) > 1.05 || Math.abs(at.y) > 1.02) { show(p, false); continue; }
        const x = Math.round((at.x + 1) * wide / 2), y = Math.round((1 - at.y) * high / 2);
        if (x !== p.x || y !== p.y) { p.x = x; p.y = y; p.el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%)`; }
        show(p, true);
      }
    },
    dispose() { layer.remove(); plates.clear(); },
  };
}
