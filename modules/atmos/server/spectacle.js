// What every world sees at once, and the batteries of rockets that a room sees. The server only says what begins when, with a seed; the pictures are
// made by shared/shows.js in every browser. Owner: W02.4.
import { KINDS, LEAD_MS, TELL, TEXT } from '../shared/messages.js';
import { BATTERY, GADGET } from '../shared/props.js';
import { batteryShots, lasts } from '../shared/shows.js';

const BREATH_MS = 900;                       // the sky of the world is itself again for a moment between two spectacles
const PATIENCE_MS = { ignite: 20000, fireworks: 90000 };   // what belongs to a moment is not shown long after it
const WAITING = 24;                          // more than this never wait
const COOL_MS = 5000;                        // a battery rests after its last spark
const AT_ONCE = 6;                           // batteries that may burn in one room at the same time
const ROOF = 48;                             // metres above a battery that must be open

const CONTROL = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]+/g;
const newSeed = () => 1 + Math.floor(Math.random() * (2 ** 31 - 2));

/** Whatever a caller calls a text, in one line that is not too long. */
function words(value, max) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const letters = [...String(value).slice(0, 1000).replace(CONTROL, ' ').replace(/\s+/g, ' ').trim()];
  return letters.length <= max ? letters.join('') : `${letters.slice(0, max - 1).join('').trimEnd()}…`;
}
const colour = (value, otherwise) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : otherwise);

export function createSpectacle(k) {
  const waiting = [], over = {};             // over: kind -> when its last one ended
  let running = null;

  const now = () => (running && k.now() < running.at + running.ms ? running : null);

  function begin(show) {
    running = Object.freeze({ ...show, at: k.now() + LEAD_MS });
    over[show.kind] = running.at + running.ms;
    k.after(LEAD_MS + show.ms + BREATH_MS, () => { running = null; if (waiting.length) begin(waiting.shift()); });
    k.net.toAll(TELL.show, running);
  }

  /** Ms until a new one of this rank would begin. */
  function delay(rank) {
    if (!running) return 0;
    let ms = running.at + running.ms + BREATH_MS - k.now();
    for (const w of waiting) if (KINDS[w.kind].rank >= rank) ms += LEAD_MS + w.ms + BREATH_MS;
    return ms;
  }

  /** Only the kind has to be right: it is written in code. Name, text and colour may come from people and are made to fit. */
  function spectacle(kind, opts) {
    if (typeof kind !== 'string' || !Object.hasOwn(KINDS, kind)) throw new Error(`There is no spectacle called "${String(kind)}". There are ${Object.keys(KINDS).join(', ')}`);
    const def = KINDS[kind], { color, name, text } = opts ?? {};
    if (def.gap > 0 && (running?.kind === kind || waiting.some(w => w.kind === kind) || k.now() < (over[kind] ?? -Infinity) + def.gap)) return false;
    if (waiting.length >= WAITING || delay(def.rank) > (PATIENCE_MS[kind] ?? Infinity)) return false;
    const show = { id: k.uid('show'), kind, color: colour(color, def.color), name: words(name, TEXT.name), text: words(text, TEXT.text), ms: def.ms, seed: newSeed() };
    if (!running) { begin(show); return true; }
    const at = waiting.findIndex(w => KINDS[w.kind].rank < def.rank);
    waiting.splice(at < 0 ? waiting.length : at, 0, show);
    return true;
  }

  const catchUp = ({ room, player }) => {
    const show = now();
    if (show) player.send(TELL.show, show);
    for (const b of burning(room)) player.send(TELL.rockets, b.told);
  };
  k.bus.on('room:join', catchUp);
  k.bus.on('room:back', catchUp);

  // ── batteries ───────────────────────────────────────────────────────────
  /** prop id -> { told, ends, cold } of this room, without those that have cooled down. */
  function lit(room) {
    const map = room.data.atmosBatteries ??= new Map();
    for (const [id, b] of map) if (k.now() >= b.cold) map.delete(id);
    return map;
  }
  function burning(room) {
    if (!room.data.atmosBatteries) return [];
    return [...lit(room).values()].filter(b => k.now() < b.ends);
  }

  /** Lights a battery. Answers null, or in one sentence why not. */
  function light(room, prop) {
    const map = lit(room), before = map.get(prop.id);
    if (before) {
      const wait = Math.max(1, Math.ceil((before.cold - k.now()) / 1000));
      return k.now() < before.ends ? 'It is burning already. Step back and look up!' : `It is still hot. Give it ${wait} more second${wait === 1 ? '' : 's'}.`;
    }
    if (burning(room).length >= AT_ONCE) return 'The sky is full of rockets. Wait a moment.';
    if (room.voxels.raycast([prop.x, prop.y + 0.9, prop.z], [0, 1, 0], ROOF)) return 'There is something above it. Put it under the open sky.';
    const { color, shape, count } = prop.data, seed = newSeed(), told = { prop: prop.id, at: k.now() + LEAD_MS, seed, color, shape, count };
    const ends = told.at + lasts(batteryShots(seed, shape, color, count));
    map.set(prop.id, { told, ends, cold: ends + COOL_MS });
    room.send(TELL.rockets, told);
    return null;
  }

  k.props.handle(BATTERY, {
    use(room, prop) {
      const refused = light(room, prop);
      if (refused) k.fail(refused);
      return {};
    },
  });

  // A wire can light it as well, when the squad of the machines is there. Its service exists once every module has been set up.
  k.reg.kind('gadgets').add(GADGET);
  k.bus.once('server:ready', () => { k.tryUse('logic')?.gadget(BATTERY, { input(g) { light(g.room, g.prop); } }); });

  return { spectacle, now };
}
