// What the player holds in the hands, and how much room there is. Style sheets read it from #ui:
//   [data-device=keys | pad | touch]   [data-screen=normal | small]   [data-shape=wide | tall]
// Frozen while the workers build: ask the lead.

const SMALL = '(max-width: 760px), (max-height: 480px)';

export function createDevice(app) {
  const { root } = app.ui, listeners = new Set(), small = matchMedia(SMALL), tall = matchMedia('(orientation: portrait)'), coarse = matchMedia('(pointer: coarse)');
  let kind = '', keyboard = false, frame = 0;

  // A phone says "keys" until somebody touches the picture, and again whenever a page button imitates a key. Only a real key proves a keyboard.
  addEventListener('keydown', e => { if (e.isTrusted && !['input', 'textarea'].includes(document.activeElement?.localName)) keyboard = true; }, true);
  addEventListener('touchstart', () => { keyboard = false; }, { capture: true, passive: true });

  function look() {
    const now = app.input.device === 'keys' && coarse.matches && !keyboard ? 'touch' : app.input.device;
    if (now === kind) return;
    kind = now;
    changed();
  }
  function changed() {
    root.dataset.device = kind;
    root.dataset.screen = small.matches ? 'small' : 'normal';
    root.dataset.shape = tall.matches ? 'tall' : 'wide';
    for (const fn of [...listeners]) try { fn(device); } catch (err) { app.log.error('A listener of the device failed', err); }
  }
  small.addEventListener('change', changed);
  tall.addEventListener('change', changed);
  app.engine.onUpdate(() => { if (frame++ % 12 === 0) look(); }, 700);

  const device = {
    /** 'keys', 'pad' or 'touch' */
    get kind() { return kind; },
    get small() { return small.matches; },
    get tall() { return tall.matches; },
    /** Calls fn(device) after every change, with now = true also at once. Returns a function that ends it. */
    on(fn, now = false) { listeners.add(fn); if (now) fn(device); return () => listeners.delete(fn); },
  };
  look();
  return device;
}
