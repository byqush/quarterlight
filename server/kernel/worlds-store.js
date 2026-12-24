// Everything about worlds that lives in the database: the worlds themselves, their blocks and props, members, saved states and visits.
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { CHUNK_CELLS } from '../../shared/constants.js';
import { rleEncode, rleDecode } from '../../shared/protocol.js';
import { GLOW_DAYS } from './worlds-rules.js';

export const MAX_SNAPSHOTS = 20;

const STEPS = [
  `CREATE TABLE worlds (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, blurb TEXT NOT NULL, owner_id TEXT, template TEXT NOT NULL, version INTEGER NOT NULL,
    seed INTEGER NOT NULL, size TEXT NOT NULL, env TEXT NOT NULL, rules TEXT NOT NULL, spawn TEXT NOT NULL, marks TEXT NOT NULL, visibility TEXT NOT NULL, system INTEGER NOT NULL,
    tags TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, visits INTEGER NOT NULL DEFAULT 0) STRICT`,
  'CREATE TABLE world_members (world_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (world_id, user_id)) STRICT, WITHOUT ROWID',
  'CREATE TABLE world_chunks (world_id TEXT NOT NULL, cx INTEGER NOT NULL, cy INTEGER NOT NULL, cz INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (world_id, cx, cy, cz)) STRICT',
  'CREATE TABLE world_props (world_id TEXT PRIMARY KEY, props TEXT NOT NULL) STRICT',
  `CREATE TABLE world_snapshots (id TEXT PRIMARY KEY, world_id TEXT NOT NULL, label TEXT NOT NULL, created INTEGER NOT NULL, size TEXT NOT NULL, spawn TEXT NOT NULL,
    marks TEXT NOT NULL, props TEXT NOT NULL) STRICT`,
  'CREATE INDEX world_snapshots_world ON world_snapshots (world_id, created)',
  'CREATE TABLE world_snapshot_chunks (snapshot_id TEXT NOT NULL, cx INTEGER NOT NULL, cy INTEGER NOT NULL, cz INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (snapshot_id, cx, cy, cz)) STRICT',
  'CREATE TABLE world_visits (world_id TEXT NOT NULL, day INTEGER NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (world_id, day, user_id)) STRICT, WITHOUT ROWID',
];

const JSON_COLUMNS = ['size', 'env', 'rules', 'spawn', 'marks', 'tags'];
const COLUMNS = { ownerId: 'owner_id' };                  // names that differ from the World object

const breathe = () => new Promise(done => setImmediate(done));

/** Cells of a chunk as they are stored: run-length pairs, deflated. */
export const packCells = cells => deflateRawSync(rleEncode(cells));
export function unpackCells(data) {
  const bytes = inflateRawSync(data, { maxOutputLength: CHUNK_CELLS * 4 });
  return rleDecode(new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
}

export function createWorldStore({ db, log }) {
  db.migrate(STEPS);

  function toWorld(row) {
    const world = { ...row, ownerId: row.owner_id, system: row.system === 1 };
    delete world.owner_id;
    for (const key of JSON_COLUMNS) world[key] = JSON.parse(row[key]);
    return world;
  }
  const toValue = (key, value) => (JSON_COLUMNS.includes(key) ? JSON.stringify(value) : value);

  function writeChunks(worldId, chunks) {
    for (const c of chunks) {
      if (c.data) db.run('INSERT INTO world_chunks VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET data = excluded.data', worldId, c.cx, c.cy, c.cz, c.data);
      else db.run('DELETE FROM world_chunks WHERE world_id = ? AND cx = ? AND cy = ? AND cz = ?', worldId, c.cx, c.cy, c.cz);
    }
  }
  const writeProps = (worldId, text) => db.run('INSERT INTO world_props VALUES (?, ?) ON CONFLICT DO UPDATE SET props = excluded.props', worldId, text);
  const propsText = worldId => db.get('SELECT props FROM world_props WHERE world_id = ?', worldId)?.props ?? '[]';
  const dropSnapshot = id => {
    db.run('DELETE FROM world_snapshot_chunks WHERE snapshot_id = ?', id);
    db.run('DELETE FROM world_snapshots WHERE id = ?', id);
  };

  return {
    // ── worlds ──
    all: () => db.all('SELECT * FROM worlds').map(toWorld),
    /** A new world with everything in it. row holds the stored fields of a World and its template version. */
    insert(row, chunks, props) {
      db.tx(() => {
        const keys = Object.keys(row);
        db.run(`INSERT INTO worlds (${keys.map(k => COLUMNS[k] ?? k).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...keys.map(k => toValue(k, row[k])));
        writeChunks(row.id, chunks);
        writeProps(row.id, JSON.stringify(props));
      });
    },
    /** Exchanges the whole content, for a system world whose template has a new version. */
    rebuild(id, fields, chunks, props) {
      db.tx(() => {
        this.update(id, fields);
        db.run('DELETE FROM world_chunks WHERE world_id = ?', id);
        writeChunks(id, chunks);
        writeProps(id, JSON.stringify(props));
      });
    },
    update(id, fields) {
      const keys = Object.keys(fields);
      if (keys.length) db.run(`UPDATE worlds SET ${keys.map(k => `${COLUMNS[k] ?? k} = ?`).join(', ')} WHERE id = ?`, ...keys.map(k => toValue(k, fields[k])), id);
    },
    remove(id) {
      db.tx(() => {
        for (const { id: snap } of db.all('SELECT id FROM world_snapshots WHERE world_id = ?', id)) dropSnapshot(snap);
        for (const table of ['world_chunks', 'world_props', 'world_members', 'world_visits']) db.run(`DELETE FROM ${table} WHERE world_id = ?`, id);
        db.run('DELETE FROM worlds WHERE id = ?', id);
      });
    },

    // ── content ──
    /** Fills an empty VoxelWorld. Pauses now and then, so opening a large world does not hold up the others. */
    async loadChunks(id, voxels) {
      const rows = db.all('SELECT cx, cy, cz, data FROM world_chunks WHERE world_id = ?', id);
      let since = performance.now();
      for (const { cx, cy, cz, data } of rows) {
        try { voxels.setChunk(cx, cy, cz, unpackCells(data), 1); }
        catch (err) { log.error(`chunk ${cx},${cy},${cz} of world ${id} cannot be read and stays empty:`, err); }
        if (performance.now() - since > 5) { await breathe(); since = performance.now(); }
      }
    },
    /** The chunks as they are stored: data is run-length pairs (shared/protocol.js), deflated. */
    chunks: (id, { after = null, limit = -1 } = {}) => (after
      ? db.all('SELECT cx, cy, cz, data FROM world_chunks WHERE world_id = ? AND (cx, cy, cz) > (?, ?, ?) ORDER BY cx, cy, cz LIMIT ?', id, ...after, limit)
      : db.all('SELECT cx, cy, cz, data FROM world_chunks WHERE world_id = ? ORDER BY cx, cy, cz LIMIT ?', id, limit)).map(c => ({ ...c })),
    /** chunks: [{ cx, cy, cz, cells }], cells null or empty deletes the chunk. */
    saveChunks(id, chunks) {
      const packed = chunks.map(({ cx, cy, cz, cells }) => ({ cx, cy, cz, data: cells?.some(c => c !== 0) ? packCells(cells) : null }));
      db.tx(() => writeChunks(id, packed));
    },
    props: id => JSON.parse(propsText(id)),
    saveProps: (id, props) => writeProps(id, JSON.stringify(props)),

    // ── members ──
    members: id => db.all('SELECT user_id AS userId, role FROM world_members WHERE world_id = ? ORDER BY user_id', id).map(r => ({ ...r })),
    setMember(id, userId, role) {
      if (role) db.run('INSERT INTO world_members VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET role = excluded.role', id, userId, role);
      else db.run('DELETE FROM world_members WHERE world_id = ? AND user_id = ?', id, userId);
    },

    // ── saved states ──
    snapshot(world, id, label, created) {
      db.tx(() => {
        db.run('INSERT INTO world_snapshots VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, world.id, label, created,
          JSON.stringify(world.size), JSON.stringify(world.spawn), JSON.stringify(world.marks), propsText(world.id));
        db.run('INSERT INTO world_snapshot_chunks SELECT ?, cx, cy, cz, data FROM world_chunks WHERE world_id = ?', id, world.id);
      });
    },
    /** Forgets all but the newest saved states. */
    pruneSnapshots(id) {
      db.tx(() => {
        for (const old of db.all('SELECT id FROM world_snapshots WHERE world_id = ? ORDER BY created DESC, rowid DESC LIMIT -1 OFFSET ?', id, MAX_SNAPSHOTS)) dropSnapshot(old.id);
      });
    },
    snapshots: id => db.all('SELECT id, label, created FROM world_snapshots WHERE world_id = ? ORDER BY created DESC, rowid DESC', id).map(r => ({ ...r })),
    /** Puts a saved state back. Returns its spawn and marks, or null when it does not exist. */
    restore(id, snapshotId) {
      const snap = db.get('SELECT * FROM world_snapshots WHERE id = ? AND world_id = ?', snapshotId, id);
      if (!snap) return null;
      const fields = { spawn: JSON.parse(snap.spawn), marks: JSON.parse(snap.marks) };
      db.tx(() => {
        db.run('DELETE FROM world_chunks WHERE world_id = ?', id);
        db.run('INSERT INTO world_chunks SELECT ?, cx, cy, cz, data FROM world_snapshot_chunks WHERE snapshot_id = ?', id, snapshotId);
        writeProps(id, snap.props);
        this.update(id, fields);
      });
      return fields;
    },

    // ── visits ──
    /** True for the first visit of this person on this day. */
    visit: (id, day, userId) => db.run('INSERT INTO world_visits VALUES (?, ?, ?) ON CONFLICT DO NOTHING', id, day, userId).changes === 1,
    /** worldId -> Map(day -> people) of the days that still count. Older days are forgotten. */
    visitDays(today) {
      db.run('DELETE FROM world_visits WHERE day < ?', today - GLOW_DAYS - 1);
      const out = new Map();
      for (const { id, day, n } of db.all('SELECT world_id AS id, day, count(*) AS n FROM world_visits GROUP BY world_id, day')) {
        if (!out.has(id)) out.set(id, new Map());
        out.get(id).set(day, n);
      }
      return out;
    },
  };
}
