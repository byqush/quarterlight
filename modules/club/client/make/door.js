// What comes through a door that leads into the Float: the kick of the track that plays inside, on its beat, dull from the street and clear only
// right in front of it. It follows the evening in there: thinner before the Drop, a heartbeat, one breath of silence.
import { SLUG } from '../../shared/ids.js';
import { BEAT_MS, evening } from '../../shared/drop.js';
import { EPOCH } from '../../shared/beat.js';
import { Runner } from './player.js';

const DOOR = 'core:portal';
const FAR = 46, CLOSE = 13;                          // metres, as in sounds.js
const LOOK_MS = 700;                                 // which door is the nearest changes slowly

/** How hard the kick of beat n comes through: a function of the evening alone. */
export function thump(part, beat) {
  if (part === 'hush') return 0;
  if (part === 'heart') return beat % 2 ? 0 : 0.8;
  if (part === 'thin') return 0.55;
  if (part === 'float') return beat % 4 === 0 ? 0.7 : 0.35;
  return 1;
}

export function createDoor(club, player) {
  const { app } = club, runner = new Runner(), state = {}, spot = [0, 0, 0];
  let door = null, looked = -1e9, stop = null, gain = 0;

  function look(now) {
    if (now - looked < LOOK_MS && now >= looked) return;
    looked = now;
    door = null;
    let best = FAR * FAR;
    for (const p of app.props.all(DOOR)) {
      if (p.data.world !== SLUG) continue;
      const d = (p.x - app.player.x) ** 2 + (p.y - app.player.y) ** 2 + (p.z - app.player.z) ** 2;
      if (d < best) { best = d; door = p; }
    }
    gain = door ? 1 : 0;
    if (door) { spot[0] = door.x; spot[1] = door.y + 1.8; spot[2] = door.z; }
  }
  function play(n, when) {
    const { part, beat } = evening(when + 1, 0, state), k = thump(part, beat) * gain;
    if (!k) return;
    app.audio.play('club:thump', { when, at: spot, volume: k });
    if (Math.hypot(spot[0] - app.player.x, spot[2] - app.player.z) < CLOSE) app.audio.play('club:thump-near', { when, at: spot, volume: k });
  }
  function pump(now, ahead) {
    look(now);
    if (!door) { runner.next = null; return; }
    runner.run(now, ahead, BEAT_MS, EPOCH, 'thump', play);
  }
  /** Only a world that has such a door listens for it; doors can be put up and taken down at any time. */
  function check() {
    const wanted = !club.inFloat() && app.props.all(DOOR).some(p => p.data.world === SLUG);
    looked = -1e9;
    if (wanted && !stop) stop = player.also(pump);
    if (!wanted && stop) { stop(); stop = null; door = null; }
  }
  const mine = ({ prop }) => { if (prop.type === DOOR) check(); };
  app.bus.on('world:enter', check);
  app.bus.on('prop:add', mine); app.bus.on('prop:update', mine); app.bus.on('prop:remove', ({ prop }) => { if (prop.type === DOOR) queueMicrotask(check); });
  app.bus.on('world:leave', () => { stop?.(); stop = null; door = null; });
  return { get door() { return door; } };
}
