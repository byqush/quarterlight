// W07.4: the marquee with the coin slot, the moment it lights up, the name over the city, and the way between worlds.
import { HUB } from '../../shared/messages.js';
import { createSlot } from './slot.js';
import { createCeremony } from './ceremony.js';
import { createSkySign, defineRise } from './skysign.js';
import { createChute, defineRoll } from './chute.js';

const NEWS_MS = 7000;               // after landing in the city: if the news is not there by then, we know it ourselves
const LOOK_MS = 900;
const QUIET_MS = 700;               // badges come a moment after the deed: so long nothing may stand in the line of signs
const MARK_MS = 60000;              // the mark on one's door goes out when one stands there, or after this
const MOST_WAIT = 90000;            // whoever has gone on to other things is not asked any more

export function setupIgnite(app, c) {
  const { ui, engine } = app, { h } = ui, { THREE } = engine;
  defineRise(app.audio);
  defineRoll(app.audio);
  const slot = createSlot(app, c), ceremony = createCeremony(app, c, slot), sky = createSkySign(app, c);
  createChute(app, c);

  let busy = false;
  let mine = null;                  // the card of the world I lit and have not yet seen over the city

  const here = () => app.store.get('world');
  const inHub = () => here()?.slug === HUB;
  const { calm } = c;

  // ── the city sees it ──────────────────────────────────────────────────
  /** My own eyes follow the name until it lands. Any key gives them back at once. */
  function watchIt(ended) {
    const start = engine.camera.position.clone(), eye = start.clone(), q = engine.camera.quaternion.clone(), m = new THREE.Matrix4(), goal = new THREE.Quaternion(), look = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), offs = [];
    const w = here(), glass = w?.marks?.glass?.[0], t0 = performance.now();
    let over = false;
    look.set(glass?.x ?? eye.x, (glass?.y ?? eye.y) + 48, glass?.z ?? eye.z);
    const ahead = look.clone().sub(start).setY(0).normalize();
    ui.root.classList.add('cinema', 'worlds-watching');                    // nothing stands before the name: on a phone the dock would cover half of it
    offs.push(() => ui.root.classList.remove('cinema', 'worlds-watching'));
    function stop() {
      if (over) return;
      over = true;
      for (const off of offs.splice(0)) off();
      ended();
    }
    app.player.hold('worlds.watch', true);
    offs.push(() => app.player.hold('worlds.watch', false));
    offs.push(app.input.capture('worlds.watch', { key(e) { if (e.type === 'keydown' && !e.repeat && performance.now() - t0 > 400) stop(); }, mouse(e) { if (e.type === 'mousedown') stop(); } }));
    for (const evt of ['world:leave', 'net:lost']) offs.push(app.bus.on(evt, stop));
    offs.push(app.camera.push('worlds.watch', {
      update(cam, dt) {
        const s = sky.now(), rise = Math.min(1, (performance.now() - t0) / 2600), e = rise * rise * (3 - 2 * rise);
        let k = 0;
        eye.copy(start).addScaledVector(ahead, e * 2.6);                              // over the heads of those who stand here
        eye.y += e * 1.7;
        cam.position.copy(eye);
        if (s) {
          k = s.goal && !s.quiet ? Math.min(1, Math.max(0, (s.t - sky.FLY_AT) / 1.6)) : 0;
          look.lerp(up.set(s.center.x, s.center.y - 16, s.center.z).lerp(s.goal ?? s.center, k * k * (3 - 2 * k)), 1 - Math.exp(-dt * 3.2));
          up.set(0, 1, 0);
        }
        goal.setFromRotationMatrix(m.lookAt(eye, look, up));
        q.slerp(goal, 1 - Math.exp(-dt * 2.6));
        cam.quaternion.copy(q);
        // On an upright screen the whole name still has to fit: 22 letters stand in one line, and a phone needs 107 degrees for them.
        const fits = s ? Math.atan(s.wide * 0.58 / eye.distanceTo(s.center) / cam.aspect) * 2 * 180 / Math.PI : 60, wide = Math.min(110, Math.max(60, fits));
        cam.fov += (wide + (32 - wide) * k - cam.fov) * (1 - Math.exp(-dt * 2.5));               // closer to the door as the light goes in
        cam.updateProjectionMatrix();
      },
    }, { blend: LOOK_MS, priority: 800 }));
    return { stop };
  }

  /** Resolves when no sign is up and none waits. Our own turns in the line tell us: ours comes when all before it are over. */
  async function quiet() {
    for (;;) {
      await new Promise(done => { ui.banner(({ end }) => { end(); done(); }); });
      await new Promise(done => { setTimeout(done, QUIET_MS); });
      if (!ui.root.classList.contains('has-banner')) return;
    }
  }

  /** Puts me in front of the door of a world and a mark on it. */
  async function showDoor(card) {
    let at;
    ui.closeAll();
    try { ({ at } = await c.ask('door', { world: card.id })); } catch (err) { c.say(err); return; }
    const unmark = app.tryUse('shell')?.marker({ id: 'worlds:door', at: () => (ui.root.classList.contains('folk-called') ? null : [at[0], at[1] + 5.6, at[2]]), label: card.name, kind: 'goal' });      // a Collector has a mark of his own at a door of that name
    app.audio.play('marquee:ignite', { at });
    app.fx.burst('sparks', [at[0], at[1] + 4.4, at[2]], { color: '#ffc24d', count: 30, scale: 1 });
    ui.toast(`Your door. Whoever steps through stands in ${card.name}.`, { kind: 'good', icon: 'door-open' });
    setTimeout(() => unmark?.(), MARK_MS);
  }

  /** One quiet line under the words: guests arrive at the marquee, and what they came for stands somewhere else. */
  function arrival(card, far) {
    const line = h('p.worlds-lit-arrive', { role: 'status' }), move = h('button.ghost.small', { type: 'button', onclick: async () => {
      move.disabled = true;
      try { await c.ask('arrive', { world: card.id, move: true }); } catch (err) { c.say(err); move.disabled = false; return; }
      app.audio.play('relay:click');
      const next = line.closest('.dialog')?.querySelector('.dialog-actions .primary');
      line.textContent = 'People arrive in front of what you built now.';
      next?.focus();
    } }, 'Let people arrive there');
    line.append(`What you built stands ${far} metres from where people arrive. `, move);
    return line;
  }

  async function wayBack(card) {
    const since = performance.now();
    await quiet();
    if (!inHub() || app.travel.busy || ui.anyOpen() || performance.now() - since > MOST_WAIT) return;
    const own = app.props.all('hub:own-door').length > 0, door = own || sky.doorOf(card);
    const { far } = await c.ask('arrive', { world: card.id, move: false }).catch(() => ({ far: 0 }));
    if (!inHub() || app.travel.busy || ui.anyOpen()) return;
    const answer = await ui.dialog({
      title: `${card.name} is lit`, body: h('div', null, h('p', null, `Its name went up over Overglass. ${own ? 'Your own door leads there now, and everybody finds it in the atlas' : door ? 'Its door stands in the ring around the Glass' : 'Everybody finds it in the atlas'}, open to all.`), far ? arrival(card, far) : null),
      actions: [{ id: 'stay', label: 'Stay here' }, ...(door ? [{ id: 'door', label: 'Show me my door' }] : []), { id: 'back', label: 'Back to my world', primary: true }],
    });
    if (answer?.action === 'back') await c.go(card);
    else if (answer?.action === 'door') await showDoor(card);
  }

  async function celebrate(news) {
    const { card } = news;
    mine = null;
    let watch = null;
    await new Promise(done => {
      sky.rise(news, () => { if (!calm() && !ui.anyOpen()) watch = watchIt(done); }).then(done);
    });
    watch?.stop();
    await wayBack(card);
  }

  c.on('ignited', news => {
    if (!inHub() || !news?.card?.id) return;
    if (mine?.id === news.card.id) { celebrate(news).catch(err => app.log.warn('After the coin:', err.message)); return; }
    sky.rise(news);
    ui.toast(`${news.by?.name ?? 'Somebody'} lit a new world: ${news.card.name}. Look up.`, { kind: 'coin', ms: 7000 });
  });
  app.bus.on('world:enter', ({ world }) => {
    if (!mine || world.slug !== HUB) return;
    const card = mine;
    setTimeout(() => {
      if (mine !== card || !inHub()) return;
      celebrate({ card, by: { id: app.store.get('me')?.id, name: app.store.get('me')?.name }, at: app.net.now() }).catch(err => app.log.warn('After the coin:', err.message));
    }, NEWS_MS);
  });

  // ── the coin ──────────────────────────────────────────────────────────
  /** While #ui carries this name the kernel keeps every message back. The ceremony takes it away when it is over. */
  const hush = on => ui.root.classList.toggle('worlds-igniting', on);
  async function drop(worldId) {
    const prop = here()?.id === worldId ? slot.nearest() : null;
    let answer;
    if (prop) hush(true);                                                             // the coins for it come in before the answer, and their message would tell the end of the scene
    try { answer = await c.ask('ignite', { world: worldId }); } catch (err) { hush(false); c.say(err); return; }
    const { card, again, house } = answer;
    c.changed(card);
    if (again) { hush(false); ui.toast(`${card.name} is lit already, and open to everybody.`, { kind: 'good' }); return; }
    ui.closeAll();
    mine = card;
    if (inHub()) return;                                                              // the news is on its way to everybody here
    if (prop) await ceremony.run(prop, { name: card.name, house }).finally(() => hush(false));
    else {
      app.audio.play('coin:insert');
      ui.banner(`${card.name} is lit`, { sub: house ? 'The house lent the coin.' : '1 coin in.', tone: 'bulb', ms: 3600 });
      await new Promise(done => { setTimeout(done, 2800); });
    }
    if (!app.net.online || app.travel.busy || inHub()) return;
    await app.travel.to(HUB).catch(err => app.log.warn('The way to the city was closed:', err.message));      // travel tells the player itself
  }

  return {
    /** Drops the coin for a world of one's own: the ceremony if we stand in it, then the city. */
    async ignite(worldId) {
      if (busy) return;
      busy = true;
      try { await drop(worldId); } finally { busy = false; }
    },
  };
}
