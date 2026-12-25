// The signal engine. Every room has one Graph: a Node per gadget and the wires between them. Behaviours are plain objects that
// react to signals; the engine carries the signals, translates between kinds (shared/ports.js) and tells the browsers what to show.
//
// Behaviour: { setup(g), input(g, port, value, player), use(g, player, payload), tick(g, dt, now), changed(g, before), moved(g), remove(g) }, all optional.
//
// What it promises:
//   A signal arrives in the same turn in which it was sent, in the order in which the wires were laid, once the sender has finished its work.
//   Wires that run in a circle make one gadget hot: it hears nothing for some seconds, shows { hot: true }, then tries again.
//   A world that opens, and a machine that was just copied, come up quietly: levels and numbers are there at once, but nothing "happens".
//   A wire knows where its target stands (`at`), so it finds the right one again after a copy, a stamp or an undo.
//   g.state is kept over restarts (server/keep.js). What throws is logged and never stops the others.
import { LIMIT, offsetTo, pointAt, stateKey, wireKey, wiresOf } from '../shared/ports.js';
import { createKeep } from './keep.js';

const BUDGET = 800;                      // deliveries per tick; what is left waits for the next one
const OPENING = 20000;                   // the same while a room opens
const QUEUE = 6000;                      // more signals than this are never waiting for an honest reason
const HEAT = 40;                         // deliveries one gadget takes per tick, plus HEAT_WIRE for every wire that reaches it
const HEAT_WIRE = 2;
const HOT_MS = 5000;                     // how long an overheated gadget rests
const FAULTS = 20;                       // a gadget whose behaviour throws more often than this is left alone until its settings change
const FOREIGN_MS = 1000;                 // how often gadgets of other modules are looked for
const MEND_MS = 250;                     // a copied machine arrives piece by piece: look for partners once it is quiet for this long
const MEND_MAX_MS = 2000;                // or after this long at the latest
const ARRIVING_MS = 20000;               // how long a new gadget may wait for a partner that is still on its way
const MEASURE_MS = 1000;                 // after a move, until `at` is written again
const NEAR = 0.1;                        // metres between where a wire expects its target and where that stands
const GONE = 2000;                       // removed gadgets whose type is remembered for an undo

/** One gadget in one room: what a behaviour gets as `g`. */
class Node {
  constructor(graph, prop, def, behaviour) {
    this.graph = graph; this.room = graph.room; this.prop = prop; this.id = prop.id; this.def = def; this.behaviour = behaviour;
    this.state = {};                     // private to the behaviour, on the server only, kept over restarts
    this.pub = {};                       // what browsers see, change it with show()
    this.last = {};                      // output -> last value
    this.inputs = {};                    // input -> { lit: Map wire key -> bool, flip, odd: Set of wire keys, value }
    this.outs = new Map();               // output -> wires that leave there
    this.ins = new Map();                // input -> wires that arrive there
    this.timers = new Set();
    this.faults = 0; this.turn = 0; this.runs = 0; this.incoming = 0; this.hotUntil = 0;
    this.told = false;                   // has it shown anything yet?
    this.fresh = false;                  // just arrived, its wires may still point to the originals of a copy
    this.since = graph.room.now;
    this.seenData = prop.data; this.x = prop.x; this.y = prop.y; this.z = prop.z; this.yaw = prop.yaw;
  }
  get data() { return this.prop.data; }
  get now() { return this.room.now; }

  /** Sends a signal. Levels and numbers go out only when they change. player: the RoomPlayer who caused it, or null. */
  out(portId, value = 1, player = null) {
    const p = this.def.outs.find(o => o.id === portId);
    if (!p) throw new Error(`${this.def.id} has no output "${portId}"`);
    const v = p.kind === 'pulse' ? 1 : p.kind === 'level' ? !!value : Number(value) || 0;
    if (p.kind !== 'pulse' && this.last[portId] === v) return;
    this.last[portId] = v;
    this.graph.send(this, p, v, player);
  }
  /** Shows something to everybody: merged into the state of this gadget, null deletes a key. Sent once per turn, however often it is called. */
  show(patch) {
    let news = !this.told;               // every state is a message to everybody in the room, so nothing is said twice
    for (const [key, v] of Object.entries(patch)) {
      if (v === null ? !(key in this.pub) : v === this.pub[key]) continue;
      if (v === null) delete this.pub[key]; else this.pub[key] = v;
      news = true;
    }
    if (news) { this.told = true; this.graph.shown.add(this); }
  }
  /** Is a level input on? With no wire to it the answer is `free`. */
  on(portId, free = false) {
    const box = this.inputs[portId];
    return box?.lit.size || box?.flip !== undefined ? this.graph.level(box) : this.graph.wired(this, portId) ? false : free;
  }
  /** How many wires reach a level input, and how many of them are on. A wire that only brings pulses is on after the first, off after the second, and so on. */
  wires(portId) {
    const { lit, odd } = this.inputs[portId] ?? {}, list = this.ins.get(portId);
    let on = 0;
    if (lit && list) for (const w of list) if (lit.get(w.key) || odd?.has(w.key)) on++;
    return { on, of: list?.length ?? 0 };
  }
  after(ms, fn) {
    const off = this.room.after(ms, () => { this.timers.delete(off); this.graph.safely(this, 'timer', fn); this.graph.run(); });
    this.timers.add(off);
    return () => { off(); this.timers.delete(off); };
  }
  /** The live player, or null when that person has gone. */
  player(userId) { return this.room.players.get(userId) ?? null; }
}

const hasInput = (node, id) => node.def.ins.some(p => p.id === id);
const off2 = (p, [x, y, z]) => (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
/** Does a prop stand where the wire expects it? */
const stands = (from, at, prop) => off2(prop, pointAt(from, at)) < NEAR * NEAR;
const sameAt = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const push = (map, key, value) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); };
const pull = (map, key, value) => { const list = map.get(key), i = list?.indexOf(value) ?? -1; if (i >= 0) list.splice(i, 1); if (list && !list.length) map.delete(key); };

/** The same wire twice, after two that had lost their targets found the same new one, is one wire. */
const once = wires => { const seen = new Set(); return wires.filter(w => { const key = wireKey('', w); return !seen.has(key) && seen.add(key); }); };

/** Did anything but the wires change? Data is copied on every update, so lists are compared by what is in them. */
function settingsDiffer(a, b) {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key !== 'wires' && a[key] !== b[key] && JSON.stringify(a[key]) !== JSON.stringify(b[key])) return true;
  }
  return false;
}

class Graph {
  constructor(engine, room) {
    this.engine = engine; this.k = engine.k; this.room = room;
    this.nodes = new Map();              // prop id -> Node
    this.wires = new Map();              // wire key -> { key, src, output, dst, input, fresh }
    this.queue = []; this.head = 0;
    this.shown = new Set(); this.watchers = new Set(); this.flow = new Set();
    this.stale = new Set();              // nodes whose wires must be read again
    this.laid = []; this.loose = [];     // new wires that have not brought anything yet; inputs that lost a wire
    this.missing = new Map();            // id of a target that is not there -> nodes with a wire to it
    this.over = new Set();               // nodes with wires that did not fit into the world any more
    this.gone = new Map();               // id of a removed gadget -> its type
    this.arrivals = new Set(); this.mendAt = 0; this.mendBy = 0;
    this.moves = new Map();              // node -> time of its last move
    this.hot = new Set();
    this.live = false; this.opening = false; this.busy = false; this.inside = 0; this.budget = BUDGET; this.turn = 1;
    this.hops = 0; this.quiet = false;   // about the signal that is being delivered
    this.keep = engine.keep.of(room);
    room.onTick((dt, now) => this.tick(dt, now));
  }

  /** Runs code of a behaviour. What it sends waits until it has finished, so nothing comes back to it while it is still changing its state. */
  safely(node, where, fn) {
    this.inside++;
    try { return fn(); } catch (err) {
      if (++node.faults <= 3 || node.faults === FAULTS) this.k.log.error(`${node.def.id}.${where}${node.faults === FAULTS ? ' (switched off now)' : ''}:`, err);
      return undefined;
    } finally { this.inside--; }
  }
  /** One gadget that breaks must not take the others with it. */
  call(node, step, ...args) { return node.behaviour?.[step] && node.faults < FAULTS ? this.safely(node, step, () => node.behaviour[step](node, ...args)) : undefined; }

  // ── gadgets come and go ─────────────────────────────────────────────────
  add(prop) {
    const def = this.engine.defOf(prop.type);
    if (!def || this.nodes.has(prop.id)) return;
    const node = new Node(this, prop, def, this.engine.behaviours.get(prop.type) ?? null);
    this.recall(node);
    this.nodes.set(prop.id, node);
    this.stale.add(node);
    for (const src of this.missing.get(prop.id) ?? []) this.stale.add(src);
    if (!this.live) return;
    node.fresh = true;
    this.arrivals.add(node);
    this.mendAt = node.since + MEND_MS;
    this.mendBy ||= node.since + MEND_MAX_MS;
    this.call(node, 'setup');
    this.run();
  }
  /** The gadget with this id. One of another module that was put down a moment ago has not been found yet, and somebody who builds is faster than that. */
  meet(id) {
    if (!this.nodes.has(id)) { const prop = this.room.props.get(id); if (prop && this.engine.finds(this.room, prop)) this.add(prop); }
    return this.nodes.get(id);
  }
  /** What the gadget knew before the restart. */
  recall(node) {
    const was = this.keep?.take(node.id);
    if (!was) return;
    if (was.s) node.state = was.s;
    for (const { id } of node.def.ins) if (was.f?.[id] || was.o?.[id] || was.v?.[id] !== undefined) node.inputs[id] = { lit: new Map(), flip: was.f?.[id], odd: was.o?.[id] && new Set(was.o[id]), value: was.v?.[id] };
  }
  remove(id) {
    const node = this.nodes.get(id);
    if (!node) return;
    this.call(node, 'remove');
    for (const off of node.timers) off();
    this.nodes.delete(id);
    this.gone.set(id, node.def.id);
    if (this.gone.size > GONE) this.gone.delete(this.gone.keys().next().value);
    for (const list of [...node.outs.values()]) for (const w of [...list]) this.cut(w);
    for (const list of [...node.ins.values()]) for (const w of [...list]) { this.cut(w); this.stale.add(w.src); }
    for (const set of [this.shown, this.stale, this.arrivals, this.moves, this.hot, this.over]) set.delete(node);
    this.room.state.del(stateKey(id));
    this.keep?.drop(node);
  }
  open() {
    if (this.live) return;
    this.busy = true;                    // nothing is delivered before everybody is ready
    this.mendAll();
    this.settle();
    for (const node of this.nodes.values()) for (const input of node.def.ins) if (this.wired(node, input.id)) this.unflip(node, input);      // saved before a cut wire took its flip along
    for (const node of [...this.nodes.values()]) this.call(node, 'setup');
    this.busy = false;
    this.live = this.opening = true;
    this.budget = OPENING;
    this.run();
    this.opening = false;
    this.budget = BUDGET;
  }
  close() { this.keep?.flush(this.nodes); }

  // ── the index of wires ──────────────────────────────────────────────────
  /** Reads the wires of changed gadgets. Calls no behaviour, so it may run at any moment; run() tells the gadgets afterwards. */
  settle() {
    for (const node of this.stale) { this.stale.delete(node); if (this.nodes.get(node.id) === node) this.read(node); }
  }
  read(src) {
    const next = new Set();
    for (const w of wiresOf(src.data)) {
      if (w.to === src.id) continue;
      const dst = this.nodes.get(w.to);
      if (!dst) { this.miss(w.to, src); continue; }
      if (src.fresh && !stands(src.prop, w.at, dst.prop)) continue;       // perhaps the copy of its target is still coming, mend() decides
      const output = src.def.outs.find(p => p.id === w.o), input = dst.def.ins.find(p => p.id === w.i), key = wireKey(src.id, w);
      if (!output || !input) continue;
      const old = this.wires.get(key);
      if (old?.src === src && old.dst === dst) { next.add(old); continue; }
      if (this.wires.size >= LIMIT.wires) { this.over.add(src); continue; }
      next.add(this.lay({ key, src, output, dst, input, fresh: true }));
    }
    for (const list of [...src.outs.values()]) for (const w of [...list]) if (!next.has(w)) this.cut(w);
  }
  lay(w) {
    this.wires.set(w.key, w);
    push(w.src.outs, w.output.id, w);
    push(w.dst.ins, w.input.id, w);
    w.dst.incoming++;
    this.laid.push(w);
    return w;
  }
  cut(w) {
    if (this.wires.get(w.key) !== w) return;
    this.wires.delete(w.key);
    pull(w.src.outs, w.output.id, w);
    pull(w.dst.ins, w.input.id, w);
    w.dst.incoming--;
    const box = w.dst.inputs[w.input.id];
    if (box) { box.lit.delete(w.key); box.odd?.delete(w.key); if (w.output.kind === 'pulse') this.unflip(w.dst, w.input); }
    if (box && !box.lit.size && !this.wired(w.dst, w.input.id)) w.dst.inputs[w.input.id] = undefined;      // nobody tells it anything any more
    if (w.input.kind === 'level') this.loose.push(w);
    if (this.over.size) { for (const node of this.over) this.stale.add(node); this.over.clear(); }
  }
  /** What pulses have flipped is over with the last wire that brought any. Otherwise a door would stand the wrong way round for good. */
  unflip(node, input) { const box = node.inputs[input.id]; if (box && !node.ins.get(input.id)?.some(w => w.output.kind === 'pulse')) box.flip = undefined; }
  miss(id, src) {
    const set = this.missing.get(id);
    if (set) set.add(src); else this.missing.set(id, new Set([src]));
  }
  wired(node, portId) { return node.ins.has(portId); }
  level(box) { let any = false; for (const v of box.lit.values()) if (v) any = true; return any !== !!box.flip; }

  /** Adds a wire. Throws a sentence for the player when it cannot be. */
  link(wire) {
    const wires = this.plan(wire);
    if (!wires) return;
    this.write(this.nodes.get(wire.from), wires);
    this.run();
  }
  /** The wires of a gadget as they will be with one more, or null when nothing changes. oldOut, oldIn: the wire between the same two that it replaces. */
  plan({ from, out, to, in: input, oldOut, oldIn }) {
    const { k } = this, a = this.meet(from), b = this.meet(to);
    if (!a || !b) k.fail('That machine is no longer there.');
    if (a === b) k.fail('A machine cannot be wired to itself. Choose another one.');
    if (!a.def.outs.some(p => p.id === out) || !hasInput(b, input)) k.fail('These two cannot be connected like that. Try another machine.');
    const all = wiresOf(a.data), old = oldOut && oldIn ? wireKey(from, { o: oldOut, to, i: oldIn }) : null, key = wireKey(from, { o: out, to, i: input });
    const rest = old && old !== key ? all.filter(w => wireKey(from, w) !== old) : all;
    if (rest.some(w => wireKey(from, w) === key)) return rest === all ? null : rest;
    if (Math.hypot(b.prop.x - a.prop.x, b.prop.y - a.prop.y, b.prop.z - a.prop.z) > LIMIT.reach) k.fail(`That is too far for one wire: ${LIMIT.reach} metres is the most. Put the two closer together.`);
    const wires = this.makeRoom(rest);
    if (wires.length >= LIMIT.wiresOut) k.fail(`At most ${LIMIT.wiresOut} wires can leave one machine. Cut one of them, or put a second machine beside it for the rest.`);
    if (rest === all && this.wires.size >= LIMIT.wires) k.fail(`This world is full: ${LIMIT.wires} wires is the limit. Cut some you no longer need.`);
    return [...wires, { o: out, to, i: input, at: offsetTo(a.prop, b.prop) }];
  }
  /** Wires to things that were taken away wait for an undo to bring those back. When their place is needed they go, the oldest first. */
  makeRoom(wires) {
    if (wires.length < LIMIT.wiresOut) return wires;
    const { props } = this.room, out = once(wires), waits = ({ to }) => !this.nodes.has(to) && !props.get(to) && !(props.kept ?? []).some(p => p.id === to);
    for (let i = 0; i < out.length && out.length >= LIMIT.wiresOut;) if (waits(out[i])) out.splice(i, 1); else i++;
    return out;
  }
  unlink(wire) {
    const a = this.nodes.get(wire.from);
    if (!a) return;
    this.write(a, this.without(a, wire));
    this.run();
  }
  /** The wires of a gadget as they will be with one less. */
  without(node, { from, out, to, in: input }) {
    const gone = wireKey(from, { o: out, to, i: input });
    return wiresOf(node.data).filter(w => wireKey(from, w) !== gone);
  }
  /** Saves the wires of a gadget. */
  write(node, wires) {
    this.safely(node, 'wires', () => this.room.props.update(node.id, { data: { wires } }));
    this.refresh(node);
  }

  // ── wires that find their target again ──────────────────────────────────
  /** Who stands where this wire points to? Of several the newest arrival. */
  partner(src, w, target) {
    const type = target?.def.id ?? this.gone.get(w.to) ?? null, fits = n => n !== src && (!type || n.def.id === type) && hasInput(n, w.i);
    let best = null, mirrored = null;
    const at = pointAt(src.prop, w.at), other = src.fresh ? pointAt(src.prop, [-w.at[0], w.at[1], w.at[2]]) : null;      // a mirrored copy has its left on the right
    for (const n of this.nodes.values()) {
      if (off2(n.prop, at) < NEAR * NEAR) { if (fits(n) && (!best || n.since >= best.since)) best = n; } else if (other && n.fresh && off2(n.prop, other) < NEAR * NEAR && fits(n)) mirrored = n;
    }
    return best ?? mirrored;
  }
  /** Turns the wires of one gadget to the partners it was copied, stamped or brought back with. */
  aim(src) {
    let found = false;
    const wires = wiresOf(src.data).map(w => {
      const target = this.nodes.get(w.to);
      if (target && (!this.arrivals.has(src) || stands(src.prop, w.at, target.prop))) return w;
      const n = this.partner(src, w, target);
      if (!n || n === target) return w;
      found = true;
      return { ...w, to: n.id, at: offsetTo(src.prop, n.prop) };
    });
    if (found) this.write(src, once(wires));
  }
  lost() {
    const out = new Set();
    for (const [id, sources] of this.missing) {
      for (const src of sources) if (this.nodes.get(src.id) !== src || !wiresOf(src.data).some(w => w.to === id)) sources.delete(src); else out.add(src);
      if (!sources.size || this.nodes.has(id)) this.missing.delete(id);
    }
    return out;
  }
  /** New gadgets have come to rest. */
  mend(now) {
    this.engine.sync(this.room);         // the lamp that was copied together with its button
    this.mendAt = this.mendBy = 0;
    for (const src of new Set([...this.arrivals, ...this.lost()])) this.aim(src);
    // Those without a new partner keep the old one: the copy of a button opens the same door.
    for (const node of this.arrivals) if (node.fresh) { node.fresh = false; this.stale.add(node); }
    this.settle();
    for (const w of this.laid) w.hush = true;
    this.letGo(now);
  }
  letGo(now) {
    for (const node of this.arrivals) if (!node.fresh && now - node.since > ARRIVING_MS) { this.arrivals.delete(node); this.measure(node); }
  }
  /** While the room opens: finds lost targets, forgets wires that lead nowhere and measures the others. */
  mendAll() {
    const asleep = new Set((this.room.props.kept ?? []).map(p => p.id));      // their module is switched off, they may come back
    for (const src of this.nodes.values()) {
      const old = wiresOf(src.data);
      if (!old.length) continue;
      let wires = [];
      for (const w of old) {
        const dst = this.nodes.get(w.to) ?? this.partner(src, w, null);
        if (!dst) { if (asleep.has(w.to)) wires.push(w); continue; }
        if (dst === src || !hasInput(dst, w.i) || !src.def.outs.some(p => p.id === w.o)) continue;
        const at = offsetTo(src.prop, dst.prop);
        wires.push(dst.id === w.to && sameAt(at, w.at) ? w : { ...w, to: dst.id, at });
      }
      wires = once(wires);
      if (wires.length !== old.length || wires.some((w, i) => w !== old[i])) this.write(src, wires);
    }
  }
  /** Writes down again where the targets of a gadget stand. only: just this target. */
  measure(src, only = null) {
    let changed = false;
    const wires = wiresOf(src.data).map(w => {
      const dst = this.nodes.get(w.to);
      if (!dst || (only && dst !== only)) return w;
      const at = offsetTo(src.prop, dst.prop);
      if (sameAt(at, w.at)) return w;
      changed = true;
      return { ...w, at };
    });
    if (changed) this.write(src, wires);
  }
  /** A gadget that was moved has come to rest: its own wires and those that reach it. */
  remeasure(now) {
    for (const [node, since] of this.moves) {
      if (now - since < MEASURE_MS) continue;
      this.moves.delete(node);
      this.arrivals.delete(node);
      this.measure(node);
      const sources = new Set();
      for (const list of node.ins.values()) for (const w of list) sources.add(w.src);
      for (const src of sources) this.measure(src, node);
    }
  }

  // ── signals ─────────────────────────────────────────────────────────────
  send(src, output, v, player) {
    if (this.stale.size) this.settle();
    for (const w of src.outs.get(output.id) ?? []) {
      if (w.fresh && output.kind !== 'pulse') continue;                    // a new wire brings the present value by itself
      this.queue.push({ w, v, player, hops: this.hops + 1, quiet: this.quiet });
    }
    this.run();
  }
  run() {
    if (this.busy || this.inside) return;
    this.busy = true;
    try {
      for (;;) {
        if (this.stale.size) this.settle();
        if (this.loose.length) this.loosen(this.loose.shift());
        else if (this.laid.length) this.bring(this.laid.shift());
        else if (this.head < this.queue.length && this.budget > 0) { this.budget--; this.deliver(this.queue[this.head++]); } else break;
      }
    } finally {
      if (this.head) { this.queue.splice(0, this.head); this.head = 0; }
      this.busy = false; this.hops = 0; this.quiet = false;
    }
    this.flush();
  }
  /** An input lost a wire. */
  loosen({ dst, input }) {
    this.hops = 0; this.quiet = this.opening;
    if (this.nodes.get(dst.id) === dst) this.relevel(dst, input, null);
  }
  /** A new wire tells its target how things are. That is no event: "turns on" is not the same as "is on". */
  bring(w) {
    w.fresh = false;
    if (this.wires.get(w.key) !== w || w.input.kind === 'pulse') return;
    const last = w.src.last[w.output.id];
    this.hops = 0; this.quiet = this.opening || !!w.hush || w.src.fresh || w.dst.fresh;
    if (w.output.kind !== 'pulse' && last !== undefined) this.feed(w.dst, w.input, w.output.kind, last, null, w.key);
    else if (w.input.kind === 'level') this.relevel(w.dst, w.input, null);                  // a gate counts wires that are still dark, too
    else if (w.dst.inputs[w.input.id]?.value !== undefined) this.tell(w.dst, w.input, w.dst.inputs[w.input.id].value, null);
  }
  deliver({ w, v, player, hops, quiet }) {
    if (this.wires.get(w.key) !== w) return;
    if (quiet && w.input.kind === 'pulse' && w.output.kind !== 'pulse') return;
    const { dst } = w;
    if (dst.turn !== this.turn) { dst.turn = this.turn; dst.runs = 0; }
    // A circle shows in three ways: one gadget is asked again and again, one signal passes more gadgets than there are, or they pile up.
    if (++dst.runs > HEAT + HEAT_WIRE * dst.incoming || hops > HEAT + 2 * this.nodes.size || this.queue.length - this.head > QUEUE) this.overheat(dst);
    if (this.watchers.size && (v || w.output.kind !== 'level')) this.flow.add(w);
    this.hops = hops; this.quiet = quiet;
    this.feed(dst, w.input, w.output.kind, v, player && this.room.players.get(player.id) === player ? player : null, w.key);
  }
  /** Brings a value to an input, translated to its kind. */
  feed(node, input, kind, v, player, key) {
    if (input.kind === 'pulse') { if (kind !== 'level' || v) this.tell(node, input, 1, player); return; }
    const box = node.inputs[input.id] ??= { lit: new Map(), flip: undefined, value: undefined };
    if (input.kind === 'number') {
      box.value = kind === 'pulse' ? (box.value ?? 0) + 1 : Number(v);
      this.tell(node, input, box.value, player);
      return;
    }
    if (kind !== 'pulse') box.lit.set(key, !!v);
    else { box.flip = !box.flip; const odd = box.odd ??= new Set(); if (!odd.delete(key)) odd.add(key); }
    this.relevel(node, input, player);
  }
  /** `input` is called for every change of the wires, not only of the result: a gate wants to count them. */
  relevel(node, input, player) {
    const box = node.inputs[input.id] ??= { lit: new Map(), flip: undefined, value: undefined };
    this.tell(node, input, this.level(box), player);
  }
  tell(node, input, v, player) { if (!node.hotUntil) this.call(node, 'input', input.id, v, player); }

  // ── heat ────────────────────────────────────────────────────────────────
  overheat(node) {
    if (node.hotUntil) return;
    node.hotUntil = this.room.now + HOT_MS;
    this.hot.add(node);
    node.show({ hot: true });
    this.k.metrics.count('logic.hot');
  }
  /** It listens again. Levels and numbers went on changing in the meantime, pulses are lost. */
  cool(now) {
    for (const node of this.hot) {
      if (now < node.hotUntil) continue;
      this.hot.delete(node);
      node.hotUntil = 0;
      node.show({ hot: null });
      for (const input of node.def.ins) {
        const box = node.inputs[input.id];
        if (input.kind === 'level' && box) this.relevel(node, input, null);
        else if (input.kind === 'number' && box?.value !== undefined) this.tell(node, input, box.value, null);
      }
    }
  }

  // ── time ────────────────────────────────────────────────────────────────
  tick(dt, now) {
    this.budget = BUDGET;
    this.turn++;
    for (const node of this.nodes.values()) {
      const p = node.prop;
      if (p.data !== node.seenData) this.refresh(node);
      if (p.x !== node.x || p.y !== node.y || p.z !== node.z || p.yaw !== node.yaw) {
        node.x = p.x; node.y = p.y; node.z = p.z; node.yaw = p.yaw;
        this.moves.set(node, now);
        this.call(node, 'moved');
      }
      if (node.behaviour?.tick) this.call(node, 'tick', dt, now);
    }
    if (this.mendAt && (now >= this.mendAt || now >= this.mendBy)) this.mend(now);
    else if (this.arrivals.size && this.turn % 20 === 0) this.letGo(now);
    if (this.moves.size) this.remeasure(now);
    if (this.hot.size) this.cool(now);
    this.run();
    if (this.keep) this.save();
    if (this.flow.size) this.report();
  }
  save() {
    try { this.keep.step(this.nodes); } catch (err) { if (!this.saveFailed) this.k.log.error('gadgets could not be saved:', err); this.saveFailed = true; }
  }
  /** Tells those who look at the wires which of them just ran. */
  report() {
    const wires = [];
    for (const w of this.flow) { wires.push([w.src.id, w.output.id, w.dst.id, w.input.id]); if (wires.length === 200) break; }
    this.flow.clear();
    for (const id of this.watchers) { const p = this.room.players.get(id); if (p) p.send('logic.flow', { wires }); else this.watchers.delete(id); }
  }
  /** The data of a prop is another object: somebody changed its settings or its wires. */
  refresh(node) {
    const before = node.seenData, now = node.data;
    if (before === now) return;
    node.seenData = now;
    this.stale.add(node);
    if (!settingsDiffer(before, now)) return;
    node.faults = 0;                     // the reason why it broke may be gone
    this.call(node, 'changed', before);
  }
  flush() {
    for (const node of this.shown) if (this.nodes.get(node.id) === node) this.safely(node, 'show', () => this.room.state.set(stateKey(node.id), { ...node.pub }));
    this.shown.clear();
  }

  /** Somebody pressed E. A refusal (k.fail) speaks to the player, a mistake in the code does not. */
  use(node, player, payload) {
    if (node.faults >= FAULTS) this.k.fail('It is jammed. Change its settings, or put a new one in its place.');
    this.inside++;
    try { return node.behaviour.use(node, player, payload); } catch (err) {
      if (err?.expose) throw err;
      this.safely(node, 'use', () => { throw err; });
      return this.k.fail('It jammed. Try again.');
    } finally { this.inside--; this.run(); }
  }
}

export function createEngine(k) {
  const gadgets = k.reg.kind('gadgets'), behaviours = new Map(), handled = new Set(), foreign = new Set();
  const own = type => type.startsWith('logic:');
  const engine = {
    k, behaviours, keep: createKeep(k),
    defOf: type => gadgets.get(type),
    graph: room => room.data.logic ??= new Graph(engine, room),
    node: (room, propId) => engine.graph(room).nodes.get(propId) ?? null,

    /** Gives a gadget its behaviour. Its ports must be in reg.kind('gadgets'), registered by the shared part of its module. */
    gadget(type, behaviour) {
      if (!gadgets.has(type)) throw new Error(`"${type}" has no ports: add { id, title, group, icon, blurb, ins, outs } to reg.kind('gadgets') in the shared part`);
      if (behaviours.has(type)) throw new Error(`the gadget "${type}" already has a behaviour`);
      behaviours.set(type, behaviour);
      if (own(type)) handle(type); else foreign.add(type);
    },
    /** Lets a gadget send a signal from one of its outputs, as if it had happened. */
    fire(room, propId, port, value = 1, player = null) { engine.node(room, propId)?.out(port, value, player); },
    /**
     * Brings a signal to one of its inputs. Without a value it is a pulse: a number counts one up, a level flips. With a value a number or a
     * level is set to it, and stays so until the next call.
     */
    feed(room, propId, port, value, player = null) {
      const node = engine.node(room, propId), input = node?.def.ins.find(p => p.id === port);
      if (!input || (input.kind === 'pulse' && value !== undefined && !value)) return;
      const graph = engine.graph(room);
      graph.feed(node, input, value === undefined ? 'pulse' : input.kind, value, player, 'service');
      graph.run();
    },
    /** Called once all behaviours are known. A gadget of another module may have ports and no behaviour: wires can still leave it. */
    start() { for (const { id } of gadgets.all()) if (own(id)) handle(id); else foreign.add(id); },
    /** Is this a gadget of another module that has a place in the graph? In a world of the house nobody can lay a wire, so its lamps are only lamps. */
    finds: (room, { type }) => foreign.has(type) && !(room.world.system && gadgets.get(type).lamp),
    /** Gadgets of other modules have a handler of their own, so they are found by looking. */
    sync(room) {
      if (!foreign.size) return;
      const graph = engine.graph(room);
      for (const prop of room.props.all()) if (!graph.nodes.has(prop.id) && engine.finds(room, prop)) graph.add(prop);
      for (const node of [...graph.nodes.values()]) if (foreign.has(node.def.id) && !room.props.get(node.id)) graph.remove(node.id);
    },
  };

  function handle(type) {
    if (handled.has(type)) return;
    handled.add(type);
    k.props.handle(type, {
      open(room, prop) { engine.graph(room).add(prop); },
      remove(room, prop) { engine.graph(room).remove(prop.id); },
      use(room, prop, player, payload) {
        const graph = engine.graph(room), node = graph.nodes.get(prop.id);
        if (!node?.behaviour?.use) k.fail('Nothing happens.');
        return graph.use(node, player, payload);
      },
    });
  }
  k.bus.on('room:open', ({ room }) => {
    if (foreign.size) { engine.sync(room); room.every(FOREIGN_MS, () => engine.sync(room)); }
    engine.graph(room).open();
  });
  k.bus.on('room:close', ({ room }) => { room.data.logic?.close(); });
  return engine;
}
