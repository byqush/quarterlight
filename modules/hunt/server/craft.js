// The trial of Craft, on the server: who may build where, how the coin rolls, what is kept, who has earned it. Its answer never leaves this folder. Owner: W13.4.
//
// State of the room, for everybody in it:
//   hunt.craft.way   { owner, way: [[x, y, z, s, ramp]], lamps: [[i, x, y, z, s]], line: [[x, z, s]], gaps: [{ n, min, max, s }] }       what one can see anyway; owner: whose copy it is
//   hunt.craft       { run, startAt, path: [[x, y, z, t, s]], end, why, at, gap, say, dir,      the last run; y is the floor in metres, t seconds after startAt; say: what was wrong, empty until it is over and again when somebody has built
//                      front,                                                                  how far colour lies, in cells from the mast
//                      fresh,                                                                  nobody has pulled or built here before
//                      home, by: ['Ann'] }                                                     the name on the marquee
import { STATE, THING } from '../shared/defs/craft.js';
import { SLUG } from '../shared/ids.js';
import { MOST_BLOCKS, pack, unpack } from './craft/keep.js';
import { GAPS, HOME, LAMPS, LINE, PAINTED, WAY, codeOf, gapAt, gapOver, wayAt } from './craft/plan.js';
import { roll } from './craft/roll.js';
import { sentence } from './craft/say.js';

const PREFIX = 'craft', NOTE = 'craft.cells';
const LEAD_MS = 900;                       // between the lever and the coin: the line to everybody is slower than the hand
const AHEAD_S = 0.3;                       // somebody builds while it rolls: from here on the way is thought over again
const AFTER_MS = 900;                      // it falls, or the marquee takes a breath
export const AWARD_MS = 14000;             // the marquee has been read by then, she has said her line, and six seconds were free
const QUIET_MS = 1000;                     // of building before it is written down
const NAMES = 6;                           // that the marquee has room for
const NOT_HERE = ['logic.kit', 'logic.unkit', 'build.raise', 'build.pour'];      // they build in one go and ask only for the world, not for the place

const BEGINS = WAY.filter(w => !WAY.some(v => v.s === w.s - 1)).map(w => w.s);      // where the rails begin again after a gap
const NTH = ['', 'first', 'second', 'third'];
const SAY = {
  frame: 'She has finished this part. The missing one is inside the lit frame.',
  hers: 'That is hers and stays where it is. Build around it.',
  things: 'Only blocks can be placed and taken away here. The things stay as they are.',
  many: `${MOST_BLOCKS} blocks are all the frames can hold. The coin needs far fewer, so take some away first.`,
  main: 'One moment, your own room of this world is just being opened.',
  rolling: 'The coin is still rolling. Watch where it goes.',
  build: 'Building is switched off on this server, so nobody can finish this world here.',
};

export function create(hunt) {
  const { k, engine, rounds, trials } = hunt;
  const known = cell => !!k.blockInfo.defs[cell & 1023];
  const canBuild = () => k.modules.list().some(m => m.id === 'build' && m.on);

  // ── what is written down ────────────────────────────────────────────────
  const noteOf = userId => engine.note(userId, NOTE, null);
  function save(r) {
    r.stopSave?.(); r.stopSave = null;
    if (!k.users.get(r.owner)) return;
    engine.setNote(r.owner, NOTE, { ...pack(r.blocks), lamp: r.lamp, front: r.front, home: r.home, names: r.names });
  }
  function saveSoon(r) { r.stopSave?.(); r.stopSave = r.room.after(QUIET_MS, () => save(r)); }

  // ── a round ─────────────────────────────────────────────────────────────
  const roundOf = room => room?.data.craft ?? null;
  const nameOf = id => k.users.get(id)?.name ?? null;

  function open(room) {
    const owner = [...room.members][0], note = noteOf(owner), voxels = room.voxels, hers = new Set();
    for (const { min, max } of GAPS) for (let x = min[0]; x <= max[0]; x++) for (let y = min[1]; y <= max[1]; y++) for (let z = min[2]; z <= max[2]; z++) if (voxels.get(x, y, z)) hers.add(`${x},${y},${z}`);
    const blocks = unpack(note, known);
    for (const key of hers) blocks.delete(key);
    const r = room.data.craft = {
      room, owner, hers, blocks, lamp: note?.lamp ?? 0, front: Math.max(PAINTED, note?.front ?? 0), home: !!note?.home, names: note?.names ?? [],
      run: null, runs: 0, fresh: !note, stopSave: null, last: {},
    };
    if (blocks.size) room.edit([...blocks].flatMap(([key, b]) => [...key.split(',').map(Number), b.cell]), { save: false });
    room.state.set(STATE.way, {
      owner, way: WAY.map(c => [c.x, c.y, c.z, c.s, c.ramp ? 1 : 0]), lamps: LAMPS.map(l => [l.i, ...l.post, l.s]), line: LINE, gaps: GAPS.map(g => ({ n: g.n, min: g.min, max: g.max, s: LAMPS[g.lamp].s })),
    });
    r.ready = true;
    sign(r);
    tell(r);
    if (r.home) award(r.names);              // the server went down between the marquee and the quarter
  }
  const byLine = r => r.names.map(nameOf).filter(Boolean);
  function sign(r) {
    const names = byLine(r), more = names.length - NAMES, shown = more > 0 ? [...names.slice(0, NAMES), `${more} MORE`] : names;
    const by = shown.length ? `BY IDA ARKWRIGHT, ${shown.join(', ')}`.replace(/, ([^,]*)$/, ' AND $1').toUpperCase() : '';
    for (const p of r.room.props.all(THING.front)) r.room.props.update(p.id, { data: { lit: r.home, by } });
  }
  function tell(r, more = {}) { r.last = { ...r.last, ...more }; r.room.state.set(STATE.run, { ...r.last, run: r.runs, fresh: r.fresh, lamp: r.lamp, front: r.front, home: r.home, by: byLine(r) }); }

  // ── the coin ────────────────────────────────────────────────────────────
  function rollFrom(r, lamp, resume = null) {
    const { voxels } = r.room, l = LAMPS[lamp], { solid } = k.blockInfo;
    return roll((x, y, z) => codeOf(voxels.get(x, y, z), solid), [l.x, l.y, l.z], l.dir, { resume, may: (x, z) => !!(wayAt(x, z) || gapOver(x, z)), home: (x, z) => x === HOME.x && z === HOME.z });
  }
  /** The last lamp on a way. A lamp stands where only the rails lead, so whoever passes it has come through every gap before it. */
  const lampOn = steps => { let last = 0; for (const s of steps) for (const l of LAMPS) if (s.x === l.x && s.z === l.z && l.i > last) last = l.i; return last; };
  const authorsOf = (r, touched) => touched.map(key => r.blocks.get(key)?.by).filter(Boolean);
  /** How far along each step is, for the colour: on the rails their number, in a gap it goes on counting up to where they begin again. */
  function pathOf(steps) {
    let s = 0;
    return steps.map(p => {
      const c = wayAt(p.x, p.z);
      s = c ? c.s : Math.min(s + 1, (BEGINS.find(b => b > s) ?? s + 2) - 1);
      return [p.x, p.h / 2, p.z, p.t, s];
    });
  }
  /** Tells everybody the way and sets the clock for its end. */
  function follow(r, res) {
    const { run } = r, path = pathOf(res.steps), last = res.steps.at(-1);
    run.result = res; run.path = path;
    run.stop?.();
    run.stop = r.room.after(Math.max(1, run.startAt + last.t * 1000 + AFTER_MS - k.now()), run.finish);
    tell(r, { startAt: run.startAt, path, end: res.end, why: res.why, at: res.at, gap: gapOver(res.at[0], res.at[2])?.n ?? 0, say: '', dir: last.dir });
  }

  function pull(r, player, gap) {
    if (r.run) k.fail(SAY.rolling);
    const whole = rollFrom(r, 0), reach = lampOn(whole.steps);
    let lamp = r.home && whole.end === 'home' ? 0 : Math.min(r.lamp, reach);
    if (gap > 1) {
      lamp = GAPS[gap - 1].lamp;
      if (reach < lamp) {
        const missing = GAPS.find(g => g.lamp >= reach && g.lamp < lamp) ?? GAPS[0];
        k.fail(`The coin does not get this far yet. It stops at the ${NTH[missing.n]} gap, so that one comes first.`);
      }
    }
    r.runs++; r.fresh = false;
    // Whoever built what lies before that lamp has a part in this run as well: the whole way has just been tried.
    r.run = { startAt: k.now() + LEAD_MS, by: player.id, before: new Set(lamp ? authorsOf(r, whole.touched) : []), finish: () => finish(r) };
    follow(r, rollFrom(r, lamp));
    return { run: r.runs };
  }

  /** Blocks changed while it rolls. What it has not reached yet is thought over again, so a floor in the last second still saves it. */
  function again(r) {
    const { run } = r, passed = (k.now() - run.startAt) / 1000 + AHEAD_S, { steps } = run.result, i = steps.findIndex(s => s.t >= passed);
    if (i < 0) return;
    const rest = rollFrom(r, 0, steps[i]);
    rest.steps = [...steps.slice(0, i), ...rest.steps];
    rest.touched = [...new Set(rest.steps.flatMap(s => s.on))];
    follow(r, rest);
  }

  function finish(r) {
    const { run, room } = r, res = run.result, end = run.path.at(-1);
    r.run = null;
    r.front = Math.max(r.front, end[4]);
    r.lamp = Math.max(r.lamp, lampOn(res.steps));
    // What was wrong is measured only now that everybody has seen it: a run that has just begun tells nobody how it will end.
    if (res.end !== 'home') { save(r); tell(r, { say: sentence(res, key => r.blocks.has(key)) }); return; }

    r.home = true;
    const own = new Set([...r.blocks.values()].map(b => b.by)), hands = new Set([...run.before, ...authorsOf(r, res.touched)]);
    for (const p of room.players.values()) if (own.has(p.id)) hands.add(p.id);
    for (const id of hands) if (nameOf(id) && !r.names.includes(id)) r.names.push(id);
    save(r);
    sign(r);
    tell(r);
    r.give?.();
    // First the marquee, then the quarter: nobody shall read two things at once.
    const stop = room.after(AWARD_MS, () => r.give?.());
    r.give = () => { r.give = null; stop?.(); thank(r, hands); };
  }
  function award(ids) { for (const id of ids) if (nameOf(id) && !engine.has(id, 'craft')) try { engine.award(id, 'craft'); } catch (err) { k.log.error('The quarter of Craft could not be given:', err); } }
  function thank({ room }, hands) {
    award(hands);
    for (const p of room.players.values()) if (!hands.has(p.id) && !engine.has(p.id, 'craft')) p.send('notice', { text: 'The coin is home without a block of yours. Start building, put one into a frame and pull the lever: then the quarter is yours too.', kind: 'info' });
  }

  // ── who may build where ─────────────────────────────────────────────────
  /** null, or the sentence why these cells stay as they are. */
  function judge(r, cells) {
    let more = 0;
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], key = `${x},${y},${z}`;
      if (r.hers.has(key)) return SAY.hers;
      if (!gapAt(x, y, z)) return SAY.frame;
      if (cells[i + 3] && !r.blocks.has(key)) more++;
    }
    return more && r.blocks.size + more > MOST_BLOCKS ? SAY.many : null;
  }
  k.worlds.guard(({ world, action, detail }) => {
    if (action !== 'build' || !world.system || world.slug !== SLUG.unfinished) return undefined;
    if (!detail) return SAY.frame;
    if (!detail.cells) return detail.prop || detail.props || detail.patch ? SAY.things : undefined;       // the bare question: may somebody build, and fly, here at all
    const r = roundOf(detail.room);
    return (r ? judge(r, detail.cells) : SAY.main) ?? undefined;
  });
  k.net.use((ctx, type) => { if (NOT_HERE.includes(type) && ctx.room && hunt.inWorld(ctx.room, SLUG.unfinished)) k.fail(SAY.frame); });

  // ── what happens in the room ────────────────────────────────────────────
  rounds.only(SLUG.unfinished, { prefix: PREFIX, title: 'the Unfinished World' });
  k.bus.on('room:open', ({ room }) => { if (hunt.inWorld(room, SLUG.unfinished) && rounds.isRound(room, PREFIX)) open(room); });
  k.bus.on('room:close', ({ room }) => { const r = roundOf(room); if (r?.stopSave) save(r); r?.give?.(); });
  k.bus.on('edit', ({ room, userId, cells }) => {
    const r = roundOf(room);
    if (!r?.ready) return;
    let more = false;
    for (let i = 0; i < cells.length; i += 4) {
      const key = `${cells[i]},${cells[i + 1]},${cells[i + 2]}`;
      if (!gapAt(cells[i], cells[i + 1], cells[i + 2]) || r.hers.has(key)) continue;
      if (cells[i + 3]) r.blocks.set(key, { cell: cells[i + 3], by: userId ?? null }); else r.blocks.delete(key);
      more = true;
    }
    saveSoon(r);
    if (r.run) again(r);
    else if (more && r.last.say) tell(r, { say: '' });          // that was about how it used to be, and whoever comes back reads it, too
  });

  k.props.handle(THING.lever, { use(room, prop, player) {
    const r = roundOf(room) ?? k.fail(SAY.main);
    if (!canBuild() && !r.home) player.send('notice', { text: SAY.build, kind: 'warn' });
    return pull(r, player, prop.data.gap);
  } });
  // With { ask: true } it only says what would go, for the question before it: `all` of them, how many of these are from `friends`, how many of `others` stay.
  k.props.handle(THING.broom, { use(room, prop, player, payload) {
    const r = roundOf(room) ?? k.fail(SAY.main), cells = [];
    if (r.run) k.fail(SAY.rolling);
    let others = 0, friends = 0;
    for (const [key, b] of r.blocks) {
      const [x, y, z] = key.split(',').map(Number);
      if (gapAt(x, y, z)?.n !== prop.data.gap) continue;
      if (b.by !== player.id && player.id !== r.owner) { others++; continue; }
      cells.push(x, y, z, 0);
      if (b.by !== player.id) friends++;
    }
    if (!cells.length) k.fail(others ? 'Nothing in this frame is yours. Whoever built it can take it away.' : 'This frame is empty already.');
    const all = cells.length / 4;
    if (payload?.ask) return { taken: 0, all, friends, others };
    room.edit(cells, { by: player.id, save: false });
    return { taken: all };
  } });

  // ── the page in the journal ─────────────────────────────────────────────
  /** The gap somebody is working on, 1 to 3; 0 when they have never pulled the lever. */
  const gapOf = note => (note ? 1 + GAPS.filter(g => g.n < 3 && LAMPS[note.lamp ?? 0]?.i > g.lamp).length : 0);
  const HINTS = ['A coin needs a floor under it, and nothing else.', 'When something stands in its way it turns to the side that is free.', 'A fall of three blocks does it no harm.'];
  trials.set('craft', {
    riddle: 'One world she never finished. She left the hole on purpose.',
    missing: () => (canBuild() ? null : SAY.build),
    hints: userId => HINTS.slice(0, gapOf(noteOf(userId))),
    next(userId) {
      const gap = gapOf(noteOf(userId)), go = { world: SLUG.unfinished, label: 'The Unfinished World' };
      return gap ? { text: `In the Unfinished World a coin still stops at the ${NTH[gap]} gap.`, go } : { text: 'Ida left a world with a hole in it. A coin is waiting there for somebody who can build.', go };
    },
  });
  return {};
}
