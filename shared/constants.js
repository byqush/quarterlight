// Shared by server, browser and tools. No imports, no DOM, no Node APIs.

export const NAME = 'Quarterlight';
export const VERSION = '0.1.0';
export const PROTOCOL = 1;
export const PORT = 2525;

// ── voxels ────────────────────────────────────────────────────────────────
export const CHUNK = 32;            // cells per chunk edge
export const CHUNK_BITS = 5;
export const CHUNK_MASK = 31;
export const CHUNK_CELLS = 32768;   // 32^3
export const MAX_SIZE = [16, 6, 16]; // largest world, in chunks (512 x 192 x 512 m)
export const DEFAULT_SIZE = [8, 3, 8];

// ── rates ─────────────────────────────────────────────────────────────────
export const PHYS_HZ = 60;          // client physics step
export const TICK_HZ = 20;          // server room tick and snapshot rate
export const PSTATE_HZ = 20;        // how often a client reports its own body

// ── the human body, metres and metres per second ──────────────────────────
export const BODY = {
  width: 0.6, height: 1.8, crouch: 1.25, eye: 1.62, eyeCrouch: 1.1,
  walk: 5.2, sprint: 8.6, sneak: 2.4, fly: 14, flyFast: 34, swim: 4.2, climb: 3.6,
  jump: 8.4, step: 1.02, reach: 7,
};

// Movement modes travel as one byte: only ever append to this list.
export const MODES = ['walk', 'air', 'fly', 'swim', 'climb', 'glide', 'seat', 'zero', 'down', 'slide', 'grind', 'hook'];
export const FLAGS = { GROUND: 1, CROUCH: 2, SPRINT: 4, MOVING: 8, BUILDING: 16, TYPING: 32, AWAY: 64, TALKING: 128 };

// ── frame order for app.engine.onUpdate(fn, order) ────────────────────────
export const ORDER = { INPUT: 0, NET: 100, SIM: 200, PLAYER: 300, ENTITIES: 400, CAMERA: 500, FX: 600, UI: 700, LATE: 900 };

// ── world settings a wright can change ────────────────────────────────────
export const DEFAULT_ENV = {
  time: 18.6,            // hour of day 0..24
  cycle: 0,              // minutes for a full day, 0 = time stands still
  zenith: '#0b1030',
  horizon: '#ff8a5c',
  ground: '#1b1530',
  sun: '#ffb27a',
  sunPower: 1,
  ambient: 0.55,
  fog: '#3a2746',
  fogDensity: 0.0045,
  stars: 0.7,
  clouds: 0.35,
  weather: 'clear',      // clear | rain | snow | fog | embers | sand | storm
  wind: [0.6, 0.2],
  bloom: 1,
  music: '',             // music track id, '' = platform default
  ambience: '',          // ambience id, '' = automatic
};

export const DEFAULT_RULES = {
  gravity: 24,
  speed: 1,
  jump: 1,
  fly: false,            // visitors may fly
  glide: true,
  build: 'owner',        // owner | editors | everyone | none
  pvp: false,
  maxPlayers: 60,
  voidY: -24,            // falling below this returns you to the spawn
};

export const ROLES = ['guest', 'user', 'mod', 'admin'];
export const roleAtLeast = (role, need) => ROLES.indexOf(role) >= ROLES.indexOf(need);

export const LIMITS = {
  name: 20,
  worldName: 40,
  blurb: 240,
  chat: 280,
  propsPerWorld: 4000,
  editBatch: 65536,       // cells in one edit message
  jsonBytes: 256 * 1024,
  binaryBytes: 1024 * 1024,
};
