// "Go up to it and use it": this notices that somebody did, whatever the thing then does. The server hears only of things that ask it something, and half of
// them open a panel in the browser. The common key counts only while its sign is on the screen, so a press of it is a use; a finger taps the sign itself.
const KEY = 'interact.use', SIGN = '[data-hud="interact"]';

/** fn(id) after every use of something that is no door, id is that of its prompt. Call look() a few times a second; it remembers what the sign was about, for things that are gone once used. */
export function watchUse(app, fn) {
  let was = false, sign = null;

  function isDoor(id) {
    const prop = id.startsWith('prop:') ? app.props.get(id.slice(5)) : null, tags = prop && app.reg.props.get(prop.type)?.tags;
    return !!tags && (tags.includes('door') || tags.includes('portal'));
  }
  function used() {
    const id = app.interact.current()?.id ?? sign;
    if (id && !isDoor(id)) fn(id);
  }
  /** The moment the key goes down. A panel that opens lets go of all keys at once, so every place where that can happen looks before it does. */
  function key() {
    const held = app.input.held(KEY);
    if (held && !was) used();
    was = held;
  }

  addEventListener('keydown', key);
  app.ui.root.addEventListener('click', e => { if (e.target.closest?.(SIGN)) used(); });
  for (const event of ['panel:open', 'dialog:open']) app.bus.on(event, key);
  return { key, look() { sign = app.interact.current()?.id ?? null; } };
}
