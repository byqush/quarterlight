// The hall of one room: which games stand here, which gates, sparks and lists belong to which cabinet, and who passes through what.
// Everything belongs to the nearest cabinet by itself, so nobody has to wire the obvious.
import { beside } from '../spots.js';
import { mainOf } from './best.js';
import { Track, crossing, onward } from './gates.js';
import { Round } from './round.js';
import { Run } from './run.js';

const GATES = new Set(['logic:start', 'logic:checkpoint', 'logic:finish']);
const CATCH_MS = 700;                    // a fall zone does not catch the same person again while the way back is still on the line

export class Hall {
  constructor(shop, room) {
    Object.assign(this, shop);           // k, who, best
    this.room = room;
    this.games = new Map();              // cabinet id -> Run or Round
    this.parts = new Map();              // prop id -> gadget, all rule gadgets but cabinets
    this.owner = new Map();              // prop id -> game
    this.lists = new Map();              // game -> { type -> [gadget] }
    this.gates = [];
    this.tracks = new Map();             // user id -> Track
    this.saves = new Map();              // user id -> last checkpoint of somebody who is in no game
    this.caught = new Map();             // user id -> when a fall zone took them last
    this.rests = new Map();              // "asker>asked" -> { until when that person is not asked again, far: the same while they are far away, n cards in a row without an answer }, see ring.js
    this.dirty = true;
    this.tick = -1;
  }

  // ── what stands here ────────────────────────────────────────────────────
  cabinet(g) {
    this.games.set(g.id, g.data.kind === 'run' ? new Run(this, g) : new Round(this, g));
    this.dirty = true;
  }
  part(g) { this.parts.set(g.id, g); this.dirty = true; }
  gone(g) {
    this.parts.delete(g.id);
    this.owner.delete(g.id);
    this.dirty = true;
  }
  closeCabinet(g, why) {
    const game = this.games.get(g.id);
    this.games.delete(g.id);
    game?.close(why);
    this.dirty = true;
  }

  /** Finds the nearest cabinet for everything, after something came, went or moved. */
  settle() {
    if (!this.dirty) return;
    this.dirty = false;
    this.owner.clear();
    this.lists.clear();
    this.gates.length = 0;
    for (const game of this.games.values()) this.lists.set(game, {});
    for (const g of this.parts.values()) {
      let best = null, near = Infinity;
      for (const game of this.games.values()) {
        const p = game.g.prop, d = (p.x - g.prop.x) ** 2 + (p.y - g.prop.y) ** 2 + (p.z - g.prop.z) ** 2;
        if (d < near) { near = d; best = game; }
      }
      if (best) { this.owner.set(g.id, best); (this.lists.get(best)[g.def.id] ??= []).push(g); }
      if (GATES.has(g.def.id)) this.gates.push(g);
    }
    for (const game of this.games.values()) { game.changed(); this.showBest(game); }
    if (!this.games.size) for (const g of this.parts.values()) if (g.def.id === 'logic:board') g.show({ title: null, unit: null, rows: null, cabinet: null });
  }
  gameOfPart(id) { this.settle(); return this.owner.get(id) ?? null; }
  partsOf(game, type) { this.settle(); return this.lists.get(game)?.[type] ?? []; }

  /** Brings the lists on the walls and on the cabinet up to date. */
  showBest(game) {
    const rows = this.best.top(game.board), { unit } = game, { title } = game.data;
    game.g.show({ best: rows[0] ?? null, unit, starts: this.partsOf(game, 'logic:start').length > 0 });
    for (const g of this.partsOf(game, 'logic:board')) g.show({ title, unit, rows, cabinet: game.id });
  }
  scored(board) { for (const game of this.games.values()) if (game.board === mainOf(board)) this.showBest(game); }

  // ── people ──────────────────────────────────────────────────────────────
  gameOf(player) { return this.games.get(player.data.logicGame?.cabinet) ?? null; }
  /** The body jumps: teleport without a way in between, beside whoever stands there already. */
  put(player, at, reason) {
    const { x, y, z, yaw } = beside(this.room, at, player);
    this.track(player).forget(this.room.now);
    player.teleport(x, y, z, yaw, reason);
  }
  track(player) {
    let t = this.tracks.get(player.id);
    if (!t) this.tracks.set(player.id, t = new Track(this.room.now));
    return t;
  }
  left(player) {
    for (const game of this.games.values()) { game.watch.delete(player.id); game.next?.delete(player.id); }
    this.gameOf(player)?.leave(player, 'gone');
    for (const map of [this.tracks, this.saves, this.caught]) map.delete(player.id);
  }

  /** Somebody was brought back to the arrival point by the kernel. Players go on from their last checkpoint. */
  fell(player, reason) {
    this.track(player).forget(this.room.now);
    const game = this.gameOf(player);
    if (game) { game.fell(player, true); return; }
    const save = this.saves.get(player.id);
    if (reason === 'respawn') this.saves.delete(player.id);        // asked for in the menu: that means the arrival point
    else if (save) this.put(player, save, 'checkpoint');
  }
  /** A fall zone has somebody. True when it did something. */
  catch(player) {
    const { now } = this.room;
    if (now - (this.caught.get(player.id) ?? -Infinity) < CATCH_MS) return false;
    this.caught.set(player.id, now);
    const game = this.gameOf(player), save = this.saves.get(player.id);
    if (game?.fell(player)) return true;
    if (!game && save) this.put(player, save, 'checkpoint'); else player.respawn('void');
    return true;
  }

  // ── time ────────────────────────────────────────────────────────────────
  /** Once per tick, asked for by whichever gadget has its turn first. */
  step(now) {
    if (this.tick === this.room.tick) return;
    this.tick = this.room.tick;
    this.settle();
    for (const player of this.room.players.values()) this.follow(player, now);
    for (const game of this.games.values()) game.step(now);
  }
  follow(player, now) {
    const t = this.track(player);
    if (!t.step(player, now)) return;
    let hits = null;
    for (const g of this.gates) {
      const p = g.prop;
      if (Math.abs(p.x - t.b.x) > 14 * p.scale || Math.abs(p.z - t.b.z) > 14 * p.scale) continue;
      const c = crossing(p, t.a, t.b);
      if (c) (hits ??= []).push({ g, f: c.f, way: c.way });
    }
    if (!hits) return;
    hits.sort((a, b) => a.f - b.f);                                // two gates in one step: in the order in which they were passed
    for (const { g, f, way } of hits) if (now >= t.blindUntil) this.through(g, player, t.a.t + (t.b.t - t.a.t) * f, way);
  }
  through(g, player, time, way) {
    const game = this.owner.get(g.id) ?? null, mine = this.gameOf(player), inside = game && mine === game;
    if (g.def.id === 'logic:start') { if (game?.start(player, time) !== false) g.out('passed', 1, player); return; }
    if (g.def.id === 'logic:finish') { if (!game || (inside && game.finish(player, time))) g.out('finished', 1, player); return; }
    const save = { id: g.id, x: g.prop.x, y: g.prop.y + 0.02, z: g.prop.z, yaw: onward(g.prop, way) };
    if (inside) { if (game.reach(player, g, time, save)) g.out('reached', 1, player); return; }
    if (mine || this.saves.get(player.id)?.id === g.id) return;
    this.saves.set(player.id, save);
    g.out('reached', 1, player);
  }
}
