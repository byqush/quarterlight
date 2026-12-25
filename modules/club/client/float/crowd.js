// The regulars of The Float on this screen: figures, what they notice, and that they step aside. Where they are and what they do is worked out from the
// clock in shared/crowd.js, how it looks in moves.js; here is only what depends on who is in the room. People of the house: no names in the list of
// players, no colliders, no bulbs.
import { FLAGS } from '../../../../shared/constants.js';
import { EPOCH, nearestBeat } from '../../shared/beat.js';
import { BPM, CYCLE_MS, BEAT_MS } from '../../shared/drop.js';
import { GLOBE } from '../../shared/defs/float.js';
import { ALONG, APART, DRAWN, REACH, REGULARS, RING, besideOf, crowdOf, handsIn, handsOf, newPlace, placeOf, ringPlace, seatOf } from '../../shared/crowd.js';
import { createMoves } from './moves.js';
import { createHats } from './hats.js';
import { createPlates } from './plates.js';

const NOTICE_EVERY = 0.12;                               // seconds between two looks at who is near whom
const ANSWERS = 2, ANSWER_REACH = 5;                     // so many answer a jump, from so far away, metres
const GLANCE = 3.4, ADMIRED = 9, ADMIRED_BEATS = 5;      // metres at which somebody who comes close is looked at; from how far and for how long whoever has just lit a bulb is
const ROOM = 0.95, ELBOWS = 1.3;                         // metres a real person has to themselves, and two regulars between them when one has stepped aside
const COMES = 2.4;                                       // how quickly a regular comes to somebody who dances along: about a second, in time with the steps
const STAYS = 0.7;                                       // seconds in which somebody who is not needed any more goes, or comes back
const FAR = 11;                                          // metres from the lens from which a body moves in every second picture only: nobody sees it, and it costs half
const LENS = 0.6, OVER = 1.55, BACK = 0.15;              // metres from the lens at which a figure steps out of the picture: with one's own eyes, over one's own shoulder, and how much more until it is seen again
const MIDDLE = 0.95;                                     // the middle of a body, in sizes of it
const COUNT = CYCLE_MS / BEAT_MS;
const AHEAD = 260;                                       // ms before a beat its clap is ordered, so that it is heard on it

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function createCrowd(club, group) {
  const { app } = club, { engine, avatars } = app, { THREE, camera } = engine, moves = createMoves(avatars.pose), plates = createPlates(club), hats = createHats(club, group);
  const mid = new THREE.Vector3(), turned = new THREE.Vector3(), back = new THREE.Quaternion(), motion = { mode: 'walk', speed: 0, vy: 0, flags: FLAGS.GROUND, yaw: 0, pitch: 0 };
  const figures = REGULARS.map((who, i) => ({
    i, who, avatar: null, off: null, size: who.recipe.height, there: 0, wanted: false, partner: null, target: null, strong: false, pushX: 0, pushZ: 0, came: false, aside: 0, owed: 0, seat: false, x: 0, y: 0, z: 0,
    me: { ...newPlace(), i, side: who.side ?? 0, role: who.role ?? '', apart: APART, calm: false, hands: [0, 0, 0, 0, 0, 0], hat: who.hat ? [0, 0, 0] : null, grab: 0, hop: -1, full: 0, look: 0, nod: 0, swap: !!who.swap },
  }));
  const star = { player: null, beat: -99 };              // who has hit the beat last
  const spot = { x: 0, z: 0 };
  let count = 0, first = true, shoulder = false, picture = 0, look = 0, beat = 0, clapped = -1, doing = '';

  function make(f) {
    const id = `club:regular-${f.i}`;
    f.off = avatars.emote(id, { title: 'Dancing', ms: 4000, loop: true, run: (p, t, s) => moves.pose(p, f.me, s) });
    f.avatar = avatars.create(f.who.recipe, { name: f.who.name ?? `guest ${f.i}` });
    f.thins = app.camera?.thins?.(f.avatar);
    f.avatar.motion(motion);
    f.avatar.play(id, { loop: true });
    group.add(f.avatar.object);
  }
  function lose(f) { f.thins?.(); f.avatar?.dispose(); f.off?.(); f.avatar = f.off = null; f.there = 0; }

  /** Who is here? Whoever is not needed any more goes in a line of light, as everybody does who leaves. */
  function gather(people, dt) {
    count = crowdOf(people);
    const drawn = Math.min(count, DRAWN[engine.quality.level] ?? DRAWN[0]);
    for (const f of figures) {
      f.wanted = f.i < drawn;
      if (f.wanted && !f.avatar) { make(f); f.there = first ? 1 : 0; if (!first) f.avatar.appear(0, '#38d6c4'); }
      if (!f.avatar) continue;
      const goal = f.wanted ? 1 : 0;
      if (f.there !== goal) { f.there = clamp(f.there + (goal ? dt : -dt) / STAYS, 0, 1); f.avatar.appear(f.there, '#38d6c4'); }
      if (!f.wanted && f.there === 0) lose(f);
    }
    first = false;
  }

  /** A few times a second: whom does each of them look at? */
  function notice(people) {
    const admired = star.player && beat - star.beat < ADMIRED_BEATS && beat >= star.beat - 1 ? star.player : null;
    for (const f of figures) {
      if (!f.avatar) continue;
      f.target = null; f.strong = false;
      if (f.who.role === 'pair') continue;               // they only have eyes for each other
      if (f.partner) { f.target = f.partner; f.strong = true; continue; }
      let best = GLANCE;
      if (admired && Math.hypot(admired.x - f.x, admired.z - f.z) < ADMIRED) { f.target = admired; f.strong = f.me.hop >= 0; continue; }
      for (const p of people) { const d = Math.hypot(p.x - f.x, p.z - f.z); if (d < best && Math.abs(p.y - f.y) < 4) { best = d; f.target = p; } }
      f.seat = f.who.role === 'bench' && people.some(p => Math.hypot(p.x - seatOf(false)[0], p.z - seatOf(false)[1]) < 0.7 && p.y < GLOBE.floor + 2);
    }
  }

  /**
   * Nobody stands in the way of a real person: whoever is walked into is already one step aside, and does not step onto the feet of the next one.
   * Whoever is danced with comes over and dances beside that person. The two who only have eyes for each other stay where they are, and move aside together.
   */
  function giveWay(f, people, dt) {
    const { me } = f, pair = f.who.role === 'pair', p = f.partner, comes = p?.n === 1 && !pair;
    let px = 0, pz = 0;
    if (me.act === 'sit') { if (f.seat) { px = seatOf(true)[0] - me.x; pz = seatOf(true)[1] - me.z; } } else if (me.act !== 'air') {
      if (comes) { besideOf(p.x, p.z, p.way, spot); px = spot.x - me.x; pz = spot.z - me.z; }
      const mate = pair ? figures[f.i + (me.side ? -1 : 1)].me : null, x = mate ? (me.x + mate.x) / 2 : me.x + px, z = mate ? (me.z + mate.z) / 2 : me.z + pz, room = pair ? ROOM + APART / 2 : ROOM;
      for (const q of people) {
        const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz);
        if (d >= room || Math.abs(q.y - me.y) > 1.7) continue;
        const nx = d > 0.05 ? dx / d : 1, nz = d > 0.05 ? dz / d : 0;
        px += nx * (room - d); pz += nz * (room - d);
      }
      if (!pair && (px || pz)) for (const o of figures) {
        if (o === f || !o.avatar || o.me.act === 'air') continue;
        const dx = me.x + px - o.x, dz = me.z + pz - o.z, d = Math.hypot(dx, dz);
        if (d < ELBOWS && d > 0.05) { px += dx / d * (ELBOWS - d); pz += dz / d * (ELBOWS - d); }
      }
    }
    const k = 1 - Math.exp(-(comes || f.came ? COMES : 7) * dt);
    f.pushX += (px - f.pushX) * k; f.pushZ += (pz - f.pushZ) * k;
    f.came = comes || (f.came && Math.hypot(px - f.pushX, pz - f.pushZ) > 0.05);      // back as calmly as over
  }

  /** Where the hands of the ring are, as this body sees them. */
  function hands(f) {
    const { me } = f, n = handsIn(count), nth = ringPlace(f.i), { hands: far, up } = handsOf(n), y = GLOBE.floor + RING.high * me.up + MIDDLE + up;
    for (const side of [0, 1]) {
      const a = (nth + (side ? -0.5 : 0.5)) / n * Math.PI * 2 + me.turn;
      into(f, mid.set(GLOBE.x + Math.sin(a) * far, y, GLOBE.z + RING.south + Math.cos(a) * far), me.hands, side * 3);
    }
  }
  /** A point of the room in the measures of a body. */
  function into(f, at, out, o) {
    const { object } = f.avatar;
    at.sub(object.position).applyQuaternion(back.copy(object.quaternion).invert()).divideScalar(f.size);
    out[o] = at.x; out[o + 1] = at.y; out[o + 2] = at.z;
  }

  function place(f, now, power, last, charge, calm, people, dt) {
    const { me, avatar, size } = f, { object } = avatar, k = 1 - Math.exp(-7 * dt);
    placeOf(f.i, now, power, last, count, calm, me);
    beat = me.beat;
    me.calm = calm;
    me.full = me.act === 'air' ? 0 : smooth(0.8, 0.95, charge);
    if (me.hop >= 0 && (me.beat - me.hop > 1.5 || me.beat < me.hop - 2)) me.hop = -1;
    giveWay(f, people, dt);
    f.x = me.x + f.pushX; f.y = me.y; f.z = me.z + f.pushZ;
    // Face to face with whoever dances along. The two do not let go of each other for that.
    const p = f.partner, aside = p && me.act !== 'air' && f.who.role !== 'pair' ? wrap(Math.atan2(f.x - p.x, f.z - p.z) - me.yaw) : 0;
    f.aside += wrap(aside - f.aside) * k;
    me.yaw += f.aside;

    const t = f.target, looks = t && me.act !== 'hush';
    let way = 0, nod = 0;
    if (looks) {
      const dx = t.x - f.x, dz = t.z - f.z;
      way = wrap(Math.atan2(-dx, -dz) - me.yaw);
      if (Math.abs(way) > (f.strong ? 3 : 1.9)) way = 0; else { way = clamp(way, -1.35, 1.35) * (f.strong ? 1 : 0.75); nod = clamp(Math.atan2(t.y - f.y, Math.hypot(dx, dz) + 0.3), -0.7, 0.9); }
    }
    me.look += (way - me.look) * k; me.nod += (nod - me.nod) * k;

    object.rotation.set(me.lean, me.yaw, me.roll, 'YXZ');
    if (me.lean || me.roll) { turned.set(0, MIDDLE * size, 0).applyQuaternion(object.quaternion); object.position.set(f.x - turned.x, f.y + MIDDLE * size - turned.y, f.z - turned.z); } else object.position.set(f.x, f.y, f.z);
    if (me.held > 0 && ringPlace(f.i) >= 0) hands(f);
    if (me.hat) hats.place(f, me, into);
    const lens = camera.position.distanceTo(mid.set(f.x, clamp(camera.position.y, f.y + 0.3, f.y + 1.7), f.z));
    object.visible = lens > (shoulder ? OVER : LENS) + (object.visible ? 0 : BACK);
    f.owed += dt;
    if (lens < FAR || (picture + f.i) % 2 === 0) { avatar.update(f.owed); f.owed = 0; }
    if (me.hat) hats.wear(f, me);
  }

  /** What one hears of them: hands on two and four, a cheer when gravity lets go, laughing when it is back. All of it on the beat, on every screen. */
  function sound(now) {
    const lead = figures.find(f => f.avatar && f.who.role === undefined) ?? figures[0], { act, since } = lead.me, at = [GLOBE.x, GLOBE.floor + 1.6, GLOBE.z], volume = Math.min(1, 0.4 + count / 20);
    if (count && act !== doing) {
      if (act === 'air' && since < 1) app.audio.play('club:float-cheer', { at, volume });
      if (act === 'laugh' && doing === 'air') app.audio.play('club:float-laugh', { at, volume });
    }
    doing = act;
    const next = Math.ceil((now - EPOCH) / BEAT_MS), due = EPOCH + next * BEAT_MS;
    if (count && act === 'clap' && next % 2 === 1 && next !== clapped && due - now < AHEAD) { clapped = next; app.audio.play('club:float-clap', { at, volume, when: due }); }
  }

  return {
    figures, moves,
    /** Once a picture. power: of the Drop of this cycle, last: of the one before, charge: how full the ring is, partners: regular -> where whoever dances along stands, and how many they are. */
    update(dt, now, power, last, charge, people, partners) {
      const calm = club.calm();
      picture++;
      shoulder = !!app.player && Math.hypot(camera.position.x - app.player.x, camera.position.z - app.player.z) > 1.2;      // the back of a head may not fill the picture
      gather(people.length, dt);
      for (const f of figures) f.partner = partners.get(f.i) ?? null;
      if ((look -= dt) <= 0) { look = NOTICE_EVERY; notice(people); }
      for (const f of figures) if (f.avatar) place(f, now, power, last, charge, calm, people, dt);
      sound(now);
      hats.show(figures);
      plates.layout(figures);
    },
    /** Somebody jumped on the beat (counted from EPOCH): the nearest answer on the next one, and the others look. */
    jumped(player, at) {
      const on = ((at % COUNT) + COUNT) % COUNT;
      star.player = player; star.beat = on;
      if (club.calm()) return;
      const near = figures.filter(f => f.avatar && ALONG.has(f.me.act) && Math.hypot(f.x - player.x, f.z - player.z) < ANSWER_REACH).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
      for (const f of near.slice(0, ANSWERS)) if (f.me.hop < 0) { f.me.hop = on + 1; f.strong = true; }
    },
    /** The beat on which somebody else left the floor, seen a little late. */
    beatOf(player) { return nearestBeat(club.now() - (app.players._behind?.(player) || 120), BPM); },
    /** Whom one could dance along with: near, and in front of one's eyes. null: nobody. */
    near({ x, y, z, yaw }) {
      let best = null, least = Infinity;
      for (const f of figures) {
        if (!f.avatar || !f.wanted || !ALONG.has(f.me.act)) continue;
        const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz), ahead = d < 0.3 ? 1 : (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d, far = d * (2 - ahead);
        if (d < REACH && ahead > 0.4 && far < least && Math.abs(f.y - y) < 1.5) { least = far; best = f; }
      }
      return best;
    },
    get count() { return count; },
    dispose() { for (const f of figures) lose(f); hats.dispose(); plates.dispose(); star.player = null; },
  };
}
