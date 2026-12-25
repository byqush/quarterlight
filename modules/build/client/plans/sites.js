// Raisings in this world: their ghosts, and pouring blocks into them. The server decides what is placed; this file shows it.
// Emits build:sites {} on the bus whenever something about a site has changed.
import { ORDER } from '../../../../shared/constants.js';
import { LIMIT, MSG, TONE } from '../../shared/ids.js';
import { unpackClip } from '../../shared/clip.js';
import { POUR_MS, Progress, REACH, gapTo, noteOf, readBits, standsIn } from '../../shared/raising.js';
import { strike } from './sounds.js';

const SEEN = 110;                        // metres at which a ghost is drawn
const SLABS = 5, THICK = 4;              // a ghost is cut into at most so many slabs of at least so many layers, so that a pour rebuilds one of them only
const REST = 110;                        // ms between two rebuilds
const BEAT = POUR_MS + 70;               // between two pours: the server's limit and some room for a bumpy line
const FRESH = 8000;                      // a Raising younger than this is news
const FRIENDS = 60;                      // metres at which the pouring of others is shown
const FEET = 80, AGAIN = 600;            // so few missing blocks can all lie under people; and ms until the hand tries again
const MARKS = 4, LAST = 20;              // so many people who stand in the way get a frame, and so many of the last blocks

export function createSites(app, core, finale) {
  const { bus, net, voxels } = app, sites = new Map();
  let marked = null;                     // the site whose places are framed right now: the nearest one
  let clock = 0, builtAt = 0, flow = null, asked = false, lastPour = 0, held = 0, told = false, framed = false;

  const mine = id => id === app.store.get('me')?.id;
  const changed = () => bus.emit('build:sites', {});
  const gapOf = s => gapTo(s.view.at, s.view.size, app.player.x, app.player.y, app.player.z);

  // ── coming and going ────────────────────────────────────────────────────
  function news(view) {
    const known = sites.get(view.id);
    if (known) { known.view = view; changed(); return known; }
    const site = { view, clip: null, progress: null, slabs: [], away: [], shown: false, off: null, startAt: view.finale || 0 };
    sites.set(view.id, site);
    site.off = app.interact.add({
      id: `build.site.${view.id}`, range: REACH, priority: 1, at: () => handAt(site), label: () => (app.input.device === 'touch' ? 'Pour blocks' : 'Hold to pour blocks'),
      enabled: () => Boolean(site.progress) && !site.startAt && app.store.get('mode') === 'play', run: () => begin(site),
    });
    load(site);
    if (net.now() - view.created < FRESH && !view.finale) {
      if (mine(view.by.id)) app.ui.toast(app.input.device === 'touch' ? 'It stands as a ghost now. Come close and tap "Pour blocks". Everybody can help.' : `It stands as a ghost now. Come close and hold ${app.input.glyph('interact.use')} to pour. Everybody can help.`, { kind: 'good', icon: 'users', ms: 7000 });
      else { app.ui.toast(`${view.by.name} has started a Raising: ${view.title}. Everybody can help.`, { icon: 'users', ms: 8000 }); app.audio.play('build:call'); }
    }
    changed();
    return site;
  }

  async function load(site) {
    try {
      const r = await net.request(MSG.SITE, { site: site.view.id });
      if (sites.get(site.view.id) !== site) return;
      site.clip = unpackClip(r.clip);
      site.view = r.site;
      site.progress = new Progress(site.clip, r.site.at, (x, y, z) => voxels.get(x, y, z), readBits(r.missing));
      const [, high] = site.clip.size, thick = Math.max(THICK, Math.ceil(high / SLABS));
      for (let y = 0; y < high; y += thick) site.slabs.push({ from: y, to: Math.min(high, y + thick), dirty: true, drawn: false, id: `build:site.${site.view.id}.${y}` });
      if (site.startAt || r.site.finale) rise(site, site.startAt || r.site.finale);
      changed();
    } catch (err) { if (sites.get(site.view.id) === site && net.online) { app.log.warn(`The Raising "${site.view.title}" could not be loaded: ${err.message}`); setTimeout(() => { if (sites.get(site.view.id) === site && !site.clip) load(site); }, 3000); } }
  }

  function rise(site, startAt) {
    site.startAt = startAt;
    if (flow === site) stop();
    if (!site.clip) return;
    hide(site);
    finale.play(site.view, site.clip, startAt);
  }
  /**
   * Where nobody should stand, from the beginning: whoever stands in a place that is still missing sees it framed in red, for the rest is poured around them
   * and at the end the last blocks have nowhere to go. And the last blocks of all, each in its own light: in a tall gate nobody finds eight of them by eye.
   */
  function marks(site) {
    const { progress: p } = site, last = p.last(LAST), away = [];
    let n = 0;
    for (const v of app.players.all()) {
      const body = v.me ? app.player : v, box = gapTo(site.view.at, site.view.size, body.x, body.y, body.z) < 1 ? p.under(body) : null;
      if (!box) continue;
      away.push({ me: v.me, name: v.name });
      if (n < MARKS) core.frames.set(`plans.stand.${n++}`, box, { color: TONE.rose, fill: true, width: 1.4 });
    }
    for (; n < MARKS; n++) core.frames.set(`plans.stand.${n}`, null);
    for (let i = 0; i < LAST; i++) {
      if (i * 3 >= last.length) { core.frames.set(`plans.last.${i}`, null); continue; }
      const cell = last.slice(i * 3, i * 3 + 3);
      core.frames.set(`plans.last.${i}`, { min: cell, max: cell }, { color: TONE.bulb, fill: true });
    }
    site.away = away;
    marked = site;
  }
  function unmark() {
    if (!marked) return;
    for (let i = 0; i < MARKS; i++) core.frames.set(`plans.stand.${i}`, null);
    for (let i = 0; i < LAST; i++) core.frames.set(`plans.last.${i}`, null);
    marked.away = [];
    marked = null;
  }

  function hide(site) {
    if (marked === site) unmark();
    for (const s of site.slabs) if (s.drawn) { voxels.ghost(s.id, null); s.drawn = false; s.dirty = true; }
    core.frames.set(`plans.site.${site.view.id}`, null);
    site.shown = false;
  }
  function forget(site) {
    hide(site);
    site.off?.();
    if (flow === site) stop();
    sites.delete(site.view.id);
  }

  net.on(MSG.SITE_NEWS, ({ site }) => news(site));
  net.on(MSG.FINALE, ({ site, startAt }) => rise(news(site), startAt));
  net.on(MSG.SITE_GONE, ({ id, why }) => {
    const site = sites.get(id);
    if (!site) return;
    if (why === 'off' && gapOf(site) < SEEN) app.ui.toast(`The Raising of "${site.view.title}" was called off. Its blocks stay.`);
    forget(site);
    changed();
  });
  bus.on('world:leave', () => { for (const site of [...sites.values()]) forget(site); finale.stop(); changed(); });

  // ── blocks that change ──────────────────────────────────────────────────
  bus.on('edit', ({ cells, by }) => {
    for (const site of sites.values()) {
      if (!site.progress) continue;
      let right = 0, x = 0, y = 0, z = 0;
      for (let i = 0; i < cells.length; i += 4) {
        const d = site.progress.look(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]);
        if (!d) continue;
        const slab = site.slabs.find(s => cells[i + 1] - site.view.at[1] < s.to);
        if (slab) slab.dirty = true;
        if (d > 0) { right++; x += cells[i]; y += cells[i + 1]; z += cells[i + 2]; }
      }
      if (right && !site.startAt) pourSeen(site, by, [x / right + 0.5, y / right + 0.5, z / right + 0.5]);
    }
  });

  /** A thread of light from the hand to the place, and a note that climbs while the building does. */
  function pourSeen(site, by, to) {
    const who = app.players.byNet?.(by);
    if (!who || Math.hypot(to[0] - app.player.x, to[2] - app.player.z) > FRIENDS) return;
    const own = who.me && app.camera.mode === 'first', e = own && app.player.eye(), l = own && app.player.look();
    // Through the own eyes the thread begins a step ahead and low, or it would fill half the picture.
    const hand = own ? [e[0] + l[0] * 1.5 + Math.cos(who.yaw) * 0.45, e[1] + l[1] * 1.5 - 0.6, e[2] + l[2] * 1.5 - Math.sin(who.yaw) * 0.45] : [who.x - Math.sin(who.yaw) * 0.45 + Math.cos(who.yaw) * 0.28, who.y + 1.05, who.z - Math.cos(who.yaw) * 0.45 - Math.sin(who.yaw) * 0.28];
    if (gapTo(site.view.at, site.view.size, who.x, who.y, who.z) <= REACH + 4) app.fx.beam(hand, to, { color: TONE.bulb, ms: 320, width: own ? 0.018 : 0.045 });
    app.fx.burst('glow-motes', to, { color: TONE.bulb, count: 7 });
    strike(app.audio, 'pour', noteOf(Math.min(15, Math.floor((1 - site.progress.left / site.progress.total) * 16)), 16), to, who.me ? 1 : 0.6);
  }

  // ── pouring ─────────────────────────────────────────────────────────────
  const eye = [0, 0, 0], hand = [0, 0, 0];
  /** The point of the box that lies nearest to where one looks. */
  function handAt(site) {
    if (!site.progress || site.startAt) return null;
    const e = app.player.eye(), l = app.player.look(), { at, size } = site.view;
    for (let i = 0; i < 3; i++) { eye[i] = e[i] + l[i] * 1.6; hand[i] = Math.min(at[i] + size[i], Math.max(at[i], eye[i])); }
    return hand;
  }
  function begin(site) {
    if (flow === site && app.input.device === 'touch') { stop(); return; }      // a finger cannot hold a key: one tap begins, the next one ends
    flow = site;
    held = 0; told = false;
    pour();
  }
  function stop() { flow = null; }
  /** Is all that is missing where somebody stands? Then the hand stays at it and goes on by itself as soon as they have stepped aside. */
  function onlyFeet({ progress }) {
    const rest = progress.last(FEET), people = app.players.all().map(v => (v.me ? app.player : v));
    for (let i = 0; i < rest.length; i += 3) if (!people.some(p => standsIn(p, rest[i], rest[i + 1], rest[i + 2]))) return false;
    return rest.length > 0;
  }

  async function pour() {
    const site = flow, now = performance.now();
    if (!site || asked || now - lastPour < BEAT || now < held) return;
    asked = true; lastPour = now;
    const e = app.player.eye(), l = app.player.look();
    try { await net.request(MSG.POUR, { site: site.view.id, at: [e[0] + l[0] * 3, e[1] + l[1] * 3, e[2] + l[2] * 3] }); } catch (err) {
      // Between two connections the line at the edge says what is wrong. Whoever still holds the key goes on pouring as soon as it is back.
      if (err.offline || !net.online) { held = performance.now() + AGAIN; asked = false; return; }
      const waits = flow === site && !site.startAt && onlyFeet(site);
      if (flow === site && !site.startAt && !told) { app.ui.toast(err.message, { kind: 'warn' }); app.audio.play('ui:error'); }
      if (waits) { held = performance.now() + AGAIN; told = true; } else stop();
    }
    asked = false;
  }

  // ── once per frame ──────────────────────────────────────────────────────
  /** Makes one slab anew. Slabs above the limit stay away; the frame shows how high it will be. */
  function build(site) {
    const { progress: p, view: { at, size: [w, , d] } } = site;
    let room = LIMIT.ghost, first = true;
    for (const s of site.slabs) {
      let n = 0;
      for (let y = s.from; y < s.to; y++) n += p.layers[y];
      const lowest = n > 0 && first;
      if (n) first = false;
      room -= n;
      if (s.lowest !== lowest) { s.lowest = lowest; s.dirty = true; }
      if (!s.dirty) continue;
      s.dirty = false;
      if (!n || room < 0) { if (s.drawn) voxels.ghost(s.id, null); s.drawn = false; return true; }
      const cells = [];
      for (let y = s.from, i = y * w * d; y < s.to; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++, i++) if (p.open[i]) cells.push(at[0] + x, at[1] + y, at[2] + z, p.clip.cells[i]);
      voxels.ghost(s.id, cells, { color: lowest ? TONE.bulb : TONE.teal });       // warm: here the next blocks go
      s.drawn = true;
      return true;
    }
    return false;
  }

  app.engine.onUpdate(dt => {
    if (!sites.size && !framed) return;
    if (flow) {
      const touch = app.input.device === 'touch';
      if ((!touch && !app.input.held('interact.use')) || app.ui.anyOpen() || app.store.get('mode') !== 'play' || gapOf(flow) > REACH + 1) stop(); else pour();
    }
    clock += dt;
    if (clock > 0.25) {
      clock = 0;
      for (const site of sites.values()) {
        const on = Boolean(site.progress) && !site.startAt && gapOf(site) < SEEN;
        if (on === site.shown) continue;
        if (!on) { hide(site); continue; }
        site.shown = true;
        const { at, size } = site.view;
        core.frames.set(`plans.site.${site.view.id}`, { min: at, max: at.map((v, i) => v + size[i]) }, { color: TONE.teal, exact: true, width: 0.8 });
      }
      const near = nearest(REACH * 2);
      if (marked && marked !== near) unmark();
      if (near?.shown) marks(near);
    }
    const now = performance.now();
    if (now - builtAt > REST) for (const site of sites.values()) if (site.shown && build(site)) { builtAt = now; break; }
    if (!core.active && (sites.size || framed)) core.frames.update();             // while building the core does this itself
    framed = sites.size > 0;
  }, ORDER.UI);

  function nearest(within) {
    let best = null, gap = within;
    for (const s of sites.values()) { const d = gapOf(s); if (d <= gap) { gap = d; best = s; } }
    return best;
  }

  return {
    all: () => [...sites.values()].map(s => s.view),
    /** The site one stands at, or null: { view, gap, pouring, rising, away }. away: who stands where blocks belong, [{ me, name }]. */
    nearest(within) {
      const best = nearest(within);
      return best && { view: best.view, gap: gapOf(best), pouring: flow === best && net.online && performance.now() >= held, rising: best.startAt > 0, away: best.away };
    },
  };
}
