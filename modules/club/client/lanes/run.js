// One song being played: which note a finger meant, what it sounds like, and what the server is told about it.
import { CLOSE_MS, SLACK_MS, chart, heldPart, tally } from '../../shared/chart.js';
import { MSG } from '../../shared/ids.js';
import { grade } from '../../shared/beat.js';
import { NOTE } from './bed.js';
import { DULL, sound } from './voice.js';

const SEND_MS = 180;                   // how often the server hears about hits
const FLASH = { perfect: 1, good: 0.7, close: 0.4 };

/**
 * o: { id, song, level, run, startAt, shift (ms the player hears or presses late), bed }.
 * on: { hit(lane, grade, off), miss(lane), score(tally), held(lane, on) }.
 */
export function createRun(club, o, on) {
  const { app } = club, c = chart(o.song, o.level), { notes, song } = c, offs = new Array(notes.length).fill(NaN), held = new Array(notes.length).fill(0);
  const byLane = [0, 1, 2, 3].map(l => notes.map((n, i) => (n.lane === l ? i : -1)).filter(i => i >= 0)), next = [0, 0, 0, 0];       // the first note of a lane that is still open
  const holding = [null, null, null, null];       // { i, stop } while a long note is held
  let queue = [], sentAt = 0, dirty = false, over = false;

  const tenth = off => Math.round(off * 10) / 10;        // what is counted here is exactly what the server is told
  const songAt = serverMs => serverMs - o.startAt - o.shift;
  function tell(index, off, at) { queue.push([index, off, at]); }

  /** Sends what has happened by now. A hit a little ahead of the clock waits, or the server would not believe it. */
  function flush(now) {
    sentAt = now;
    const ready = queue.filter(q => o.startAt + q[2] <= now + 60);
    if (!ready.length) return;
    queue = queue.filter(q => !ready.includes(q));
    for (let i = 0; i < ready.length; i += 40) app.net.request(MSG.hits, { id: o.id, run: o.run, notes: ready.slice(i, i + 40).map(q => [q[0], q[1]]) }).catch(err => app.log.debug('the server did not take some hits:', err.message));
  }

  function letGo(lane, ms, early) {
    const h = holding[lane];
    if (!h) return;
    holding[lane] = null;
    const n = notes[h.i], off = early ? tenth(Math.max(-n.hold, Math.min(0, ms - n.ms - n.hold))) : 0;
    held[h.i] = heldPart(n, off);
    if (off < -SLACK_MS) h.stop();                 // cut short, and one hears it
    tell(-1 - h.i, off, n.ms + n.hold + off);
    o.bed.state(h.i, NOTE.gone);
    on.held(lane, false);
    dirty = true;
  }

  const api = {
    c, song, offs, held,
    /** at: server ms of the press, as exactly as the browser knows it. */
    press(lane, at) {
      if (over) return;
      o.bed.press(lane, true);
      letGo(lane, songAt(at), true);
      const ms = songAt(at), list = byLane[lane];
      let best = -1, gap = CLOSE_MS + 0.001;
      for (let k = next[lane]; k < list.length; k++) {
        const i = list[k], d = Math.abs(ms - notes[i].ms);
        if (notes[i].ms - ms > CLOSE_MS) break;
        if (offs[i] !== offs[i] && d < gap) { gap = d; best = i; }
      }
      if (best < 0) { app.audio.play(DULL, { rate: 0.9 + lane * 0.08 }); return; }
      const n = notes[best], off = tenth(ms - n.ms), g = grade(off);
      offs[best] = off;
      tell(best, off, n.ms + off);
      // A hit that comes early sounds on its beat, a late one at once. The clock of the song is what one hears, so the shift goes back on.
      const stop = sound(app, song, n, Math.max(o.startAt + n.ms, app.net.now()), g.id === 'close' ? 0.75 : 1);
      if (n.hold) { holding[lane] = { i: best, stop }; o.bed.state(best, NOTE.held); on.held(lane, true); } else o.bed.state(best, NOTE.gone);
      o.bed.flash(lane, club.flashes() ? FLASH[g.id] : 0.3);
      on.hit(lane, g, off);
      dirty = true;
    },
    release(lane, at) {
      o.bed.press(lane, false);
      if (!over) letGo(lane, songAt(at), true);
    },
    /** Every frame. now: server ms. */
    tick(now) {
      if (over) return;
      const ms = songAt(now);
      for (let lane = 0; lane < 4; lane++) {
        const h = holding[lane];
        if (h && ms >= notes[h.i].ms + notes[h.i].hold) letGo(lane, ms, false);
        const list = byLane[lane];
        while (next[lane] < list.length && notes[list[next[lane]]].ms + CLOSE_MS < ms) {
          const i = list[next[lane]++];
          if (offs[i] === offs[i]) continue;
          o.bed.state(i, NOTE.missed);
          on.miss(lane);
          dirty = true;
        }
      }
      if (dirty) { dirty = false; on.score(tally(c, offs, held, ms)); }
      if (now - sentAt > SEND_MS) flush(now);
    },
    /** The last words to the server, then nothing any more. */
    end() {
      if (over) return;
      for (let lane = 0; lane < 4; lane++) { o.bed.press(lane, false); if (holding[lane]) { holding[lane].stop(); holding[lane] = null; } }
      over = true;
    },
    progress: now => Math.max(0, Math.min(1, (now - o.startAt) / song.ms)),
  };
  return api;
}
