// The small sign that says how large a box is. It hangs under the edge of the box that is nearest to the eye and stays readable in front of anything.
const TOP = 56, BOTTOM = 0.72;        // it never leaves this part of the window: px, share of the height (the bar begins below)

const NONE = {};

export function createLabel(app) {
  const { h } = app.ui, { camera, THREE } = app.engine, at = new THREE.Vector3();
  const size = h('b'), note = h('span'), el = h('div.build-sel-label', { hidden: true, 'aria-hidden': 'true' }, size, note);
  let shown = false, words = '', x = NaN, y = NaN;
  app.ui.root.append(el);
  app.bus.on('ui:hidden', ({ hidden }) => el.classList.toggle('is-away', hidden));

  const nearest = (lo, hi, c) => Math.min(hi, Math.max(lo, c));

  return {
    /** Once per frame while there is something to say. lo and hi: corners in metres. tone: 'sky', 'teal', 'rose' or 'paper'.
     * aside: leaves the middle free, where an arrow points down. pin: when the edge is out of sight, it goes below the crosshair instead of away. */
    show(lo, hi, text, more = '', tone = 'sky', { aside = false, pin = false } = NONE) {
      const next = `${text}|${more}|${tone}|${aside}`;
      if (next !== words) { words = next; size.textContent = text; note.textContent = more; note.hidden = !more; el.dataset.tone = tone; el.classList.toggle('is-aside', aside); }
      const c = camera.position, dx = Math.max(lo[0] - c.x, 0, c.x - hi[0]), dz = Math.max(lo[2] - c.z, 0, c.z - hi[2]);
      // The middle of the lower edge that faces the eye: the arrows sit in the middle of the faces, and below the box there is mostly floor.
      if (dx > dz) at.set(nearest(lo[0], hi[0], c.x), lo[1], (lo[2] + hi[2]) / 2); else at.set((lo[0] + hi[0]) / 2, lo[1], dz > 0 ? nearest(lo[2], hi[2], c.z) : (lo[2] + hi[2]) / 2);
      at.project(camera);
      const near = at.z < 1 && Math.abs(at.x) < 1.6 && Math.abs(at.y) < 2.2, on = near || pin;
      if (!near) at.set(0, -0.16, 0);
      if (on !== shown) { shown = on; el.hidden = !on; }
      if (!on) return;
      const px = Math.round((at.x + 1) * innerWidth / 2), py = Math.round(Math.min(innerHeight * BOTTOM, Math.max(TOP, (1 - at.y) * innerHeight / 2 + 12)));
      if (px !== x || py !== y) { x = px; y = py; el.style.transform = `translate(clamp(0.6rem,calc(${px}px + var(--shift, -50%)),calc(100vw - 100% - 0.6rem - var(--build-right, 0px))),${py}px)`; }
    },
    hide() { if (shown) { shown = false; el.hidden = true; } },
  };
}
