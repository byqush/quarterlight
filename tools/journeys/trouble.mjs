// Everything that goes wrong on a normal evening: a typo in the password, a line that breaks, a server that dies, a full world, a send-off and a ban.
import { randomBytes } from 'node:crypto';
import { sleep } from '../lib-args.mjs';
import { makeWorld, openTheDoors, signIn, signUp, throughTheAtlas, throughTheMirror } from './kit.mjs';

const NAME = 'Small Hours', RUDE = 'Shouting at the others', AGAIN = 'Shouting again after a warning';
const LINE = /WebSocket|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|ERR_NETWORK|Failed to fetch|Failed to load resource/;      // what a browser itself says about a line that is gone
const REFUSED = /status of 40[0-9]|status of 429|refused: [A-Z]+ \S+ with 4\d\d/;      // and about a closed door, in its own words or in those of tools/drive.mjs

let ann, bob, cat, dot, home, pass, bobsPass, floor;

/** Clicks on the ground a few steps ahead and answers the cell that changed. */
async function put(who, x, z) {
  await who.do(`face ${x + 0.5} ${floor} ${z + 0.5}`, 'wait 250');
  return (await who.build())[0];
}
/** The Front desk: finds a person and takes a measure with a reason. */
async function decide(name, label, reason) {
  await ann.clear();
  await ann.menu('Front desk');
  await ann.do('wait 700', 'press People', 'wait 500');
  await ann.write('Find a name', name);
  await ann.do('wait 700', `press "${name}"`, 'wait 700', `press "${label}"`, 'wait 300');
  await ann.write(`The reason, which ${name} will read`, reason);
  await ann.do('wait 300', `press "${label} ${name}"`, 'wait 300');
}
/** The page with which the server says goodbye. */
const farewell = who => who.sees('the page YOUR GAME ENDS HERE with a reason', () => document.getElementById('ql-halt')?.innerText ?? null, { within: 8000 });
/** Bob opens the address again and signs in. */
async function comesBack(j) {
  await bob.leaves();
  bob = await j.person('Bob');
  await signIn(bob, bobsPass);
}

export default {
  id: 'trouble', title: '6. Trouble',
  steps: [
    {
      id: 'password', title: 'A wrong password stays outside, the right one comes in', tolerate: REFUSED,
      async run(j) {
        pass = randomBytes(9).toString('base64url');                 // only for this empty database, gone with it
        ann = await j.person('Ann');
        await signUp(ann, pass);
        const user = await j.expect('Ann has an account, and as the first one here she runs the place', () => { const u = j.truth.user('Ann'); return u?.role === 'admin' && u; });
        j.a = user.id;
        await throughTheMirror(ann);
        await ann.leaves();
        ann = await j.person('Ann');
        await signIn(ann, 'not-the-password');
        const says = await ann.reads(/password.*wrong|wrong.*password/i, 8000);
        j.note(`The door says: ${says}`);
        await ann.do('wait 300');
        await ann.picture('wrong password');
        await j.expect(r => `the server refuses the wrong password (${r.status})`, async () => { const r = await j.truth.door('Ann', 'not-the-password'); return !r.ok && r; });
        if (await ann.id()) throw new Error('The page took Ann in with the wrong password');
        await ann.write('PASSWORD', pass);
        await ann.do('press "SIGN IN"');
        await ann.arrives('overglass');
        await j.expect('with the right one the same account is there again', async () => (await ann.id()) === j.a && (await j.truth.door('Ann', pass)).ok);
      },
    },
    {
      id: 'cut', title: 'The line is cut in the middle of building', tolerate: LINE,
      async run(j) {
        await makeWorld(ann, 'Studio', NAME);
        home = await j.expect(`${NAME} belongs to Ann`, () => { const w = j.truth.world(NAME); return w?.owner_id === j.a && w; });
        const [sx, , sz] = home.spawn.map(Math.floor);
        [, floor] = home.spawn.map(Math.floor);
        await ann.ownEyes();
        await ann.do('wait 700', 'key b', 'wait 700');
        j.before = await put(ann, sx - 3, sz - 3);
        await j.expect('the block from before is saved', () => j.truth.block(home.id, ...j.before.slice(0, 3)) === j.before[3]);
        const { context } = ann.p, back = () => ann.sees('that the line is back', app => app.store.get('online') === true, { within: 30000 });
        try {
          await context.setOffline(true);
          await j.clock('until the page notices', () => ann.sees('that the line is gone', app => app.store.get('online') === false, { within: 25000 }));
          await ann.do('wait 1200');
          await ann.picture('no line');
          await j.clock('from the line being there again to playing on', async () => { await context.setOffline(false); await back(); await ann.arrives(NAME, 15000); });
        } finally { await context.setOffline(false); }
        if (await ann.see(app => app.store.get('mode')) !== 'build') await ann.do('key b', 'wait 600');
        j.after = await put(ann, sx - 1, sz - 5);
        await j.expect('a block placed afterwards is saved in the same world', () => j.truth.block(home.id, ...j.after.slice(0, 3)) === j.after[3]);
        await j.expect('and the one from before still stands', () => j.truth.block(home.id, ...j.before.slice(0, 3)) === j.before[3]);
      },
    },
    {
      id: 'killed', title: 'The server dies and is started again', tolerate: LINE,
      async run(j) {
        await sleep(2000);                                                   // what happened before is older than the two seconds that may be lost
        await j.server.kill();
        await ann.sees('that the server is gone', app => app.store.get('online') === false, { within: 15000 });
        await ann.do('wait 1200');
        await ann.picture('server gone');
        await j.clock('from starting the server again to playing on, without a click', async () => {
          await j.server.start();
          await ann.sees('that the server is back', app => app.store.get('online') === true, { within: 30000 });
          await ann.arrives(NAME, 20000);
        });
        await j.expect('both blocks came through the crash', () => [j.before, j.after].every(b => j.truth.block(home.id, ...b.slice(0, 3)) === b[3]));
        if (await ann.see(app => app.store.get('mode')) !== 'build') await ann.do('key b', 'wait 600');
        const [sx, , sz] = home.spawn.map(Math.floor), next = await put(ann, sx - 4, sz - 1);
        await j.expect('Ann builds on, still signed in, and it is saved', () => j.truth.block(home.id, ...next.slice(0, 3)) === next[3]);
        await ann.do('wait 700');
        await ann.picture('playing on');
        await ann.do('key b', 'wait 300');
      },
    },
    {
      id: 'full', title: 'A full world opens a second copy instead of a closed door',
      async run(j) {
        await openTheDoors(ann);
        await ann.do('press Rules', 'wait 500', 'press Places', 'key Home', 'wait 100', 'key ArrowRight');
        await j.expect(`${NAME} is open to everybody and has two places`, () => { const w = j.truth.world(home.id); return w.visibility === 'public' && w.rules.maxPlayers === 2; });
        await ann.clear();
        dot = await j.witness('Dot', { keepChunks: false });
        await dot.enter(home.id);
        const most = await j.expect('Ann and Dot fill it: two of two places are taken', async () => { const { copies } = await dot.request('net.copies'); return copies.length === 1 && copies[0].people === 2 && copies[0].most === 2 && copies; });
        bobsPass = randomBytes(9).toString('base64url');
        bob = await j.person('Bob');
        await signUp(bob, bobsPass);
        await throughTheMirror(bob);
        j.b = j.truth.user('Bob').id;
        await bob.do('wait 900');
        await throughTheAtlas(bob, NAME);
        await bob.arrives(NAME, 45000);
        await j.expect(c => `Bob stands in the second copy: ${c.map(x => `${x.people} of ${x.most} in number ${x.number}`).join(', ')}`, async () => {
          const { copies } = await dot.request('net.copies');
          return copies.length === 2 && copies[0].people === most[0].people && copies[1].people === 1 && copies;
        });
        await j.expect(`Bob is counted as a visitor of ${NAME}`, () => j.truth.visited(home.id, j.b));
        await bob.do('wait 1500');
        await bob.picture('the second copy');
      },
    },
    {
      id: 'kicked', title: 'Somebody is sent out, reads why, and may come back',
      async run(j) {
        await decide('Bob', 'Send out', RUDE);
        await j.expect('the measure is on record with its reason and the name of Ann', () => { const [s] = j.truth.sanctions(j.b); return s?.kind === 'kick' && s.reason === RUDE && s.byName === 'Ann'; });
        const says = await farewell(bob);
        if (!says.includes(RUDE)) throw new Error(`Bob does not read the reason. The page says: ${says}`);
        await bob.do('wait 300');
        await bob.picture('sent out');
        await comesBack(j);
        await bob.arrives(null, 45000);
        await j.expect('Bob may come back: the server lets him in with his password', async () => (await j.truth.door('Bob', bobsPass)).ok);
      },
    },
    {
      id: 'banned', title: 'Somebody is banned, and the door stays shut', tolerate: REFUSED,
      async run(j) {
        await decide('Bob', 'Ban', AGAIN);
        await ann.do('until "They have to leave now" 4000', 'wait 400');
        await ann.picture('the decision');
        await ann.press('Ban');
        await j.expect('the ban is on record with its reason and the name of Ann', () => { const [s] = j.truth.sanctions(j.b); return s?.kind === 'ban' && s.reason === AGAIN && s.byName === 'Ann'; });
        const says = await farewell(bob);
        if (!says.includes(AGAIN)) throw new Error(`Bob does not read the reason. The page says: ${says}`);
        await bob.do('wait 300');
        await bob.picture('banned');
        await j.expect(r => `the server refuses his right password and says why: ${r.says}`, async () => { const r = await j.truth.door('Bob', bobsPass); return !r.ok && r.says?.includes(AGAIN) && r; });
        await comesBack(j);
        await bob.reads(AGAIN, 8000);
        await bob.do('wait 300');
        await bob.picture('the door stays shut');
        cat = await j.witness('Cat', { keepChunks: false });
        await j.expect('others from the same house still come in', async () => !!(await cat.enter('overglass')));
      },
    },
  ],
};
