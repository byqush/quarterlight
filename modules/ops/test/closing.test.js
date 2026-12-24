// What somebody reads whom an older copy does not know: the browser part of the announcement, without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClosing } from '../client/closing.js';
import { MSG } from '../shared/ids.js';

/** A page with only what the announcement needs. boot: what the server answers, one after another; an Error means it is still away. */
function page({ role = 'user', boot = [] }) {
  const heard = new Map(), bus = new Map(), log = { halts: [], stops: 0, asked: 0, removed: 0, nodes: [] };
  const node = tag => { const n = { tag, textContent: '', append() {}, remove() {} }; log.nodes.push(n); return n; };
  globalThis.document = { getElementById: () => ({ remove() { log.removed++; } }) };
  const app = {
    ui: { h: node, icon: node, hud: d => { d.mount(node()); return { remove() {} }; }, toast() {}, anyOpen: () => false },
    net: { online: true, now: () => Date.now(), on: (t, fn) => heard.set(t, fn), _stop() { log.stops++; } },
    bus: { on: (t, fn) => bus.set(t, fn) }, store: { get: key => (key === 'me' ? { role } : null) },
    http: { async get(url) { assert.equal(url, '/api/boot'); log.asked++; const a = boot.length > 1 ? boot.shift() : boot[0]; if (a instanceof Error) throw a; return a; } },
    _halt: (title, text, label) => log.halts.push({ title, text, label }),
  };
  createClosing({ app });
  return { app, log, say: d => heard.get(MSG.closing)(d), lose() { app.net.online = false; bus.get('net:lost')({ restart: true }); } };
}
const wait = ms => new Promise(done => setTimeout(done, ms));
const goingBack = { at: Date.now() + 100, why: 'Everything here goes back to 24 December, 02:56.', back: true, to: '24 December, 02:56' };

test('who came after the copy reads what happened, even when the server stays away for a while', async () => {
  const vera = page({ boot: [new Error('away'), new Error('away'), { me: null }] });
  vera.say(goingBack);
  vera.lose();
  for (let i = 0; i < 60 && !vera.log.halts.length; i++) await wait(100);
  const [said, second] = vera.log.halts;
  assert.equal(second, undefined, 'once is enough');
  assert.match(said.text, /24 December, 02:56/);
  assert.match(said.text, /password/);
  assert.equal(vera.log.stops, 1, 'the line does not knock any more');
  assert.equal(vera.log.asked, 3);
  const nina = page({ role: 'guest', boot: [{ me: null }] });
  nina.say(goingBack);
  nina.lose();
  await wait(1300);
  assert.match(nina.log.halts[0].text, /A name is enough/);
  assert.doesNotMatch(nina.log.halts[0].text, /password/);
});

test('when the doors close, only the computer of the server reads that it comes back to the same spot', () => {
  const read = (hostname, shut) => {
    globalThis.location = { hostname };
    const p = page({});
    p.say({ at: Date.now() + 5000, why: 'New lamps.', back: false, shut, to: '' });
    const { textContent } = p.log.nodes.find(n => n.tag === 'small');
    p.say({ at: null, why: '', back: false, shut: false, to: '' });
    return textContent;
  };
  try {
    assert.match(read('192.168.0.20', true), /when the doors are open/);
    assert.match(read('localhost', true), /same spot/);
    assert.match(read('192.168.0.20', false), /same spot/);
  } finally { delete globalThis.location; }
});

test('who is in the copy, and everybody at an ordinary restart, is left alone', async () => {
  const gus = page({ boot: [{ me: { id: 'u1' } }] });
  gus.say(goingBack);
  gus.lose();
  const restart = page({ boot: [{ me: null }] });
  restart.say({ at: Date.now() + 100, why: 'New lamps.', back: false, to: '' });
  restart.lose();
  const kept = page({ boot: [{ me: null }] });
  kept.say(goingBack);
  kept.say({ at: null, why: '', back: false, to: '' });              // somebody took it back
  kept.lose();
  const quick = page({ boot: [{ me: null }] });
  quick.say(goingBack);
  quick.lose();
  quick.app.net.online = true;                                       // the line was back before anybody had to ask
  await wait(1400);
  for (const p of [gus, restart, kept, quick]) assert.deepEqual(p.log.halts, []);
  assert.deepEqual([gus.log.asked, restart.log.asked, kept.log.asked, quick.log.asked], [1, 0, 0, 0]);
});
