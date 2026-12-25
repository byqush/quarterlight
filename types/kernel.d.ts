// THE KERNEL API. This file is the contract between the kernel and every module.
// The code is plain JavaScript; these declarations only describe it. If code and this file disagree, that is a bug: report it.
// Units: metres, seconds (dt), milliseconds (times and ms arguments), radians. Y is up. Yaw 0 looks towards -Z, positive yaw turns left
// (three.js rotation.y). Positions of bodies are the FEET. World cells run from 0 to size*32 on each axis.

export type Off = () => void;                       // call it to undo a registration
export type XYZ = [number, number, number];
export type Cell = number;                          // shared/cells.js

// ═════════ MODULE FILES ═════════
// modules/<id>/module.json          { "id": "race", "title": "Racing", "squad": "L14", "requires": ["core"] }
// modules/<id>/shared/index.js      export default function (reg: Registries) {}          runs on both sides, first
// modules/<id>/server/worlds.js     export default function (reg: Registries) {}          world templates, server only, also loaded in the generator thread
// modules/<id>/server/index.js      export default { setup(k) {}, start(k) {}, stop(k) {} }   all optional, may be async
// modules/<id>/client/index.js      export default { setup(app) {}, start(app) {} }
// setup: register things. start: everything of every module is registered, services exist. Order follows "requires".
// A module that throws while loading is switched off and reported; the platform keeps running. Never import another module's files:
// talk through services (provide/use), events (bus) and registries.

export interface Registries {
  blocks: Registry<BlockDef>; props: Registry<PropDef>; items: Registry<ItemDef>; templates: Registry<TemplateDef>;
  emotes: Registry<any>; sounds: Registry<any>; tracks: Registry<any>;
  kind(name: string): Registry<any>;                // your own kinds, for example reg.kind('gadgets')
}
export interface Registry<T> { add(def: T): T; addAll(defs: T[]): T[]; get(id: string): T | null; has(id: string): boolean; all(): T[]; where(fn: (d: T) => boolean): T[]; each(fn: (d: T) => void): Off; }

export interface BlockDef {
  id: string; num: number;                          // num 1..1023 is saved in worlds: never change or reuse one. Ranges in docs/CONTRACT.md
  title: string; category: string; tags?: string[];
  color: string; color2?: string;                   // base colour, pattern colour
  pattern?: string; scale?: number;                 // procedural surface pattern, see shared/blocks.js for the list
  rough?: number; metal?: number;                   // 0..1
  glow?: number;                                    // 0..3 how strongly the surface itself shines
  room?: boolean;                                   // a lit room behind glass: dark by day, lit towards evening. Glass with the pattern window is one by itself, unless this is false
  light?: [number, number, number];                 // 0..15 per channel, coloured light it throws on its surroundings
  opacity?: number;                                 // below 1 it is drawn in the translucent pass
  solid?: boolean; liquid?: boolean; climb?: boolean; bounce?: number; slip?: number; hurt?: number; push?: XYZ;
  sound?: 'stone' | 'wood' | 'metal' | 'glass' | 'soft' | 'grass' | 'sand' | 'snow' | 'water' | 'neon';
  anim?: 'pulse' | 'flicker' | 'scroll' | 'flow';
  hidden?: boolean;                                 // usable by templates, not shown in the build palette
  form?: 'plant';                                   // two crossed pictures instead of a cube, with solid: false. It goes with the ground below it when a player takes that away
}
export interface PropDef {
  id: string; title: string; category: string; tags?: string[];
  size: XYZ;                                        // bounding size, for placing and culling
  colliders?: 'box' | 'none' | { c: XYZ; h: XYZ }[]; // boxes relative to the prop origin (centre of its base): centre and half size
  light?: { rgb: [number, number, number]; at?: XYZ };  // joins the coloured block light, 0..15 per channel
  still?: boolean;                                  // true: never animates, is drawn instanced and costs almost nothing
  use?: string | ((prop: any) => string);           // label of the E prompt, for example 'Sit'. Omit when it cannot be used
  range?: number;                                   // use distance, default 3
  data?: Record<string, any>; schema?: any;         // default data and its schema (shared/schema.js) for placing and editing
  fields?: { key: string; label: string; type: 'text' | 'number' | 'color' | 'choice' | 'toggle' | 'world'; options?: any[]; min?: number; max?: number }[]; // edit form
  cost?: number; hidden?: boolean;
  seats?: [number, number, number, number][];       // places to sit: x, y, z, yaw of the sitter's feet, relative to the prop
  mount?: 'wall';                                   // its back is at z = 0 and it reaches out towards +Z
  row?: boolean;                                    // read by the build tools: set up in rows, clicks on to its neighbours
  snap?: (at: any, props: any[], size: XYZ) => { x: number; z: number; yaw: number; y?: number; joint?: XYZ } | null;   // read by the build tools in the browser: where its ghost clicks on, see modules/build/README.md
}
export interface ItemDef {
  id: string; title: string; blurb?: string; kind: 'wearable' | 'tool' | 'gear' | 'artifact' | 'material' | 'ticket' | 'keepsake' | 'vehicle' | 'pet' | 'blueprint';
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'unique'; slot?: string; stack?: number; price?: number; tradable?: boolean;
  icon?: string; color?: string; data?: Record<string, any>;
}
export interface TemplateDef {                      // registered in server/worlds.js only
  id: string; title: string; blurb: string; version: number;   // raise version to rebuild a system world
  size: XYZ;                                        // in chunks of 32 m, at most [16, 6, 16]
  env?: Partial<Env>; rules?: Partial<Rules>;
  system?: { slug: string; name: string; visibility?: 'public' | 'unlisted' | 'private' };   // the kernel creates exactly one such world at boot, owned by nobody
  hidden?: boolean;                                 // not offered in the create-world wizard
  generate(w: WorldBuilder): void;                  // runs in a worker thread: pure, synchronous, deterministic (use w.rng, w.noise)
}
export interface WorldBuilder {
  size: XYZ; seed: number; name: string; rng: any; noise: any;                 // size in cells; shared/rng.js
  block(id: string, shape?: number | string, rot?: number, flip?: boolean): Cell;
  get(x: number, y: number, z: number): Cell; set(x: number, y: number, z: number, c: Cell): void;
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Cell): void;      // inclusive
  hollow(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, wall: Cell, inside?: Cell): void;
  sphere(x: number, y: number, z: number, r: number, c: Cell, opts?: { hollow?: number; half?: boolean }): void;
  cylinder(x: number, y: number, z: number, r: number, h: number, c: Cell, opts?: { hollow?: number; axis?: 'x' | 'y' | 'z' }): void;
  line(a: XYZ, b: XYZ, r: number, c: Cell): void;
  text(s: string, x: number, y: number, z: number, c: Cell, opts?: { dir?: 0 | 1 | 2 | 3; scale?: number; depth?: number }): { width: number; height: number };
  terrain(height: (x: number, z: number) => number, layers: { top: Cell; under: Cell; base: Cell; depth?: number; water?: { level: number; cell: Cell } }): void;
  top(x: number, z: number): number;                // y of the first free cell above the highest solid one
  prop(type: string, x: number, y: number, z: number, opts?: { yaw?: number; scale?: number; data?: any }): void;
  spawn(x: number, y: number, z: number, yaw?: number): void;
  mark(name: string, x: number, y: number, z: number, data?: any): void;        // named points, later readable as world.marks[name]
}
export type Env = typeof import('../shared/constants.js').DEFAULT_ENV;
export type Rules = typeof import('../shared/constants.js').DEFAULT_RULES;

export interface Prop { id: string; type: string; x: number; y: number; z: number; yaw: number; scale: number; data: any; by: string | null; }
export interface World {
  id: string; slug: string; name: string; blurb: string; ownerId: string | null; ownerName: string; template: string; seed: number;
  size: XYZ; env: Env; rules: Rules; spawn: [number, number, number, number]; marks: Record<string, { x: number; y: number; z: number; data?: any }[]>;
  visibility: 'private' | 'unlisted' | 'public'; system: boolean; tags: string[]; created: number; updated: number; visits: number;
  glow: number;                                     // 0..1 how brightly its marquee burns: recent visits, decays over days
}
export interface User { id: string; name: string; role: 'guest' | 'user' | 'mod' | 'admin'; guest: boolean; created: number; seen: number; avatar: any; color: string; bio: string; initials: string; }
// Handlers run in rising order. A handler that throws is reported with its module and the others still run.
export interface Bus { on(evt: string, fn: (p: any) => any, opts?: { order?: number }): Off; once(evt: string, fn: (p: any) => any): Off; next(evt: string, timeoutMs?: number): Promise<any>; emit(evt: string, p?: any): number; }
export interface Log { info(...a: any[]): void; warn(...a: any[]): void; error(...a: any[]): void; debug(...a: any[]): void; }

// ═════════ SERVER ═════════
export interface Kernel {
  id: string; log: Log; bus: Bus; reg: Registries;  // id and log belong to the module that received this object
  config: { port: number; host: string; dataDir: string; only: string[] | null; quiet: boolean; dev: boolean; modulesDir: string; root: string };
  now(): number;                                    // server time in ms, the shared clock
  fail(message: string, status?: number): never;    // throws an error whose message is shown to the user; status (400) is for HTTP answers
  uid(prefix?: string): string;                     // short unique id
  provide(name: string, api: any): void; use(name: string): any; tryUse(name: string): any | null;
  every(ms: number, fn: () => void): Off; after(ms: number, fn: () => void): Off;
  metrics: { count(name: string, n?: number): void; gauge(name: string, v: number): void; time<T>(name: string, fn: () => T): T; snapshot(): any; /* everything counted so far, as the control room shows it */ };

  db: {
    raw: any;                                       // node:sqlite DatabaseSync
    migrate(steps: string[]): void;                 // SQL steps of THIS module, each runs once, in order. Prefix tables with your module id
    get(sql: string, ...args: any[]): any; all(sql: string, ...args: any[]): any[]; run(sql: string, ...args: any[]): any;   // prepared and cached
    tx<T>(fn: () => T): T;                          // synchronous transaction, nested calls join the outer one
  };
  store: {                                          // simple saved JSON values, private to the module. scope: 'global' | 'user:<id>' | 'world:<id>'
    get(scope: string, key: string, fallback?: any): any; set(scope: string, key: string, value: any): void; del(scope: string, key: string): void; all(scope: string): Record<string, any>;
    claim(scope: string, key: string, value: any): boolean;   // atomic: true only for the first caller ever
  };
  net: {
    // The ONLY way for a client message to reach code. Return a value to answer client request(). Validate everything in schema.
    on(type: string, opts: { schema?: any; role?: 'guest' | 'user' | 'mod' | 'admin'; rate?: [count: number, seconds: number]; room?: boolean }, fn: (ctx: Ctx, data: any) => any): void;
    use(fn: (ctx: Ctx, type: string, data: any) => void): Off;   // runs before every handler; throw to refuse
    toUser(userId: string, type: string, data?: any): boolean; toUsers(ids: Iterable<string>, type: string, data?: any): void; toAll(type: string, data?: any): void;
    binary(op: number, opts: { rate?: [number, number]; room?: boolean }, fn: (ctx: Ctx, bytes: Uint8Array) => void): void;   // op 32..255
  };
  http: { route(method: 'GET' | 'POST' | 'DELETE', path: string /* starts with /api/ */, opts: { role?: string; schema?: any; rate?: [number, number] }, fn: (c: { user: User | null; params: any; query: any; body: any; session: string | null; req: any; res: any }) => any): void; };   // session: id of the session that asked, never a piece of its token
  users: {
    get(id: string): User | null; byName(name: string): User | null; update(id: string, patch: Partial<User>): User; isOnline(id: string): boolean; online(): User[];
    card(id: string): { id: string; name: string; color: string; avatar: any; initials: string; role: string; online: boolean; worldId: string | null } | null;   // safe to send to anyone: worldId only while in a public world
    kick(id: string, reason: string): void;             // both take the person out of the room at once
    signOut(id: string, reason: string): void;          // ends every session as well: they have to sign in again
    policy(rules: any): void;                           // who may come in and under which name, see server/kernel/users.js
    _fold(text: string): string;                        // how a text looks: small letters, nothing invisible, a Latin letter for every twin. Equal means: people cannot tell them apart
  };
  rooms: {
    all(): Room[]; get(key: string): Room | null; byWorld(worldId: string): Room[]; ofUser(userId: string): Room | null; playerOf(userId: string): RoomPlayer | null;
    open(worldId: string, opts?: { instance?: string; members?: string[]; keep?: boolean }): Promise<Room>;   // instance 'main' by default; members makes it private
    send(userId: string, worldId: string, opts?: { instance?: string; at?: [number, number, number, number?]; mark?: string }): Promise<void>;   // moves a player without asking whether they may; in the same room it is a teleport
  };
  worlds: {
    get(id: string): World | null; bySlug(slug: string): World | null;
    list(opts?: { owner?: string; visibility?: string; system?: boolean; search?: string; tag?: string; sort?: 'glow' | 'new' | 'visits' | 'name'; limit?: number; offset?: number; for?: User | null }): World[];
    create(opts: { name: string; template: string; ownerId: string | null; blurb?: string; seed?: number; size?: XYZ; env?: Partial<Env>; rules?: Partial<Rules>; visibility?: string; tags?: string[] }): Promise<World>;
    update(id: string, patch: Partial<World>): World; remove(id: string): void;
    role(userId: string, worldId: string): 'owner' | 'editor' | 'visitor' | 'banned'; setRole(worldId: string, userId: string, role: string): void; members(worldId: string): { userId: string; role: string }[];
    can(user: User, world: World, action: 'visit' | 'build' | 'settings' | 'manage'): boolean;
    guard(fn: (q: { user: User; world: World; action: string; detail?: any }) => boolean | string | void): Off;   // return false to forbid, or a sentence: then that is what the person reads
    snapshot(worldId: string, label: string): string; snapshots(worldId: string): { id: string; label: string; created: number }[]; restore(worldId: string, snapshotId: string): Promise<void>;
    chunks(id: string, page?: { after?: XYZ | null; limit?: number }): { cx: number; cy: number; cz: number; data: Uint8Array }[]; props(id: string): Prop[];   // what is saved, also of a world that is not open; with a page: in the order of cx, cy, cz, those after "after", at most "limit"; data: deflated pairs, see worlds-store.js
  };
  ents: { define(type: string, opts: { maxSpeed?: number; onOwnerMove?(ent: Ent, next: any): boolean | void; onRemove?(ent: Ent): void }): void; };
  props: { handle(type: string, h: { place?(room: Room, prop: Prop, p: RoomPlayer | null): boolean | void; use?(room: Room, prop: Prop, p: RoomPlayer, payload: any): any; open?(room: Room, prop: Prop): void; remove?(room: Room, prop: Prop): void; tick?(room: Room, prop: Prop, dt: number): void }): void; };
  wallet: {                                         // whole coins only. key makes a call idempotent: the same call with the same key pays once, ever, and answers as the first time
    balance(userId: string): number; grant(userId: string, amount: number, reason: string, key?: string): number; spend(userId: string, amount: number, reason: string, key?: string): boolean;
    transfer(from: string, to: string, amount: number, reason: string, key?: string): boolean; history(userId: string, limit?: number): any[];
  };
  inventory: {
    list(userId: string): Stack[]; count(userId: string, itemId: string): number; get(stackId: string): Stack | null;
    add(userId: string, itemId: string, qty?: number, opts?: { meta?: any; key?: string }): Stack | null; remove(userId: string, itemId: string, qty?: number, opts?: { from?: string }): boolean;   // from: the stack to take from first
    move(stackId: string, toUserId: string, qty?: number): boolean; setMeta(stackId: string, meta: any): void;
    equip(userId: string, stackId: string): void; unequip(userId: string, slot: string): void; equipped(userId: string): Record<string, { item: string; stack: string; meta: any }>;
  };
  modules: { list(): { id: string; on: boolean; [more: string]: any }[] };
  scores: {
    define(board: string, opts: { title: string; order: 'high' | 'low'; format?: 'number' | 'time' | 'coins' }): void;
    submit(board: string, userId: string, score: number, meta?: any): { best: boolean; rank: number };   // keeps each player's best
    top(board: string, limit?: number): { rank: number; userId: string; name: string; initials: string; score: number; at: number; meta: any }[]; rank(board: string, userId: string): number; boards(): any[];
  };
}
export interface Stack { id: string; item: string; qty: number; meta: any; equipped: string | null; userId: string; }
export interface Ctx { user: User; sessionId: string; ip: string; room: Room | null; player: RoomPlayer | null; send(type: string, data?: any): void; }

export interface Room {
  key: string; world: World; instance: string; voxels: Voxels; colliders: Colliders; players: Map<string, RoomPlayer>;   // by user id
  tick: number; now: number;                        // number and server time of the current tick
  data: Record<string, any>;                        // scratch space, use data.<moduleId>
  onTick(fn: (dt: number, now: number) => void): Off; every(ms: number, fn: () => void): Off; after(ms: number, fn: () => void): Off;   // all end with the room
  send(type: string, data?: any, opts?: { except?: string; near?: [number, number, number, number] }): void;
  sendBinary(buffer: ArrayBufferView | ArrayBuffer, opts?: { except?: string }): void;
  edit(cells: number[], opts?: { by?: string | null; save?: boolean }): number;   // flat [x,y,z,cell,...]; tells everyone; save defaults to true for player worlds; system worlds are never saved
  ents: { spawn(e: { type: string; x: number; y: number; z: number; yaw?: number; state?: any; owner?: string | null; ttl?: number }): Ent; get(id: string): Ent | null; all(type?: string): Ent[]; };
  props: { add(p: Partial<Prop> & { type: string; x: number; y: number; z: number }, opts?: { save?: boolean }): Prop; update(id: string, patch: any): Prop | null; remove(id: string): boolean; get(id: string): Prop | null; all(type?: string): Prop[]; };   // remove() by a module is silent on the server: the event prop:remove comes only when a player took the thing away
  state: { get(key: string, fallback?: any): any; set(key: string, value: any): void; del(key: string): void; all(): Record<string, any>; };   // setting null deletes. Shared with every client of the room, keys '<moduleId>.<name>', forgotten when the room closes
  setEnv(patch: Partial<Env>, opts?: { save?: boolean }): void; setRules(patch: Partial<Rules>, opts?: { save?: boolean }): void;
  saved(until?: number): boolean;                   // whether everything built here (until that server time) is written to the disk
  close(): void;
}
export interface RoomPlayer {
  id: string; netId: number; user: User; name: string; room: Room; x: number; y: number; z: number; yaw: number; pitch: number; vx: number; vy: number; vz: number; mode: string; flags: number;
  data: Record<string, any>;
  teleport(x: number, y: number, z: number, yaw?: number, reason?: string): void; impulse(x: number, y: number, z: number): void; respawn(reason?: string): void;
  send(type: string, data?: any): void; at(msAgo: number): { x: number; y: number; z: number; yaw: number };   // where it was, up to 1 s back
  holds(): void;                                    // it hangs on to something (a rail, a wire): the movement check counts heights from here
  warp: number;                                     // goes up with every teleport
  allowSpeed(metresPerSecond: number, ms: number): void;   // tell the movement check that something throws this player around; impulse and teleport do it themselves
  extra(patch: Record<string, any>): void;          // small public fields everybody's client sees in players.get(id).extra; null deletes one. Taken by net: lost, watched, unwatched
}
export interface Ent {
  id: string; netId: number; type: string; room: Room; owner: string | null; state: any; data: Record<string, any>;
  x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number;
  move(p: { x?: number; y?: number; z?: number; yaw?: number; q?: [number, number, number, number]; vx?: number; vy?: number; vz?: number }): void;
  set(patch: any): void;                            // merges into state for everybody; null deletes a key
  setOwner(userId: string | null): void; remove(): void;
}
// Server bus events: 'user:online' {user}, 'user:offline' {user}, 'user:update' {user, patch}, 'user:signup' {user}, 'user:claim' {user}, 'user:remove' {user} (while everything of theirs still exists), 'room:open' {room}, 'room:close' {room},
// 'room:join' {room, player}, 'room:back' {room, player} (after a broken line; 'room:join' does not come again), 'room:leave' {room, player, reason}, 'player:respawn' {room, player, reason}, 'edit' {room, userId, cells, count}, 'prop:place' {room, prop, player},
// 'room:lost' {room, player, until} (the line broke, the place is kept until then), 'player:refused' {room, player, why, built} (a movement was not believed; built: blocks had been put around them, and they were let out), 'player:pushed' {room, player, how: 'teleport' | 'impulse' | 'speed', ms}, 'net:strike' {user, why}, 'prop:update' {room, prop, player, patch},
// 'prop:use' {room, prop, player, payload}, 'prop:remove' {room, prop, player}, 'world:create' {world}, 'world:update' {world, patch}, 'world:remove' {world}, 'world:role' {world, userId, role}, 'wallet:change' {userId, amount, balance, reason},
// 'item:add' {userId, stack, qty}, 'item:remove' {userId, item, qty}, 'item:equip' {userId, equipped}, 'score' {board, userId, score, best, rank}, 'server:ready' {url}, 'server:stop' {}, 'server:saving' {ok, why: 'full' | 'locked' | 'other' | ''} (worlds cannot be saved, or can be again; the kernel tells the people itself). Modules add their own as '<moduleId>:<event>' and list them in their README.md.

// ═════════ SHARED WORLD MATHS ═════════
export interface Voxels {                            // shared/voxel.js, class VoxelWorld, same class on both sides
  size: XYZ; chunks: XYZ;                            // in cells, in chunks
  get(x: number, y: number, z: number): Cell;        // 0 outside the world
  set(x: number, y: number, z: number, c: Cell): Cell; solid(x: number, y: number, z: number): boolean;
  top(x: number, z: number, from?: number): number;
  raycast(o: XYZ, d: XYZ, max: number, opts?: { liquids?: boolean }): { x: number; y: number; z: number; nx: number; ny: number; nz: number; cell: Cell; t: number } | null;   // respects shapes
}
export interface Line { id: string; kind: 'rail' | 'wire'; closed: boolean; tag: any; length: number; at(s: number, out: any): any; }   // at: the point and the direction there, as { x, y, z, tx, ty, tz } in out
export interface Colliders {                         // shared/physics-colliders.js, handed on by shared/physics.js: everything solid that is not a voxel
  set(id: string, boxes: { c: XYZ; h: XYZ; yaw?: number }[], tag?: any): void;   // tag.bounce 0..1.2 throws whoever lands back up with that part of the speed, tag.least is the lowest speed of a throw
  remove(id: string): void;
  mover(id: string, box: { h: XYZ }, pose: (t: number) => { x: number; y: number; z: number; yaw?: number }, tag?: any): void;   // platforms: pose is a pure function of server time in ms and carries players
  zone(id: string, box: { c: XYZ; h: XYZ }, props: { gravity?: number; drag?: number; push?: XYZ; mode?: string }): void;         // changes physics inside the box
  line(id: string, points: XYZ[], opts?: { kind?: 'rail' | 'wire'; closed?: boolean }, tag?: any): void;       // a path to ride on, nothing solid
  lineNear(x: number, y: number, z: number, r: number, out: any, kind?: 'rail' | 'wire' | null, skip?: Line | null): { line: Line; s: number; x: number; y: number; z: number; d: number } | null;
}
export interface Space {                             // shared/physics.js: voxels and colliders together, as a body meets them
  ledge(body: any, x: number, z: number, lo: number, hi: number, out: any): boolean;   // the lowest edge between two heights with room to stand on
  wallNear(body: any, reach: number, out: any): boolean;
}

// ═════════ CLIENT ═════════
export interface App {
  id: string; log: Log; bus: Bus; reg: Registries; url(path: string): string;   // url('x.json') -> /modules/<id>/client/x.json
  owner: string | null;                             // the module whose setup or start is running: registrations remember it
  params: { auto: string | null; world: string | null; at: { x: number; y: number; z: number; yaw?: number; pitch?: number } | null; quality: number | null; hud: boolean; mute: boolean; still: boolean };   // from the address
  blockInfo: any;                                   // buildBlockInfo of shared/voxel.js: fast lookups by block number, there from module setup on
  modules: { all(): { id: string; title: string; failed: any }[]; get(id: string): any };
  provide(name: string, api: any): void; use(name: string): any; tryUse(name: string): any | null;
  store: { get(key: string, fallback?: any): any; set(key: string, value: any): void; on(key: string, fn: (value: any, old: any) => void, now?: boolean): Off; };   // 'me', 'coins', 'items', 'world', 'role' (yours here), 'state' (of the room), 'online', 'mode' ('title'|'travel'|'play'|'build'|...)
  settings: { define(key: string, d: { label: string; group: string; type: 'toggle' | 'range' | 'choice'; default: any; min?: number; max?: number; step?: number; options?: { value: any; label: string }[]; help?: string; sample?(el: HTMLElement): Off | void /* a small live picture under the row */ }): void; get(key: string): any; set(key: string, v: any): void; on(key: string, fn: (v: any) => void, now?: boolean): Off; all(): any[]; reset(key: string): void; };
  http: { get(path: string): Promise<any>; post(path: string, body?: any): Promise<any>; del(path: string): Promise<any>; };   // rejects with a readable Error that carries status and data, the whole answer
  net: { send(type: string, data?: any): void; request(type: string, data?: any, opts?: { timeout?: number }): Promise<any>; on(type: string, fn: (data: any) => void): Off; binary(op: number, fn: (bytes: DataView) => void): Off; sendBinary(buf: ArrayBuffer): void; now(): number; ping: number; online: boolean; };   // now() = server clock; ping: usual round trip in ms

  engine: {
    THREE: any; scene: any; camera: any; renderer: any; canvas: HTMLCanvasElement; time: number;
    alpha: number;                                                                 // 0..1 between two fixed steps: blend the last two states of an onFixed simulation with it
    onUpdate(fn: (dt: number, t: number) => void, order?: number): Off;            // ORDER in shared/constants.js
    onFixed(fn: (dt: number, tick: number) => void, order?: number): Off;          // exactly 60 per second
    uniforms: Record<string, { value: any }>;                                      // uTime, uSunDir, uSunColor, uSkyLight, uGroundLight, uFogColor, uFogDensity, uFogHeight, uWind, uWet, uNight, uPale (0 up to a soft morning, 1 at noon), uDay (how many lamps behind windows are out: 1 by day, 0 from dusk to dawn): shared by every material
    material(opts: { color?: any; map?: any; rough?: number; metal?: number; glow?: any; glowPower?: number; opacity?: number; vertexColors?: boolean; side?: any; rim?: number; flatShading?: boolean; alphaTest?: number; transparent?: boolean; name?: string }): any;   // lit like the voxels; use it for all props and characters. glow: true glows in the own colour
    lit(object: any, opts?: { every?: number }): void;                              // keeps the object tinted by the coloured block light where it stands; every: ms between two looks, 200 by default
    pass(def: { id: string; order: number; enabled?: () => boolean; render(ctx: any): void }): Off;   // post-processing
    flash(color: any, power?: number, ms?: number): void;                           // lights the whole sky for a moment. power 1 is an overcast noon. At most three a second, slow and faint for whoever asked for less motion or switched off "Flashing light"
    env: { get(): Env; set(patch: Partial<Env>, opts?: { fade?: number }): void; override(id: string, patch: Partial<Env>, opts?: { priority?: number; fade?: number }): Off; hour(): number; };   // override: temporary, restores itself
    quality: { level: 0 | 1 | 2 | 3; get(key: string): any; set(level: number | 'auto'): void; on(fn: (level: number) => void): Off; };
    stats(): { fps: number; frameMs: number; p95: number; calls: number; triangles: number; geometries: number; textures: number; cpuMs: number; gpuMs: number; level: number; width: number; height: number; owners: any };   // owners: ms per frame by module
    preview(opts: { width: number; height: number; build(scene: any, camera: any): ((dt: number) => void) | void; canvas?: HTMLCanvasElement }): { canvas: HTMLCanvasElement; stop(): void };   // small extra 3D views inside panels
    dispose(object: any): void;
  };
  fx: { names(): string[]; burst(name: string, at: XYZ, opts?: { color?: any; count?: number; dir?: XYZ; scale?: number }): void; define(name: string, spec: any): void; beam(a: XYZ, b: XYZ, opts?: { color?: any; ms?: number; width?: number }): void; label(text: string, at: XYZ, opts?: { color?: any; ms?: number; rise?: number; size?: number }): void; };
  voxels: {
    world: Voxels | null; ready: boolean; info: any; get(x: number, y: number, z: number): Cell;
    light(x: number, y: number, z: number, out?: number[]): [number, number, number, number];   // rgb block light and sky light, 0..1; pass an array to reuse it
    edit(cells: number[]): number;                                                 // predicts at once, sends to the server, rolls back when refused; returns the operation id
    onEdit(fn: (e: { cells: ArrayLike<number>; by: number; mine: boolean; opId: number }) => void): Off;
    emitter(id: string, at: XYZ | null, rgb?: [number, number, number], opts?: { wave?: boolean }): void;      // extra light source; null removes it. wave: its light is seen spreading; without it that happens for a thing just put down
    lightUniforms: { uVolRgb: { value: any }; uVolSd: { value: any }; uVolSize: { value: any } };   // the light of the lamps as textures, for shaders of modules
    ghost(id: string, cells: number[] | null, opts?: { color?: any; ok?: boolean }): void;   // translucent preview
    ghostMove(id: string, dx: number, dy: number, dz: number): boolean;             // shifts it from where it was built, without building it again; false when there is none
    icon(num: number, shape?: number): string;                                     // image URL of a block for palettes
  };
  physics: {
    colliders: Colliders;
    ray(o: XYZ, d: XYZ, max: number, opts?: { props?: boolean; players?: boolean; ents?: boolean | ((ent: EntView) => boolean); liquids?: boolean; plants?: boolean /* stops at what one walks through, too */; solid?: boolean /* skips the soft boxes of rings and gates */ }): { t: number; point: XYZ; normal: XYZ; kind: 'block' | 'prop' | 'player' | 'ent' | 'mover'; block?: XYZ; cell?: Cell; prop?: Prop; player?: any; ent?: any } | null;
  };
  player: {
    x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; mode: string; flags: number; grounded: boolean; alive: boolean;
    eye(): XYZ; look(): XYZ; teleport(x: number, y: number, z: number, yaw?: number): void; impulse(x: number, y: number, z: number): void;
    mode_(id: string, handler: { enter?(p: any, data: any): void; step(p: any, input: any, dt: number): void; exit?(p: any): void }): void;   // register a movement mode listed in MODES
    setMode(id: string, data?: any): void; hold(id: string, on: boolean): void;     // hold: freeze movement while a reason exists. Who is in the air just above the ground still comes down to it
    toggleFly(): void; respawn(reason?: string): void; move(dt: number, opts?: { step?: number; snap?: number; edge?: boolean; bounce?: boolean }): void;   // move: for movement modes, velocity and collision
    crouching: boolean; sprinting: boolean; seat: any;
    control(owner: string, c: { step(dt: number, input: any): void; exit?(): void }): Off;   // take over completely (vehicles), mode is 'seat' meanwhile; the returned function gives control back
    building: boolean; lean: number;                 // building: build mode is on and one may build here
    touch(): void;                                   // for modes that hold on to something solid: wall jumps are counted afresh
    deny(id: string, what: ('glide' | 'hook')[] | null): void;   // forbids it while a reason exists, null takes that back
    can(what: 'fly' | 'build' | 'glide' | 'hook'): boolean; tune(id: string, mult: { speed?: number; jump?: number; gravity?: number } | null): void;
    avatar: AvatarHandle | null;
  };
  camera: { mode: string; side: -1 | 0 | 1; /* the shoulder one looks over now, 0 without room for one; setting it changes the setting of the player */ set(mode: 'first' | 'third'): void; push(id: string, c: { update(cam: any, dt: number): void }, opts?: { blend?: number; priority?: number }): Off; shake(amount: number, ms?: number): void; path(points: { at: XYZ; look: XYZ; t: number }[], opts?: { skippable?: boolean }): Promise<void>; fov(add: number, ms?: number): void; boom(): { step(space: any, from: any, want: { up: number; side: number; back: number }, near: number, nod: number, dt: number, cut?: boolean): void; x: number; y: number; z: number; far: number }; /* an arm that keeps the lens of a module out of walls */
    thins(avatar: AvatarHandle): Off /* a figure no player moves steps out of the picture before the lens, like everybody else */; };
  input: {
    action(id: string, d: { label: string; group: string; keys: string[]; pad?: string; when?: () => boolean; allowInUi?: boolean; yields?: boolean; priority?: number; touch?: { label: string; order?: number; place?: 0 | 1 | 2 | 3 } }, h: { down?(e: any): void; up?(e: any): void }): Off;
    // Two actions on one key: one whose when() holds goes first, then the higher priority (-50 to 50), then the one registered last. yields: it gets the key only while nobody else wants it.
    // touch: a round button on phones while when() holds, at most four at once, five letters. place: the same spot every time (0 left of Jump, 1 the far one, 2 above, 3 on top), for buttons a thumb learns by heart.
    wins(id: string): boolean;                       // whether a press would reach this action right now
    rumble(strong: number, weak: number, ms?: number, opts?: { inUi?: boolean }): boolean;   // gamepad or phone, 0..1 each. inUi: also while a panel or a game on the whole screen is open
    held(id: string): boolean; glyph(id: string): string /* what to press on the device in use; 'Key G' on a gamepad without a button for it */; move: { x: number; z: number };   // z -1 is forward
    look: { x: number; y: number }; device: string; mouse: boolean /* a mouse has moved on this page: before that, name keys */; pressed(id: string): boolean; actions(): any[] /* { id, label, group, keys, pad, defaults, defaultPad, usable, ... } */; rebind(id: string, keys: string[] | null | undefined, pad?: string | null): any /* undefined leaves the keys or the button alone, null puts the defaults back */; press(id: string): boolean /* one short press; false when it cannot be used now */; conflicts(): any[]; locked: boolean; lock(): void; unlock(): void;
    capture(owner: string, h: { key?(e: KeyboardEvent): void; mouse?(e: any): void; wheel?(e: any): void }): Off;   // everything goes to the owner, Escape always releases
  };
  players: { get(userId: string): PlayerView | null; byNet(netId: number): PlayerView | null; all(): PlayerView[]; near(at: XYZ, r: number): PlayerView[]; hide(userId: string, on?: boolean): void /* no figure, name or E prompt on this screen, in every room, until taken back */; };   // everyone in the room, yourself included (me: true)
  avatars: { create(recipe: any | null, opts?: { name?: string; scale?: number }): AvatarHandle; /* null with a name: a look drawn from the name, the same on every screen */ provider(p: { create(recipe: any, opts: any): AvatarHandle }): void; random(seed?: number): any;
    piece(id: string, def: any): void; pieceOf(id: string): any; pieceIds(): string[]; fits(look: any, id: string): boolean; normalize(look: any): any;   // things to wear: a base drawn in its colours, a build(m, { c, f }, kit) or both
    finish(id: string, d: { rough: number; metal: number; glow?: number; shade?: { wave: number; stops: [number, string, number][] } }): void;   // rough and metal together must be a pair no other surface uses
    emote(id: string, move: any): void; emoteOf(id: string): any; emotes: any; pose: any; parts: any; colors: any; heights: any;
  };
  ents: { type(type: string, h: { create(ent: EntView): any; update?(ent: EntView, dt: number): void; state?(ent: EntView, patch: any): void; dispose?(ent: EntView): void; use?: { label: string | ((e: EntView) => string); range?: number; run(ent: EntView): void } }): void; get(id: string): EntView | null; all(type?: string): EntView[]; drive(id: string, t: { x: number; y: number; z: number; q: [number, number, number, number]; vx: number; vy: number; vz: number }): void; };
  props: {
    model(type: string, h: { build(kit: PropKit, data: any, prop: Prop | null): any; update?(view: any, prop: Prop, dt: number, t: number): void; data?(view: any, prop: Prop): void; use?(prop: Prop): any; /* replaces the question to the server: call props.use(id) in it yourself */ dispose?(view: any, prop: Prop): void }): void;
    get(id: string): Prop | null; all(type?: string): Prop[]; view(id: string): any; place(p: { type: string; x: number; y: number; z: number; yaw?: number; scale?: number; data?: any }): Promise<Prop>;
    update(id: string, patch: any): Promise<Prop>; remove(ids: string[]): Promise<void>; use(id: string, payload?: any): Promise<any>; ghost(type: string | null, at: any | null): void; icon(type: string): string;
    picture(type: string): Promise<string>;         // the same picture without waiting for the graphics card: use it for lists
    outline(ids: string | string[] | null, color?: string): void; kit: PropKit;     // outline marks props as selected, null clears
  };
  interact: { add(t: { id: string; at: XYZ | (() => XYZ | null); range?: number; label: string | (() => string); action?: string; enabled?: () => boolean; run(): void; priority?: number; box?: { c: XYZ; h: XYZ; yaw?: number } /* middle, half size and turn: what the line of sight has to meet. Without it a narrow post around at */ }): Off; prefer(fn: () => string | null): void /* the guide of the shell: the target its sentence asks for */; current(): { id: string; label: string; at: XYZ } | null; };   // one shared E prompt for the whole platform
  travel: { to(worldId: string, opts?: { instance?: string; at?: XYZ; yaw?: number; pitch?: number }): Promise<void>; home(): Promise<void>; busy: boolean; transition(t: { leave(info: any): Promise<void>; arrive(info: any): Promise<void> }): void; };   // hub slug is 'overglass'
  ui: Ui; audio: Audio;
}
// distance: metres from the own body, or from the camera when that is more than 40 m away from it (watching, photo mode)
export interface PlayerView { id: string; netId: number; me: boolean; name: string; color: string; initials: string; role: string; x: number; y: number; z: number; yaw: number; pitch: number; vx: number; vy: number; vz: number; mode: string; flags: number; equipped: any; extra: any; avatar: AvatarHandle; distance: number; }
export interface EntView { id: string; netId: number; type: string; owner: string | null; mine: boolean; state: any; object: any; x: number; y: number; z: number; q: [number, number, number, number]; vx: number; vy: number; vz: number; data: any; }
export interface AvatarHandle { object: any; height: number; motion(m: { mode: string; speed: number; vy: number; flags: number; yaw: number; pitch: number }): void; update(dt: number): void; play(emote: string, opts?: { loop?: boolean; startedAt?: number; role?: number }): void; stop(): void; appear(part: number, color?: any): void; anchor(name: 'head' | 'handR' | 'handL' | 'back' | 'chest'): any; hold(object: any | null, hand?: 'R' | 'L'): void; recipe(r: any): void; visible(on: boolean): void; dispose(): void; }
// An object from build() may carry userData.reach: metres from its foot that count for how far it is shown, for a rail or a rope that is longer than its size says.
// mat shares equal materials; { own: true } makes one that may be changed. join melts still parts into as few draw calls as possible.
export interface PropKit { THREE: any; mat(opts: any): any; join(object: any): any; box(w: number, h: number, d: number, mat: any, at?: XYZ, opts?: { bevel?: number }): any; cyl(rTop: number, rBottom: number, h: number, mat: any, at?: XYZ, seg?: number): any; ball(r: number, mat: any, at?: XYZ): any; tube(points: XYZ[], r: number, mat: any): any; lathe(profile: [number, number][], mat: any): any; sign(text: string, opts?: { color?: string; back?: string; size?: number; font?: 'bungee' | 'barlow' | 'vt323'; glow?: number }): any; group(...children: any[]): any; }

export interface Ui {
  root: HTMLElement; h(tag: string, attrs?: any, ...children: any[]): HTMLElement;   // h('button.primary', { onclick }, 'Go')
  icon(name: string, size?: number): HTMLElement;                                    // Lucide icon names
  panel(d: { id: string; title: string; icon?: string; size?: 'sm' | 'md' | 'lg' | 'full'; side?: 'center' | 'left' | 'right'; key?: string; menu?: { label: string; order: number; group?: string }; when?: () => boolean; bare?: boolean /* no head, no padding */; before?(): boolean | void /* false: keys, cross and Escape do not close it, closeAll does */; mount(el: HTMLElement, data?: any): (() => void) | void }): { open(data?: any): void; close(): void; toggle(): void; isOpen: boolean };
  hud(d: { id: string; slot: 'top-left' | 'top' | 'top-right' | 'left' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right' | 'center'; order?: number; modes?: string[]; mount(el: HTMLElement): (() => void) | void }): { show(on: boolean): void; remove(): void };
  toast(text: string, opts?: { kind?: 'info' | 'good' | 'warn' | 'bad' | 'coin'; icon?: string; ms?: number; instead?: string /* the text of a message still on the screen that this one replaces */ }): void;
  banner(title: string, opts?: { sub?: string; tone?: 'bulb' | 'ember' | 'rose' | 'teal' | 'ash'; ms?: number }): Off;       // Off: it is not true any more, for example because what it names is gone
  banner(run: (turn: { layer: HTMLElement; end(): void; hold(): void }) => void): Off;             // a sign of one's own in the same line. All of them wait while somebody reads a panel
  help(page?: string): void;                                                        // F1, at a page such as 'shell:start'
  dialog(d: { title: string; body?: string | HTMLElement; fields?: { key: string; label: string; type: 'text' | 'textarea' | 'password' | 'number' | 'choice' | 'toggle' | 'color'; value?: any; options?: any[]; max?: number; placeholder?: string; autocomplete?: string; error?: string /* stands under the field and takes the focus */ }[]; actions?: { id: string; label: string; primary?: boolean; danger?: boolean }[] }): Promise<{ action: string; values: any } | null>;
  confirm(text: string, opts?: { yes?: string; no?: string; danger?: boolean }): Promise<boolean>;
  fade(to: 0 | 1, ms?: number, color?: string): Promise<void>;
  playerMenu(e: { id: string; label: string | ((p: any) => string); icon?: string; order?: number; group?: 'greet' | 'do' | 'more' | ((p: any) => string); when?(p: any): boolean; run(p: any): void }): Off;   // actions on another player
  /** In the middle of what this player is: 'travel', 'panel', 'scene', 'typing', 'down', 'watch', 'build', or what a module has added ('race', 'drive', 'fight', 'flight', 'round', 'question', 'raid', 'evening', 'reading'), or ''. Whatever can wait asks first and waits for ''. but: words that do not count. */
  occupied(...but: string[]): string; occupies(word: string, test: () => boolean): Off;
  busy(on: boolean, text?: string): void; anyOpen(): boolean; closeAll(): void; screen(id: string, mount: ((el: HTMLElement) => (() => void) | void) | null): void;   // full-screen takeovers
}
export interface Audio {
  ctx: AudioContext | null; ready: boolean; play(id: string, opts?: { at?: XYZ; volume?: number; rate?: number; when?: number; lane?: string }): void; /* when: server time in ms, up to about 2 s ahead, at which it shall be heard. lane: the bus it is mixed into */ loop(id: string, opts?: { at?: XYZ; volume?: number }): { stop(ms?: number): void; set(o: { at?: XYZ; volume?: number; rate?: number }): void };
  define(id: string, d: { bus?: 'sfx' | 'ui' | 'ambience' | 'music'; volume?: number; loop?: boolean; seconds?: number; near?: number; far?: number; jitter?: number; priority?: number; duck?: any; yields?: 1 | 2 | 3; /* a general sound that stays away when a more telling one is asked for in the same moment */ make(ctx: AudioContext, out: AudioNode, at: number, opts: any): { stop(at: number): void } | void }): void;
  onPlay(fn: (id: string, opts: any, loop: any | null) => void): Off;                // hears every sound that starts, for captions
  // ids are '<moduleId>:<name>'. play('') goes back to the music of the world. beat and bar count from the start of the track.
  music: { play(track: string, opts?: { fade?: number; startedAt?: number }): void; stop(fade?: number): void; beat(): { bpm: number; beat: number; phase: number; bar: number };
    intensity(v: number): void; /* 0 calm, 0.5 as usual, 1 everything, heard from the next bar on, until play('') or the world is left */ duck(ms?: number): void; /* steps back for a moment */
    now(): { id: string; world: string; own: boolean; heat: number } /* what this listener hears, the music of the place, whether only they hear it. The object is reused */ }; volume(bus: string, v?: number): number;
}
// Client bus events: 'world:leave' {}, 'world:enter' {world, role, first} (after the ground under you exists), 'world:shown' {} (the curtain opens: the shaders of the world are built. Up to a second lies between the two: what is built begins with world:enter, what is told to the eye with world:shown. It also comes without a new world, when a journey was refused), 'world:update' {patch}, 'state' {key, value}, 'player:join' {player}, 'player:leave' {player}, 'player:update' {player, patch}, 'player:mode' {mode, old}, 'player:hurt' {amount, total},
// 'edit' (see voxels.onEdit), 'prop:add' {prop}, 'prop:update' {prop, patch}, 'prop:remove' {prop}, 'respawn' {reason}, 'ent:correct' {ent}, 'net:lost' {restart, closed, unsaved} (unsaved: it could not save, and nobody knows whether it starts again; restart: the server said goodbye itself, also when it could not save everything; closed: and it does not come back by itself), 'net:back' {}, 'panel:open' {id}, 'panel:close' {id}, 'dialog:open' {title}, 'dialog:close' {action} (null: waved away), 'quality' {level}, 'ready' {}, 'ui:hidden' {hidden}. Emit 'ui:player' {id} to open the menu of a player.
// The element with the focus gets the DOM event 'ui:pad' { button, repeat, stick } for every press on a gamepad while something is open; preventDefault() keeps it.
// The class 'cinema' on ui.root marks a scene nobody may talk over.
