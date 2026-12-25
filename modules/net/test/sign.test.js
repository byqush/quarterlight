// The sign for one's own line is to be seen wherever one is when it breaks: in the game and on the way to another world. Owner: W08.2.
//   node tools/test.mjs modules/net/test/sign.test.js
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { Bus } from '../../../shared/bus.js';
import { createStore } from '../../../client/kernel/store.js';
import { arrives } from '../../../client/kernel/travel.js';
import { createSign } from '../client/echo.js';

/** A HUD of paper with the rule of client/kernel/ui-hud.js: a part without a list of modes stays away from the title and from a journey. */
function page() {
  const store = createStore(), bus = new Bus(), parts = [];
  class Box {
    constructor(props) { this.dataset = {}; this.hidden = !!props?.hidden; this.textContent = ''; this.parent = null; }
    append(box) { box.parent = this; }
  }
  const h = (tag, props, ...kids) => { const el = new Box(props); el.kids = kids; return el; };
  const app = {
    store, bus, travel: { busy: false }, net: { _waiting: () => 0 }, tryUse: () => null,
    ui: { h, hud(d) { const el = new Box(); parts.push({ el, modes: d.modes ?? null }); d.mount(el); } },
  };
  store.set('mode', 'play');
  createSign(app, () => {});
  const seen = () => {
    const mode = store.get('mode');
    for (const { el, modes } of parts) {
      const box = sign(el);
      if (box && !box.hidden && (modes ? modes.includes(mode) : mode !== 'title' && mode !== 'travel')) return box.kids.at(-1).kids.map(k => k.textContent).join('. ');
    }
    return null;
  };
  let the = null;
  const sign = el => (the?.parent === el ? the : null), append = Box.prototype.append;
  Box.prototype.append = function (box) { the = box; append.call(this, box); };
  store.set('mode', 'watch'); store.set('mode', 'play');          // so that the sign has been seen moving
  return { app, bus, store, seen };
}

test('the server is gone while one travels: the sign says so within three seconds, and goes on saying it', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { app, bus, store, seen } = page();
    app.travel.busy = true;
    store.set('mode', 'travel');
    assert.equal(seen(), null);
    bus.emit('net:lost', { restart: false });
    mock.timers.tick(3000);
    assert.match(seen() ?? 'nothing', /^Connection lost\. /);
    mock.timers.tick(30000);
    assert.match(seen() ?? 'nothing', /^Still no connection\. .*as soon as the server answers/);
    app.travel.busy = false;
    store.set('mode', 'play');
    bus.emit('net:back', {});
    assert.match(seen() ?? 'nothing', /^You are back/);
    mock.timers.tick(3000);
    assert.equal(seen(), null);
  } finally { mock.timers.reset(); }
});

test('a journey that ends while there is still no connection: the sign does not go on promising that one is let in', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { app, bus, store, seen } = page();
    app.travel.busy = true;
    store.set('mode', 'travel');
    bus.emit('net:lost', { restart: false });
    mock.timers.tick(3000);
    mock.timers.tick(30000);
    assert.match(seen() ?? 'nothing', /let in as soon as the server answers/);
    app.travel.busy = false;
    store.set('mode', 'play');
    assert.match(seen() ?? 'nothing', /^Still no connection\. .*this very spot/);
    bus.emit('net:back', {});
    store.set('mode', 'build');
    assert.match(seen() ?? 'nothing', /^You are back/);
  } finally { mock.timers.reset(); }
});

test('a journey waits as long as the server is away, and only gives up when there is a connection and nothing opens', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  try {
    let online = false, end = 'on the way', land = null;
    arrives(new Promise(done => { land = done; }), () => online).then(v => { end = v; });
    const pass = async ms => { for (let i = 0; i < ms; i += 250) mock.timers.tick(250); await new Promise(setImmediate); };
    await pass(180000);
    assert.equal(end, 'on the way', 'three minutes without a server');
    online = true;
    await pass(20000);
    land();
    await pass(0);
    assert.equal(end, true);
    arrives(new Promise(() => {}), () => true).then(v => { end = v; });
    await pass(44000);
    assert.equal(end, true);
    await pass(1500);
    assert.equal(end, false);
    await assert.rejects(arrives(Promise.reject(new Error('That door is shut.')), () => true), /shut/);
  } finally { mock.timers.reset(); }
});

test('the server is gone during the game, and one goes through a door after that: the sign comes along', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { bus, store, seen } = page();
    bus.emit('net:lost', { restart: true });
    mock.timers.tick(3000);
    for (const mode of ['play', 'build', 'watch', 'travel', 'play']) { store.set('mode', mode); assert.match(seen() ?? `nothing in the mode ${mode}`, /^The server is restarting\. /); }
  } finally { mock.timers.reset(); }
});

test('a place that was closed for tonight says so, and does not promise to be back in a moment', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { bus, seen } = page();
    bus.emit('net:lost', { restart: true, closed: true });
    for (const ms of [3000, 60000, 600000]) { mock.timers.tick(ms); assert.match(seen() ?? 'nothing', /^Quarterlight has been closed\. /); }
    bus.emit('net:back', {});
    mock.timers.tick(10);
    assert.match(seen() ?? 'nothing', /^You are back/);
  } finally { mock.timers.reset(); }
});
