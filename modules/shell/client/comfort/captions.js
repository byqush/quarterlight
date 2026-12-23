// Captions: what people say, and what can be heard, in words. A line for a sound carries an arrow that points to where it comes from
// and turns with the player. Sounds are noticed where they are asked for, not where they are played, so a muted game tells just as much.
import { HUD } from '../../shared/ids.js';

export const MAX_LINES = 3;
const SOUND_MS = 2600;
const REACH = 36;                  // metres; beyond this a sound is part of the city and no news
const SHARE = 0.7;                 // of the distance at which a sound fades out completely
const HERE = 1.5;                  // metres; closer than this there is no direction
const FAINT = 0.06;                // volume below which nobody would notice it
const TURN = Math.PI / 12;         // the arrow moves in steps, so it does not tremble

/**
 * Words for sounds of the kernel that mean something. Steps, clicks and the noises of the interface are left out: they only repeat what one does.
 * placed: only when the sound has a place in the world, because without one it is the player's own.
 */
export const SOUND_WORDS = {
  'coin:insert': 'A coin drops in', 'coin:many': 'Coins pour out', 'coin:one': { text: 'A coin clinks', placed: true },
  'door:open': 'A door opens', 'door:close': 'A door closes', 'portal:warp': 'The door pulls you through', 'portal:hum': 'A door hums',
  'marquee:ignite': 'A marquee lights up', 'neon:buzz': 'Neon buzzes', 'switch:flip': { text: 'A switch flips', placed: true }, 'tape:click': 'A tape clicks',
  'machine:loop': 'A machine is running', 'engine:loop': { text: 'An engine', placed: true }, 'move:splash': { text: 'A splash', placed: true },
  'game:success': 'A winning chime', 'game:fail': 'A losing tune', 'game:levelup': 'A rising fanfare', 'game:quarter': 'A quarter rings out',
  'count:beep': 'Beep', 'count:go': 'The start signal',
  'fight:hit': 'A blow lands', 'fight:hurt': { text: 'Somebody is hurt', placed: true }, 'fight:shield': 'A shield rings', 'fight:down': 'Somebody goes down',
  'crowd:cheer': 'The crowd cheers', 'far:horn': 'A horn, far away',
};

/** The words for a sound or '': its own caption first (an empty one keeps it silent), then the table. */
export function wordsFor(id, def, placed) {
  if (typeof def?.caption === 'string') return def.caption;
  const w = Object.hasOwn(SOUND_WORDS, id) ? SOUND_WORDS[id] : '';
  return typeof w === 'string' ? w : placed ? w.text : '';
}

/** How far away a sound may be and still get a line. */
export const reachOf = def => Math.min(REACH, (def?.far ?? 48) * SHARE);

/** How long a line stays: long enough to read it twice. */
export const readingTime = text => Math.min(12000, Math.max(2600, 1400 + text.length * 65));

/**
 * The lines on screen. A line that is already there is not said twice: it stays longer and counts. When there are too many, the oldest sound
 * makes room before anything that was spoken.
 */
export function createLines(max = MAX_LINES) {
  const list = [];
  return {
    list,
    /** line: { key, text, who, kind: 'speech' | 'sound', at, ms }. Returns the line that is shown, or null when it found no room. */
    add(line, now) {
      const same = list.find(l => l.key === line.key);
      if (same) { same.count++; same.at = line.at ?? null; same.until = Math.max(same.until, now + line.ms); return same; }
      const fresh = { ...line, at: line.at ?? null, count: 1, until: now + line.ms };
      list.push(fresh);
      while (list.length > max) { const i = list.findIndex(l => l.kind === 'sound'); list.splice(i < 0 ? 0 : i, 1); }
      return list.includes(fresh) ? fresh : null;
    },
    /** Takes away what has been there long enough. True when something went. */
    expire(now) {
      let gone = false;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].until <= now) { list.splice(i, 1); gone = true; }
      return gone;
    },
    clear() { list.length = 0; },
  };
}

/**
 * Where a point lies for somebody who looks along a camera: 0 straight ahead, positive to the right, up to half a turn behind, in radians.
 * m: the 16 numbers of the camera's world matrix.
 */
export function bearing(m, x, y, z) {
  const dx = x - m[12], dy = y - m[13], dz = z - m[14];
  // Level with the ground: looking up or down does not change what is left and right.
  const rx = m[0], rz = m[2], len = Math.hypot(rx, rz) || 1, right = (dx * rx + dz * rz) / len, ahead = (dx * rz - dz * rx) / len;
  return Math.abs(right) + Math.abs(ahead) < 1e-6 ? (dy < 0 ? Math.PI : 0) : Math.atan2(right, ahead);
}

/** The same in words, for a screen reader. */
export function side(angle) {
  const a = Math.abs(angle);
  return a < Math.PI / 4 ? 'ahead' : a > Math.PI * 3 / 4 ? 'behind you' : angle > 0 ? 'to the right' : 'to the left';
}

export function createCaptions({ app }) {
  const { h, icon } = app.ui, lines = createLines(), loops = new Set();
  let level = 'speech', box = null, aloud = null, part = null, frame = 0;

  // ── drawing ─────────────────────────────────────────────────────────────
  function lineEl(line) {
    const arrow = line.kind === 'sound' ? h('span.shell-cap-arrow', { hidden: !line.at, 'aria-hidden': 'true' }, icon('arrow-up')) : null;
    const count = h('span.shell-cap-count', { hidden: true });
    const el = h('p.shell-cap', { class: `is-${line.kind}` }, arrow, h('span', null, line.who ? h('b', null, line.who) : null, line.text), count);
    Object.assign(line, { el, arrow, countEl: count, turned: null });
    return el;
  }
  function draw() {
    if (!box) return;
    for (const line of lines.list) if (!line.el) lineEl(line);
    const want = lines.list.map(l => l.el);
    if (want.length !== box.children.length || want.some((el, i) => box.children[i] !== el)) box.replaceChildren(...want);
    for (const l of lines.list) if (l.kind === 'sound' && l.count > 1) { l.countEl.hidden = false; l.countEl.textContent = `×${l.count}`; }
    part?.show(want.length > 0);
    point();
  }
  function point() {
    const m = app.engine.camera.matrixWorld.elements;
    for (const line of lines.list) {
      if (!line.arrow) continue;
      const { at } = line, near = !at || Math.hypot(at[0] - m[12], at[1] - m[13], at[2] - m[14]) < HERE;
      const turned = near ? null : Math.round(bearing(m, at[0], at[1], at[2]) / TURN);
      if (turned === line.turned && line.arrow.hidden === near) continue;
      line.turned = turned;
      line.arrow.hidden = near;
      if (!near) line.arrow.style.transform = `rotate(${turned * 15}deg)`;
    }
  }

  function add(line) {
    if (lines.add(line, performance.now())) draw();
  }

  // ── speech ──────────────────────────────────────────────────────────────
  /** caption(text, { who, ms, at }): somebody says something. */
  function caption(text, { who = '', ms, at = null } = {}) {
    text = String(text ?? '').trim();
    who = String(who ?? '').trim();
    if (!text || level === 'off') return;
    add({ key: `speech|${who}|${text}`, kind: 'speech', who, text, at, ms: ms > 0 ? ms : readingTime(text) });
    if (aloud) aloud.textContent = who ? `${who}: ${text}` : text;
  }

  // ── sounds ──────────────────────────────────────────────────────────────
  const away = (x, y, z) => { const e = app.engine.camera.matrixWorld.elements; return Math.hypot(x - e[12], y - e[13], z - e[14]); };

  function heard(id, o) {
    if (level !== 'everything' || (o?.volume ?? 1) < FAINT) return;
    const mode = app.store.get('mode');
    if (mode === 'title' || mode === 'travel') return;
    const def = app.reg.sounds.get(id), text = wordsFor(id, def, Boolean(o?.at));
    if (!text) return;
    const at = o?.at ? [o.at[0], o.at[1], o.at[2]] : null;                 // callers use their arrays again
    if (at && away(...at) > reachOf(def)) return;
    add({ key: `sound|${text}`, kind: 'sound', who: '', text, at, ms: SOUND_MS });
  }

  /** A sound that goes on is news when it begins to be heard, and again when somebody comes back to it. */
  function listenToLoops() {
    for (const l of loops) {
      const def = app.reg.sounds.get(l.id), d = l.at ? away(...l.at) : 0, reach = reachOf(def);
      if (l.told) { if (l.volume < FAINT || d > reach * 1.25) l.told = false; continue; }
      if (l.volume < FAINT || d > reach) continue;
      l.told = true;
      heard(l.id, l);
    }
  }

  function guard(fn, ...args) { try { fn(...args); } catch (err) { app.log.error('A caption for a sound failed', err); } }      // the sound itself must still be heard

  /** Listens in on app.audio, once. Whoever plays a sound notices nothing. */
  function listenIn(audio) {
    const { play, loop } = audio;
    audio.play = (id, o) => { guard(heard, id, o); return play(id, o); };
    audio.loop = (id, o = {}) => {
      const inner = loop(id, o), l = { id, volume: o.volume ?? 1, at: o.at ? [...o.at] : null, told: false };
      if (wordsFor(id, app.reg.sounds.get(id), true)) loops.add(l);
      return {
        stop(ms) { loops.delete(l); inner.stop(ms); },
        set(next) {
          if (next.volume !== undefined) l.volume = next.volume;
          if (next.at) { l.at ??= [0, 0, 0]; l.at[0] = next.at[0]; l.at[1] = next.at[1]; l.at[2] = next.at[2]; }
          inner.set(next);
        },
      };
    };
  }

  // ── settings ────────────────────────────────────────────────────────────
  /** What the settings show under the size: two real lines, drawn by the same code. */
  function sample(el) {
    const inner = h('div.shell-caps');
    const show = () => {
      const want = [];
      if (level !== 'off') want.push(lineEl({ kind: 'speech', who: 'Ida', text: 'Not broken. Leave on.', count: 1 }));
      if (level === 'everything') { const line = { kind: 'sound', text: 'A door opens', at: [0, 0, 0], count: 1 }; want.push(lineEl(line)); line.arrow.style.transform = 'rotate(60deg)'; }
      inner.replaceChildren(...want.length ? want : [h('p.sub', null, 'Captions are off.')]);
    };
    const offs = [app.settings.on('shell.captions', () => show()), app.settings.on('shell.captionSize', v => size(inner, v), true)];
    show();
    el.append(inner);
    return () => { for (const off of offs) off(); };
  }
  const size = (el, v) => el.style.setProperty('--cap', v);

  app.settings.define('shell.captions', {
    label: 'Captions', group: 'Comfort', type: 'choice', default: 'speech', help: 'What people say, and what can be heard, in words. An arrow points to where a sound comes from.',
    options: [{ value: 'off', label: 'Off' }, { value: 'speech', label: 'Speech' }, { value: 'everything', label: 'Everything' }],
  });
  app.settings.define('shell.captionSize', {
    label: 'Size of the captions', group: 'Comfort', type: 'choice', default: 1, sample,
    options: [{ value: 0.9, label: 'Small' }, { value: 1, label: 'Normal' }, { value: 1.3, label: 'Large' }, { value: 1.65, label: 'Huge' }],
  });

  function start() {
    const [slot, order] = HUD.caption;
    app.settings.on('shell.captions', v => { level = v; if (v === 'off') lines.clear(); else if (v === 'speech') for (const l of [...lines.list]) if (l.kind === 'sound') lines.list.splice(lines.list.indexOf(l), 1); draw(); }, true);
    part = app.ui.hud({
      id: 'shell.captions', slot, order,
      mount(el) {
        // Only speech is read aloud to a screen reader: whoever uses one hears the sounds themselves.
        box = h('div.shell-caps', { 'aria-hidden': 'true' });
        aloud = h('p.sr-only', { role: 'status' });
        el.append(box, aloud);
        return app.settings.on('shell.captionSize', v => size(box, v), true);
      },
    });
    part.show(false);
    listenIn(app.audio);
    app.bus.on('world:leave', () => { lines.clear(); for (const l of loops) l.told = false; draw(); });
    app.engine.onUpdate(() => {
      if (++frame % 6) return;
      if (level === 'everything' && loops.size && frame % 30 === 0) listenToLoops();
      if (!lines.list.length) return;
      if (lines.expire(performance.now())) draw(); else point();
    }, 700);
  }

  return { caption, start };
}
