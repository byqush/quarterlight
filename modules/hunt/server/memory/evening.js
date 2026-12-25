// The last room: her corner in the private copy of the Repair Shop. Five things, a switch, and what happens when it is right. Owner: W13.3.
//
// A browser is told how a thing stands, never whether that is right; the switch answers for all five at once.
// How far somebody got is kept with them (note memory.evening), so a closed room or a stopped server costs nobody their work.
import { SHAPE } from '../../../../shared/cells.js';
import { X0 as X, FLOOR as F, MEMORY, CORNER, inBox } from '../../shared/defs/memory.js';
import { PROP, SLUG } from '../../shared/ids.js';
import { TAPE } from '../../shared/defs/common.js';
import { LAST, THINGS, wrongOnes } from './answers.js';
import { HOME, KETTLE, stillMissing, wrong as notRight } from './lines.js';
import { CORNER_CELLS, GREY_TO_WARM } from './world.js';

const PREFIX = 'evening', NOTE = 'memory.evening', OWED = 'memory.owed', UNTOLD = 'memory.untold';
const SETTLE_MS = 4000;                  // between two pulls of the switch
const HAND_MS = 600;                     // so long a thing belongs to whoever touched it last
const STEP_MS = 430, STEPS = 6;          // the room gets warm lamp by lamp
const QUARTER_MS = 7600;
export const AWARD_MS = 15500;           // she speaks until the ninth second; then six are free before anything is awarded or explained
const NEWS_MS = 2500;                    // first the sign for the quarter, then the sentence about it
const ARRIVE_MS = 5000;                  // after an arrival: first the place, then the sign, then the sentence
const AGAIN_MS = 5000;                   // when the quarter could not be saved
const FROM_TRY = 3;                      // from this one on it says what bothers
const FURNITURE = 'evening';             // `by` of everything that comes with the round
const STOVE = [X + 61.5, F + 1, 57.2, 1.1];      // where the kettle stands

export function createEvening(hunt, { seenAll, missingNames }) {
  const { k, engine, rounds } = hunt;
  const keys = Object.keys(THINGS), rooms = new Map();                    // room -> its evening
  const again = new Set();               // people whose quarter is tried once more in a moment

  const isEvening = room => room.world.system && room.world.slug === SLUG.shop && rounds.isRound(room, PREFIX);
  const start = () => Object.fromEntries(keys.map(key => [key, THINGS[key].start]));

  // ── setting the room up ─────────────────────────────────────────────────
  const put = (room, type, [x, y, z, yaw = 0], data) => room.props.add({ type, x, y, z, yaw, by: FURNITURE, data }, { save: false });

  function dress(room) {
    if (rooms.has(room)) return rooms.get(room);
    const owner = [...room.members][0], saved = engine.note(owner, NOTE, null);
    const at = start();
    for (const key of keys) if (Number.isInteger(saved?.at?.[key]) && THINGS[key].choices[saved.at[key]]) at[key] = saved.at[key];
    const e = { room, owner, at, tries: saved?.tries ?? 0, touched: new Set(saved?.touched ?? []), by: new Set(saved?.by ?? []), off: !!saved?.off, warm: false, over: false, pulled: 0, hand: new Map(), props: new Map(), keyOf: new Map(), tags: new Map(), tube: null };
    rooms.set(room, e);

    for (const p of room.props.all('hunt:shutter')) room.props.remove(p.id);
    put(room, 'hunt:shutter-up', [X + 64, F, 62.02]);
    put(room, 'hunt:cabinet', [...LAST.cabinet, 0], { color: '#7a5532', name: '', words: '', on: false });
    put(room, 'hunt:corner-bits', [X + 67, F + 0.75, 56.5, -Math.PI / 2]);
    put(room, e.off ? 'hunt:kettle' : 'hunt:evening-kettle', STOVE);
    put(room, 'hunt:order', [X + 61.05, F + 1.75, 58.7, Math.PI / 2]);
    put(room, 'hunt:switch', [X + 66.5, F + 1.15, 59.98, Math.PI]);
    put(room, PROP.label, [X + 66.5, F + 1.75, 59.97, Math.PI], { text: 'LAST ONE OUT', size: 0.13, color: TAPE.ink });

    for (const key of keys) {
      const t = THINGS[key];
      if (t.each) e.props.set(key, t.each.map((one, i) => put(room, t.type, one.at, { kind: one.kind, on: i === at[key] })));
      else {
        const [x, y, z, yaw] = t.at, { data, ...place } = t.choices[at[key]], spot = { x, y, z, yaw, ...place };
        e.props.set(key, [put(room, t.type, [spot.x, spot.y, spot.z, spot.yaw], data)]);
      }
      for (const p of e.props.get(key)) e.keyOf.set(p.id, key);
      if (!e.touched.has(key)) e.tags.set(key, put(room, 'hunt:tag', t.tag.slice(1), { text: t.tag[0] }).id);
    }
    if (saved?.warm) { makeWarm(e, true); e.warm = e.over = true; }          // it stays solved: nobody is asked to do it again, and nobody can spoil it
    else e.tube = put(room, 'hunt:tube', [X + 64, F + 3.86, 55.2]).id;
    return e;
  }

  function keep(e) { if (k.users.get(e.owner)) engine.setNote(e.owner, NOTE, { at: e.at, tries: e.tries, touched: [...e.touched], by: [...e.by], off: e.off, warm: e.warm }); }

  // ── five things ─────────────────────────────────────────────────────────
  function touch(room, prop, player) {
    const e = rooms.get(room), key = e?.keyOf.get(prop.id);
    if (!key) k.fail('Nothing happens.');
    if (e.warm) k.fail('Leave it. This is how she had it.');
    const hand = e.hand.get(key), now = k.now();
    if (hand && hand.id !== player.id && hand.until > now) k.fail(`${hand.name} is moving it right now. Try again in a moment.`);
    const t = THINGS[key], next = t.each ? e.props.get(key).findIndex(p => p.id === prop.id) : (e.at[key] + 1) % t.choices.length;
    e.hand.set(key, { id: player.id, name: player.name, until: now + HAND_MS });
    e.at[key] = next;
    e.by.add(player.id);
    if (t.each) e.props.get(key).forEach((p, i) => { if (p.data.on !== (i === next)) room.props.update(p.id, { data: { on: i === next } }); });
    else room.props.update(prop.id, t.choices[next]);
    if (e.tags.has(key)) { room.props.remove(e.tags.get(key)); e.tags.delete(key); e.touched.add(key); }
    keep(e);
    return {};
  }

  /** Once. While the lamps come on she speaks already, and says nothing in between. */
  function still(room, prop) {
    const e = rooms.get(room);
    if (!e || e.off) k.fail('Nothing happens.');
    e.off = true;
    room.props.remove(prop.id);
    put(room, 'hunt:kettle', STOVE);
    keep(e);
    return { line: e.warm && !e.over ? '' : KETTLE };
  }

  function pull(room, prop, player) {
    const e = rooms.get(room);
    if (!e) k.fail('Nothing happens.');
    if (e.warm) k.fail('Leave it on. Somebody may still come in.');
    const now = k.now();
    if (now - e.pulled < SETTLE_MS) k.fail('The light is still settling. Give it a moment.');
    e.pulled = now;
    e.tries++;
    const wrong = wrongOnes(e.at);
    if (wrong.length) {
      keep(e);
      room.send(MEMORY.wrong, { line: notRight(keys.length - wrong.length), more: e.tries >= FROM_TRY ? THINGS[wrong[e.tries % wrong.length]].bother : '' });
      return {};
    }
    right(e, player);
    return {};
  }

  // ── when it is right ────────────────────────────────────────────────────
  /** It belongs to whoever stands there, to the one whose evening it is, and to everybody who has had a hand on something, also while they are out. */
  function right(e, player) {
    const { room } = e, here = new Set(room.players.keys()), names = [...new Set([e.owner, ...e.by, ...here])].filter(id => k.users.get(id) && !engine.has(id, 'memory'));
    e.warm = true;
    try {
      k.db.tx(() => {
        for (const id of names) engine.setNote(id, OWED, here.has(id) ? true : { by: player.name });
        keep(e);
      });
    } catch (err) { e.warm = false; throw err; }
    for (const id of names) if (!seenAll(id)) tell(id, `${here.has(id) ? 'This is how she had it.' : `While you were out, ${player.name} pulled the switch in Ida's room.`} Your own quarter waits until you have been in all four of her memories. ${stillMissing(missingNames(id))}`, AWARD_MS);
    room.send(MEMORY.right, { line: HOME, by: player.name });
    makeWarm(e, false);
    k.after(AWARD_MS, () => { e.over = true; for (const id of names) settle(id); });
  }
  /**
   * Somebody is owed the quarter: the light was still coming on, they were out, or they do not know all her rooms yet. The note waits as long as it has to.
   * It goes only after the quarter is theirs, so a server that stops in between costs nobody anything.
   */
  function settle(userId) {
    const owed = engine.note(userId, OWED, false);
    if (!owed || !seenAll(userId)) return false;
    let fresh = false;
    try {
      fresh = engine.award(userId, 'memory');
      engine.setNote(userId, OWED, false);
    } catch (err) {                                                    // one that cannot be saved must not cost the others theirs
      k.log.error('The quarter of Memory could not be given:', err);
      if (err?.errcode !== undefined && !again.has(userId)) { again.add(userId); k.after(AGAIN_MS, () => { again.delete(userId); settle(userId); }); }
    }
    if (fresh && owed.by) tell(userId, `While you were out, ${owed.by} pulled the switch in Ida's room. You had a part in it, so the quarter is yours too.`, NEWS_MS);
    return fresh;
  }
  /** Whoever is out reads it after the next arrival. */
  function tell(userId, text, ms = 0) { k.after(ms, () => { if (!k.net.toUser(userId, MEMORY.told, { text }) && k.users.get(userId)) engine.setNote(userId, UNTOLD, text); }); }
  function catchUp({ player: { id } }) {
    if (!engine.note(id, UNTOLD, '')) return;
    k.after(ARRIVE_MS, () => { const text = engine.note(id, UNTOLD, ''); if (text && k.net.toUser(id, MEMORY.told, { text })) engine.setNote(id, UNTOLD, ''); });
  }
  for (const event of ['room:join', 'room:back']) k.bus.on(event, catchUp);

  /** Cell by cell from her bench outwards, in six steps. at once: the room was like this already. */
  function makeWarm(e, atOnce) {
    const { room } = e, steps = Array.from({ length: STEPS }, () => []), c = CORNER_CELLS, to = new Map();
    for (const [grey, warm] of GREY_TO_WARM) to.set(numberOf(grey), numberOf(warm));
    for (let y = c.y0; y <= c.y1; y++) for (let z = c.z0; z <= c.z1; z++) for (let x = c.x0; x <= c.x1; x++) {
      const cell = room.voxels.get(x, y, z), warm = to.get(cell & 1023);
      if (warm === undefined) continue;
      const far = Math.hypot(x - (X + 61), (y - F - 1) * 0.7, z - 54);
      steps[Math.min(STEPS - 1, Math.floor(far / 9 * STEPS))].push(x, y, z, (cell & ~1023) | warm);
    }
    const lamp = k.blockInfo ? numberOf('lamp-candle') | (SHAPE.POST << 10) : 0;
    const bulbs = [[61, 50], [61, 59], [66, 59], [66, 50]];                   // one in each corner under the ceiling, the string she hung herself
    bulbs.forEach(([x, z], i) => steps[Math.min(STEPS - 1, i + 1)].push(X + x, F + 3, z, lamp));
    const step = i => {
      if (room.closed) return;
      if (i === 0 && e.tube) { room.props.remove(e.tube); e.tube = null; }
      if (steps[i].length) room.edit(steps[i], { save: false });
      if (i === STEPS - 1) wake(e);
    };
    if (atOnce) { for (let i = 0; i < STEPS; i++) step(i); lay(e); return; }
    for (let i = 0; i < STEPS; i++) room.after(500 + i * STEP_MS, () => step(i));
    room.after(QUARTER_MS, () => lay(e));
  }
  function numberOf(name) { return k.reg.blocks.get(`core:${name}`).num; }
  function wake(e) {
    for (const p of e.room.props.all('hunt:cabinet')) if (p.by === FURNITURE) e.room.props.update(p.id, { data: { on: true, words: 'WHAT WOULD\nYOU BUILD?' } });
    for (const id of e.tags.values()) e.room.props.remove(id);
    e.tags.clear();
    for (const p of e.room.props.all('hunt:order')) e.room.props.remove(p.id);
  }
  function lay(e) { put(e.room, 'hunt:left-quarter', LAST.quarter); }

  k.props.handle('hunt:switch', { use: pull });
  k.props.handle('hunt:evening-kettle', { use: still });
  for (const type of new Set(keys.map(key => THINGS[key].type))) k.props.handle(type, { use: touch });

  k.bus.on('room:open', ({ room }) => { if (isEvening(room)) dress(room); });
  k.bus.on('room:close', ({ room }) => rooms.delete(room));
  k.bus.on('room:join', ({ room, player }) => {
    settle(player.id);
    const e = rooms.get(room);
    if (e) k.net.toUser(player.id, MEMORY.evening, { warm: e.warm });
  });
  k.bus.on('room:leave', ({ player }) => settle(player.id));

  return {
    isEvening, settle,
    /** How often this person has pulled the switch without luck. */
    tries: userId => engine.note(userId, NOTE, null)?.tries ?? 0,
    inside: player => inBox(CORNER.box, player.x, player.z),
    /** Lifts the shutter for somebody who knows her. Whoever has done it already goes alone: it stands there solved. */
    enter: (player, at) => rounds.start(player, SLUG.shop, { prefix: PREFIX, mark: '_evening', title: 'Ida\'s room', at, alone: engine.has(player.id, 'memory') || !!engine.note(player.id, NOTE, null)?.warm }),
    /** An evening that a friend had solved without its host, before names were kept: whoever stands in their own solved room has earned it. */
    late(room, player) {
      const e = rooms.get(room);
      if (e?.over && player.id === e.owner && !engine.has(player.id, 'memory') && seenAll(player.id)) engine.award(player.id, 'memory');
    },
  };
}
