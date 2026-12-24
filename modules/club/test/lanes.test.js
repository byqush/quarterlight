// The lanes: the songs keep to the music, and the server believes nobody.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { CHART, CLOSE_MS, LATE_MS, SONGS, STEPS, barsOf, chart, tally, tuneOf } from '../shared/chart.js';
import { MSG, PROP, STATE } from '../shared/ids.js';
import { mark, sheet } from '../server/lanes.js';
import { measure } from '../client/lanes/tap.js';

const all = fn => { for (const s of SONGS) for (const level of CHART.levels) fn(chart(s.id, level), `${s.id}, ${level}`); };

// ── the songs ─────────────────────────────────────────────────────────────
test('there are at least three songs of 60 to 90 seconds, and every bar of them is written out', () => {
  assert.ok(SONGS.length >= 3); assert.equal(CHART.levels.length, 3);
  for (const s of SONGS) {
    assert.ok(s.ms >= 60000 && s.ms <= 90000, `${s.id}: ${s.ms} ms`);
    assert.equal(barsOf(s).length, s.bars);
    assert.ok(s.hook >= 0 && s.hook < s.bars);
  }
});

test('notes stand on musical positions, neither too many nor too few, and never too close in one lane', () => {
  all((c, name) => {
    const { notes, song } = c, seconds = (notes.at(-1).ms - notes[0].ms) / 1000, last = [-1e9, -1e9, -1e9, -1e9];
    assert.ok(notes.length / seconds >= 0.7 && notes.length / seconds <= 6, `${name}: ${notes.length / seconds} a second`);
    let before = 0;
    for (const n of notes) {
      assert.ok(Number.isInteger(n.beat * STEPS), `${name}: beat ${n.beat}`); assert.ok(n.beat >= before); before = n.beat;
      assert.ok(Math.abs(n.ms - n.beat * song.beatMs) < 0.01);
      assert.ok(Number.isInteger(n.lane) && n.lane >= 0 && n.lane <= 3);
      assert.ok(n.ms - last[n.lane] >= 150 - 0.01, `${name}: beat ${n.beat} comes ${n.ms - last[n.lane]} ms after the one before in lane ${n.lane}`);
      last[n.lane] = n.ms + n.hold;
      const four = notes.filter(o => o.ms >= n.ms && o.ms < n.ms + 4000).length;
      assert.ok(four <= 24, `${name}: ${four} notes in the four seconds from beat ${n.beat}`);
    }
    assert.ok(new Set(notes.map(n => n.lane)).size === 4, `${name} uses every lane`);
    assert.ok(notes.some(n => n.hold), `${name} has notes to hold`);
    assert.ok(song.ms - notes.at(-1).ms - notes.at(-1).hold >= LATE_MS - 0.01, `${name}: the last hit has time to arrive`);
  });
});

test('every level carries the whole tune, and harder ones have more to do', () => {
  for (const s of SONGS) {
    const sizes = CHART.levels.map(level => {
      const c = chart(s.id, level), carried = c.notes.filter(n => !n.extra).reduce((sum, n) => sum + n.tune.length, 0);
      assert.equal(carried, tuneOf(s).length, `${s.id}, ${level}`);
      return c.notes.length;
    });
    assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2], sizes.join());
  }
});

test('phrases come back: the same section is the same notes in the same lanes', () => {
  for (const s of SONGS) for (const level of CHART.levels) {
    const { notes } = chart(s.id, level), width = s.beats, bars = barsOf(s), seen = new Map(), turns = new Map();
    bars.forEach((b, i) => { if (b.bar === 0) turns.set(b.turn, { name: b.name, from: i, of: b.of }); });
    for (const { name, from, of } of turns.values()) {
      const text = notes.filter(n => n.beat >= from * width && n.beat < (from + of) * width).slice(0, -2).map((n, i) => `${n.beat - from * width}:${i ? n.lane : 0}`).join();      // its ends may lean towards the neighbours
      if (seen.has(name)) assert.equal(text, seen.get(name), `${s.id}, ${level}, section ${name}`); else seen.set(name, text);
    }
    assert.ok(seen.size < turns.size, `${s.id} repeats something`);
  }
});

// ── counting ──────────────────────────────────────────────────────────────
const played = (c, off, held = 1) => ({ offs: c.notes.map(() => off), held: c.notes.map(() => held) });

test('a perfect run is worth the top of its level, a worse one less, silence nothing', () => {
  all((c, name) => {
    const best = played(c, 0), late = played(c, 70), none = played(c, NaN);
    const r = tally(c, best.offs, best.held, Infinity);
    assert.equal(r.score, c.level.top, name); assert.equal(r.longest, c.notes.length); assert.equal(r.part, 1);
    const l = tally(c, late.offs, late.held, Infinity);
    assert.ok(l.score > 0 && l.score < r.score); assert.equal(l.counts.good, c.notes.length);
    assert.equal(tally(c, none.offs, none.held, Infinity).score, 0);
    assert.ok(tally(c, best.offs, best.held.map(() => 0), Infinity).score < r.score, 'letting go costs something');
  });
});

test('a streak breaks where a note was missed, and only once its time has passed', () => {
  const c = chart('first-coin', 'easy'), p = played(c, 0);
  for (let i = 6; i < c.notes.length; i++) p.offs[i] = NaN;
  assert.equal(tally(c, p.offs, p.held, c.notes[6].ms).streak, 6);
  assert.equal(tally(c, p.offs, p.held, c.notes[6].ms + CLOSE_MS + 1).streak, 0);
});

test('a sheet takes a note once, near its time, and a release only after its hit', () => {
  const c = chart('first-coin', 'easy'), s = sheet(c), i = c.notes.findIndex(n => n.hold), n = c.notes[i];
  assert.equal(mark(c, s, 0, 0, c.notes[0].ms - 400), false, 'before its time');
  assert.equal(mark(c, s, 0, 0, c.notes[0].ms + LATE_MS + 50), false, 'long after it');
  assert.equal(mark(c, s, 0, CLOSE_MS + 1, c.notes[0].ms + 200), false, 'not near the note');
  assert.equal(mark(c, s, 0, 12, c.notes[0].ms + 60), true);
  assert.equal(mark(c, s, 0, 0, c.notes[0].ms + 70), false, 'twice');
  assert.equal(mark(c, s, c.notes.length, 0, 5000), false, 'a note that does not exist'); assert.equal(mark(c, s, 0.5, 0, 5000), false);
  assert.equal(mark(c, s, -1 - i, 0, n.ms + n.hold), false, 'nothing is held yet');
  assert.equal(mark(c, s, i, 0, n.ms), true);
  assert.equal(mark(c, s, -1 - i, 0, n.ms + 100), false, 'held to the end before the end');
  assert.equal(mark(c, s, -1 - i, -n.hold / 2, n.ms + n.hold / 2), true);
  assert.ok(Math.abs(s.held[i] - 0.5) < 0.01); assert.equal(mark(c, s, -1 - i, 0, n.ms + n.hold), false, 'let go twice');
});

// ── tapping along ─────────────────────────────────────────────────────────
test('the timing page finds a constant delay under human wobble', () => {
  let seed = 7;
  const wobble = () => { seed = seed * 16807 % 2147483647; return (seed / 2147483647 - 0.5) * 50; };
  const taps = Array.from({ length: 20 }, () => 80 + wobble());
  taps[4] = -240; taps[11] = 300;                                    // a sneeze and a slip
  const r = measure(taps);
  assert.ok(r.steady && Math.abs(r.ms - 80) <= 10, JSON.stringify(r));
  assert.equal(measure([10, -200, 180, -90, 250, 0, -260, 120, 220, -150]).steady, false);
  assert.equal(measure([80, 80]), null);
});

// ── the real server ───────────────────────────────────────────────────────
const sit = (s, c, table, dz = 1.3) => { const p = s.kernel.rooms.playerOf(c.me.id), k = Math.cos(table.yaw), n = Math.sin(table.yaw); p.teleport(table.x + n * dz, table.y, table.z + k * dz); };

test('one song for two: from sitting down to the result', async () => {
  const s = await server({ only: ['core', 'club'] });
  try {
    const [ann, bob, cid] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' }), await s.client({ name: 'Cid' })];
    for (const c of [ann, bob, cid]) await c.enter('float');
    const room = s.kernel.rooms.playerOf(ann.me.id).room, tables = room.props.all(PROP.lanes);
    assert.equal(tables.length, 2, 'two tables at the marks of the Float');
    const [table] = tables, id = table.id, key = STATE.lanes(id), choice = { id, song: 'first-coin', level: 'steady' }, state = () => room.state.get(key);
    const t = () => room.data.club.lanes.get(id);

    s.kernel.rooms.playerOf(ann.me.id).teleport(table.x + 20, table.y, table.z);
    await assert.rejects(ann.request(MSG.open, choice), /closer/);
    assert.equal(state(), undefined, 'nobody sits there, so there is nothing to see');
    await assert.rejects(ann.request(MSG.ready, { id }), /not at this table/);
    await assert.rejects(ann.request(MSG.open, { ...choice, song: 'nothing' }));

    sit(s, ann, table); sit(s, bob, table, -1.3); sit(s, cid, table);
    const a = await ann.request(MSG.open, choice), b = await bob.request(MSG.open, { ...choice, song: 'rain', level: 'easy' });
    assert.equal(a.side, 0); assert.equal(b.side, 1, 'he stands opposite');
    assert.equal(b.song, 'first-coin', 'the second one comes to the song that is there'); assert.equal(b.players[1].level, 'easy');
    await assert.rejects(cid.request(MSG.open, choice), /taken/);

    await ann.request(MSG.ready, { id });
    assert.equal(state().phase, 'choose', 'one of two is not enough');
    const asked = Date.now();
    await bob.request(MSG.ready, { id });
    const starts = await Promise.all([ann, bob].map(c => c.next('state', d => d.key === key && d.value?.phase === 'play')));
    assert.equal(starts[0].value.startAt, starts[1].value.startAt, 'both hear the first beat at the same server time');
    const { run, startAt } = starts[0].value;
    assert.ok(startAt - asked > 3000 && startAt - asked < 5000);
    await assert.rejects(cid.request(MSG.open, choice), /middle of a song/);

    const c = chart('first-coin', 'steady'), hits = (who, notes, r = run) => who.request(MSG.hits, { id, run: r, notes });
    assert.deepEqual(await hits(ann, [[0, 0], [1, 0], [2, 0]]), { taken: 0 }, 'before their time');
    await assert.rejects(hits(ann, [[0, 0]], run + 1), /over/);
    await assert.rejects(hits(cid, [[0, 0]]), /not at this table/);

    t().startAt = s.kernel.now() - c.notes[7].ms - 100;                                 // as if the song had come this far
    assert.deepEqual(await hits(ann, [[7, 10], [7, 0], [6, 0], [0, 0], [40, 0]]), { taken: 2 }, 'the one of now and the one just before, once each');
    await sleep(600);
    assert.ok(state().players[0].score > 0, 'the room sees the score while the song runs'); assert.equal(state().players[1].score, 0);
    const seat = t().seats[0], now = tally(c, seat.sheet.offs, seat.sheet.held.map(v => v || 0), s.kernel.now() - t().startAt - LATE_MS);
    assert.equal(seat.score, now.score);

    t().endAt = s.kernel.now() + 50;
    const [ra, rb] = await Promise.all([ann.next(MSG.result), bob.next(MSG.result)]);
    assert.equal(ra.run, run); assert.equal(ra.counts.perfect, 2); assert.equal(ra.full, false); assert.equal(ra.rank, 1); assert.equal(ra.best, true);
    assert.deepEqual(ra.rival, { name: 'Bob', score: 0, level: 'easy' }); assert.equal(rb.rival.score, ra.score); assert.equal(rb.best, false);
    assert.equal(s.kernel.scores.top('club:first-coin-steady')[0].score, ra.score);
    await assert.rejects(hits(ann, [[8, 0]]), /over/);
    assert.equal(state().phase, 'choose');
    assert.deepEqual(state().players.map(p => p.played), [true, true], 'the sign shows a nought too, to whoever hit nothing');

    const next = await ann.request(MSG.open, choice);
    assert.equal(next.mine['first-coin|steady'], ra.score); assert.equal(next.top[0].name, 'Ann');
    await ann.request(MSG.ready, { id }); await bob.request(MSG.ready, { id });
    await sleep(60);
    assert.ok(state().run > run, 'a run never has the number of another one');

    await bob.request(MSG.leave, { id });
    assert.equal(state().players[1].gone, true, 'the song goes on for the other one'); assert.equal(state().phase, 'play');
    s.kernel.rooms.playerOf(ann.me.id).teleport(table.x + 15, table.y, table.z);
    await sleep(500);
    assert.equal(state(), undefined, 'both have left, the table is empty');

    sit(s, cid, table);
    await cid.request(MSG.open, choice);
    await cid.close();
    await sleep(3600);
    assert.equal(state(), undefined, 'a lost line gives the place free');

    sit(s, ann, table);
    await ann.request(MSG.open, choice);
    room.props.remove(id);
    assert.equal(state(), undefined); assert.equal(room.data.club.lanes.size, 0);
    await assert.rejects(ann.request(MSG.open, choice), /no longer there/);
  } finally { await s.stop(); }
});

test('a whole run in real order counts as much as the browser shows, and pays once', async () => {
  const s = await server({ only: ['core', 'club', 'economy'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('float');
    const room = s.kernel.rooms.playerOf(ann.me.id).room, [, table] = room.props.all(PROP.lanes), { id } = table, c = chart('rain', 'easy');
    sit(s, ann, table);
    await ann.request(MSG.open, { id, song: 'rain', level: 'easy' });
    await ann.request(MSG.ready, { id });
    const t = room.data.club.lanes.get(id), mine = played(c, 0);
    // The song is wound forward from note to note; every note arrives 80 ms after it was hit.
    for (let i = 0; i < c.notes.length; i += 30) {
      const some = c.notes.slice(i, i + 30), notes = [];
      some.forEach((n, j) => { const off = (i + j) * 37 % 101 - 50; mine.offs[i + j] = Math.abs(off) > 48 ? NaN : off; });
      for (let j = i; j < i + some.length; j++) {
        t.startAt = s.kernel.now() - c.notes[j].ms - 80; t.endAt = t.startAt + c.song.ms;
        if (!Number.isNaN(mine.offs[j])) notes.push([j, mine.offs[j]]);
        if (notes.length) await ann.request(MSG.hits, { id, run: t.run, notes: notes.splice(0) }).catch(err => { if (!/fast|slow/i.test(err.message)) throw err; });
        const n = c.notes[j];
        if (n.hold && !Number.isNaN(mine.offs[j])) { t.startAt = s.kernel.now() - n.ms - n.hold - 20; await ann.request(MSG.hits, { id, run: t.run, notes: [[-1 - j, 0]] }); }
        await sleep(85);
      }
    }
    t.endAt = s.kernel.now();
    const r = await ann.next(MSG.result, null, 5000), own = tally(c, mine.offs, mine.held, Infinity);
    assert.equal(r.score, own.score); assert.deepEqual(r.counts, own.counts); assert.equal(r.streak, own.longest);
    assert.ok(r.coins > 0 && r.coins <= 6, `${r.coins} coins`);
  } finally { await s.stop(); }
});
