// Building in company: the real server, two players with the real history and the real door to the world (client/edit.js), and a slow line between them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { makeCell } from '../../../shared/cells.js';
import { Bus } from '../../../shared/bus.js';
import { buildBlockInfo, VoxelWorld } from '../../../shared/voxel.js';
import { decodeEdits, encodeEdits, view } from '../../../shared/protocol.js';
import { LIMIT, OP } from '../shared/ids.js';
import { FRAME_MAX, decodeCursor, encodeCursor } from '../shared/cursor.js';
import { OPS, sculpt } from '../shared/sculpt.js';
import { boxCells } from '../shared/volume.js';
import { createEdit } from '../client/edit.js';
import { OFFLINE, createLine } from '../client/line.js';
import { condense, createHistory } from '../client/company/history.js';
import { pack, unpack } from '../client/company/remember.js';
import { brushCells, brushOffsets, cast, createMemory, createPath } from '../client/company/stroke.js';

const RED = makeCell(3), BLUE = makeCell(2), GREEN = makeCell(1, 1, 2);
const SIZE = [256, 96, 256];

/** A line that keeps the order but not the time. */
function slowLine(ms, fn) {
  const queue = [];
  let last = 0;
  return arg => { if (!ms) { fn(arg); return; } queue.push(arg); const at = last = Math.max(last, performance.now() + Math.random() * ms); setTimeout(() => fn(queue.shift()), at - performance.now()); };
}

/** One player: what client/kernel/voxels.js and props.js do with predictions and answers, without pictures, and the history on top. */
async function builder(s, world, name, { lag = 0 } = {}) {
  const c = await s.client({ name });
  await c.enter(world.slug);
  const { info } = s.kernel.blockInfo ? { info: s.kernel.blockInfo } : { info: buildBlockInfo(s.kernel.reg) }, room = s.kernel.rooms.byWorld(world.id)[0];
  const cells = new VoxelWorld(room.voxels.size, info), bus = new Bus(), pending = new Map(), ops = new Map(), binaries = [], rejects = [], toasts = [], props = new Map(c.room.props.map(p => [p.id, p]));
  for (let y = 0; y < cells.chunks[1]; y++) for (let z = 0; z < cells.chunks[2]; z++) for (let x = 0; x < cells.chunks[0]; x++) { const k = room.voxels.getChunk(x, y, z); if (k) cells.setChunk(x, y, z, k.slice()); }
  const key = (x, y, z) => `${x},${y},${z}`, me = c.room.you.netId;
  let nextOp = Math.floor(Math.random() * 1e9);
  const out = slowLine(lag, f => c.sendBinary(f));
  const tell = (list, by, mine, opId) => { if (list.length) bus.emit('edit', { cells: list, by, mine, opId }); };

  const incoming = slowLine(lag, bytes => {
    if (bytes[0] === 2) {
      const { by, opId, cells: list } = decodeEdits(bytes), op = by === me ? ops.get(opId) : undefined, fresh = [];
      for (let i = 0; i < list.length; i += 4) {
        const k = key(list[i], list[i + 1], list[i + 2]), p = pending.get(k);
        if (p && !(op && p.op === opId)) { p.truth = list[i + 3]; continue; }
        if (p) pending.delete(k);
        if (cells.set(list[i], list[i + 1], list[i + 2], list[i + 3]) !== list[i + 3]) fresh.push(...list.subarray(i, i + 4));
      }
      ops.delete(opId);
      tell(fresh, by, false, opId);
    }
    for (const [op, fn] of binaries) if (op === bytes[0]) fn(view(bytes));
  });
  const old = c._binary.bind(c), oldJson = c._json.bind(c);
  c._binary = bytes => { old(bytes); if (bytes[0] === 2 || bytes[0] >= 32) incoming(Buffer.from(bytes)); };
  c._json = m => {
    oldJson(m);
    if (m.t === 'prop.add') { props.set(m.d.prop.id, m.d.prop); } else if (m.t === 'prop.remove') m.d.ids.forEach(id => props.delete(id));
    else if (m.t === 'prop.update') { const p = props.get(m.d.id), { data, ...rest } = m.d.patch; Object.assign(p, rest); if (data) p.data = { ...p.data, ...data }; }
    else if (m.t === 'edit.reject') {
      for (const [k, p] of pending) if (p.op === m.d.op) { pending.delete(k); cells.set(...k.split(',').map(Number), p.truth); }
      ops.delete(m.d.op);
      rejects.push(m.d);
      app.rejected?.(m.d);
    }
  };

  const app = {
    bus, store: { get: k => ({ me: { id: c.me.id, role: c.me.role }, role: c.room.role, world })[k] }, log: { error: (...a) => { throw new Error(a.join(' ')); } },
    ui: { toast: (text, o) => toasts.push(text) }, player: { can: () => true, x: 100, y: 45, z: 90, crouching: false },
    players: {
      all: () => [{ me: true, name }], get: () => ({ netId: me }),
      byNet: id => { const p = room.list.find(q => q.netId === id); return p ? { name: p.name, me: id === me } : null; },
    },
    net: { binary: (op, fn) => binaries.push([op, fn]), on: (t, fn) => { if (t === 'edit.reject') app.rejected = fn; } },
    voxels: {
      world: cells, info, get: (x, y, z) => cells.get(x, y, z),
      edit(list) {
        const op = nextOp = (nextOp + 1) >>> 0;
        for (let i = 0; i < list.length; i += 4) { const k = key(list[i], list[i + 1], list[i + 2]), p = pending.get(k); pending.set(k, { op, truth: p ? p.truth : cells.get(list[i], list[i + 1], list[i + 2]) }); cells.set(list[i], list[i + 1], list[i + 2], list[i + 3]); }
        ops.set(op, true);
        out(encodeEdits(op, 0, list));
        tell(list, me, true, op);
        return op;
      },
    },
    props: {
      get: id => props.get(id) ?? null,
      async place(p) { const { prop } = await c.request('prop.place', p); return props.get(prop.id) ?? prop; },
      async update(id, patch) { const { prop } = await c.request('prop.update', { id, patch }); return props.get(id) ?? prop; },
      remove: ids => c.request('prop.remove', { ids }),
    },
  };
  const core = { symmetry: null, why: () => 'no', refuse: () => core.line.refuse(), frames: { set() {} } }, silent = { undo() {}, redo() {}, none() {} };
  core.line = createLine(app, core, 20);
  core.editor = createEdit(app, core); core.edit = core.editor.edit; core.things = core.editor.things;
  core.history = createHistory(app, core, silent).history;
  return {
    c, app, core, cells, props, toasts, rejects, pending,
    history: core.history,
    async undoAll() { while (core.history.undos) { core.history.undo(); await core.history.quiet(); } },
    async settled() { await core.history.quiet(); for (let i = 0; i < 400 && (pending.size || ops.size); i++) await sleep(5); await sleep(lag * 2 + 30); },
  };
}

async function studio(fn, opts = {}, only = ['core', 'build']) {
  const s = await server({ only });
  try { return await fn(s, await s.kernel.worlds.create({ name: 'Company', template: 'core:void', ownerId: null, visibility: 'public', rules: { build: 'everyone', fly: true }, ...opts })); } finally { await s.stop(); }
}
const WALL = { min: [100, 30, 100], max: [109, 37, 100] };
const each = fn => { for (let y = WALL.min[1]; y <= WALL.max[1]; y++) for (let x = WALL.min[0]; x <= WALL.max[0]; x++) fn(x, y, 100); };
const wallOf = v => { const out = []; each((x, y, z) => out.push(v.get(x, y, z))); return out; };

test('two people build on one wall and take everything back: nobody loses a block of the other', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann', { lag: 14 }), bob = await builder(s, world, 'Bob', { lag: 14 }), room = s.kernel.rooms.byWorld(world.id)[0];
    ann.core.edit(boxCells(WALL, RED));
    await ann.settled(); await bob.settled();
    ann.history.clear();
    const start = wallOf(room.voxels), last = new Map();                       // what Bob left in a cell, in the order of the server
    s.kernel.bus.on('edit', ({ userId, cells }) => { if (userId === bob.c.me.id) for (let i = 0; i < cells.length; i += 4) last.set(`${cells[i]},${cells[i + 1]}`, cells[i + 3]); });

    const kinds = [0, RED, BLUE, GREEN];
    const hands = async who => {
      for (let n = 0; n < 40; n++) {
        const x = 100 + Math.floor(Math.random() * 8), y = 30 + Math.floor(Math.random() * 6), cell = kinds[Math.floor(Math.random() * 4)];
        const entry = who.core.editor.entry('Stroke');
        for (let k = 0; k < 1 + n % 3; k++) who.core.edit(boxCells({ min: [x + k, y, 100], max: [x + k, y + n % 2, 100] }, k === 2 ? RED : cell), { into: entry });
        if (entry.cells.length) who.history.push(entry);
        await sleep(Math.random() * 12);
      }
    };
    await Promise.all([hands(ann), hands(bob)]);
    await ann.settled(); await bob.settled();
    assert.deepEqual(wallOf(ann.cells), wallOf(room.voxels), 'both see the same before anything is taken back');

    await ann.undoAll(); await ann.settled(); await bob.settled();
    let i = 0;
    each((x, y) => { const now = room.voxels.get(x, y, 100), want = last.get(`${x},${y}`) ?? start[i]; assert.equal(now, want, `cell ${x},${y} is what Bob left there, or what was there first`); i++; });
    assert.deepEqual(wallOf(ann.cells), wallOf(room.voxels)); assert.deepEqual(wallOf(bob.cells), wallOf(room.voxels));
    assert.ok(ann.toasts.some(t => /stays? as (it is|they are): Bob worked there after you/.test(t)), `Bob is named: ${ann.toasts}`);

    await bob.undoAll(); await ann.settled(); await bob.settled();
    assert.deepEqual(wallOf(ann.cells), wallOf(room.voxels)); assert.deepEqual(wallOf(bob.cells), wallOf(room.voxels));

    // And once more with both of them taking back at the same moment.
    await Promise.all([hands(ann), hands(bob)]);
    await Promise.all([ann.undoAll(), bob.undoAll()]);
    await ann.settled(); await bob.settled(); await ann.settled();
    assert.deepEqual(wallOf(ann.cells), wallOf(room.voxels), 'Ann sees the truth'); assert.deepEqual(wallOf(bob.cells), wallOf(room.voxels), 'Bob sees the truth');
    assert.equal(ann.rejects.length + bob.rejects.length, 0);
  });
});

test('a block that a friend puts down in the very moment of an undo survives it', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann', { lag: 30 }), bob = await builder(s, world, 'Bob'), room = s.kernel.rooms.byWorld(world.id)[0];
    for (let n = 0; n < 12; n++) {
      const x = 100 + n;
      ann.core.edit([x, 30, 100, RED]);
      await ann.settled();
      bob.core.edit([x, 30, 100, BLUE]);                                       // Ann cannot have seen it yet
      ann.history.undo();
      await ann.settled(); await bob.settled(); await ann.settled();
      assert.equal(room.voxels.get(x, 30, 100), BLUE, `round ${n}`);
      assert.equal(ann.cells.get(x, 30, 100), BLUE); assert.equal(bob.cells.get(x, 30, 100), BLUE);
    }
  });
});

test('things come back under new names, three steps back and three forward', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0], { things } = ann.core, base = room.props.all().length;
    const state = () => room.props.all().slice(base).map(({ type, x, y, z, yaw, scale, data }) => ({ type, x, y, z, yaw, scale, data }));
    const p = await things.place({ type: 'core:lamp-street', x: 100.5, y: 30, z: 100.5, yaw: 0.5, scale: 1 });
    await things.update(p.id, { x: 104.5, yaw: 2 });
    const moved = state();
    await things.remove([p.id]);
    const steps = [];
    for (const go of ['undo', 'undo', 'undo', 'redo', 'redo', 'redo', 'undo']) { ann.history[go](); await ann.history.quiet(); await sleep(20); steps.push(state()); }
    assert.deepEqual(steps[0], moved, 'the removed lamp stands where it had been moved to');
    assert.equal(steps[1][0].x, 100.5); assert.equal(steps[1][0].yaw, 0.5);
    assert.deepEqual(steps[2], []);
    assert.deepEqual(steps[3], steps[1]); assert.deepEqual(steps[4], moved); assert.deepEqual(steps[5], []); assert.deepEqual(steps[6], moved);
    assert.notEqual(room.props.all().at(-1).id, p.id);
    assert.deepEqual(ann.toasts, []);
  });
});

test('a thing that the server forgot in a power cut and that was put back can still be taken back', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0], { bus, props } = ann.app, base = room.props.all().length;
    const LAMP = { type: 'core:lamp-street', x: 100.5, y: 30, z: 100.5, yaw: 0.5, scale: 1 }, stands = () => room.props.all().slice(base);
    // What client/kernel does with things after a cut: they are gone, and the page asks for them once more. leaves: the world was loaded anew in between.
    const cut = async leaves => {
      const [old] = stands();
      bus.emit('net:lost', {});
      if (leaves) bus.emit('world:leave', {});
      room.props.remove(old.id); await sleep(30);
      if (leaves) bus.emit('world:enter', { world }); else bus.emit('prop:remove', { prop: old });
      bus.emit('net:back', {});
      return { old, again: async () => { const { type, x, y, z, yaw, scale, data } = old, prop = await props.place({ type, x, y, z, yaw, scale, data }); bus.emit('prop:add', { prop }); return prop; } };
    };
    for (const leaves of [false, true]) {
      const p = await ann.core.things.place(LAMP);
      await ann.core.things.update(p.id, { x: 104.5 }); await sleep(30);
      const { old, again } = await cut(leaves);
      assert.equal(stands().length, 0, 'the server has forgotten it');
      const back = await again();
      assert.notEqual(back.id, old.id);
      ann.history.undo(); await ann.history.quiet(); await sleep(30);
      assert.equal(stands()[0].x, 100.5, 'the move is taken back on the thing with the new name');
      // A second cut, and this time somebody is quicker with the key than the line with the thing.
      const next = await cut(leaves);
      ann.history.undo(); await sleep(150); await next.again();
      await ann.history.quiet(); await sleep(30);
      assert.equal(stands().length, 0, 'and so is the placing');
      ann.history.redo(); ann.history.redo(); await ann.history.quiet(); await sleep(30);
      assert.equal(stands()[0].x, 104.5);
      await ann.undoAll(); await sleep(30);
      assert.equal(stands().length, 0);
      assert.deepEqual(ann.toasts, [], 'nobody is told that it is no longer there');
    }
  });
});

test('a thing that somebody else has moved stays where it is', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), bob = await builder(s, world, 'Bob'), room = s.kernel.rooms.byWorld(world.id)[0], base = room.props.all().length;
    const p = await ann.core.things.place({ type: 'core:lamp-street', x: 100.5, y: 30, z: 100.5, yaw: 0, scale: 1 });
    await sleep(30);
    await bob.core.things.update(p.id, { x: 110.5 });
    await sleep(30);
    ann.history.undo(); await ann.history.quiet();
    assert.equal(room.props.all().length, base + 1);
    assert.match(ann.toasts.at(-1), /1 thing stays/);
    await ann.core.things.place({ type: 'core:lamp-street', x: 90.5, y: 30, z: 100.5, yaw: 0, scale: 1 }).then(async q => {
      for (let i = 0; i < 200 && !bob.props.has(q.id); i++) await sleep(10);                             // he has to see it before he can take it
      await bob.core.things.remove([q.id]);
      for (let i = 0; i < 200 && ann.props.has(q.id); i++) await sleep(10);
    });
    ann.history.undo(); await ann.history.quiet();
    assert.match(ann.toasts.at(-1), /no longer there/, 'somebody took it away: the key does nothing, so it says so');
  });
});

test('a step of another module is taken back in its turn, by its own way, and outlives F5', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), wall = () => wallOf(ann.cells).filter(c => c === RED).length, did = [], press = async key => { ann.history[key](); await ann.settled(); };
    let answer = () => true;
    const way = { back: d => { did.push(['back', d.id]); return answer(); }, forth: d => { did.push(['forth', d.id]); return answer(); } }, games = ann.history.ways('game', way);
    ann.core.edit(boxCells(WALL, RED)); await ann.settled();
    games.push('Hold the Lamp', { id: 1 });
    await press('undo');
    assert.deepEqual([did, wall()], [[['back', 1]], 80], 'the game goes, the wall stays');
    await press('redo'); await press('undo'); await press('undo');
    assert.deepEqual([did.length, wall()], [3, 0], 'and then the wall');
    await press('redo');

    answer = () => Promise.reject(new Error('Not now.'));
    await press('redo');
    assert.deepEqual([ann.toasts.at(-1), ann.history.redos], ['Not now.', 1], 'refused: it is still there to be brought back');
    games.push('Hold the Lamp', { id: 2 });
    await press('undo');
    assert.deepEqual([ann.history.undos, wall()], [2, 80], 'refused: nothing else goes in its place');
    const kept = unpack(pack({ me: 'ann', world: 'w', undos: [{ entry: { label: 'Game', at: 1, cells: [], things: [], own: { kind: 'game', data: { id: 2 } } } }], redos: [] }), { me: 'ann', world: 'w' });
    assert.deepEqual(kept.undos[0].entry.own, { kind: 'game', data: { id: 2 } });
    answer = () => false;
    await press('undo');
    assert.deepEqual([ann.history.undos, ann.history.redos, wall()], [1, 0, 80], 'no way back any more: the step is gone, and the wall waits for the next press');
    games.push('Hold the Lamp', { id: 3 });
    games.drop(d => d.id === 3);
    await press('undo');
    assert.deepEqual([did.at(-1), wall()], [['back', 2], 0], 'taken back in the panel: the key goes on to the wall');
  });
});

test('200,000 blocks go back and forth without a refused message', async () => {
  await studio(async (s, world) => {
    s.kernel.rooms.byWorld(world.id);
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0];
    s.kernel.worlds.setRole(world.id, ann.c.me.id, 'editor');
    ann.c.room.role = 'editor';
    const box = { min: [40, 20, 15], max: [89, 59, 114] };                    // 50 x 40 x 100
    const entry = ann.core.edit(boxCells(box, RED), { label: 'Placing' });
    await entry.done;
    await ann.settled();
    assert.deepEqual(ann.rejects, []);
    assert.equal(room.voxels.get(80, 40, 100), RED);
    ann.history.undo(); await ann.history.quiet(); await ann.settled();
    assert.equal(room.voxels.get(40, 20, 15), 0); assert.equal(room.voxels.get(89, 59, 114), 0); assert.equal(room.voxels.get(80, 40, 100), 0);
    ann.history.redo(); await ann.history.quiet(); await ann.settled();
    let n = 0;
    for (let x = 40; x < 90; x++) for (let y = 20; y < 60; y++) for (let z = 15; z < 115; z++) if (room.voxels.get(x, y, z) === RED) n++;
    assert.equal(n, 200000);
    assert.deepEqual(ann.rejects, []);
  });
});

test('what was left out because somebody stood there comes with the next press of the same key', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), me = ann.app.player, home = { x: me.x, y: me.y }, wall = () => wallOf(ann.cells).filter(c => c === RED).length;
    ann.core.edit(boxCells(WALL, RED));
    await ann.settled();
    ann.history.undo(); await ann.settled();
    assert.equal(wall(), 0);
    Object.assign(me, { x: 104.5, y: 30, z: 100.5 });
    ann.history.redo(); await ann.settled();
    assert.equal(wall(), 78, 'two blocks would have closed around her');
    assert.match(ann.toasts.at(-1), /^Left room for you\. Step aside and press .* again for the rest\.$/);
    assert.equal(ann.history.redos, 1, 'the rest is still owed, so the button stays lit');
    ann.history.redo(); await ann.settled();
    assert.equal(wall(), 78, 'she has not moved');
    Object.assign(me, home);
    ann.history.redo(); await ann.settled();
    assert.equal(wall(), 80);
    assert.deepEqual([ann.history.undos, ann.history.redos], [1, 0]);

    // The other key takes back what came, however little it was, and something new ends the debt.
    ann.history.undo(); await ann.settled();
    Object.assign(me, { x: 104.5, y: 30 });
    ann.history.redo(); await ann.settled();
    ann.history.undo(); await ann.settled();
    assert.equal(wall(), 0);
    ann.history.redo(); await ann.settled();
    ann.core.edit([100, 45, 100, BLUE]);
    assert.equal(ann.history.redos, 0);

    // Somebody who never moves holds up one step, not the whole history.
    Object.assign(me, home);
    ann.core.edit([106, 30, 100, 0, 106, 31, 100, 0]); await ann.settled();
    Object.assign(me, { x: 106.5, y: 30, z: 100.5 });
    ann.history.undo(); await ann.settled();
    assert.match(ann.toasts.at(-1), /Step aside/);
    ann.history.undo(); await ann.settled();
    assert.equal(ann.toasts.at(-1), 'You are still standing there. The same key goes on without the rest now.');
    assert.equal(ann.cells.get(100, 45, 100), BLUE);
    ann.history.undo(); await ann.settled();
    assert.equal(ann.cells.get(100, 45, 100), 0, 'the step before');
  });
});

test('nobody builds while the sign of the broken line is up, and what was built before it can still be taken back', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), { bus } = ann.app;
    ann.core.edit(boxCells(WALL, RED));
    await ann.settled();
    bus.emit('net:lost', {});
    assert.ok(ann.core.edit([100, 45, 100, BLUE]), 'a short break stops nobody');
    await sleep(50);
    assert.equal(ann.core.edit([101, 45, 100, BLUE]), null);
    ann.history.undo(); ann.core.edit([102, 45, 100, BLUE]);
    assert.equal(await ann.core.things.place({ type: 'core:lamp-street', x: 100.5, y: 30, z: 95.5, yaw: 0, scale: 1 }), null);
    assert.deepEqual(ann.toasts, [OFFLINE], 'said once, however often one tries');
    assert.equal(ann.history.undos, 2);
    bus.emit('world:leave', {}); bus.emit('world:enter', { world }); bus.emit('net:back', {});
    assert.equal(ann.history.undos, 2, 'the same world, loaded anew');
    await ann.settled();
    await ann.undoAll(); await ann.settled();
    assert.ok(wallOf(ann.cells).every(c => c === 0));
    assert.equal(ann.cells.get(100, 45, 100), 0);

    ann.core.edit([100, 45, 100, BLUE]); await ann.settled();
    bus.emit('world:leave', {});
    assert.equal(ann.history.undos, 0, 'an ordinary journey ends the history');
    ann.core.edit([100, 46, 100, BLUE]); await ann.settled();
    bus.emit('net:lost', {}); bus.emit('world:leave', {}); bus.emit('world:enter', { world: { id: 'elsewhere' } }); bus.emit('net:back', {});
    assert.equal(ann.history.undos, 0, 'and so does another world after a break');
  });
});

test('a large step that was still growing when the line broke goes on in the world that was loaded anew', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), { bus } = ann.app, box = { min: [40, 20, 15], max: [79, 39, 54] };
    s.kernel.worlds.setRole(world.id, ann.c.me.id, 'editor');
    const entry = ann.core.edit(boxCells(box, RED));
    bus.emit('net:lost', {}); bus.emit('world:leave', {}); bus.emit('world:enter', { world }); bus.emit('net:back', {});
    await entry.done; await ann.settled();
    assert.equal(ann.cells.get(79, 39, 54), RED);
    assert.equal(s.kernel.rooms.byWorld(world.id)[0].voxels.get(79, 39, 54), RED);
  });
});

test('refused edits leave the history', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann');
    ann.core.edit([100, 30, 100, RED]);
    await ann.settled();
    let no = true;
    s.kernel.worlds.guard(({ action }) => !(action === 'build' && no));
    ann.core.edit([101, 30, 100, RED]);
    await ann.settled();
    assert.equal(ann.rejects.length, 1); assert.equal(ann.history.undos, 1); assert.equal(ann.cells.get(101, 30, 100), 0);
    no = false;
    ann.history.undo(); await ann.settled();
    assert.equal(ann.cells.get(100, 30, 100), 0); assert.equal(ann.history.redos, 1);
  });
});

test('several writes on one cell become one row; a friend in between counts as what was there before', () => {
  const sum = condense([1, 2, 3, 0, RED, 1, 2, 3, RED, BLUE, 4, 5, 6, GREEN, GREEN, 40, 5, 6, 0, RED, 40, 5, 6, GREEN, BLUE]);
  assert.equal(sum.n, 2);
  assert.deepEqual([...sum.at], [...[1, 2, 3, 40, 5, 6], ...new Array(9).fill(0)]);
  assert.deepEqual([sum.from[0], sum.to[0], sum.from[1], sum.to[1]], [0, BLUE, GREEN, BLUE]);
});

// ── large steps, and what a thing brings back ───────────────────────────────

test('a step above what a visitor may change in a minute waits its turn, whatever the page believes, and loses nothing', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0], me = room.players.get(ann.c.me.id), box = { min: [40, 20, 40], max: [69, 29, 69] };
    const count = () => { let n = 0; for (let y = 20; y < 30; y++) for (let z = 40; z < 70; z++) for (let x = 40; x < 70; x++) if (room.voxels.get(x, y, z) === RED) n++; return n; };
    ann.core.edit([100, 45, 100, RED]); await ann.settled();
    me._volume.left = 5000; ann.core.editor.pace.blocks().use(189000);          // nearly everything of this minute is used up
    await ann.core.edit(boxCells(box, RED)).done; await ann.settled();
    assert.deepEqual([count(), ann.rejects.length], [9000, 0]);
    assert.match(ann.toasts.join(), /The rest follows within \d+ seconds?\. .* stops it\./);
    ann.history.undo(); await ann.settled();
    assert.equal(count(), 0);

    ann.core.editor.pace.blocks().use(-194000); me._volume.left = 4000;         // the page believes that there is room, the server knows better
    const entry = ann.core.edit(boxCells(box, RED));
    await entry.done; await ann.settled(); await entry.done; await ann.settled();
    assert.ok(ann.rejects.length > 0);
    assert.equal(count(), 9000);
  });
});

test('a step that waits for its turn can be stopped with the key that takes back', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0];
    ann.core.editor.pace.blocks().use(180000);
    const entry = ann.core.edit(boxCells({ min: [40, 20, 40], max: [79, 39, 79] }, RED));
    await sleep(150);
    assert.equal(room.voxels.get(40, 20, 40), RED);
    const t0 = performance.now();
    ann.core.editor.pace.blocks().use(-194000);                                 // room enough to take it back at once
    ann.history.undo(); await entry.done; await ann.settled();
    assert.ok(performance.now() - t0 < 2000);
    assert.equal(room.voxels.get(40, 20, 40), 0);
    assert.equal(ann.core.editor.busy, false);
  });
});

test('when something carried is refused half way, its old place is not cleared', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann', { lag: 80 }), room = s.kernel.rooms.byWorld(world.id)[0], from = { min: [40, 20, 40], max: [69, 29, 69] }, to = { min: [80, 20, 40], max: [109, 29, 69] };
    room.edit(boxCells(from, RED)); await sleep(250);
    let asked = 0;
    s.kernel.worlds.guard(({ action, detail }) => !(action === 'build' && detail?.cells && ++asked === 2));
    await ann.core.edit([...boxCells(to, RED), ...boxCells(from, 0)], { careful: true, mirror: false }).done; await ann.settled();
    assert.equal(ann.rejects.length, 1);
    for (const c of boxCells(from, 1).filter((_, i) => i % 4 === 0)) assert.equal(room.voxels.get(c, 20, 40), RED);
    assert.equal(room.voxels.get(69, 29, 69), RED);
  });
});

test('when the old place of something carried cannot be filled again, taking it back leaves it where it is, and the same key tries once more', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0], from = { min: [40, 20, 40], max: [69, 29, 69] }, to = { min: [80, 20, 40], max: [109, 29, 69] };
    const there = ({ min, max }) => boxCells({ min, max }, 1).filter((_, i, all) => i % 4 === 0 && room.voxels.get(all[i], all[i + 1], all[i + 2]) === RED).length;
    room.edit(boxCells(from, RED)); await sleep(150);
    await ann.core.edit([...boxCells(to, RED), ...boxCells(from, 0)], { label: 'Moving', careful: true, mirror: false }).done; await ann.settled();
    assert.deepEqual([there(from), there(to)], [0, 9000]);
    let open = false;
    s.kernel.worlds.guard(({ action, detail }) => { if (open || action !== 'build' || !detail?.cells) return true; for (let i = 0; i < detail.cells.length; i += 4) if (detail.cells[i] < 70) return 'Not here.'; return true; });
    ann.history.undo(); await ann.settled();
    assert.equal(there(to), 9000);
    assert.match(ann.toasts.at(-1), /^"Moving" stays as it is: its old place cannot be filled now\. Nothing is lost, and the same key tries again\.$/);
    open = true; ann.history.undo(); await ann.settled();
    assert.deepEqual([there(from), there(to)], [9000, 0]);
    ann.history.redo(); await ann.settled();
    assert.deepEqual([there(from), there(to)], [0, 9000]);
  });
});

test('three hundred things and more in one go: all of them arrive', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0], lamp = await ann.core.things.place({ type: 'core:lamp-street', x: 100.5, y: 30, z: 100.5, yaw: 0, scale: 1 });
    const done = await Promise.all(Array.from({ length: 330 }, (_, i) => ann.core.things.update(lamp.id, { x: 60 + i / 10 })));
    assert.equal(done.filter(Boolean).length, 330);
    assert.ok(Math.abs(room.props.get(lamp.id).x - 92.9) < 1e-6);
    assert.deepEqual(ann.toasts, []);
  });
});

test('a thing comes back with what was set on it since, and what a friend set beside mine stays', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), room = s.kernel.rooms.byWorld(world.id)[0], board = () => room.props.all('core:notice-board').at(-1).data;
    const p = await ann.core.things.place({ type: 'core:notice-board', x: 100.5, y: 30, z: 100.5, yaw: 0, scale: 1 });
    await ann.app.props.update(p.id, { data: { title: 'Bob was here', text: 'A long letter' } }); await sleep(30);
    ann.history.undo(); ann.history.redo(); await ann.settled();
    assert.deepEqual([board().title, board().text], ['Bob was here', 'A long letter']);
    const id = room.props.all('core:notice-board').at(-1).id;
    await ann.core.things.update(id, { data: { title: 'Mine' } }); await sleep(30);
    room.props.update(id, { data: { text: 'A second letter' } }); await sleep(30);
    ann.history.undo(); await ann.settled();
    assert.deepEqual([board().title, board().text], ['Bob was here', 'A second letter']);
    // The server tidies what is typed. That is still mine.
    for (const typed of ['HELLO ', 'HELLO  WORLD']) {
      await ann.core.things.update(id, { data: { title: typed } }); await sleep(30);
      ann.history.undo(); await ann.settled();
      assert.equal(board().title, 'Bob was here');
      ann.history.redo(); await ann.settled();
      assert.equal(board().title, typed.trim().replace('  ', ' '));
      ann.history.undo(); await ann.settled();
    }
    assert.deepEqual(ann.toasts, []);
  });
});

test('whoever takes a cornerstone away reads that it is a rare thing, and brings it back with all its names', async () => {
  await studio(async (s, world) => {
    const bob = await builder(s, world, 'Bob'), room = s.kernel.rooms.byWorld(world.id)[0], stones = () => room.props.all('build:cornerstone');
    bob.app.reg = s.kernel.reg;
    const { id } = room.props.add({ type: 'build:cornerstone', x: 100, y: 30, z: 100, yaw: 0.5, data: { title: 'Our house', names: ['Ann', 'Cid'], more: 0, blocks: 500, at: 7 } }), was = structuredClone(room.props.get(id).data);
    await sleep(50);
    assert.ok(await bob.core.things.remove([id]));
    assert.equal(stones().length, 0);
    assert.match(bob.toasts.at(-1), /^The cornerstone is gone, and nobody can set one by hand\. .* brings it back\.$/);
    for (let i = 0; i < 2; i++) {
      bob.history.undo(); await bob.settled();
      assert.deepEqual(stones().map(p => p.data), [was]);
      bob.history.redo(); await bob.settled();
      assert.equal(stones().length, 0);
    }
  });
});

test('a thing that was refused for a moment can be brought back later', async () => {
  await studio(async (s, world) => {
    const bob = await builder(s, world, 'Bob'), room = s.kernel.rooms.byWorld(world.id)[0], stones = () => room.props.all('build:cornerstone').length;
    bob.app.reg = s.kernel.reg;
    const { id } = room.props.add({ type: 'build:cornerstone', x: 100, y: 30, z: 100, data: { title: 'Our house', names: ['Ann'], more: 0, blocks: 500, at: 7 } });
    await sleep(50);
    await bob.core.things.remove([id]);
    s.kernel.worlds.update(world.id, { rules: { build: 'none' } });
    bob.history.undo(); await bob.settled();
    assert.equal(stones(), 0);
    s.kernel.worlds.update(world.id, { rules: { build: 'everyone' } });
    bob.history.redo(); bob.history.undo(); await bob.settled();
    assert.equal(stones(), 1);
  });
});

test('a wire can be taken back after its end has moved, or was away in between', async () => {
  await studio(async (s, world) => {
    const ann = await builder(s, world, 'Ann'), { things } = ann.core, room = s.kernel.rooms.byWorld(world.id)[0], put = (type, x) => things.place({ type, x, y: 30, z: 100.5, yaw: 0, scale: 1 });
    const lamp = await put('logic:lamp', 104.5), button = await put('logic:button', 100.5), wires = () => room.props.get(button.id).data.wires;
    const wire = [{ o: 'pressed', to: lamp.id, i: 'light', at: [4, 0, 0] }], lay = to => things.update(button.id, { data: { wires: [{ ...wire[0], to }] } }, { label: 'Laying a wire' });
    await lay(lamp.id); await things.update(lamp.id, { x: 106.5 }); await sleep(1500);                      // by now the server has noted anew where the end stands
    assert.deepEqual(wires()[0].at, [6, 0, 0]);
    ann.history.undo(); ann.history.undo(); await ann.settled();
    assert.deepEqual([wires(), ann.toasts], [[], []]);
    await lay(lamp.id); await things.remove([lamp.id]);
    ann.history.undo(); ann.history.undo(); await ann.settled();
    assert.deepEqual([wires(), ann.toasts], [[], []]);
    ann.history.redo(); await ann.settled();
    assert.equal(room.props.get(wires()[0].to)?.type, 'logic:lamp');
  }, {}, ['core', 'build', 'logic']);
});

// ── cursors ─────────────────────────────────────────────────────────────────
const CURSOR = { tool: 'blocks', cell: [10, 20, 30], normal: [0, 0, -1], work: { min: [1, 2, 3], max: [4, 5, 6] }, selection: null };
const frameOf = c => { const out = new Uint8Array(FRAME_MAX); return out.slice(0, encodeCursor(c, out)); };

test('a cursor survives the way through its frame, and nothing broken does', () => {
  const good = frameOf(CURSOR), back = decodeCursor(good, SIZE);
  assert.deepEqual(back, { netId: 0, tool: 'blocks', cell: [10, 20, 30], normal: [0, 0, -1], box: CURSOR.work, working: true });
  assert.deepEqual(decodeCursor(frameOf({}), SIZE), { netId: 0, tool: '', cell: null, normal: null, box: null, working: false });
  const bad = (what, change) => { const b = Uint8Array.from(good); change(b); assert.equal(decodeCursor(b, SIZE), null, what); };
  bad('unknown bits', b => { b[1] = 0xff; }); bad('a face that does not exist', b => { b[4] = 6; }); bad('a wrong length of the name', b => { b[5] = 3; });
  bad('a cell outside of the world', b => { b[7] = 9; }); bad('a box turned inside out', b => { b[12] = 200; }); bad('a name with a bracket', b => { b[24] = 60; });
  bad('a cell without its bit', b => { b[1] = 2; });
  for (const n of [0, 1, 23, good.length - 1]) assert.equal(decodeCursor(good.slice(0, n), SIZE), null, `only ${n} bytes`);
  assert.equal(decodeCursor(new Uint8Array(100000).fill(32), SIZE), null);
});

test('the server passes on good cursors under the right name and drops all others', async () => {
  await studio(async (s, world) => {
    const [ann, bob] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' })];
    await ann.enter(world.slug); await bob.enter(world.slug);
    const forged = frameOf(CURSOR);
    forged[2] = bob.room.you.netId;                                            // Ann says that she is Bob
    ann.sendBinary(forged);
    const got = decodeCursor(await bob.next(OP.CURSOR), SIZE);
    assert.equal(got.netId, ann.room.you.netId); assert.deepEqual(got.cell, CURSOR.cell);
    bob.clear();
    for (const b of [forged.slice(0, 9), new Uint8Array([32]), new Uint8Array(5000).fill(32), Uint8Array.from(forged, (v, i) => (i === 7 ? 200 : v))]) ann.sendBinary(b);
    await sleep(120);
    assert.equal(bob.got(OP.CURSOR).length, 0);
    s.kernel.rooms.byWorld(world.id)[0].setRules({ build: 'owner' });          // whoever may not build has nothing to point at
    ann.sendBinary(forged);
    await sleep(80);
    assert.equal(bob.got(OP.CURSOR).length, 0); assert.ok(ann.open);
  });
});

// ── brush ───────────────────────────────────────────────────────────────────
const INFO = await (async () => { const { Registries } = await import('../../../shared/registry.js'), reg = new Registries(); (await import('../../../shared/blocks.js')).default(reg); return buildBlockInfo(reg); })();
const flat = (size = [128, 64, 128], top = 10) => { const w = new VoxelWorld(size, INFO); for (let y = 0; y < top; y++) for (let z = 0; z < size[2]; z++) for (let x = 0; x < size[0]; x++) w.set(x, y, z, y === top - 1 ? 3 : y > top - 4 ? 2 : 1); return w; };
const put = (w, cells) => { for (let i = 0; i < cells.length; i += 4) w.set(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]); };

test('a stroke swept across the floor in a few pictures leaves no gap, and holding still builds no tower', () => {
  for (const radius of [0, 1, 3]) {
    const w = flat(), memory = createMemory(w), offsets = brushOffsets('ball', radius);
    const path = createPath({
      spacing: Math.max(1, radius / 2), find: (o, d) => { const hit = cast(memory, INFO.solid, o, d, 60); return hit && hit.cell.map((v, i) => v + hit.normal[i]); },
      dab(c) { const cells = []; for (let i = 0; i < offsets.length; i += 3) cells.push(c[0] + offsets[i], c[1] + offsets[i + 1], c[2] + offsets[i + 2], RED); const list = brushCells(cells, 'add', { world: w, info: INFO }); memory.note(list); put(w, list); },
    });
    const o = [64, 11.6, 90], look = a => { const d = [Math.sin(a) * 0.96, -0.28, -Math.cos(a) * 0.96], l = Math.hypot(...d); return d.map(v => v / l); };
    for (let i = 0; i < 60; i++) path.move(o, look(-1));
    let high = 0;
    for (let y = 10; y < 64; y++) for (let z = 60; z < 100; z++) for (let x = 30; x < 100; x++) if (w.get(x, y, z)) high = Math.max(high, y);
    assert.ok(high <= 10 + radius, `radius ${radius}: held still it stays ${high - 9} high`);
    for (let i = 1; i <= 4; i++) path.move(o, look(-1 + i * 0.5));            // 115 degrees in four pictures
    for (let a = -1; a <= 1; a += 0.01) { const hit = cast(memory, INFO.solid, o, look(a), 60), near = [0, 1, -1].some(i => [0, 1, -1].some(k => w.get(hit.cell[0] + i, 10, hit.cell[2] + k))); assert.ok(near, `radius ${radius}: a gap at ${a.toFixed(2)}`); }
  }
});

test('add keeps what stands, paint colours only what shows, replace takes one kind and both keep shapes', () => {
  const w = flat(), at = (x, y, z) => w.get(x, y, z);
  w.set(20, 10, 20, GREEN);
  const box = boxCells({ min: [18, 6, 18], max: [22, 12, 22] }, BLUE);
  const added = brushCells(box, 'add', { world: w, info: INFO });
  assert.equal(added.length / 4, 25 * 3 - 1);
  const painted = brushCells(box, 'paint', { world: w, info: INFO });
  assert.ok(painted.length / 4 >= 25 && painted.length / 4 <= 27, `${painted.length / 4} painted`);
  put(w, painted);
  assert.equal(at(20, 10, 20), makeCell(2, 1, 2)); assert.equal(at(20, 9, 19), 2); assert.equal(at(20, 6, 20), 1);
  const swapped = brushCells(box, 'replace', { world: w, info: INFO, from: 1 });
  assert.equal(swapped.length / 4, 25);
  assert.equal(brushCells(box, 'add', { world: w, info: INFO, blocked: () => true }).length, 0);
  assert.equal(brushOffsets('disc', 3, 0).length / 3, brushOffsets('disc', 3, 1).length / 3);
  assert.ok(brushOffsets('disc', 3, 0).every((v, i) => i % 3 !== 0 || v === 0));
  assert.ok(brushOffsets('ball', LIMIT.brush).length / 3 <= LIMIT.slice * 2, 'one dab of the largest ball is two messages at most');
});

// ── earth ───────────────────────────────────────────────────────────────────
/** Heights of an area; fails when anything floats or a single cell sticks out by two or more. */
function survey(w, x0, z0, x1, z1) {
  const h = (x, z) => w.top(x, z);
  let high = -Infinity, low = Infinity, steep = 0;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const t = h(x, z), around = [h(x + 1, z), h(x - 1, z), h(x, z + 1), h(x, z - 1)];
    high = Math.max(high, t); low = Math.min(low, t); steep = Math.max(steep, ...around.map(v => Math.abs(v - t)));
    for (let y = 0; y < t; y++) if (!w.solid(x, y, z)) assert.fail(`a hole under ${x}, ${y}, ${z}`);
    assert.ok(t - Math.max(...around) < 1 && Math.min(...around) - t < 1, `a needle at ${x}, ${z}`);
  }
  return { high, low, steep };
}

test('a hill raised for a long time is wide and walkable, and lowering takes it away again', () => {
  for (const radius of [2, 4, 9]) {
    const w = flat([160, 64, 160]), field = new Map();
    for (let i = 0; i < 60; i++) put(w, sculpt('raise', w, [80, 10, 80], radius, { strength: 0.3, field }));
    const hill = survey(w, 40, 40, 120, 120);
    assert.ok(hill.high >= 13, `radius ${radius}: ${hill.high}`); assert.ok(hill.steep <= 2, `radius ${radius}: steps of ${hill.steep}`);
    assert.equal(w.get(80, w.top(80, 80) - 1, 80), 3, 'grass on top'); assert.equal(w.get(80, w.top(80, 80) - 2, 80), 2, 'and earth below');
    const dig = new Map();
    for (let i = 0; i < 40; i++) put(w, sculpt('lower', w, [80, w.top(80, 80), 80], radius, { strength: 0.3, field: dig }));
    survey(w, 40, 40, 120, 120);
  }
});

test('smoothing rounds a rough field, flattening makes it level, and what is built stays', () => {
  const w = flat();
  let seed = 7;
  for (let z = 40; z < 80; z++) for (let x = 40; x < 80; x++) { seed = (seed * 16807) % 2147483647; for (let y = 10; y < 10 + seed % 5; y++) w.set(x, y, z, 3); }
  const rough = () => { let n = 0; for (let z = 50; z < 70; z++) for (let x = 50; x < 70; x++) n += Math.abs(w.top(x, z) - w.top(x + 1, z)); return n; }, before = rough(), field = new Map();
  for (let i = 0; i < 12; i++) put(w, sculpt('smooth', w, [60, 12, 60], 10, { strength: 0.5, field }));
  assert.ok(rough() < before * 0.3, `${before} -> ${rough()}`);
  for (let y = 9; y < 20; y++) w.set(60, y, 60, makeCell(40));                 // a trunk
  const level = new Map();
  for (let i = 0; i < 20; i++) put(w, sculpt('flatten', w, [56, 12, 56], 9, { strength: 0.4, level: 12, field: level }));
  for (let z = 52; z <= 58; z++) for (let x = 52; x <= 58; x++) assert.equal(w.top(x, z), 12);
  assert.equal(w.top(60, 60), 20);
  for (let y = 9; y < 20; y++) assert.equal(w.get(60, y, 60), makeCell(40));
  for (const op of OPS) assert.doesNotThrow(() => put(w, sculpt(op, w, [0, 10, 0], 6, {})), `${op} in the corner of the world`);
});

test('a hole beside a pond fills with water, and flowers go down with their ground', () => {
  const w = flat(), water = INFO.defs.findIndex(d => d && INFO.liquid[d.num]), cell = makeCell(water);
  for (let y = 7; y < 10; y++) for (let z = 50; z < 60; z++) for (let x = 50; x < 60; x++) w.set(x, y, z, cell);
  const field = new Map();
  for (let i = 0; i < 12; i++) put(w, sculpt('lower', w, [62, 10, 55], 3, { strength: 0.4, field }));
  let wet = 0;
  for (let y = 7; y < 10; y++) for (let x = 60; x < 65; x++) { const c = w.get(x, y, 55); if (c === cell) wet++; else if (c === 0) assert.ok(w.get(x - 1, y, 55) !== cell, `water stands like a wall at ${x}, ${y}`); }
  assert.ok(wet > 0);
});
