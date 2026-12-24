// The High Board: who holds the most quarters on this server, written into the state of every room of the city. Owner: W13.1.
import { CITY, MARK, PROP } from '../../shared/ids.js';
import { BOARD, PLACES } from '../../shared/defs/journal.js';

const PAUSE_MS = 1000;                 // between two looks at the table, however much happens
const OFF_WALL = 0.05;                 // metres in front of the slate, so that the chalk behind it does not come through

export function createBoard(hunt) {
  const { k, engine } = hunt, rooms = new Set();
  let rows = [], said = '', resting = false, stale = false;

  function read() {
    rows = engine.leaders(PLACES).map(l => ({ initials: l.initials, name: l.name, quarters: l.quarters, finale: l.finale !== null }));
    const now = JSON.stringify(rows);
    if (now === said) return;
    said = now;
    for (const room of rooms) room.state.set(BOARD, rows);
  }
  /** Something may be different. The first look is taken at once, the next one a second later at the earliest. */
  function look() {
    if (resting) { stale = true; return; }
    resting = true;
    stale = false;
    read();
    k.after(PAUSE_MS, () => { resting = false; if (stale) look(); });
  }

  function hang(room) {
    if (!hunt.inWorld(room, CITY) || rooms.has(room)) return;
    rooms.add(room);
    room.state.set(BOARD, rows);
    const m = room.world.marks[MARK.board]?.[0];
    if (!m || room.props.all(PROP.board).length) return;
    const yaw = m.data?.yaw ?? 0;
    room.props.add({ type: PROP.board, x: m.x + Math.sin(yaw) * OFF_WALL, y: m.y, z: m.z + Math.cos(yaw) * OFF_WALL, yaw }, { save: false });
  }

  k.bus.on('room:open', ({ room }) => hang(room));
  k.bus.on('room:close', ({ room }) => rooms.delete(room));
  engine.onChange((_, kind) => { if (kind === 'quarter' || kind === 'finale' || kind === 'gone') look(); });
  k.bus.on('user:update', ({ patch }) => { if (!patch || 'name' in patch || 'initials' in patch) look(); });

  return { start() { read(); for (const room of k.rooms.all()) hang(room); } };
}
