// Somebody who came to play: a race, a fight, a score to beat, and something nice for the coins.
// The race, the fight and the cabinets come with wave 3. What docs/SQUADS.md fixes about them is written here, the rest says what is missing.
import { throughTheAtlas } from './kit.mjs';

const HAT = 'Front-page hat', ITEM = 'avatars:paper-boat', PRICE = 20;       // cheap enough for the 60 coins everybody begins with

let ann;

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
    { id: 'race', title: 'Wins a race', needs: ['race'], todo: 'Not written: how a race begins and where its result is saved. The proof has to be a race:finish of Ann with place 1.' },
    door('breakers', 'breakers', 'The Breakers', 'combat'),
    { id: 'waves', title: 'Survives three waves', needs: ['combat'], todo: 'Not written: how the waves are called and what is kept of them. The proof has to be a combat:wave with the number 3 and Ann among its players.' },
    door('tuppenny', 'tuppenny', 'The Tuppenny', 'arcade'),
    { id: 'arcade', title: 'Beats a score at a cabinet', needs: ['arcade'], todo: 'Not written: which cabinet, and what its board is called. The proof has to be a row of Ann on that board, above the one that was there.' },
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
        const bob = await j.person('Bob', { as: true });
        await bob.arrives('overglass');
        await bob.sees('Ann with the hat on', (app, item) => { const p = app.players.all().find(p => p.name === 'Ann'); return p && JSON.stringify(p.equipped).includes(item); }, { arg: ITEM, within: 10000 });
        await bob.do('face Ann', 'wait 1200');
        await bob.picture('Ann in her hat');
      },
    },
  ],
};
