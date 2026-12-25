// The way in, on the server. It listens on 127.0.0.1 only; "open" is played by changing what the kernel says about itself,
// because really listening on the network makes Windows ask the person at this computer about the firewall.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { server } from '../../../tools/testkit.mjs';
import { addressesHere } from '../server/doors.js';
import { deskOf, writeJson } from '../server/files.js';
import { MSG } from '../shared/ids.js';

let s, ann, gus;
const launcher = (more = {}) => writeJson(deskOf(s.dataDir).launcher, { ...more, v: 1, pid: process.pid, at: Date.now(), started: Date.now(), open: false, port: s.port, crashes: [] });

before(async () => {
  s = await server({ only: ['ops'] });
  ann = await s.client({ name: 'Ann', password: 'a test password' });        // the first account runs the server
  gus = await s.client({ name: 'Gus' });
});
test('a guest at this computer hears that a password would open the way, as long as nobody runs the place', async () => {
  const fresh = await server({ only: ['ops'] }), first = async c => (await c.request(MSG.door, {})).first;
  try {
    const vera = await fresh.client({ name: 'Vera' });
    assert.equal(await first(vera), true);
    fresh.kernel.config.host = '0.0.0.0';
    assert.equal(await first(vera), undefined, 'open doors: whoever asks may sit at any computer');
    fresh.kernel.config.host = '127.0.0.1';
    const host = await fresh.client({ name: 'Ann', password: 'a test password' });
    assert.deepEqual([await first(vera), await first(host)], [undefined, undefined]);
  } finally { await fresh.stop(); }
});
after(() => s?.stop());

test('closed doors: a guest learns no address, the admin sees what could be', async () => {
  const guest = await gus.request(MSG.door, {}), admin = await ann.request(MSG.door, {});
  assert.deepEqual(guest, { open: false, port: s.port, addresses: [], launcher: false, may: false });
  assert.equal(admin.may, true);
  assert.equal(admin.open, false);
  assert.deepEqual(admin.addresses, await addressesHere());
});

test('only an admin changes the doors, only with a launcher, and only into the other state', async () => {
  await assert.rejects(gus.request(MSG.network, { open: true }), /not allowed/);
  await assert.rejects(ann.request(MSG.network, { open: true }), /START\.bat/);
  launcher();
  await assert.rejects(ann.request(MSG.network, { open: false }), /closed already/);
  await assert.rejects(ann.request(MSG.network, { open: 'yes' }));
  assert.equal(fs.existsSync(deskOf(s.dataDir).wish), false);
});

test('opening is announced to everybody with the name of who did it and time to take it back', async () => {
  launcher();
  const heard = gus.next(MSG.closing), { at } = await ann.request(MSG.network, { open: true }), told = await heard;
  assert.equal(told.at, at);
  assert.match(told.why, /^Ann opens the doors/);
  assert.ok(at - s.kernel.now() > 5000, 'there is time to take it back');
  const back = gus.next(MSG.closing);
  await ann.request(MSG.stay, {});
  assert.equal((await back).at, null);
  assert.equal(fs.existsSync(deskOf(s.dataDir).wish), false, 'nothing reached the launcher');
});

test('open doors: everybody gets the address, only an admin reads how the last change went', async () => {
  writeJson(deskOf(s.dataDir).outcome, { id: 'w1', do: 'network', ok: true, text: 'The doors are open.', at: 5 });
  s.kernel.config.host = '0.0.0.0';
  try {
    const guest = await gus.request(MSG.door, {}), admin = await ann.request(MSG.door, {});
    assert.equal(guest.open, true);
    assert.deepEqual(guest.addresses, await addressesHere());
    assert.equal('last' in guest, false);
    assert.deepEqual(admin.last, { id: 'w1', do: 'network', ok: true, text: 'The doors are open.', at: 5 });
    launcher();
    await assert.rejects(ann.request(MSG.network, { open: true }), /open already/);
  } finally { s.kernel.config.host = '127.0.0.1'; }
});

test('the first owner of a server that waits with open arms is asked, and may say no', async () => {
  const bus = s.kernel.bus, { user } = { user: s.kernel.users.get(ann.me.id) }, desk = deskOf(s.dataDir);
  const quiet = [];
  const receive = gus._receive.bind(gus);
  gus._receive = (t, d) => { if (t === MSG.closing) quiet.push(d); receive(t, d); };
  launcher();
  bus.emit('user:claim', { user });                                       // START.bat: nobody asked for open doors
  launcher({ want: true });
  bus.emit('user:signup', { user: s.kernel.users.get(gus.me.id) });       // a guest does not run the place
  await ann.request(MSG.door, {});
  assert.deepEqual(quiet, []);

  bus.emit('user:claim', { user });
  await gus.request(MSG.door, {});
  assert.match(quiet[0].why, /^Ann runs this place now, and the doors open/);
  assert.ok(quiet[0].at - s.kernel.now() > 20000, 'enough time to read it');
  assert.equal(fs.existsSync(desk.wish), false);
  await ann.request(MSG.stay, {});
  const wish = JSON.parse(fs.readFileSync(desk.wish, 'utf8'));
  assert.equal(wish.do, 'network');
  assert.equal(wish.open, false, 'the launcher hears that the doors stay closed');
  fs.rmSync(desk.wish);
});

test('the address this computer really uses comes first', async () => {
  assert.deepEqual(await addressesHere(['10.8.0.2', '192.168.1.20'], '192.168.1.20'), ['192.168.1.20', '10.8.0.2']);
  assert.deepEqual(await addressesHere(['10.8.0.2', '192.168.1.20'], ''), ['10.8.0.2', '192.168.1.20']);
  assert.deepEqual(await addressesHere([], '100.64.0.1'), []);
});
