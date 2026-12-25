// Somebody who came to play: a race, a fight, a score to beat, and something nice for the coins.
// Bob comes along: somebody to beat in the race and at the cabinet, and a second pair of hands in the Pit.
import { drive, fight, playCabinet } from '../lib-hands.mjs';
import { throughTheAtlas } from './kit.mjs';

const HAT = 'Front-page hat', ITEM = 'avatars:paper-boat', PRICE = 20;       // cheap enough for the 60 coins everybody begins with

const TRACK = 'change', GAME = 'tram';

let ann, bob;

const ofBob = j => (j.b ??= j.truth.user('Bob').id);
/** What the kernel keeps of somebody's best on a board: { score, meta }. */
const best = (j, board, userId) => { const r = j.truth.one('SELECT score, meta FROM scores WHERE board = ? AND user_id = ?', board, userId); return r && { score: r.score, meta: JSON.parse(r.meta ?? '{}') }; };

/** One of the worlds of wave 3, entered through the atlas like any other. */
const door = (id, slug, name, service) => ({
  id, title: `Finds the way into ${name}`, needs: [`world:${slug}`, service],
  async run(j) {
    await ann.clear();
    await throughTheAtlas(ann, name);
    await ann.arrives(slug, 45000);
    await j.expect(`Ann is counted as a visitor of ${name}`, () => j.truth.visited(j.truth.world(slug).id, j.a));
    await ann.do('wait 1500');
    await ann.picture(name);
  },
});

export default {
  id: 'player', title: '4. Player',
  steps: [
    {
      id: 'arrival', title: 'Arrives with a few coins to begin with',
      async run(j) {
        ann = await j.person('Ann', { as: true });
        await ann.arrives('overglass');
        j.a = j.truth.user('Ann').id;
        j.coins = await j.expect(c => `Ann has ${c} coins`, () => j.truth.coins(j.a));
        await ann.do('wait 1500');
      },
    },
    door('chutes', 'chutes', 'The Chutes', 'race'),
    {
      id: 'race', title: 'Beats somebody in a race', needs: ['race'], seconds: 260,
      async run(j) {
        bob = await j.person('Bob', { as: true, world: 'chutes' });
        await bob.arrives('chutes');
        await ann.before('race:board', { data: { track: TRACK }, at: 2.4 });
        await ann.do('key e');
        await bob.reads(/small change/i, 10000);
        await bob.do('wait 600', 'key y');
        await ann.sees('both sit in a cart', app => app.ents.all('race:cart').filter(e => e.owner).length >= 2, { within: 20000 });
        await ann.do('wait 2500');
        await ann.picture('at the start');
        const won = drive(ann, { track: TRACK, ms: 200000, until: () => best(j, `race:${TRACK}`, j.a) });
        await bob.do('wait 9000', 'hold w', 'wait 2500', 'release w');                 // he is no driver
        await won;
        // These hands drive cleanly and never drift. Against the drivers of the house that is a good place, not the first: Sable Quill drifts.
        await j.expect(r => `Ann came in as number ${r.meta.place} of ${r.meta.count} in ${(r.score / 1000).toFixed(2)} s`, () => { const r = best(j, `race:${TRACK}`, j.a); return r?.meta.count >= 2 && r.meta.place < r.meta.count && r; });
        await ann.do('wait 2500');
        await ann.picture('the result');
      },
    },
    door('breakers', 'breakers', 'The Breakers', 'combat'),
    {
      id: 'waves', title: 'Survives three waves', needs: ['combat'], seconds: 420,
      async run(j) {
        await bob.clear();
        await throughTheAtlas(bob, 'The Breakers');
        await bob.arrives('breakers', 45000);
        for (const who of [ann, bob]) { await who.before('arena:lever', { from: [80, 104.6] }); await who.do('key e', 'wait 1500'); }
        await ann.picture('down in the Pit');
        const wave = await fight([ann, bob], { ms: 380000, until: () => { const n = j.truth.score('arena:wave', j.a) ?? 0; return n >= 3 && n; } });
        await j.expect(n => `Ann has cleared wave ${n}`, () => (j.truth.score('arena:wave', j.a) ?? 0) >= 3 && wave);
        await ann.picture('after the third wave');
      },
    },
    door('tuppenny', 'tuppenny', 'The Tuppenny', 'arcade'),
    {
      id: 'arcade', title: 'Beats a score at a cabinet', needs: ['arcade'], seconds: 240,
      async run(j) {
        await bob.clear();
        await throughTheAtlas(bob, 'The Tuppenny');
        await bob.arrives('tuppenny', 45000);
        const board = `arcade:${GAME}`, sit = async who => { await who.before('arcade:cabinet', { data: { game: GAME }, at: 1.3 }); await who.do('key e'); }, up = async who => { await who.do('key Esc', 'wait 700'); await who.clear(); };
        await sit(bob);
        await playCabinet(bob, { ms: 14000 });
        await up(bob);
        const his = await j.expect(n => `Bob has left ${n} points on the board`, () => j.truth.score(board, ofBob(j)));
        await bob.do('hold s', 'wait 900', 'release s');                              // out of the way
        await sit(ann);
        await playCabinet(ann, { ms: 45000 });
        await ann.picture('at the cabinet');
        await up(ann);
        await j.expect(n => `Ann has ${n} points and stands above him`, () => { const n = j.truth.score(board, j.a); return n > his && n; });
      },
    },
    {
      id: 'spend', title: 'Spends coins on something to wear',
      async run(j) {
        await ann.clear();
        const before = j.truth.coins(j.a);
        await ann.do('key k', 'until "Closet" 8000', 'wait 900', 'press Closet', 'wait 900', `press "${HAT}"`, 'until "Buy for" 5000', 'wait 700');
        await ann.picture('trying it on');
        await ann.do('press "Buy for"');
        await j.expect(`the ${HAT} belongs to Ann`, () => j.truth.things(j.a).some(t => t.item === ITEM));
        await j.expect(`exactly ${PRICE} coins are gone, and the ledger says so`, () => j.truth.coins(j.a) === before - PRICE && j.truth.one('SELECT 1 AS yes FROM ledger WHERE user_id = ? AND amount = ?', j.a, -PRICE));
      },
    },
    {
      id: 'wear', title: 'Wears it, and the others can see it',
      async run(j) {
        await ann.do('wait 600', 'press Done', 'wait 600');
        await ann.clear();
        await j.expect(`the ${HAT} is saved as worn`, () => j.truth.things(j.a).some(t => t.item === ITEM && t.equipped));
        await bob.clear();
        for (const who of [ann, bob]) { await throughTheAtlas(who, 'Overglass'); await who.arrives('overglass', 45000); await who.clear(); }
        await bob.sees('Ann with the hat on', (app, item) => { const p = app.players.all().find(p => p.name === 'Ann'); return p && JSON.stringify(p.equipped).includes(item); }, { arg: ITEM, within: 10000 });
        await bob.do('face Ann', 'wait 1200');
        await bob.picture('Ann in her hat');
      },
    },
  ],
};
