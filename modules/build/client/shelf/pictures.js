// Pictures of blocks and things, made only for tiles that can be seen, a few milliseconds per frame, so that the shelf never stutters.
const AHEAD = '160px 0px';             // tiles this far outside of the visible part are already prepared
const SPEND = 5;                       // ms per frame

export function createPictures(app, root) {
  const waiting = new Map(), wanted = new Map();       // img -> { kind, def }: not seen yet, and seen but not drawn yet
  let frame = 0;

  const eye = new IntersectionObserver(all => {
    for (const { target, isIntersecting } of all) {
      const what = waiting.get(target);
      if (!what) continue;
      if (isIntersecting) wanted.set(target, what); else wanted.delete(target);              // scrolled past before its turn came
    }
    if (wanted.size && !frame) frame = requestAnimationFrame(work);
  }, { root, rootMargin: AHEAD });

  function work() {
    frame = 0;
    const until = performance.now() + SPEND;
    for (const [img, { kind, def }] of wanted) {
      wanted.delete(img);
      waiting.delete(img);
      eye.unobserve(img);
      if (!img.isConnected) continue;
      if (kind === 'prop') app.props.picture(def.id).then(url => { img.src = url; img.classList.add('is-drawn'); });
      else { img.src = app.voxels.icon(def.num, 0); img.classList.add('is-drawn'); }
      if (performance.now() > until) break;
    }
    if (wanted.size) frame = requestAnimationFrame(work);
  }

  return {
    /** Gives an <img> its picture as soon as it comes into view. */
    add(img, kind, def) { waiting.set(img, { kind, def }); eye.observe(img); },
    /** Forgets tiles that were taken away before anybody saw them. */
    drop(img) { waiting.delete(img); wanted.delete(img); eye.unobserve(img); },
    get left() { return wanted.size; },
    stop() { cancelAnimationFrame(frame); frame = 0; },
    resume() { if (wanted.size && !frame) frame = requestAnimationFrame(work); },
  };
}
