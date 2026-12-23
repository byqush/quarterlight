// The signal engine. Every room has one Graph: a Node per gadget and the wires between them. Behaviours are plain objects that
// react to signals; the engine carries the signals, translates between kinds (shared/ports.js) and tells the browsers what to show.
//
// Behaviour: { setup(g), input(g, port, value, player), use(g, player, payload), tick(g, dt, now), changed(g, before), moved(g), remove(g) }, all optional.
import { LIMIT, offsetTo, stateKey, wireKey } from '../shared/ports.js';

const BUDGET = 600;                      // deliveries at once; what is left waits for the next tick, so a loop can never hang the room
const FAULTS = 20;                       // a gadget whose behaviour throws more often than this is left alone
const FOREIGN_MS = 1000;                 // how often gadgets of other modules are looked for

/** One gadget in one room: what a behaviour gets as `g`. */
class Node {
  constructor(graph, prop, def, behaviour) {
    this.graph = graph; this.room = graph.room; this.prop = prop; this.id = prop.id; this.def = def; this.behaviour = behaviour;
    this.state = {};                     // private to the behaviour, on the server only
    this.pub = {};                       // what browsers see, change it with show()
    this.last = {};                      // output -> last value
    this.inputs = {};                    // input -> { lit: Map wire key -> bool, flip, value }
    this.timers = new Set();
    this.faults = 0;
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
    for (const [key, v] of Object.entries(patch)) if (v === null) delete this.pub[key]; else this.pub[key] = v;
    this.graph.shown.add(this);
  }
  /** Is a level input on? With no wire to it the answer is `free`. */
  on(portId, free = false) {
    const box = this.inputs[portId];
    return box?.lit.size || box?.flip !== undefined ? this.graph.level(box) : this.graph.wired(this, portId) ? false : free;
  }
  /** How many wires reach a level input, and how many of them are on. */
  wires(portId) {
    const box = this.inputs[portId];
    let on = 0, of = 0;
    for (const w of this.graph.wires.values()) if (w.dst === this && w.input.id === portId) { of++; if (box?.lit.get(w.key)) on++; }
    return { on, of };
  }
  after(ms, fn) {
    const off = this.room.after(ms, () => { this.timers.delete(off); this.graph.safely(this, 'timer', fn); this.graph.run(); });
    this.timers.add(off);
    return () => { off(); this.timers.delete(off); };
  }
  /** The live player, or null when that person has gone. */
  player(userId) { return this.room.players.get(userId) ?? null; }
}

class Graph {
  constructor(engine, room) {
    this.engine = engine; this.k = engine.k; this.room = room;
    this.nodes = new Map();              // prop id -> Node
    this.wires = new Map();              // wire key -> { key, src, output, dst, input }
    this.queue = []; this.shown = new Set(); this.watchers = new Set(); this.flow = [];
    this.live = false; this.dirty = false; this.busy = false; this.budget = BUDGET;
    room.onTick((dt, now) => this.tick(dt, now));
  }

  safely(node, where, fn) {
    try { return fn(); } catch (err) {
      if (++node.faults <= 3 || node.faults === FAULTS) this.k.log.error(`${node.def.id}.${where}${node.faults === FAULTS ? ' (switched off now)' : ''}:`, err);
      return undefined;
    }
  }
  /** One gadget that breaks must not take the others with it. */
  call(node, step, ...args) { return node.behaviour?.[step] && node.faults < FAULTS ? this.safely(node, step, () => node.behaviour[step](node, ...args)) : undefined; }

  // ── gadgets come and go ─────────────────────────────────────────────────
  add(prop) {
    const def = this.engine.defOf(prop.type);
    if (!def || this.nodes.has(prop.id)) return;
    const node = new Node(this, prop, def, this.engine.behaviours.get(prop.type) ?? null);
    this.nodes.set(prop.id, node);
    this.dirty = true;
    if (this.live) { this.call(node, 'setup'); this.flush(); }
  }
  remove(id) {
    const node = this.nodes.get(id);
    if (!node) return;
    this.call(node, 'remove');
    for (const off of node.timers) off();
    this.nodes.delete(id);
    this.shown.delete(node);
    this.room.state.del(stateKey(id));
    this.dirty = true;
  }
  open() {
    if (this.live) return;
    this.live = true;
    for (const node of [...this.nodes.values()]) this.call(node, 'setup');
    this.run();
  }

  // ── wires ───────────────────────────────────────────────────────────────
  /** Reads the wires out of the gadgets again. New ones bring the present level with them, lost ones take theirs away. */
  reindex() {
    this.dirty = false;
    const now = new Map();
    for (const src of this.nodes.values()) {
      for (const w of src.data.wires ?? []) {
        const dst = this.nodes.get(w.to), output = src.def.outs.find(p => p.id === w.o), input = dst?.def.ins.find(p => p.id === w.i);
        if (input && output && now.size < LIMIT.wires) { const key = wireKey(src.id, w); now.set(key, { key, src, output, dst, input }); }
      }
    }
    const old = this.wires;
    this.wires = now;
    for (const [key, w] of old) if (now.get(key)?.dst !== w.dst || now.get(key)?.src !== w.src) this.unlit(w);
    for (const [key, w] of now) {
      const same = old.get(key);
      if (same && same.dst === w.dst && same.src === w.src) continue;
      if (w.output.kind !== 'pulse' && w.src.last[w.output.id] !== undefined) this.queue.push({ w, v: w.src.last[w.output.id], player: null });
      else if (w.input.kind === 'level') this.relevel(w.dst, w.input, null);       // a gate counts wires that are still dark, too
    }
  }
  unlit(w) {
    const box = w.dst.inputs[w.input.id];
    if (box) box.lit.delete(w.key);
    if (box && !this.wired(w.dst, w.input.id)) w.dst.inputs[w.input.id] = undefined;      // nobody tells it anything any more
    if (this.nodes.get(w.dst.id) === w.dst && w.input.kind === 'level') this.relevel(w.dst, w.input, null);
  }
  wired(node, portId) { for (const w of this.wires.values()) if (w.dst === node && w.input.id === portId) return true; return false; }
  level(box) { let any = false; for (const v of box.lit.values()) if (v) any = true; return any !== !!box.flip; }

  /** Adds a wire. Throws a sentence for the player when it cannot be. */
  link({ from, out, to, in: input }) {
    const { k } = this, a = this.nodes.get(from), b = this.nodes.get(to);
    if (!a || !b) k.fail('That gadget is no longer there.');
    if (a === b) k.fail('A gadget cannot be wired to itself.');
    if (!a.def.outs.some(p => p.id === out) || !b.def.ins.some(p => p.id === input)) k.fail('These two do not fit together.');
    const wires = a.data.wires ?? [], w = { o: out, to, i: input, at: offsetTo(a.prop, b.prop) };
    if (wires.some(x => wireKey(from, x) === wireKey(from, w))) return;
    if (wires.length >= LIMIT.wiresOut) k.fail(`At most ${LIMIT.wiresOut} wires can leave one gadget.`);
    if (this.wires.size >= LIMIT.wires) k.fail(`This world is full: ${LIMIT.wires} wires is the limit.`);
    if (Math.hypot(b.prop.x - a.prop.x, b.prop.y - a.prop.y, b.prop.z - a.prop.z) > LIMIT.reach) k.fail('That is too far for one wire.');
    this.room.props.update(from, { data: { wires: [...wires, w] } });
    this.refresh(a);
    this.run();
  }
  unlink({ from, out, to, in: input }) {
    const a = this.nodes.get(from);
    if (!a) return;
    const gone = wireKey(from, { o: out, to, i: input });
    this.room.props.update(from, { data: { wires: (a.data.wires ?? []).filter(w => wireKey(from, w) !== gone) } });
    this.refresh(a);
    this.run();
  }

  // ── signals ─────────────────────────────────────────────────────────────
  send(src, output, v, player) {
    if (this.dirty) this.reindex();
    for (const w of this.wires.values()) if (w.src === src && w.output === output) this.queue.push({ w, v, player });
    this.run();
  }
  run() {
    if (this.busy) return;
    this.busy = true;
    if (this.dirty) this.reindex();
    while (this.queue.length && this.budget > 0) { this.budget--; this.deliver(this.queue.shift()); }
    this.busy = false;
    this.flush();
  }
  deliver({ w, v, player }) {
    if (this.wires.get(w.key) !== w) return;
    if (this.watchers.size && (v || w.output.kind !== 'level')) this.flow.push([w.src.id, w.output.id, w.dst.id, w.input.id]);
    this.feed(w.dst, w.input, w.output.kind, v, player, w.key);
  }
  /** Brings a value to an input, translated to its kind. */
  feed(node, input, kind, v, player, key) {
    if (input.kind === 'pulse') { if (kind !== 'level' || v) this.call(node, 'input', input.id, 1, player); return; }
    const box = node.inputs[input.id] ??= { lit: new Map(), flip: undefined, value: undefined };
    if (input.kind === 'number') {
      box.value = kind === 'pulse' ? (box.value ?? 0) + 1 : Number(v);
      this.call(node, 'input', input.id, box.value, player);
      return;
    }
    if (kind === 'pulse') box.flip = !box.flip; else box.lit.set(key, !!v);
    this.relevel(node, input, player);
  }
  /** `input` is called for every change of the wires, not only of the result: a gate wants to count them. */
  relevel(node, input, player) {
    const box = node.inputs[input.id] ??= { lit: new Map(), flip: undefined, value: undefined };
    this.call(node, 'input', input.id, this.level(box), player);
  }

  // ── time ────────────────────────────────────────────────────────────────
  tick(dt, now) {
    this.budget = BUDGET;
    for (const node of this.nodes.values()) {
      const p = node.prop;
      if (p.data !== node.seenData) this.refresh(node);
      if (p.x !== node.x || p.y !== node.y || p.z !== node.z || p.yaw !== node.yaw) { node.x = p.x; node.y = p.y; node.z = p.z; node.yaw = p.yaw; this.call(node, 'moved'); }
      if (node.behaviour?.tick) this.call(node, 'tick', dt, now);
    }
    this.run();
    if (this.flow.length) {
      const wires = this.flow.splice(0).slice(0, 200);
      for (const id of this.watchers) this.room.players.get(id)?.send('logic.flow', { wires });
    }
  }
  refresh(node) {
    const before = node.seenData, now = node.data;
    if (before === now) return;
    node.seenData = now;
    if (before.wires !== now.wires) this.dirty = true;
    this.call(node, 'changed', before);
  }
  flush() {
    for (const node of this.shown) if (this.nodes.get(node.id) === node) this.room.state.set(stateKey(node.id), { ...node.pub });
    this.shown.clear();
  }
}

export function createEngine(k) {
  const gadgets = k.reg.kind('gadgets'), behaviours = new Map(), handled = new Set(), foreign = new Set();
  const engine = {
    k, behaviours,
    defOf: type => gadgets.get(type),
    graph: room => room.data.logic ??= new Graph(engine, room),
    node: (room, propId) => engine.graph(room).nodes.get(propId) ?? null,

    /** Gives a gadget its behaviour. Its ports must be in reg.kind('gadgets'), registered by the shared part of its module. */
    gadget(type, behaviour) {
      if (!gadgets.has(type)) throw new Error(`"${type}" has no ports: add { id, title, group, icon, blurb, ins, outs } to reg.kind('gadgets') in the shared part`);
      if (behaviours.has(type)) throw new Error(`the gadget "${type}" already has a behaviour`);
      behaviours.set(type, behaviour);
      if (type.startsWith('logic:')) handle(type); else foreign.add(type);
    },
    /** Lets a gadget send a signal from one of its outputs, as if it had happened. */
    fire(room, propId, port, value = 1, player = null) { engine.node(room, propId)?.out(port, value, player); },
    /** Brings a signal to one of its inputs. */
    feed(room, propId, port, value = 1, player = null) {
      const node = engine.node(room, propId), input = node?.def.ins.find(p => p.id === port);
      if (!input) return;
      const graph = engine.graph(room);
      graph.feed(node, input, 'pulse', value, player, 'hand');
      graph.run();
    },
    /** Called once all behaviours are known. */
    start() { for (const { id } of gadgets.all()) if (id.startsWith('logic:')) handle(id); },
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
        const answer = node.behaviour.use(node, player, payload);        // not guarded: k.fail speaks to the player
        graph.run();
        return answer;
      },
    });
  }
  /** Gadgets of other modules have a handler of their own, so they are found by looking. */
  function sync(room) {
    const graph = engine.graph(room);
    for (const type of foreign) for (const prop of room.props.all(type)) graph.add(prop);
    for (const node of [...graph.nodes.values()]) if (foreign.has(node.def.id) && !room.props.get(node.id)) graph.remove(node.id);
  }
  k.bus.on('room:open', ({ room }) => {
    if (foreign.size) { sync(room); room.every(FOREIGN_MS, () => sync(room)); }
    engine.graph(room).open();
  });
  return engine;
}
