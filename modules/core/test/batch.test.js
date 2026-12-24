// Doors, signs, clocks and arches are drawn together. What a player must never notice: nothing is missing, nothing stays behind, nothing stands where it was.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';

const KINDS = ['core:portal', 'core:marquee', 'core:neon', 'core:clock', 'core:arch'];
const pause = ms => new Promise(done => setTimeout(done, ms));
let s, world;
before(async () => {
  s = await server({ only: ['core'] });
  world = await s.kernel.worlds.create({ name: 'Signs', template: 'core:studio', ownerId: null, visibility: 'public' });
});
after(() => s?.stop());

/** What the batch holds, and the corners of the bodies that are really drawn: [x, y, z, x, y, z]. */
const look = app => app(a => {
  const meshes = [];
  a.engine.scene.traverse(o => { if (o.isMesh && o.visible && o.name.startsWith('core.batch')) meshes.push(o); });
  const box = o => {
    const p = o.geometry.attributes.position, m = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < p.count; i++) [p.getX(i) + o.position.x, p.getY(i), p.getZ(i) + o.position.z].forEach((v, k) => { m[k] = Math.min(m[k], v); m[k + 3] = Math.max(m[k + 3], v); });
    return m;
  };
  const count = name => meshes.find(o => o.name.endsWith(name))?.count ?? 0;
  return { ...a.use('core.batch').stats(), calls: meshes.length, body: meshes.filter(o => o.name === 'core.batch').map(box)[0], glass: count('glass'), hands: count('hands') };
});

test('things come, move, change their words and go, and the picture follows; icons and ghosts stand for themselves', { timeout: 600000 }, async () => {
  await play({ server: s, world: world.id, still: true }, async ({ app }) => {
    const room = s.kernel.rooms.byWorld(world.id)[0], add = (type, x, z, data) => room.props.add({ type, x, y: 8, z, yaw: 0, data }, { save: false });
    const until = async (what, ok) => {
      let now;
      for (let i = 0; i < 100; i++) { now = await look(app); if (ok(now)) return now; await pause(100); }
      return assert.fail(`${what}: ${JSON.stringify(now)}`);
    };
    assert.equal((await look(app)).things, 0, 'the studio has none of them');

    const sign = add('core:marquee', 40, 40, { text: 'FIRST' }), neon = add('core:neon', 46, 40, { text: 'SECOND' }), clock = add('core:clock', 50, 40), arch = add('core:arch', 56, 40, { text: 'THIRD' });
    const door = add('core:portal', 40, 50, { world: 'show:core:void' });
    // words: one, one, two sides of the arch, two sides of the door, which has the name of the world behind it by now
    let now = await until('five things', n => n.things === 5 && n.tiles >= 4 && n.words === 6 && n.body);
    assert.deepEqual([now.glass, now.hands, now.cells], [1, 4, 1]);
    assert.ok(now.calls <= 4, `${now.calls} calls`);
    assert.ok(now.body[3] > 58 && now.body[0] < 38.2);

    room.props.update(arch.id, { x: 20, z: 45 });
    await until('the arch has moved', n => n.body[0] < 17 && n.body[3] < 51);
    room.props.update(sign.id, { data: { text: 'A LONGER NAME IN TWO' } });
    await until('a long name takes two lines', n => n.words === 7);
    room.props.update(clock.id, { x: 100, z: 100, scale: 2 });
    await until('the clock is large and far away', n => n.body[3] > 100.9 && n.body[5] > 100.5);

    for (const p of [neon, clock, arch, door]) room.props.remove(p.id);
    now = await until('only the sign is left', n => n.things === 1 && n.words === 2 && n.body[3] < 43 && n.body[5] < 41);
    assert.deepEqual([now.glass, now.hands], [0, 0]);
    room.props.remove(sign.id);
    await until('nothing is left', n => n.things + n.calls + n.cells + n.tiles === 0);

    // the same thing with other words: its body is there already and is not made again
    const twins = await app(a => {
      const { put, drop, parts } = a.use('core.batch'), { kit } = a.props, own = kit.box, made = [];
      let boxes = 0;
      kit.box = (...args) => { boxes++; return own.apply(kit, args); };
      const plate = text => () => parts(kit).box(1, 1, 0.1, '#804020', [0, 1, 0]).bulbs([[0, 2, 0]]).words(text, 0.9, 0.3, [0, 1, 0.1]);
      const at = (id, x) => ({ id, x, y: 8, z: 50, yaw: 0, scale: 1 });
      try {
        for (const [id, x, text, key] of [['t1', 40, 'ONE', 'plate'], ['t2', 42, 'TWO', 'plate'], ['t3', 44, 'THREE', 'another']]) { put(at(id, x), plate(text), key); made.push(boxes); }
        for (const id of ['t1', 't2', 't3']) drop(id);
        put(at('t1', 40), plate('ONE'), 'plate'); made.push(boxes);                     // nobody has the body any more: it is made anew
        try { put(at('t2', 42), () => { throw new Error('broken'); }, 'plate'); } catch { /* as it should */ }
        parts(kit).box(1, 1, 1, '#ffffff', [0, 0, 0]); made.push(boxes);               // and nobody else is left without shapes
      } finally { kit.box = own; }
      return made;
    });
    assert.deepEqual(twins, [1, 1, 2, 3, 4]);
    const plate = await until('the plate has its words', n => n.things === 1 && n.words === 1 && n.body);
    assert.ok(plate.body[0] < 39.6 && plate.body[3] > 40.4);
    await app(a => a.use('core.batch').drop('t1'));

    const sizes = await app(async (a, kinds) => {
      const out = [];
      for (const id of kinds) { a.props.ghost(id, { x: 60, y: 8, z: 60, ok: true }); out.push([id, (await a.props.picture(id)).length]); }
      a.props.ghost(null, null);
      return out;
    }, KINDS);
    for (const [id, n] of sizes) assert.ok(n > 2500, `the picture of ${id} is nearly empty: ${n}`);
  });
});
