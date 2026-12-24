// What gadgets remember over a restart: g.state, lamps that a button flipped, numbers that pulses counted up.
// Behaviours change g.state without telling anybody, so a few gadgets are looked at in every tick and written when they differ.
// Only the main room of a saved world is kept. System worlds and private rounds always start fresh.

const PREFIX = 'state.';                 // store key of a gadget: PREFIX + prop id
const ROUND = 80;                        // ticks until every gadget has been looked at once: a crash loses at most four seconds
const LONGEST = 16000;                   // characters one gadget may remember
const STASH = 500;                       // removed gadgets whose memory waits, in case the very same one is put back

export function createKeep(k) {
  return { of: room => (room.saves && room.instance === 'main' ? new Shelf(k, room) : null) };
}

class Shelf {
  constructor(k, room) {
    this.k = k; this.room = room; this.scope = `world:${room.world.id}`;
    this.texts = new Map();              // prop id -> what the store holds
    this.stash = new Map();
    this.round = [];
    this.told = new Set();               // types that were reported once
    for (const [key, value] of Object.entries(k.store.all(this.scope))) if (key.startsWith(PREFIX)) this.texts.set(key.slice(PREFIX.length), JSON.stringify(value));
  }

  /** What a gadget knew when it was last here, or null: { s: state, f: { input: flipped }, o: { input: [keys of wires with an odd number of pulses] }, v: { input: number } }. */
  take(id) {
    const text = this.texts.get(id) ?? this.stash.get(id);
    this.stash.delete(id);
    return text ? JSON.parse(text) : null;
  }

  pack(node) {
    const out = {};
    if (Object.keys(node.state).length) out.s = node.state;
    for (const [port, box] of Object.entries(node.inputs)) {
      if (box?.flip) (out.f ??= {})[port] = true;
      if (box?.odd?.size) (out.o ??= {})[port] = [...box.odd];
      if (box?.value !== undefined) (out.v ??= {})[port] = box.value;
    }
    return out.s || out.f || out.o || out.v ? JSON.stringify(out) : '';
  }

  /** Adds what a gadget knows to `news` when the store does not have it yet. */
  look(node, news) {
    let text;
    try { text = this.pack(node); } catch (err) { this.tell(node, `cannot be saved: ${err.message}`); return; }
    if (text.length > LONGEST) this.tell(node, `is ${text.length} characters long, the limit is ${LONGEST}`);
    else if (text !== (this.texts.get(node.id) ?? '')) news.set(node.id, text);
  }
  write(news) {
    if (!news.size) return;
    this.k.db.tx(() => { for (const [id, text] of news) if (text) this.k.store.set(this.scope, PREFIX + id, JSON.parse(text)); else this.k.store.del(this.scope, PREFIX + id); });
    for (const [id, text] of news) if (text) this.texts.set(id, text); else this.texts.delete(id);
  }
  tell(node, what) {
    if (this.told.has(node.def.id)) return;
    this.told.add(node.def.id);
    this.k.log.warn(`g.state of ${node.def.id} ${what}. It will not survive a restart.`);
  }

  forget(id) {
    if (this.texts.delete(id)) this.k.store.del(this.scope, PREFIX + id);
  }
  /** The gadget was taken out of the world. */
  drop(node) {
    let text = '';
    try { text = this.pack(node); } catch { /* look() has said so already */ }
    if (text && text.length <= LONGEST) this.stash.set(node.id, text);
    if (this.stash.size > STASH) this.stash.delete(this.stash.keys().next().value);
    this.forget(node.id);
  }

  /** Once per tick. */
  step(nodes) {
    const news = new Map();
    if (!this.round.length) this.round = [...nodes.values()];
    for (let n = Math.ceil(nodes.size / ROUND); n > 0 && this.round.length; n--) {
      const node = this.round.pop();
      if (nodes.get(node.id) === node) this.look(node, news);
    }
    this.write(news);
  }
  /** The room closes. When the world was exchanged under it, a fresh room has already taken over and this one keeps quiet. */
  flush(nodes) {
    const now = this.k.rooms.get(this.room.key);
    if (now && now !== this.room) return;
    const news = new Map();
    for (const node of nodes.values()) this.look(node, news);
    this.write(news);
  }
}
