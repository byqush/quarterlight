// The bell of a cabinet: whoever stands near and whoever is in the party of the one who began is asked once, for a few seconds, and joins with one key.
// The question itself is drawn by client/rules/ring.js:   logic.ring { game, title, by, kind, waits, seconds }   or { game, off: true } when it is too late.
import { FLAGS } from '../../../../shared/constants.js';

const NEAR = 15;                         // metres from the cabinet, or from the one who began
export const RING_MS = 8000;
const REST_MS = 60000;                   // nobody is asked again by the same person so soon after not coming
const LOOK_MS = 1000;

export class Ring {
  constructor(game) {
    this.game = game;
    this.open = new Map();               // user id -> until when the question stands
    this.asked = new Set();              // everybody who has had a chance to answer since the lobby opened
    this.lookAt = 0;
  }
  get size() { return this.open.size; }
  get until() { return Math.max(0, ...this.open.values()); }
  /** The names of those who have not answered yet. */
  get names() { return [...this.open.keys()].map(id => this.game.room.players.get(id)?.name).filter(Boolean).slice(0, 3); }
  /** Was this person asked to come? Then they may join from wherever they are. */
  invited(id) { return this.asked.has(id); }

  /** Asks everybody who has not been asked yet. Returns true when there was somebody. */
  look(by, ms = RING_MS) {
    const { game } = this, { hall, room, k } = game, { now } = room, caller = room.players.get(by?.id), c = game.g.prop;
    this.lookAt = now + LOOK_MS;
    if (!caller) return false;
    const party = new Set(k.tryUse('social')?.party?.(caller.id)?.members ?? []), accounts = k.tryUse('accounts');
    if (hall.rests.size > 400) for (const [pair, until] of hall.rests) if (until <= now) hall.rests.delete(pair);
    let any = false;
    for (const p of room.players.values()) {
      if (this.asked.has(p.id) || game.players.has(p.id) || p.flags & FLAGS.AWAY || hall.gameOf(p)) continue;
      const near = o => Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < NEAR;
      if (!party.has(p.id) && !near(c) && !near(caller)) continue;
      const pair = `${caller.id}>${p.id}`;
      if ((hall.rests.get(pair) ?? 0) > now || accounts?.allows?.(p.id, 'invite', caller.id) === false) continue;
      hall.rests.set(pair, now + ms + REST_MS);
      this.asked.add(p.id);
      this.open.set(p.id, now + ms);
      any = true;
      p.send('logic.ring', { game: game.id, title: game.data.title, by: caller.name, kind: game.kind, waits: !!game.waits, seconds: Math.round(ms / 100) / 10 });
    }
    if (any) game.dirty = true;
    return any;
  }
  /** Once per tick. Returns true when a question has run out. */
  step(now) {
    let any = false;
    for (const [id, until] of this.open) if (now >= until || !this.game.room.players.has(id)) { this.open.delete(id); any = true; }
    return any;
  }
  /** This one has come: next time they may be asked at once. */
  came(id) {
    if (!this.open.delete(id) && !this.asked.has(id)) return;
    this.asked.add(id);
    for (const pair of this.game.hall.rests.keys()) if (pair.endsWith(`>${id}`)) this.game.hall.rests.delete(pair);
  }
  /** "Not now." */
  no(id) { return this.open.delete(id); }
  /** Too late, or called off. */
  end() {
    for (const id of this.open.keys()) this.game.room.players.get(id)?.send('logic.ring', { game: this.game.id, off: true });
    this.open.clear();
    this.asked.clear();
  }
}
