// The small line under the upper edge when no race is on: once more, for as long as one sits in the cart or is still about the yard, and how to get out of a cart that stands still. Owner: W14.4.
const LOOK = 200;                            // ms between two looks
const STANDS = 3000, STILL = 0.4;            // ms, and m/s: from here on somebody looks for the door
const LEAVES = 120;                          // metres from the start: whoever is farther away on foot has something else in mind

const RESTS = 800;                           // ms after it was offered: the card may go by itself in the very moment somebody answers it, and "The Mile" on the card is not "again" down here

/** reads(): is there something else to read just now? */
export function createLine(race, { reads }) {
  const { app } = race, { ui, input } = app, { h } = ui;
  let part = null, box = null, drawn = '', next = null, stood = 0;             // next: { label, run, x, z, from: when it may be answered }

  const shut = () => !!race.run || ui.anyOpen() || ui.root.classList.contains('has-banner');
  const mayAgain = () => !!next && !shut();
  function look() {
    const { player } = app, seated = race.drive.active;
    if (next && !seated && Math.hypot(player.x - next.x, player.z - next.z) > LEAVES) next = null;
    stood = seated && !race.run && Math.hypot(player.vx, player.vy, player.vz) < STILL ? stood + LOOK : 0;
    draw(mayAgain(), stood >= STANDS && input.device !== 'touch' && !shut() && !reads() && input.wins('race.leave'));
  }
  const key = id => (input.device === 'touch' ? null : h('kbd', { 'aria-hidden': 'true' }, input.glyph(id)));
  function draw(again, out) {
    const now = again || out ? [again && next.label, out, input.device].join('|') : '';
    if (now === drawn) return;
    drawn = now;
    if (!now) { part?.remove(); part = box = null; return; }
    part ??= ui.hud({ id: 'race.line', slot: 'top', order: 12, mount(el) { el.append(box = h('div.race-line.takes-clicks')); } });
    box.replaceChildren(...[
      again && h('button.small.primary', { type: 'button', onclick: go }, key('race.next'), next.label),
      out && h('button.small.ghost', { type: 'button', onclick: () => race.drive.leave() }, key('race.leave'), 'Get out'),
    ].filter(Boolean));
  }
  function go() { const n = next; if (!mayAgain() || performance.now() < n.from) return; clear(); n.run(); }
  function clear() { next = null; stood = 0; draw(false, false); }

  setInterval(look, LOOK);
  return {
    /** What the card of the result has offered stays here. track: Track. */
    offer(label, track, run) { const g = track.gates[0], at = race.startOf(track) ?? g; next = { label, run, x: at.x, z: at.z, from: performance.now() + RESTS }; },
    get open() { return mayAgain(); },
    go, clear,
  };
}
