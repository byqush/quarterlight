// Names, schemas and numbers that more than one part of ops uses. Frozen while the workers build: ask the lead.

/** Messages. Requests of the browser unless a line says "told". What they answer stands behind the arrow. */
export const MSG = {
  // the way in (doors)
  door: 'ops.door',            // {} -> DOOR
  network: 'ops.network',      // { open } -> { at }          admin: let the network in, or shut it out; needs a restart by the launcher
  // the control room (console)
  now: 'ops.now',              // { past? } -> NOW            admin; past: with the last five minutes, for somebody who has just come in
  say: 'ops.say',              // { text } -> { heard }       admin: one sentence for everybody
  said: 'ops.said',            // told to everybody: { id, by, text, at } what somebody who runs this place has just said to all
  restart: 'ops.restart',      // { seconds } -> { at }       admin
  close: 'ops.close',          // { seconds } -> { at }       admin: closed for tonight, nobody starts it again by itself
  great: 'ops.great',          // {} -> { text }              admin: the evening of every lamp begins, see folk/server/great
  stay: 'ops.stay',            // {} -> {}                    admin: takes an announced restart, or the end of the evening, back
  closing: 'ops.closing',      // told to everybody: { at, why, back, shut, to, over } the lights go off at this server time; at null: they stay on; over: and stay off until somebody opens again; shut: the doors close, other devices are out afterwards; back: what is not in the copy will be gone, to: the moment it is from, in words
  // copies of everything (vault)
  vault: 'ops.vault',          // {} -> VAULT                 admin
  keep: 'ops.keep',            // { label } -> VAULT          admin: a copy now
  drop: 'ops.drop',            // { file } -> VAULT           admin
  back: 'ops.back',            // { file, seconds } -> { at } admin: the whole server goes back to this copy; needs the launcher
  // the tape of one world (vault)
  tape: 'ops.tape',            // { world } -> TAPE           whoever may manage that world
  rewind: 'ops.rewind',        // { world, moment } -> { cells, things, unsaved? }   answered when it is on the disk; unsaved: true when that did not work in time
  rewinding: 'ops.rewinding',  // told to everybody in the room: { on, by, at, ms } while the tape runs back
};
// DOOR   = { open, port, addresses: ['192.168.1.20'], launcher: boolean, may: boolean, first?: true, last?: { id, do, ok, text, at } }   may: this person can change it; only they get last, what became of the last wish; first: nobody runs the place yet, and a password would make this guest the one
// NOW    = { at, uptime, online, rooms: [{ key, name, slug, players, instance }], numbers: [{ name, value }], launcher, crashes: [{ at, code, tail }], closing: at | null, saving: null | { why: 'full' | 'locked' | 'other', worlds } that cannot be saved, past?: [LOOK] oldest first }
// LOOK   = { ago: ms, uptime, online, memory: { rss }, counters, timings }   the same shape as /metrics, only the few numbers of the curve
// COPY   = { file, at, bytes, kind: 'hourly' | 'daily' | 'hand' | 'before', label, worlds, people, damaged }   damaged: nobody can go back to it
// VAULT  = { copies: [COPY] newest first, next: ms | null, busy, folder, free: bytes | null, launcher: boolean, last: { ok, text, at } | null }
// MOMENT = { id, at, kind: 'start' | 'built' | 'before', by: [name], left, guests: [name], cells, things }   left: whoever built it has no account any more; guests: who began to build right after it
// TAPE   = { world: { id, name, size }, moments: [MOMENT] newest first, recording: boolean, since: { cells, by: [name] }, run: RUN | null }   since: what was built after the newest moment
// RUN    = { moment, at, state: 'running' | 'done' | 'failed', cells?, things?, unsaved?, why? }   how the tape ran back last, since the server started

const SECONDS = 'int:0..300';
export const SCHEMA = {
  door: {}, network: { open: 'bool' },
  now: { past: 'bool?' }, say: { text: 'string:1..200' }, restart: { seconds: SECONDS }, close: { seconds: SECONDS }, stay: {}, great: {},
  vault: {}, keep: { label: 'string:0..60' }, drop: { file: 'string:1..80' }, back: { file: 'string:1..80', seconds: SECONDS },
  tape: { world: 'id' }, rewind: { world: 'id', moment: 'id' },
};

/** GET /api/ops/tape/<world>/<moment> answers the world from above: gzip, two Uint16 per column (block number, height), x runs first. */
export const TAPE_MAP = '/api/ops/tape';

/** What the launcher understands. */
export const WISHES = ['restart', 'network', 'restore', 'close'];

export const SECONDS_BEFORE = 10;        // the usual warning before the lights go off

/** How many copies of each kind are kept, and how the tape of a world records. The handbook quotes these numbers. */
export const KEEP = { hourly: 6, daily: 7, hand: 10, before: 3 };
export const TAPE = { everyMs: 5 * 60000, most: 40 };
