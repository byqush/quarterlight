// The little that animals and passers-by need from a server: the grain box, what stands in the city, and which doors lead to which. Owner: W19.4.
// Nothing here ever says where a bird or a passer-by is. Every browser works that out from the clock.
import { PROP } from '../shared/ids.js';
import { WAYS } from '../shared/defs/life.js';

const AGAIN_MS = 1500;                        // between two handfuls that everybody is told about
const DOOR = 'hub:door', REACH = 128;          // the door leaves of the city, and metres from its middle that count
const DOORS = 40, MOST = 20;                  // doors and ways that are kept
const NEAR = 24, FAR = 74, APART = 9;         // metres between the two ends of a way, and between two doors
const LONGEST = 1.7;                          // a way with more detour than this is left alone
const LATER = 9000, PAUSE = 400;              // ms: whoever has just arrived has better things to wait for, and the people of the city ask for their ways first

/** Doors people can come out of, as [x, y, z, yaw] of the step before them, the nearest to the middle of the city first: that is where people stand and look. */
export function doorsOf(room) {
  const [sx, , sz] = room.voxels.size, cx = sx / 2, cz = sz / 2, away = d => Math.hypot(d[0] - cx, d[2] - cz), out = [];
  for (const p of room.props.all(DOOR)) out.push([p.x + Math.sin(p.yaw) * 0.75, p.y, p.z + Math.cos(p.yaw) * 0.75, p.yaw]);
  return out.filter(d => away(d) < REACH).sort((a, b) => away(a) - away(b)).reduce((kept, d) => { if (kept.length < DOORS && kept.every(o => flat(o, d) >= APART)) kept.push(d); return kept; }, []);
}

const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const lengthOf = p => p.reduce((sum, q, i) => (i ? sum + flat(p[i - 1], q) : 0), 0);

/** Pairs of doors that are neither next to each other nor a walk of minutes, spread over the city. */
export function pairs(doors) {
  const out = [], used = new Map();
  for (const a of doors) {
    if ((used.get(a) ?? 0) > 0) continue;
    const b = doors.filter(d => d !== a && (used.get(d) ?? 0) < 2 && flat(a, d) >= NEAR && flat(a, d) <= FAR).sort((p, q) => (used.get(p) ?? 0) - (used.get(q) ?? 0) || flat(a, p) - flat(a, q))[0];
    if (!b) continue;
    for (const d of [a, b]) used.set(d, (used.get(d) ?? 0) + 1);
    out.push([a, b]);
  }
  return out;
}

export function create(folk) {
  const { k } = folk, thrown = new Map(), busy = new WeakSet();              // thrown: prop id -> when everybody was last told

  k.props.handle(PROP.grain, {
    use(room, prop) {
      const now = k.now();
      if (now - (thrown.get(prop.id) ?? 0) >= AGAIN_MS) { thrown.set(prop.id, now); room.props.update(prop.id, { data: { ...prop.data, thrown: now } }); }
      return {};
    },
    remove(room, prop) { thrown.delete(prop.id); },
  });
  k.bus.on('room:close', ({ room }) => { for (const p of room.props.all(PROP.grain)) thrown.delete(p.id); });

  /** Which doors lead to which. Asked once per room, when the first player is there; the answer lies in the state of the room for every browser. */
  async function survey(room) {
    if (busy.has(room)) return;
    busy.add(room);
    const breath = ms => new Promise(done => k.after(ms, done));
    await breath(LATER);
    if (room.closed) return;
    const doors = doorsOf(room);
    const ways = [];
    for (const [a, b] of pairs(doors)) {
      if (ways.length >= MOST || room.closed) break;
      await breath(PAUSE);
      const p = await folk.street?.route?.(room, a.slice(0, 3), b.slice(0, 3));
      if (!p || p.length < 2 || lengthOf(p) > flat(a, b) * LONGEST + 12) continue;
      ways.push({ p });
      if (!room.closed && (ways.length === 4 || ways.length % 5 === 0)) room.state.set(WAYS, { doors, ways: [...ways] });
    }
    if (!room.closed) room.state.set(WAYS, { doors, ways });
  }

  /** A free place on the ground near a point, or the point itself. */
  const settle = (room, x, y, z) => { const p = folk.street?.ways?.ground?.(room)?.settle?.([x, y, z]); return p ? { x: p[0], y: p[1], z: p[2] } : { x, y, z }; };

  function furnish(room) {
    const pell = folk.mark(room.world, 'folk-pigeon-keeper'), cook = folk.mark(room.world, 'folk-noodle-cook'), look = folk.mark(room.world, 'lookout'), juno = folk.mark(room.world, 'folk-flower-seller');
    if (pell) {
      const s = Math.sin(pell.yaw), c = Math.cos(pell.yaw), from = (side, out) => ({ x: pell.x + c * side + s * out, y: pell.y, z: pell.z - s * side + c * out });
      folk.place(room, PROP.grain, { ...from(-1.35, 0.35), yaw: pell.yaw });
      const f = from(0.5, 3.1);
      folk.place(room, PROP.pigeons, { ...settle(room, f.x, f.y, f.z), yaw: pell.yaw }, { count: 14, reach: 3.2 });
    }
    if (cook) {
      const s = Math.sin(cook.yaw), c = Math.cos(cook.yaw);
      folk.place(room, PROP.cat, { ...settle(room, cook.x + c * 2.6 + s * 0.8, cook.y, cook.z - s * 2.6 + c * 0.8), yaw: cook.yaw }, { coat: 'ginger', cushion: '#1f7a72', reach: 7 });
    }
    if (look) folk.place(room, PROP.cat, { ...settle(room, look.x + 5, look.y, look.z - 9), yaw: 1.2 }, { coat: 'ink', cushion: '#a8325a', reach: 8 });
    if (juno) {                                                           // before her feet, a little aside, where the pavement has slabs
      const s = Math.sin(juno.yaw), c = Math.cos(juno.yaw);
      folk.place(room, PROP.crack, { x: juno.x + s * 1.25 - c * 0.55, y: juno.y, z: juno.z + c * 1.25 + s * 0.55, yaw: juno.yaw });
    }
  }

  k.bus.on('room:open', ({ room }) => { if (folk.isCity(room)) furnish(room); });
  k.bus.on('room:join', ({ room }) => { if (folk.isCity(room)) survey(room).catch(err => k.log.error('The passers-by found no ways', err)); });

  return { survey };
}
