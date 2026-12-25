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
  const closing = createClosing({ app });
  return {
    app, log, closing, say: d => heard.get(MSG.closing)(d), kicked: d => heard.get('kicked')(d),
    lose() { app.net.online = false; bus.get('net:lost')({ restart: true }); }, back() { app.net.online = true; bus.get('net:back')(); },
  };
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

test('without an announcement, after three crashes and a copy, somebody the copy does not know reads the same, once', () => {
  const carla = page({});
  carla.kicked({ ended: true });
  assert.deepEqual(carla.log.halts, [], 'a session that has simply ended is told by the kernel');
  carla.kicked({ ended: true, back: { to: '25 December, 17:50', at: Date.now() } });
  carla.kicked({ ended: true, back: { to: '25 December, 17:50', at: Date.now() } });
  assert.equal(carla.log.halts.length, 1);
  assert.equal(carla.log.halts[0].title, 'EVERYTHING WENT BACK');
  assert.match(carla.log.halts[0].text, /as it was on 25 December, 17:50 again[\s\S]*create it once more/);
});

test('when the doors close, only the computer of the server reads that it comes back to the same spot', () => {
  const read = (hostname, shut) => {
    globalThis.location = { hostname };
    const p = page({});
    p.say({ at: Date.now() + 5000, why: 'New lamps.', back: false, shut, to: '' });
    const { textContent } = p.log.nodes.find(n => n.tag === 'small');
    assert.equal(p.closing.shut, false, 'the doors are still open');
    p.lose();
    const outside = p.closing.shut;
    p.back();
    assert.equal(p.closing.shut, false);
    p.lose();
    assert.equal(p.closing.shut, false, 'a line that breaks later has nothing to do with the doors');
    return [textContent, outside];
  };
  try {
    for (const [hostname, shut, words, outside] of [['192.168.0.20', true, /when the doors are open/, true], ['localhost', true, /same spot/, false], ['192.168.0.20', false, /same spot/, false]]) {
      const [text, out] = read(hostname, shut);
      assert.match(text, words);
      assert.equal(out, outside, `${hostname}: the sign of the line asks whether the doors were closed for this device`);
    }
  } finally { delete globalThis.location; }
});

test('at the end of the evening nobody is asked to stay', () => {
  globalThis.location = { hostname: 'localhost' };
  try {
    const p = page({});
    p.say({ at: Date.now() + 5000, why: 'Marta closes Quarterlight for tonight.', back: false, shut: false, over: true, to: '' });
    const { textContent } = p.log.nodes.find(n => n.tag === 'small');
    assert.match(textContent, /saved.*opened again/);
    assert.doesNotMatch(textContent, /Stay|same spot/);
    p.lose();
    assert.equal(p.closing.over, true, 'the control room does not call it a fault');
    p.back();
    p.lose();
    assert.equal(p.closing.over, false, 'opened again, a broken line is a broken line');
    p.back();
    p.say({ at: Date.now() + 5000, why: 'Marta closes Quarterlight for tonight.', back: false, over: true, to: '' });
    p.say({ at: null, why: '', back: false, over: false, to: '' });              // taken back, and the clock of the sign stops
    p.lose();
    assert.equal(p.closing.over, false);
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
