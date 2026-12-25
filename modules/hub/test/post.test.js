// The fingerpost on the terrace: it stands once, out of the way of the pad and of the answering machine, and every board points to a door that exists, on the right side.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { PLACE, WAYS } from '../shared/defs/post.js';
import { PLACES } from '../server/doors.js';

let s, room;
before(async () => {
  s = await server({ only: ['core', 'hub'] });
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  room = s.kernel.rooms.ofUser(ann.me.id);
});
after(() => s?.stop());

test('there is one, beside the pad and not on it', () => {
  const [post, ...more] = room.props.all('hub:fingerpost'), look = room.world.marks.lookout[0], { spawn } = room.world;
  assert.ok(post); assert.equal(more.length, 0);
  assert.deepEqual([post.x, post.z], [look.x + PLACE.x, look.z + PLACE.z]);
  const far = Math.hypot(post.x - spawn[0], post.z - spawn[2]);
  assert.ok(far > 2.5 && far < 8, `${far.toFixed(1)} m from where people arrive`);
});

test('every world of the house with a door in the city has a board', () => {
  for (const [mark, slug] of PLACES) assert.ok(WAYS.some(w => w.mark === mark), `${slug} is not on the post`);
});

test('every board leads to a mark of the city, on the side that it names', () => {
  const look = room.world.marks.lookout[0], coin = room.world.marks['coin-plaque'][0], ahead = [coin.x - look.x, coin.z - look.z];
  for (const w of WAYS) {
    const m = room.world.marks[w.mark]?.[w.n ?? 0];
    assert.ok(m, `${w.name} has a mark`);
    const right = ahead[0] * (m.z - look.z) - ahead[1] * (m.x - look.x);
    assert.equal(right > 0 ? 'right' : 'left', w.side, w.name);
  }
});
