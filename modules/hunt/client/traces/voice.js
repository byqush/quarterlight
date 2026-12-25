// Somebody speaks on tape: a click, hiss, a murmur in the rhythm of the words, and every word as a caption at the moment it is said. Whoever hears nothing
// misses nothing. Owner: W13.5.
import { SOUND } from './sounds.js';
import { planOf } from './words.js';

const AFTER_MS = 1700;                 // a line stays that long after it was spoken: also the last word can be read
const LEAST_MS = 2600;
const TAIL_MS = 420;                   // of tape that goes on after the last word

export function createVoice(hunt) {
  const { app } = hunt;
  let running = null;

  /**
   * Replaces hunt.say: the same words, the same way to call it, and stop() really stops. after() runs when all of it was said and could be read. cut() runs instead
   * when something ended it before: another tape, a note that is held up, stop(), or the way into another world. So whoever waits for the end hears of every end.
   */
  hunt.say = (text, { who = 'Ida', ms = 1600 + text.length * 55, after = null, cut = null } = {}) => {
    running?.();
    const plan = planOf(String(text ?? ''), ms / 1000);
    if (!plan.lines.length) return () => {};
    const timers = [], hold = {}, shell = app.tryUse('shell');
    const later = (s, fn) => timers.push(setTimeout(fn, s * 1000));
    const pitch = who === 'Ida' ? 1 : 0.62 + (who.length * 7 % 5) * 0.06;       // somebody else sounds like somebody else

    app.audio.play('tape:click', { volume: 0.6 });
    const tape = app.audio.loop(SOUND.hiss);
    if (!shell?.caption) app.ui.toast(`${who}: ${text}`, { ms: Math.max(ms, plan.seconds * 1000 + AFTER_MS) });
    plan.lines.forEach(line => later(line.at, () => {
      shell?.caption?.(line.text, { who, ms: Math.max(LEAST_MS, line.seconds * 1000 + AFTER_MS) });
      app.audio.play(SOUND.voice, { text: line.text, speed: plan.speed, pitch, hold });
    }));
    later(plan.seconds + TAIL_MS / 1000, () => { app.audio.play('tape:click', { volume: 0.4 }); end(); if (after) setTimeout(after, AFTER_MS); });

    function stop() { if (end() && cut) setTimeout(cut, 0); }        // first whatever cut it off, then the answer to that
    function end() {
      if (running !== stop) return false;
      running = null;
      for (const t of timers) clearTimeout(t);
      hold.stop?.();
      tape.stop(160);
      return true;
    }
    running = stop;
    return stop;
  };
  app.bus.on('world:leave', () => running?.());
  return { get speaking() { return running !== null; }, hush: () => running?.() };
}
