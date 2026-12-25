// A world held still: exactly as it is at this moment, to be read in peace while people go on building. Owner: W20.2.
//
// What is saved comes through a line of its own that keeps showing the database as it was when it was opened, however long the reading takes.
// What was built in the last second is not saved yet. It is copied from the open room, which has to happen before the next stroke (see unsaved).
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { deflateRaw } from 'node:zlib';
import { rleEncode } from '../../../shared/protocol.js';

const PAGE = 64;                         // chunks that are read at once
const PATIENCE = 20;                     // ms to wait for another program that holds the file: everybody stands still meanwhile

const pack = promisify(deflateRaw);
const breathe = () => new Promise(done => setImmediate(done));
const keyOf = c => `${c.cx},${c.cy},${c.cz}`;

/** What was built in this room and is not on the disk yet, or null when all of it is. Costs a copy of 64 kB for each chunk that waits. */
export function unsaved(room) {
  const { keeper, voxels } = room;
  if (!keeper.chunks.size && !keeper.props) return null;
  return {
    chunks: [...keeper.chunks].map(i => { const [cx, cy, cz] = voxels.chunkCoords(i); return { cx, cy, cz, cells: room.savedCells(i)?.slice() ?? null }; }),
    props: keeper.props ? JSON.stringify(room.props.saved()) : null,
  };
}

/** file: the live database. fresh: what unsaved() gave in this same moment. -> { read() -> { chunks: [{ cx, cy, cz, data }], props }, close() } */
export function hold(file, world, fresh = null) {
  const db = new DatabaseSync(file, { readOnly: true });
  let open = true;
  const close = () => { if (open) { open = false; db.close(); } };
  let props;
  try {
    db.exec(`PRAGMA busy_timeout = ${PATIENCE}; BEGIN`);
    props = db.prepare('SELECT props FROM world_props WHERE world_id = ?').get(world)?.props ?? '[]';      // the first look decides what this line sees from now on
  } catch (err) { close(); throw err; }

  return {
    async read() {
      try {
        const chunks = new Map(), page = db.prepare('SELECT cx, cy, cz, data FROM world_chunks WHERE world_id = ? AND (cx, cy, cz) > (?, ?, ?) ORDER BY cx, cy, cz LIMIT ?');
        for (let at = [-1, -1, -1]; at;) {
          const rows = page.all(world, ...at, PAGE), end = rows.at(-1);
          for (const c of rows) chunks.set(keyOf(c), c);
          at = rows.length === PAGE ? [end.cx, end.cy, end.cz] : null;
          await breathe();
        }
        for (const { cx, cy, cz, cells } of fresh?.chunks ?? []) {
          if (cells?.some(c => c !== 0)) chunks.set(`${cx},${cy},${cz}`, { cx, cy, cz, data: await pack(rleEncode(cells)) });
          else chunks.delete(`${cx},${cy},${cz}`);
        }
        return { chunks: [...chunks.values()], props: JSON.parse(fresh?.props ?? props) };
      } finally { close(); }
    },
    close,
  };
}
