// The telephone on the terrace rings for whoever has not picked it up. It never talks over anything: a title, a panel, a sign, a scene. Owner: W13.5.
import { CITY, PROP } from '../../shared/ids.js';
import { SOUND } from './sounds.js';

const HEARD = 14, LEVEL = 5;           // metres around it, and above or below it
const FIRST_MS = 2000;                 // after somebody has come near
const BELL_MS = 1500, BETWEEN_MS = 450, PAUSE_MS = 6000;      // two rings, then a rest
const SOFTER = 0.86, SOFTEST = 0.34;   // each time a little quieter, but never silent
const SIGN = 1.62;                     // metres above the ground: the tip of the sign over the telephone
const LOOK_MS = 200;
const LONG_MS = 8 * 60000;             // so long in the city without it, in one piece or not, and it can be heard everywhere, once
const FAR = 0.3;                       // how loud it is then
const SAVE_MS = 10000;

export function createRing(hunt, voice) {
  const { app } = hunt, { player } = app;
  let since = 0, ringingAt = -1e9, round = 0, sign = null, timer = 0, second = 0, looked = 0, spent = null, savedAt = 0;

  const now = () => performance.now();
  const heard = () => hunt.page === null || hunt.page.traces.some(t => t.id === 'first');     // before the first page nobody knows: silence
  /** Nothing else has the screen or the ear of the player. */
  const free = () => app.store.get('mode') === 'play' && !app.travel.busy && !app.ui.anyOpen() && !app.ui.root.classList.contains('has-banner') && !app.ui.root.classList.contains('cinema') && !voice.speaking;
  const machine = () => app.props.all(PROP.machine).find(p => p.data.trace === 'first') ?? null;

  // ── the bell ────────────────────────────────────────────────────────────
  function say() {
    // The setting "everything" writes sounds down by itself. For all others it is said here: one has to know it without hearing it.
    if (round < 2 && app.settings.get('shell.captions') === 'speech') app.tryUse('shell')?.caption?.('A telephone rings', { who: '', ms: 3600 });
  }
  function bell(volume, at) { ringingAt = now(); app.audio.play(SOUND.ring, at ? { at, volume } : { volume }); }
  function ring(volume, at) {
    bell(volume, at);
    clearTimeout(second);
    second = setTimeout(() => { if (free() && !heard()) bell(volume, at); }, BELL_MS + BETWEEN_MS);
    say();
    round++;
  }
  function quiet() { sign?.(); sign = null; since = 0; timer = 0; clearTimeout(second); }

  function near(p, t) {
    if (!since) { since = t; timer = t + (round ? 900 : FIRST_MS); return; }
    if (t < timer) return;
    sign ??= app.tryUse('shell')?.marker?.({ id: 'hunt.ringing', at: [p.x, p.y + SIGN, p.z], label: 'Ringing', kind: 'place' }) ?? (() => {});
    ring(Math.max(SOFTEST, SOFTER ** round), [p.x, p.y + 1.1, p.z]);
    timer = t + BELL_MS * 2 + BETWEEN_MS + PAUSE_MS;
  }

  // ── whoever walked past it ──────────────────────────────────────────────
  const key = () => `hunt.unheard.${app.store.get('me')?.id ?? ''}`;
  const read = () => { try { return Number(localStorage.getItem(key())) || 0; } catch { return 0; } };
  const write = v => { try { if (v === null) localStorage.removeItem(key()); else localStorage.setItem(key(), String(Math.round(v))); } catch { /* a private window forgets: then it counts from the beginning */ } };
  function wait(ms, t) {
    spent ??= read();
    if (spent < 0) return;                                          // it has been said
    spent += ms;
    if (spent >= LONG_MS) {
      ring(FAR, null);
      app.tryUse('shell')?.hint?.('hunt.ringing', 'Something is still ringing on the terrace.', { once: true });
      spent = -1; write(-1);
    } else if (t - savedAt > SAVE_MS) { savedAt = t; write(spent); }
  }

  app.engine.onUpdate(() => {
    const t = now();
    if (t - looked < LOOK_MS) return;
    const passed = Math.min(1000, t - looked);
    looked = t;
    if (!hunt.inWorld(CITY) || heard()) { if (sign || since) quiet(); if (spent !== null && spent >= 0 && hunt.page && heard()) { write(null); spent = null; } return; }
    if (!free()) { if (sign || since) quiet(); return; }
    const p = machine();
    wait(passed, t);
    if (p && Math.hypot(p.x - player.x, p.z - player.z) < HEARD && Math.abs(p.y - player.y) < LEVEL) near(p, t); else if (sign || since) quiet();
  }, 600);
  app.bus.on('world:leave', () => { quiet(); round = 0; if (spent > 0) write(spent); });

  return {
    /** Is the bell striking in this moment? The telephone jumps with it. */
    striking: prop => prop.data.trace === 'first' && now() - ringingAt < BELL_MS * 0.66,
    quiet,
  };
}
