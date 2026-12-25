// The bell of a cabinet: whoever stands near and whoever is in the party of the one who began is asked once, for twenty seconds, and joins with one key.
// With few people in the world they are all company: then everybody is asked, wherever they stand.
// The question itself is drawn by client/rules/ring.js:   logic.ring { game, title, by, kind, waits, seconds }   or { game, off: true, why? } when it is over.
// why, for somebody who has not answered: 'begun' without them, 'soon' it has not begun yet, 'waits' the game still needs people, 'open' a run, where one can begin at any time, 'over' called off.
import { FLAGS } from '../../../../shared/constants.js';

const NEAR = 15;                         // metres from the cabinet, or from the one who began
const FEW = 5;                           // up to so many people in the world, whoever begins included, everybody is asked
export const RING_MS = 20000;            // enough for somebody up on a roof, or in the middle of a page
const SOON_MS = 8000;                    // and so long at least, when everybody who is in is ready and waits for nothing else
const REST_MS = 60000;                   // whoever said "Not now" is not asked again by the same person so soon
const FAR_REST_MS = 300000;              // and from afar only after this: whoever builds at the other end is not called over for every round
const SILENT = 3;                        // a card nobody answered was perhaps not seen, so the next round asks again. After this many in a row silence is an answer too
const LEFT = SILENT - 1;                 // and from then on every card that stays without an answer brings the next minute of rest
const LOOK_MS = 1000;
const HANDS_FULL = new Set(['race', 'fight']);       // whoever is in the middle of one of these is not asked to leave it

export class Ring {
  constructor(game) {
    this.game = game;
    this.open = new Map();               // user id -> until when the question stands
    this.asked = new Map();              // everybody who has had a chance to answer since the lobby opened -> "asker>asked"
    this.askedAt = 0;                    // when the last question went out
    this.lookAt = 0;
  }
  get size() { return this.open.size; }
  get until() { return Math.max(0, ...this.open.values()); }
  /** The shorter wait of those who are ready. */
  get soon() { return Math.min(this.until, this.askedAt + SOON_MS); }
  /** The names of those who have not answered yet. */
  get names() { return [...this.open.keys()].map(id => this.game.room.players.get(id)?.name).filter(Boolean).slice(0, 3); }
  /** Was this person asked to come? Then they may join from wherever they are, also when their yes comes after the round has begun. */
  invited(id) { return this.asked.has(id); }
  /** Is this a yes to a card from somebody who does not stand at the cabinet, or flies? They are brought there: they would begin behind walls, or up where nobody scores. */
  brings(player) { const c = this.game.g.prop; return this.open.has(player.id) && (player.mode === 'fly' || Math.hypot(player.x - c.x, player.y - c.y, player.z - c.z) > NEAR); }

  /** Asks everybody who has not been asked yet. Returns true when there was somebody. */
  look(by, ms = RING_MS) {
    const { game } = this, { hall, room, k } = game, { now } = room, caller = room.players.get(by?.id), c = game.g.prop;
    this.lookAt = now + LOOK_MS;
    if (!caller) return false;
    const party = new Set(k.tryUse('social')?.party?.(caller.id)?.members ?? []), accounts = k.tryUse('accounts');
    if (hall.rests.size > 400) for (const [pair, r] of hall.rests) if (r.far <= now) hall.rests.delete(pair);
    const few = room.players.size <= FEW;
    let any = false;
    for (const p of room.players.values()) {
      if (this.asked.has(p.id) || game.players.has(p.id) || p.flags & FLAGS.AWAY || hall.gameOf(p) || HANDS_FULL.has(k.use('core.busy').of(p.id))) continue;
      const near = o => Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < NEAR;
      const close = party.has(p.id) || near(c) || near(caller);
      if (!few && !close) continue;
      const pair = `${caller.id}>${p.id}`, rest = hall.rests.get(pair);
      if (rest && (close ? rest.until : rest.far) > now || accounts?.allows?.(p.id, 'invite', caller.id) === false) continue;
      this.asked.set(p.id, pair);
      this.open.set(p.id, now + ms);
      this.askedAt = now;
      any = true;
      p.send('logic.ring', { game: game.id, title: game.data.title, by: caller.name, kind: game.kind, waits: !!game.waits, seconds: Math.round(ms / 100) / 10 });
    }
    if (any) game.dirty = true;
    return any;
  }
  /** Takes the card away, and says why to somebody who has not answered. */
  off(id, why) { this.game.room.players.get(id)?.send('logic.ring', { game: this.game.id, off: true, ...(why && { why }) }); }
  /** Once per tick. Returns true when a question has run out. */
  step(now) {
    const { game } = this;
    let any = false;
    // Usually GO comes with the end of the card. A wright may let the lobby wait longer, and somebody who was asked later may still have time to answer.
    const why = game.kind === 'run' ? 'open' : game.waits ? 'waits' : game.phase === 'lobby' && game.t0 > now + LOOK_MS ? 'soon' : 'begun';
    for (const [id, until] of this.open) if (now >= until || !game.room.players.has(id)) { this.open.delete(id); this.silent(id); this.off(id, why); any = true; }
    return any;
  }
  /** A question went without an answer. */
  silent(id) {
    const { rests } = this.game.hall, { now } = this.game.room, pair = this.asked.get(id), n = (rests.get(pair)?.n ?? 0) + 1;
    if (pair) rests.set(pair, n < SILENT ? { until: now, far: now, n } : { until: now + REST_MS, far: now + FAR_REST_MS, n: LEFT });
  }
  /** This one has come, asked or not: next time they may be asked at once. Whoever leaves this lobby again is not asked back into it. */
  came(id) {
    if (this.open.delete(id)) this.off(id);                       // they may have come by the cabinet, with the card still standing
    if (!this.asked.has(id)) this.asked.set(id, '');
    for (const pair of this.game.hall.rests.keys()) if (pair.endsWith(`>${id}`)) this.game.hall.rests.delete(pair);
  }
  /** "Not now." It counts as well when it comes a moment after the card. True when the question still stood. */
  no(id) {
    const pair = this.asked.get(id);
    const { now } = this.game.room;
    if (pair) this.game.hall.rests.set(pair, { until: now + REST_MS, far: now + FAR_REST_MS, n: LEFT });
    return this.open.delete(id);
  }
  /** Nobody is waited for any longer. Who was asked stays known: a yes that comes now still counts, for the next round. */
  end(why) {
    for (const id of this.open.keys()) { this.off(id, why); this.silent(id); }
    this.open.clear();
  }
  /** The game is at an end, or was called off before it began: the next one asks everybody anew. */
  close() {
    this.end('over');
    this.asked.clear();
  }
}
