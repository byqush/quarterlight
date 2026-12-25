// The Drop on the server: gravity, charge, the event club:drop. Owner: W17.3.
import { MARK, MSG, SCHEMA, STATE } from '../shared/ids.js';
import { evening, zoneOf } from '../shared/drop.js';
import { ringBoxes } from '../shared/defs/float.js';
import { Along } from './float/along.js';
import { Charge } from './float/charge.js';

const ZONE = 'club:air', RING = 'club:ring';
const EARLY = 400, LATE = 1000;          // ms the weight is gone here before and after it is gone in the browsers: nobody is pulled back for a bad line
const TELL_EVERY = 500;                  // ms between two messages about the ring
const TOO_LATE = 2000;                   // ms after which a Drop is over for the event: a server that slept does not make up for it
const REACH = 1, LOW = -1, HIGH = 4;     // metres somebody may be off the lit floor and still be dancing on it

const scratch = {};
/** The part of the evening at a moment. powerOf(cycle) tells the power of the Drop of a cycle. */
export function partAt(ms, powerOf) {
  const { cycle } = evening(ms, 0, scratch);
  return evening(ms, powerOf(cycle), scratch).part;
}
/** The zone the server lays over the air at a moment: open longer than in any browser. */
export function serverZone(now, powerOf) {
  const soon = zoneOf(partAt(now + EARLY, powerOf)), late = zoneOf(partAt(now - LATE, powerOf));
  return !soon || !late ? soon ?? late : soon.mode ? soon : late;      // of two the one without weight
}

/** One open room of the Float. */
export class Evening {
  constructor(k, room) {
    const { marks } = room.world, floor = marks[MARK.floor]?.[0], air = marks[MARK.air]?.[0];
    this.k = k; this.room = room;
    this.charge = new Charge();
    this.floor = floor && { x: floor.x, y: floor.y, z: floor.z, r: (floor.data?.r ?? 16) + REACH };
    this.air = air && { c: [air.x, air.y + air.data.h / 2, air.z], h: [air.data.w / 2, air.data.h / 2, air.data.d / 2] };
    this.e = {};
    this.zone = null;                    // what lies over the air now
    this.told = -1; this.toldAt = 0;
    this.opened = room.now;
    this.written = this.dropped = -1;    // cycles whose power is written down, whose Drop has happened
    this.power = cycle => { const d = room.state.get(STATE.drop); return d?.cycle === cycle ? d.power : 0; };
    this.along = new Along(k, room, now => { const { cycle } = evening(now, 0, scratch); return [this.power(cycle), this.power(cycle - 1)]; });
    room.colliders.set(RING, ringBoxes());
  }

  inside(p) {
    const { c, h } = this.air;
    return Math.abs(p.x - c[0]) <= h[0] && Math.abs(p.y + 0.9 - c[1]) <= h[1] && Math.abs(p.z - c[2]) <= h[2];
  }
  people() { let n = 0; for (const p of this.room.players.values()) if (this.inside(p)) n++; return n; }
  onFloor(p) {
    const f = this.floor;
    return !!f && Math.hypot(p.x - f.x, p.z - f.z) <= f.r && p.y > f.y + LOW && p.y < f.y + HIGH;
  }

  jump(player, { beat, off }) {
    const { now } = this.room;
    const gain = this.charge.jump({ id: player.id, beat, off, now, onFloor: this.onFloor(player), part: partAt(now, this.power) });
    if (typeof gain === 'string') this.k.fail(gain);
    return { gain };
  }

  tick(now) {
    if (!this.air) return;
    const e = evening(now, 0, this.e), since = now - e.dropAt;
    if ((e.part === 'hush' || (since >= 0 && since < TOO_LATE)) && this.written !== e.cycle) this.write(e.cycle);
    if (since >= 0 && this.dropped !== e.cycle) { this.dropped = e.cycle; if (since < TOO_LATE && this.opened < e.dropAt) this.drop(); }
    this.weigh(serverZone(now, this.power));
    this.along.tick(now);
    this.tell(now);
  }

  /** During the hush: from now on everybody knows how long the flight will be. */
  write(cycle) {
    this.written = cycle;
    const people = this.people();
    if (people) this.room.state.set(STATE.drop, { cycle, power: this.charge.power(), people });
  }
  drop() {
    this.charge.spend();
    const count = this.people();
    if (count) this.k.bus.emit('club:drop', { room: this.room, count });
  }
  weigh(zone) {
    if (zone?.gravity === this.zone?.gravity) return;
    this.zone = zone;
    if (zone) this.room.colliders.zone(ZONE, this.air, zone); else this.room.colliders.remove(ZONE);
  }
  tell(now) {
    const v = Math.round(this.charge.value * 1000) / 1000;
    if (v === this.told || now - this.toldAt < TELL_EVERY) return;
    this.told = v; this.toldAt = now;
    this.room.state.set(STATE.charge, v);
  }
}

export function create({ k, inFloat }) {
  const evenings = new WeakMap();        // room -> Evening

  k.bus.on('room:open', ({ room }) => {
    if (!inFloat(room)) return;
    const here = new Evening(k, room);
    evenings.set(room, here);
    room.onTick((dt, now) => here.tick(now));
  });
  k.bus.on('room:leave', ({ room, player }) => { const here = evenings.get(room); here?.charge.forget(player.id); here?.along.forget(player.id); });

  k.net.on(MSG.beat, { schema: SCHEMA.beat, rate: [12, 3], room: true }, ({ room, player }, data) => {
    const here = evenings.get(room);
    if (!here) k.fail('Jumps only count on the floor of The Float.');
    return here.jump(player, data);
  });
  k.net.on(MSG.along, { schema: SCHEMA.along, rate: [12, 6], room: true }, ({ room, player }, { who }) => {
    const here = evenings.get(room);
    if (!here) k.fail('Nobody dances here. The regulars are in The Float.');
    return here.along.ask(player, who, room.now);
  });
  return {};
}
