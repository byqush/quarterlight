// Somebody who wants to know who Ida was. The answers of the Hunt stand in no file that a browser can load, and not here either: Node takes them from
// modules/hunt/server while the journey is played.
import { drive } from '../lib-hands.mjs';
import { throughTheAtlas } from './kit.mjs';

const HUNT = '../../modules/hunt/server';
const FOR = 'For the bridge. Go on.', WISH = 'The Long Way Home';

let ann, bob;

const quarters = (j, userId) => j.truth.all('SELECT quarter, from_name FROM hunt_quarters WHERE user_id = ? ORDER BY at', userId);
const has = (j, quarter) => quarters(j, j.a).find(q => q.quarter === quarter);
const earned = (j, quarter, within = 20000) => j.expect(`Ann has earned the quarter of ${quarter}`, () => has(j, quarter), { within });
/** Whatever tells about the last thing has had its time. */
const calm = async (who, ms = 3000) => { await who.do(`wait ${ms}`); await who.clear(); };
const to = async (who, name, slug) => { if (await who.see((app, slug) => app.store.get('world')?.slug === slug, slug)) return; await throughTheAtlas(who, name); await who.arrives(slug, 45000); await calm(who, 1500); };

export default {
  id: 'seeker', title: '5. Seeker',
  steps: [
    {
      id: 'arrival', title: 'Arrives in the city Ida left behind',
      async run(j) {
        ann = await j.person('Ann', { as: true });
        await ann.arrives('overglass');
        j.a = j.truth.user('Ann').id;
        await j.expect('Ann is counted as a visitor of Overglass', () => j.truth.visited(j.truth.world('overglass').id, j.a));
        await ann.do('wait 1500');
        await ann.picture('arrival');
      },
    },
    {
      id: 'trace', title: 'Finds a trace of Ida', needs: ['hunt'],
      async run(j) {
        const found = () => j.truth.all("SELECT trace FROM hunt_traces WHERE user_id = ? AND trace = 'first'", j.a).length;
        await ann.do('walk hunt:machine', 'key e');
        await j.expect('the first trace is written down for Ann', () => found() === 1);
        await ann.do('wait 1500');
        await ann.picture('the tape');
        await ann.do('wait 1000', 'key e', 'wait 2000');
        await j.expect('it is written down once, also when she listens again', () => found() === 1);
      },
    },
    {
      id: 'journal', title: 'Opens the journal and reads it there', needs: ['hunt'],
      async run(j) {
        await calm(ann, 12000);                        // the tape plays, and the journal opens by itself when it has ended
        await ann.do('key j', 'until "What I found" 8000', 'wait 500', 'press "What I found"', 'wait 600');
        const line = await ann.reads('One new message');
        await ann.picture('the journal');
        await j.expect(`the journal says "${line}", and that is the only trace the server knows of her`, () => j.truth.all('SELECT trace FROM hunt_traces WHERE user_id = ?', j.a).length === 1);
        await ann.clear();
      },
    },
    {
      id: 'memory', title: 'Solves the trial of memory', needs: ['hunt', 'world:repair-shop'], seconds: 300,
      async run(j) {
        const { THINGS, SOLUTION } = await import(`${HUNT}/memory/answers.js`);
        await ann.do('walk 284.4 186.6', 'walk 250 165 run', 'walk 262 165.5', 'wait 300', 'key e');
        await ann.arrives('repair-shop', 45000);
        await calm(ann, 1500);
        await ann.before('hunt:shutter', { at: 2.4 });
        await ann.do('key e', 'wait 900');
        await ann.picture('the shutter stays down');
        await calm(ann, 300);
        await j.expect('nobody gets past the shutter who has not been in the four rooms', () => !has(j, 'memory'));
        await ann.do('walk 120.5 66', 'walk 120.5 56', 'wait 1500', 'walk 120.5 64.4', 'walk 114.5 64.5', 'walk 100 64.5', 'wait 1500', 'walk 114.5 64.5', 'walk 120.5 65.5', 'walk 128 69', 'walk 135.6 65.5', 'walk 135.6 56', 'wait 1500');
        await ann.do('walk 135.6 64.5', 'walk 146 64.6', 'wait 1500', 'walk 137 64.6', 'walk 131.5 67', 'walk 128 65.6');
        await ann.before('hunt:shutter', { from: [128, 65.6] });
        await ann.do('key e');
        await ann.sees('her corner', app => app.props.all('hunt:switch').length > 0, { within: 20000 });
        await calm(ann, 3500);
        await ann.picture('the grey corner');
        const near = ([x, , z]) => [Math.min(129.4, Math.max(126.6, x)), Math.min(58, Math.max(52.4, z + 1.2))];
        for (const [key, t] of Object.entries(THINGS)) {
          if (t.each) { const one = t.each[SOLUTION[key]]; await ann.before(t.type, { data: { kind: one.kind }, from: near(one.at) }); await ann.do('key e', 'wait 700'); continue; }
          for (let at = t.start; at !== SOLUTION[key]; at = (at + 1) % t.choices.length) {
            const now = await ann.see((app, type) => { const p = app.props.all(type)[0]; return [p.x, p.y, p.z]; }, t.type);
            await ann.before(t.type, { from: near(now) });
            await ann.do('key e', 'wait 700');
          }
        }
        await ann.before('hunt:switch', { from: [130.3, 58.8] });
        await ann.do('key e', 'wait 3500');
        await ann.picture('as it was');
        await earned(j, 'memory');
        await ann.do('wait 5000');
        await ann.picture('the quarter of memory');
        await calm(ann, 3000);
      },
    },
    {
      id: 'craft', title: 'Solves the trial of craft', needs: ['hunt', 'world:unfinished'], seconds: 400,
      async run(j) {
        const { SOLUTION } = await import(`${HUNT}/craft/answer.js`), { unpack } = await import(`${HUNT}/craft/keep.js`);
        await to(ann, 'The Repair Shop', 'repair-shop');
        await ann.do('walk 128 64.5');
        await ann.before('hunt:small-door', { at: 1.6 });
        await ann.do('key e');
        await ann.arrives('unfinished', 45000);
        await calm(ann, 6000);
        await ann.picture('the way that is missing');
        await ann.do('face hunt:go-lever');                // one arrives beside it
        const run = () => ann.see(app => { const r = app.store.get('state')['hunt.craft']; return r?.path?.length ? { at: r.startAt, left: r.startAt + r.path.at(-1)[3] * 1000 - app.net.now() } : null; });
        let last = 0, laid = 0;
        const roll = async () => {
          await ann.sees('the lever is ready', app => /coin/i.test(app.interact.current()?.label ?? ''), { within: 20000 });
          await ann.do('key e');
          for (let i = 0; ; i++) { const r = await run(); if (r && r.at !== last) { last = r.at; await ann.do(`wait ${Math.ceil(Math.max(0, r.left)) + 2500}`); return; } if (i > 50) throw new Error('the coin did not start'); await ann.do('wait 150'); }
        };
        for (const [i, cells] of SOLUTION.entries()) {
          await roll();
          await ann.see((app, cells) => app.voxels.edit(cells), cells);
          laid += cells.length / 4;
          await j.expect(`${laid} blocks of Ann are kept, up to gap ${i + 1}`, () => unpack(j.truth.kept('hunt', `user:${j.a}`, 'craft.cells')).size === laid, { within: 15000 });
          if (!i) await ann.picture('the first gap is closed');
        }
        j.note('How the wood is laid by hand is played in the journey of the maker. Here it goes through the same door, app.voxels.edit, and the server checks it like every other block.');
        await roll();
        await earned(j, 'craft');
        await ann.picture('the coin is home');
        await calm(ann, 9000);
      },
    },
    {
      id: 'nerve', title: 'Solves the trial of nerve', needs: ['hunt', 'race', 'world:chutes'], seconds: 420,
      async run(j) {
        const { WALK, REST_MS } = await import(`${HUNT}/nerve/route.js`);
        await to(ann, 'The Chutes', 'chutes');
        await ann.before('race:board', { data: { track: 'mile' }, at: 2.4 });
        await ann.do('key e');
        await drive(ann, { track: 'mile', help: true, ms: 200000, until: () => j.truth.score('race:mile', j.a) });
        await j.expect(ms => `Ann has driven the Mile in ${(ms / 1000).toFixed(1)} s, and stopped on the way`, () => j.truth.score('race:mile', j.a));
        await ann.do('hold s', 'wait 2300', 'release s', 'wait 400');
        await ann.picture('across the line');
        await ann.do('key e', 'wait 5000');
        await ann.clear();
        await ann.do('walk 262 420 run', 'walk 224 436 run');
        await ann.before('hunt:hatch', { at: 2.2, run: true });
        await ann.picture('the hatch');
        await ann.do('key e');
        await ann.arrives('shut-chute', 45000);
        await calm(ann, 1500);
        for (const [x, z] of WALK) await ann.do(`walk ${x} ${z}`);
        await ann.picture('the end of the chute');
        await ann.do(`wait ${REST_MS}`);
        await earned(j, 'nerve', 15000);
        await ann.do('wait 3000');
        await ann.picture('the quarter of nerve');
        await calm(ann, 5000);
      },
    },
    {
      id: 'fourth', title: 'Is given the fourth quarter by somebody else', needs: ['hunt'], seconds: 240,
      async run(j) {
        bob = await j.person('Bob', { as: true });
        await bob.arrives('overglass');
        j.b = j.truth.user('Bob').id;
        await bob.do('walk hunt:machine', 'key e');
        await j.expect('Bob has found the first trace, too', () => j.truth.one("SELECT 1 AS yes FROM hunt_traces WHERE user_id = ? AND trace = 'first'", j.b));
        await to(ann, 'Overglass', 'overglass');
        await ann.do('walk 240 199 run', 'walk 208 199 run', 'walk hunt:plaque', 'face hunt:plaque', 'wait 500', 'key e', 'wait 1200');      // past the own door, which would open
        await ann.picture('three of four');
        await calm(ann, 300);
        await j.expect('with three quarters nothing begins', () => quarters(j, j.a).length === 3 && !j.truth.one('SELECT 1 AS yes FROM hunt_finale WHERE user_id = ?', j.a));
        await ann.do('walk 218 199');                    // away from the plaque, where E means the four slots
        await calm(bob, 9000);
        await bob.do('walk 240 199 run', 'walk Ann', 'face Ann', 'wait 400', 'key e', 'until "Give your quarter" 6000', 'wait 400', 'press "Give your quarter"', 'until "Hold it out" 6000', 'wait 500');
        await bob.picture('what it means to give it');
        await bob.do(`type "${FOR}"`, 'press "Hold it out"');
        await ann.do('wait 1500');
        await ann.picture('a quarter is held out');
        await ann.do('key y');
        const q = await j.expect(q => `Ann has a fourth quarter, and the name on it is ${q.from_name}`, () => has(j, 'fourth'), { within: 12000 });
        if (q.from_name !== 'Bob') throw new Error(`the quarter is from ${q.from_name}`);
        await j.expect('Bob has given his away, once and for good', () => j.truth.all('SELECT to_id, line FROM hunt_given WHERE user_id = ?', j.b).filter(g => g.to_id === j.a && g.line === FOR).length === 1);
        await calm(ann, 9000);
      },
    },
    {
      id: 'finale', title: 'Starts the last cabinet', needs: ['hunt'], seconds: 200,
      async run(j) {
        await ann.do('walk hunt:plaque', 'face hunt:plaque', 'wait 500', 'key e', 'wait 5000');
        await ann.picture('one after the other');
        await ann.sees('the question of the last cabinet', () => document.activeElement?.matches('.hunt-finale-ask input'), { within: 30000 });
        await ann.picture('the question');
        await ann.do(`type "${WISH}"`, 'wait 400', 'press "Build it"');
        const end = await j.expect('what Ann answered is a world of her own now', () => { const f = j.truth.one('SELECT world_id, line FROM hunt_finale WHERE user_id = ?', j.a); return f?.world_id && f; }, { within: 15000 });
        await ann.arrives(end.world_id, 45000);
        await j.expect(`it is called "${WISH}" and belongs to her`, () => { const w = j.truth.world(end.world_id); return w?.name === WISH && w.owner_id === j.a; });
        await calm(ann, 3000);
        await ann.picture('the long way home');
      },
    },
  ],
};
