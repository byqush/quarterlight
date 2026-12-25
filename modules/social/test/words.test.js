// What was written, and whom it reaches: lines and letters that wait, voice after the line was gone, and where the keyboard is afterwards. One real
// browser with real keys plays Ann; Bob, Cat and Dan are players without one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';

const PASS = 'lanterns at noon', SHEET = '.social-paper.is-blank textarea', SEND = '.social-writing-foot button';

test('words keep their addressee, and nothing is said to be over, on or delivered before the server has', { timeout: 840000 }, async t => {
  const s = await server({ only: ['core', 'social'] }), { kernel: k } = s;
  t.after(() => s.stop());
  const queue = setInterval(() => console.error('still waiting for a free browser'), 30000);      // standing in the queue is not hanging
  t.after(() => clearInterval(queue));
  const [bob, cat, dan] = [await s.client({ name: 'Bob', password: PASS, keepChunks: false }), await s.client({ name: 'Cat', password: PASS, keepChunks: false }), await s.client({ name: 'Dan', keepChunks: false })];
  for (const c of [bob, cat, dan]) await c.enter('overglass');

  await play({ server: s, world: 'overglass', name: 'Ann', size: [1280, 800], quality: 0, still: true, tolerate: /./ }, async ({ app, page, key, type, wait }) => {
    clearInterval(queue);
    const me = await app(a => a.store.get('me').id), room = () => k.rooms.playerOf(me);
    k.db.run("UPDATE users SET role = 'user' WHERE id = ?", me);
    k.users.get(me).guest = false;                                   // gifts need a name with a password
    for (const c of [bob, cat]) for (const [x, y] of [[me, c.me.id], [c.me.id, me]]) k.db.run('INSERT INTO social_friends VALUES (?, ?, ?) ON CONFLICT DO NOTHING', x, y, k.now());
    k.wallet.grant(me, 1000, 'For the test');
    k.net.toUser(me, 'social.friends', await app(a => a.net.request('social.friends')));

    const line = () => app(() => { const p = document.querySelector('.social-chat'); return [p.dataset.channel, p.querySelector('.social-channel').innerText, p.querySelector('input').value]; });
    const isOpen = on => wait((a, want) => document.querySelector('.social-chat').classList.contains('is-open') === want, 5000, on);
    const enter = async open => { await key('Enter'); await isOpen(open); };
    const whisper = async (c, text) => { await app((a, id) => a.use('social').whisper(id), c.me.id); await isOpen(true); await type(text); };
    const refused = text => wait((a, words) => [...document.querySelectorAll('.social-line.is-note')].some(p => p.textContent.includes(words)), 5000, text);
    const catHeard = async () => { await cat.request('clock', { c: 0 }); return cat.got('social.line').map(l => l.text); };
    const focus = () => app(() => { const e = document.activeElement; return e.dataset?.tab ?? e.dataset?.keep ?? (e.innerText || e.className || e.localName).trim(); });

    await t.test('a whisper that is left half written stays a whisper for the same person', async () => {
      await cat.request('social.say', { channel: 'whisper', to: me, text: 'hello Ann' });
      await whisper(bob, 'secret about cat');
      await app(a => a.use('social').people('friends'));
      await isOpen(false);
      await app(a => a.ui.closeAll());
      await enter(true);
      assert.deepEqual(await line(), ['whisper', 'To Bob', 'secret about cat']);
      await enter(false);
      assert.equal((await bob.next('social.line', l => l.text === 'secret about cat')).channel, 'whisper');
      assert.ok(!(await catHeard()).includes('secret about cat'));
    });

    await t.test('a whisper that arrives meanwhile does not turn the next line to somebody else', async () => {
      await cat.request('social.say', { channel: 'whisper', to: me, text: 'are you there' });
      await wait(() => /are you there/.test(document.querySelector('.social-lines').textContent));
      await enter(true);
      assert.deepEqual(await line(), ['whisper', 'To Bob', '']);
      await key('Tab');
      assert.deepEqual(await line(), ['whisper', 'To Cat', ''], 'whoever whispered last is one press away');
      await key('Tab');
      assert.deepEqual(await line(), ['here', 'Here', '']);
      await key('Escape');
    });

    await t.test('arrow up brings the whisper back together with its person', async () => {
      await enter(true);
      for (let i = 0; i < 4 && (await line())[0] !== 'here'; i++) await key('Tab');
      await key('ArrowUp');
      assert.deepEqual(await line(), ['whisper', 'To Bob', 'secret about cat']);
      await key('ArrowDown');
      assert.deepEqual(await line(), ['here', 'Here', '']);
      await key('Escape');
    });

    await t.test('a refused whisper and a line for a party that is over go to nobody else', async () => {
      await whisper(dan, 'only Dan may know');
      await dan.close();
      await enter(false);
      await refused('Dan is not online right now');
      await enter(true);
      assert.deepEqual(await line(), ['whisper', 'To Dan', 'only Dan may know']);
      await key('Escape');

      await app((a, id) => a.net.request('social.party.invite', { to: id }), bob.me.id);
      const { party } = await bob.next('social.party.invited', d => !d.off);
      await bob.request('social.party.answer', { party, yes: true });
      await wait(a => a.use('social').inParty());
      await enter(true);
      for (let i = 0; i < 4 && (await line())[0] !== 'party'; i++) await key('Tab');
      await type('only for the party');
      await bob.request('social.party.leave');
      await wait(a => !a.use('social').inParty());
      await enter(false);
      await refused('You are not in a party');
      await enter(true);
      assert.deepEqual(await line(), ['party', 'Party', 'only for the party']);
      await enter(false);
      assert.deepEqual((await catHeard()).filter(text => /only/.test(text)), []);
      await enter(true);
      await key('Escape');
    });

    await t.test('an invitation that comes while the page Party is open stands on it, and one answer is enough for page and card', async () => {
      await app(a => a.use('social').people('party'));
      await bob.request('social.party.invite', { to: me });
      const yes = page.locator('.social-person button', { hasText: 'Come along' });
      await yes.click({ timeout: 5000 });
      await wait(a => a.use('social').inParty() && !document.querySelector('.social-ask') && ![...document.querySelectorAll('.social-person button')].some(b => b.textContent === 'Come along'));
      await bob.request('social.party.leave');
      await wait(a => !a.use('social').inParty());
      await app(a => a.ui.closeAll());
      await sleep(500);                                              // right after a card has gone the keys rest
    });

    await t.test('a journey that begins by itself is offered above an open panel, where it can be refused', async () => {
      const loft = await k.worlds.create({ name: 'Loft', template: 'core:studio', ownerId: bob.me.id, visibility: 'public' });
      await bob.request('social.party.invite', { to: me });
      await wait(() => document.querySelector('.social-ask'));
      await key('y');
      await wait(a => a.use('social').inParty());
      await app(a => a.use('social').people('party'));
      await bob.enter(loft.id);
      const stay = page.locator('.social-ask button', { hasText: 'Stay' });
      await stay.click({ timeout: 5000 });                           // refused by the browser as long as the panel lies above it
      await bob.next('notice', d => /stays behind this time/.test(d.text));
      await page.locator('.social-person button', { hasText: 'Take me to Bob' }).click();
      await wait(a => a.store.get('world').name === 'Loft' && !a.ui.anyOpen() && !a.travel.busy, 15000);
      await bob.request('social.party.leave');
      await bob.enter('overglass');
      await app(a => a.travel.to('overglass'));
      await wait(a => a.store.get('world').slug === 'overglass' && !a.travel.busy, 15000);
    });

    await t.test('the mark of whoever looks after the place stands beside the name', async () => {
      await bob.request('social.say', { channel: 'here', text: 'the lamps are on' });
      await cat.request('social.say', { channel: 'here', text: 'so they are' });
      await wait(() => /so they are/.test(document.querySelector('.social-lines').textContent));
      const marks = await app(() => Object.fromEntries([...document.querySelectorAll('.social-line[data-by]')].map(p => [p.querySelector('.social-said')?.textContent, p.querySelector('.social-office')?.title ?? null])));
      assert.deepEqual([marks['the lamps are on'], marks['so they are']], ['Runs this place', null]);
    });

    await t.test('somebody who is muted for me is not read until I take it back, is not told, and stays in the party', async () => {
      const shown = () => app(() => [...document.querySelectorAll('.social-line[data-by]')].filter(p => !p.hidden).map(p => p.querySelector('.social-said')?.textContent));
      const more = async words => {
        await app((a, id) => a.bus.emit('ui:player', { id }), bob.me.id);
        await page.locator('button', { hasText: 'More' }).click();
        await page.locator('button', { hasText: words }).click();
      };
      await bob.request('social.party.invite', { to: me });
      await wait(() => document.querySelector('.social-ask'));
      await sleep(500);
      await key('y');
      await wait(a => a.use('social').inParty());
      await bob.request('social.say', { channel: 'here', text: 'loud before' });
      await wait(() => /loud before/.test(document.querySelector('.social-lines').textContent));
      bob.clear();
      await more('Mute for me');
      await bob.request('social.say', { channel: 'party', text: 'loud in the party' });
      await bob.request('social.say', { channel: 'whisper', to: me, text: 'loud in secret' });
      await cat.request('social.say', { channel: 'here', text: 'quiet evening' });
      await wait(() => /quiet evening/.test(document.querySelector('.social-lines').textContent));
      const read = await shown();
      assert.ok(read.includes('quiet evening') && !read.some(text => /loud/.test(text)), read.join(', '));
      assert.equal(await app(a => a.use('social').inParty()), true);
      assert.equal(bob.got('notice').length, 0, 'he is told nothing');
      await more('Take the mute back');
      assert.equal((await shown()).filter(text => /loud/.test(text)).length, 3, 'and what he said meanwhile is there');
      await bob.request('social.party.leave');
      await wait(a => !a.use('social').inParty());
      await app(a => a.ui.closeAll());
    });

    const write = async c => { await app((a, id) => a.use('social').write(id), c.me.id); await page.waitForSelector(SHEET); };
    const sheet = () => app(() => [document.querySelector('.social-paper-dear').innerText, document.querySelector('.social-paper.is-blank textarea').value, document.querySelector('.social-tray input[type=number]').value]);

    await t.test('a letter that was begun for one person waits while another one is written', async () => {
      await write(bob);
      await sleep(150);
      await type('Bob, I do not trust Cat.');                        // the sheet has the keyboard at once
      await page.locator('.social-tray input[type=number]').fill('300');
      await write(cat);
      assert.deepEqual(await sheet(), ['Dear Cat,', '', '']);
      await page.locator('button', { hasText: 'All letters' }).click();
      await page.locator('button', { hasText: 'Another letter' }).click();
      await page.locator(`.social-letter-people [data-user="${cat.me.id}"]`).click();
      assert.deepEqual(await sheet(), ['Dear Cat,', '', ''], 'another letter begins empty');
      await page.locator('button', { hasText: 'All letters' }).click();
      await page.locator('button', { hasText: 'Go on writing to Bob' }).click();
      assert.deepEqual(await sheet(), ['Dear Bob,', 'Bob, I do not trust Cat.', '300']);
    });

    await t.test('a letter changed after a lost answer is not called delivered, and is sent with the next press', async () => {
      const { run } = k.db, had = k.wallet.balance(me);
      k.db.run = function (sql, ...rest) {
        const r = run.call(this, sql, ...rest);
        if (/INSERT INTO social_letters /.test(sql)) { k.db.run = run; for (const ws of k.net._userSockets(me)) ws.terminate(); }
        return r;
      };
      await page.locator(SEND).click();
      await wait(() => [...document.querySelectorAll('.toast')].some(x => /connection was lost/.test(x.textContent)), 9000);
      await wait(a => a.net.online, 9000);
      assert.equal(k.wallet.balance(me), had - 300);
      await page.locator('.social-paper-to').click();
      await page.locator(`.social-letter-people [data-user="${cat.me.id}"]`).click();
      await page.locator(SHEET).fill('Dear Cat, this is for you');
      await page.locator('.social-tray input[type=number]').fill('5');
      await page.locator(SEND).dblclick();
      await wait(() => /first letter to Bob had arrived after all/.test(document.querySelector('.social-writing-foot').textContent));
      assert.deepEqual(await sheet(), ['Dear Cat,', 'Dear Cat, this is for you', '5']);
      assert.equal(k.wallet.balance(me), had - 300, 'neither the first nor the second half of a double click has sent it');
      await wait(() => !document.querySelector('.social-writing-foot button').disabled);
      await page.locator(SEND).click();
      assert.equal((await cat.next('social.letter')).text, 'Dear Cat, this is for you');
      assert.equal(k.wallet.balance(me), had - 305);
      await wait(() => document.querySelector('.social-letters')?.dataset.view === 'box');
    });

    await t.test('the focus comes back after an action, and never to a button that takes it back', async () => {
      const { run } = k.db;
      await write(bob);
      await page.locator(SHEET).fill('x');
      k.db.run = function (sql, ...rest) { if (/INSERT INTO social_letters /.test(sql)) k.fail('Refused for the test.'); return run.call(this, sql, ...rest); };
      await page.locator(SEND).focus();
      await key('Enter');
      await wait(() => [...document.querySelectorAll('.toast')].some(x => /Refused for the test/.test(x.textContent)));
      await sleep(100);
      k.db.run = run;
      assert.equal(await focus(), 'Send');

      k.db.run('DELETE FROM social_friends');
      k.net.toUser(me, 'social.friends', await app(a => a.net.request('social.friends')));
      await app(a => { a.ui.closeAll(); a.use('social').people('here'); });
      const ask = page.locator(`.social-person[data-user="${bob.me.id}"] button`, { hasText: 'Add friend' });
      await ask.focus();
      await key('Enter');
      await page.locator(`.social-person[data-user="${bob.me.id}"] button`, { hasText: 'Take back' }).waitFor();
      await sleep(100);
      assert.equal(await focus(), 'Bob', 'on the name, beside the button that has just appeared');
      await page.locator('.social-rail [data-tab=party]').focus();
      await key('Enter');
      await sleep(100);
      assert.equal(await focus(), 'party');
      await app(a => a.ui.closeAll());
    });

    await t.test('voice is on again on the server when the lamp says so, also in a new body', async () => {
      const lamp = () => app(() => document.querySelector('.social-voice-lamp strong').textContent);
      await app(a => a.settings.set('social.voice', true));
      for (const end = Date.now() + 5000; !room().data['social.voice'] && Date.now() < end;) await sleep(20);
      assert.equal(room().data['social.voice'], true);
      const back = app(a => new Promise(done => { const off = a.bus.on('net:back', () => { off(); done(); }); }));
      const old = room();
      old.data['social.voice'] = false;                              // as after a restart, or a break of more than half a minute
      old.extra({ voice: null });
      for (const ws of k.net._userSockets(me)) ws.terminate();
      await back;
      for (const end = Date.now() + 5000; !room()?.data['social.voice'] && Date.now() < end;) await sleep(20);
      assert.equal(room().data['social.voice'], true);

      // A page over plain http from another computer, and then a finger. What the page knows of itself is changed, nothing of ours.
      await app(a => { a.settings.set('social.voice', false); Object.defineProperty(window, 'isSecureContext', { configurable: true, writable: true, value: false }); });
      await app(a => { a.bus.emit('world:leave', {}); a.settings.set('social.voice', true); a.bus.emit('world:enter', { world: a.store.get('world') }); });
      assert.equal(await lamp(), 'Listening');
      await app(a => { a.settings.set('social.voice', false); Object.defineProperty(window, 'isSecureContext', { value: true }); navigator.mediaDevices.getUserMedia = () => new Promise(() => {}); });
      await app(a => { a.bus.emit('world:leave', {}); a.settings.set('social.voice', true); a.bus.emit('world:enter', { world: a.store.get('world') }); });
      assert.match(await lamp(), /^Hold \S+ to talk$/);
      await app(() => { const real = window.matchMedia; window.matchMedia = q => (/coarse/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : real.call(window, q)); });
      await wait(() => document.querySelector('.social-voice-lamp strong').textContent === 'Hold Talk to speak');
      await cat.request('social.letter.send', { to: me, text: 'And one for the phone', coins: 0, gifts: [], key: 'for-the-phone' });
      await wait(() => [...document.querySelectorAll('.toast')].some(x => /Open the menu, then People, to read\./.test(x.textContent)), 9000);
    });
  });
});
