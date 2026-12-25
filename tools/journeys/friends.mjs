// Two people who have never met end as friends with a house they built together, and neither can wipe out what the other made.
import { sleep } from '../lib-args.mjs';
import { makeWorld, throughTheAtlas } from './kit.mjs';

let ann, bob, listener, home, floor;

/** E on the other person, and one line of the menu that opens. */
async function ask(who, whom, words) {
  await who.clear();
  await who.do(`face ${whom.name}`);
  await who.sees(`the sign E ${whom.name}`, (app, name) => app.interact.current()?.label === name, { arg: whom.name, within: 8000 });
  await who.do('key e', 'until "Look at the card" 5000', 'wait 250', `press "${words}"`);
}
/** Clicks on the ground and answers the one cell that changed. */
async function put(who, x, z, button) {
  await who.do(`face ${x + 0.5} ${floor} ${z + 0.5}`, 'wait 200');
  const [cell] = await who.build(button);
  return cell;
}

export default {
  id: 'friends', title: '2. Two friends',
  steps: [
    {
      id: 'meet', title: 'Two strangers meet and become friends',
      async run(j) {
        ann = await j.person('Ann', { as: true });
        bob = await j.person('Bob', { as: true });
        await ann.arrives('overglass');
        await bob.arrives('overglass');
        j.a = j.truth.user('Ann').id;
        j.b = j.truth.user('Bob').id;
        await ann.do('walk Bob');
        await ask(ann, bob, 'Add friend');
        await bob.do('until "wants to be friends" 8000', 'wait 700');
        await bob.picture('a question');
        await bob.do('key y');
        await j.expect('Ann and Bob are written down as friends', () => j.truth.friends(j.a, j.b));
      },
    },
    {
      id: 'talk', title: 'One speaks, the other hears it',
      async run(j) {
        listener = await j.witness('Dot', { keepChunks: false });
        await listener.enter('overglass');
        await ann.do('key Enter', 'wait 300', 'type "Have you built anything yet?"', 'key Enter');
        await j.expect('the server passes the words on to everybody near, under the name of Ann', async () => {
          const line = await listener.next('social.line', d => JSON.stringify(d).includes('Have you built anything yet?'), 2000);
          return JSON.stringify(line).includes(j.a);
        });
        await bob.reads('Have you built anything yet?');
        await bob.picture('heard');
        await listener.close();                        // Dot has heard it and stands in the way of the others otherwise
      },
    },
    {
      id: 'party', title: 'They travel as a party',
      async run(j) {
        await ann.do('wait 500');
        await ask(ann, bob, 'Invite into your party');
        await bob.do('until "Travel with Ann" 8000', 'wait 700', 'key y');
        await ann.do('until "joined the party" 8000');
        await throughTheAtlas(ann, 'The Model Room');
        await ann.arrives('model-room');
        // Bob does nothing at all: a party goes through every door together.
        await j.clock('until the other one follows', () => bob.arrives('model-room', 30000));
        const { id } = j.truth.world('model-room');
        await j.expect('both are counted as visitors of the Model Room, and only Ann opened the door', () => j.truth.visited(id, j.a) && j.truth.visited(id, j.b));
        await bob.do('wait 1200');
        await bob.picture('travelled together');
      },
    },
    {
      id: 'trust', title: 'One makes a world and lets the other build there',
      async run(j) {
        // The party would take Bob along. He says Stay this time, and goes after her from the page of his friends.
        const stays = bob.do('until "Go now" 60000', 'wait 300', 'key n');
        await makeWorld(ann, 'Studio', 'Two Hammers');
        await stays;
        home = await j.expect('Two Hammers belongs to Ann', () => { const w = j.truth.world('Two Hammers'); return w?.owner_id === j.a && w; });
        [, floor] = home.spawn;
        await ann.do('wait 800', 'key l', 'until "World settings" 8000', 'wait 500', 'press People', 'wait 500');
        await ann.write('Name of a player', 'Bob');
        await ann.do('press "Make builder"');
        await j.expect('Bob is a builder of Two Hammers', () => j.truth.one('SELECT role FROM world_members WHERE world_id = ? AND user_id = ?', home.id, j.b)?.role === 'editor');
        await ann.do('wait 500');
        await ann.picture('made a builder');
        await ann.clear();
        await bob.clear();
        await bob.do('key o', 'wait 700', 'press Friends', 'until "Friends may see where I am" 8000', 'wait 500', 'press Join');      // in a party O opens the page of the party
        await bob.arrives('Two Hammers', 45000);
        await j.expect('Bob is counted as a visitor of Two Hammers', () => j.truth.visited(home.id, j.b));
      },
    },
    {
      id: 'build', title: 'Both build at the same time',
      async run(j) {
        const [sx, , sz] = home.spawn.map(Math.floor);
        for (const who of [ann, bob]) { await who.ownEyes(); await who.do('key b', 'wait 700'); }
        await bob.do('key 2', 'wait 200');
        j.first = await put(ann, sx - 3, sz - 3);
        j.second = await put(ann, sx - 1, sz - 5);
        const his = [];
        await Promise.all([put(ann, sx - 4, sz - 1).then(c => { j.third = c; }), put(bob, sx + 2, sz - 4).then(c => his.push(c))]);
        j.his = his[0];
        for (const [who, [x, y, z, cell]] of [['Ann', j.first], ['Ann', j.second], ['Ann', j.third], ['Bob', j.his]]) await j.expect(`the block of ${who} at ${x} ${y} ${z} is saved`, () => j.truth.block(home.id, x, y, z) === cell);
        await bob.sees('the blocks of Ann', (app, [x, y, z, cell]) => app.voxels.get(x, y, z) === cell, { arg: j.third });
        await bob.do('wait 400');
        await bob.picture('building together');
      },
    },
    {
      id: 'undo', title: 'Undo spares the work of the friend',
      async run(j) {
        // Bob takes a block of Ann away and puts his own into the same place. Then Ann takes back everything she did.
        const [x, y, z, cell] = j.second;
        await bob.do(`face ${x + 0.5} ${y + 0.5} ${z + 1}`, 'wait 200');
        const [gone] = await bob.build('right');
        if (gone[0] !== x || gone[1] !== y || gone[2] !== z) throw new Error(`Bob aimed at the block of Ann at ${x} ${y} ${z} and took away the one at ${gone.slice(0, 3).join(' ')}`);
        const swapped = await put(bob, x, z);
        await j.expect(`now a block of Bob is saved where one of Ann was, at ${x} ${y} ${z}`, () => j.truth.block(home.id, x, y, z) === swapped[3] && swapped[3] !== cell);
        for (let i = 0; i < 3; i++) await ann.do('key Control+z', 'wait 500');
        await sleep(1600);                             // longer than the server waits before it saves: what is true now stays true
        const at = c => j.truth.block(home.id, c[0], c[1], c[2]);
        await j.expect('the two blocks that were still hers are gone', () => at(j.first) === 0 && at(j.third) === 0);
        await j.expect('both blocks of Bob still stand', () => at(j.his) === j.his[3] && at(j.second) === swapped[3]);
        await ann.picture('after undo');
      },
    },
  ],
};
