// Somebody opens the address for the first time and ends as a wright whose sign burns over the city. BIBLE.md, "the first ten minutes".
import { comeIn, throughTheMirror } from './kit.mjs';

let ann, home, block;

const tour = j => j.truth.kept('shell', `user:${j.me}`, 'tour')?.done ?? [];

export default {
  id: 'newcomer', title: '1. Newcomer',
  steps: [
    {
      id: 'title', title: 'The title screen stands',
      async run(j) {
        ann = await j.clock('address to title', () => j.person('Ann'));
        await ann.do('until "PRESS START" 20000', 'wait 1200');
        await ann.picture('title');
        await j.expect('nobody has come in yet, the list of people is empty', () => j.truth.one('SELECT count(*) AS n FROM users').n === 0);
      },
    },
    {
      id: 'name', title: 'A name is enough to come in',
      async run(j) {
        await comeIn(ann);
        const user = await j.expect('Ann is written down as a guest', () => { const u = j.truth.user('Ann'); return u?.role === 'guest' && u; });
        j.me = user.id;
        await ann.do('until "WHO ARE YOU" 40000', 'wait 900');
        await ann.picture('mirror');
      },
    },
    {
      id: 'arrival', title: 'Chooses a look and arrives in Overglass',
      async run(j) {
        await ann.do('press Robot', 'wait 600');
        await j.clock('STEP THROUGH to standing', () => throughTheMirror(ann));
        await j.expect('the look Ann chose is saved, and it is not a person any more', () => { const a = j.truth.user('Ann').avatar; return a && !/"kind":"(person|human)"/.test(a) && /robot/i.test(a); });
        await j.expect('Ann is counted as a visitor of Overglass', () => j.truth.visited(j.truth.world('overglass').id, j.me));
        await ann.do('wait 2500');
        await ann.picture('arrival');
      },
    },
    {
      id: 'steps', title: 'Picks up the telephone that rings, and looks through the telescope beside it',
      async run(j) {
        await ann.do('until Ringing 9000', 'walk hunt:machine', 'wait 400', 'key e');
        await j.expect('picking up the telephone is noted as a first step', () => tour(j).includes('use'));
        const { x, z } = await ann.where();
        await ann.do(`walk ${(x + 5).toFixed(1)} ${(z - 7).toFixed(1)}`, 'walk core:telescope', 'wait 400', 'key e');
        await j.expect('walking is noted as well', () => tour(j).includes('walk'));
        await ann.do('wait 900');
        await ann.picture('telescope');
        await ann.do('key Esc', 'wait 1500');
      },
    },
    {
      id: 'world', title: 'Makes a first world at the world maker',
      async run(j) {
        await ann.do('wait 900', 'walk worlds:wish', 'wait 400', 'key e', 'until "MAKE IT" 10000', 'wait 600', 'press Meadow', 'wait 1500');
        await ann.write('What is it called?', 'Late Light');
        await ann.do('wait 300');
        await ann.picture('maker');
        await ann.press('MAKE IT');
        await j.clock('MAKE IT to standing in it', () => ann.arrives('Late Light', 60000));
        home = await j.expect(w => `the world "${w.name}" is saved, it belongs to Ann and nobody else can see it yet`, () => { const w = j.truth.world('Late Light'); return w?.owner_id === j.me && w.visibility === 'private' && w; });
        await ann.do('wait 1500');
        await ann.picture('first world');
      },
    },
    {
      id: 'block', title: 'Places the first block',
      async run(j) {
        await ann.do('turn 0 -35', 'key b', 'wait 900');
        const [[x, y, z, cell]] = await ann.build();
        block = [x, y, z, cell];
        await j.expect(`block ${cell} is saved at ${x} ${y} ${z}`, () => j.truth.block(home.id, x, y, z) === cell);
        await j.expect('30 coins for the first block stand in the ledger', () => j.truth.one('SELECT 1 AS yes FROM ledger WHERE user_id = ? AND amount = 30', j.me));
        await ann.do('wait 700');
        await ann.picture('first block');
        await ann.do('key b', 'wait 300');
      },
    },
    {
      id: 'marquee', title: 'Drops a coin, and the marquee ignites',
      async run(j) {
        const coins = j.truth.coins(j.me);
        await ann.do('walk worlds:slot', 'wait 400', 'face worlds:slot', 'wait 200', 'key e', 'until "Drop the coin" 6000', 'wait 300', 'press "Drop the coin"');
        await j.expect('the coin of Ann lights Late Light, and the world is open to everybody', () => j.truth.lit(home.id)?.user_id === j.me && j.truth.world(home.id).visibility === 'public');
        await j.expect('the ledger holds exactly one coin for the light', () => j.truth.all('SELECT amount FROM ledger WHERE user_id = ? AND amount = -1', j.me).length === 1 && j.truth.coins(j.me) >= coins - 1);
        await ann.do('wait 9000');
        await ann.picture('ignited');
      },
    },
    {
      id: 'over-the-city', title: 'Sees the name over the city, and nothing is lost',
      async run(j) {
        await ann.arrives('overglass', 45000);
        await ann.do('wait 1500');
        await ann.picture('over the city');
        await j.expect('everything is still there: the world, its light and the first block', () => j.truth.lit(home.id) && j.truth.block(home.id, ...block.slice(0, 3)) === block[3]);
        await j.expect('six of the seven first steps are done', () => ['look', 'walk', 'use', 'world', 'block', 'coin'].every(s => tour(j).includes(s)));
      },
    },
  ],
};
