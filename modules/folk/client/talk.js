// The conversation: a low card at the bottom of the picture, and above it the face of whoever speaks. Owner: W19.2.
// The server decides every word and every answer (server/talk/scenes.js); here they are shown, heard and picked: by click, finger, the keys 1 to 4 or a gamepad.
import { friendWord } from '../shared/ids.js';
import { personOf } from '../shared/people.js';
import { modelTab } from './talk/model-tab.js';

const BULBS = 10;                              // friendship as a row of bulbs, one for every tenth of the way
const SLOW = 500;                              // ms after which waiting for an answer is shown

// ── voices ────────────────────────────────────────────────────────────────
// Nobody speaks words: a few short notes in the pitch of the person. Which instrument somebody has fits their trade.
const VOICE = { ansel: 'click', wren: 'click', teodor: 'string', gus: 'string', lull: 'reed', tam: 'reed', pell: 'reed', fitch: 'reed', dot: 'bell', coco: 'bell' };          // everybody else hums
const TUNE = [0, 3, -2, 5, 2, 0, 7, -3];       // half tones around D

function defineVoices(app) {
  const note = (ctx, out, at, { type, f, long, gain, cut, bend = 1 }) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.linearRampToValueAtTime(f * bend, at + long);
    lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 1.2;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.014); g.gain.exponentialRampToValueAtTime(0.0008, at + long);
    o.connect(lp).connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.02);
  };
  const KINDS = {
    hum: { step: 0.105, make: (c, o, at, f) => { note(c, o, at, { type: 'triangle', f, long: 0.15, gain: 0.34, cut: 1100, bend: 1.03 }); note(c, o, at, { type: 'sine', f: f * 2.01, long: 0.09, gain: 0.09, cut: 2400 }); } },
    reed: { step: 0.11, make: (c, o, at, f) => { note(c, o, at, { type: 'sawtooth', f: f * 0.75, long: 0.13, gain: 0.2, cut: 900, bend: 0.97 }); note(c, o, at, { type: 'square', f: f * 0.752, long: 0.1, gain: 0.07, cut: 1300 }); } },
    string: { step: 0.13, make: (c, o, at, f) => { note(c, o, at, { type: 'sawtooth', f, long: 0.24, gain: 0.13, cut: 1700, bend: 1.01 }); note(c, o, at, { type: 'triangle', f: f * 1.005, long: 0.24, gain: 0.16, cut: 2200 }); } },
    bell: { step: 0.09, make: (c, o, at, f) => { note(c, o, at, { type: 'sine', f: f * 2, long: 0.2, gain: 0.2, cut: 5000 }); note(c, o, at, { type: 'sine', f: f * 5.4, long: 0.06, gain: 0.05, cut: 9000 }); } },
    click: { step: 0.075, make: (c, o, at, f) => { note(c, o, at, { type: 'square', f: f * 1.5, long: 0.028, gain: 0.2, cut: 3200, bend: 0.6 }); note(c, o, at, { type: 'triangle', f: f * 0.98, long: 0.07, gain: 0.2, cut: 1500 }); } },
  };
  // Three lengths, so that a short answer sounds short. An empty caption: the words are on the screen already.
  for (const [kind, { step, make }] of Object.entries(KINDS)) for (const [size, notes] of [['s', 2], ['m', 4], ['l', 6]]) {
    app.audio.define(`folk:voice-${kind}-${size}`, {
      bus: 'sfx', volume: 0.42, seconds: notes * step + 0.35, variants: 3, jitter: 0.02, near: 4, far: 24, caption: '',
      make(ctx, out, at) { let i = Math.floor(Math.random() * TUNE.length); for (let n = 0; n < notes; n++, i = (i + 1 + Math.floor(Math.random() * 3)) % TUNE.length) make(ctx, out, at + n * step * (0.9 + Math.random() * 0.25), 293.7 * 2 ** (TUNE[i] / 12)); },
    });
  }
  app.audio.define('folk:closer', {
    bus: 'ui', volume: 0.5, seconds: 1.3, caption: 'Bulbs light up',
    make(ctx, out, at) { [0, 4, 7, 12].forEach((n, i) => { const f = 587.3 * 2 ** (n / 12); note(ctx, out, at + i * 0.1, { type: 'sine', f, long: 0.7, gain: 0.2, cut: 6000 }); note(ctx, out, at + i * 0.1, { type: 'square', f: f / 2, long: 0.03, gain: 0.08, cut: 2600 }); }); },
  });
}
function speak(app, id, pose, text) {
  const size = text.length < 35 ? 's' : text.length < 90 ? 'm' : 'l';
  app.audio.play(`folk:voice-${VOICE[id] ?? 'hum'}-${size}`, { rate: personOf(id)?.pitch ?? 1, at: pose ? [pose.x, pose.y + 1.6, pose.z] : undefined });
}

// ── the lens ──────────────────────────────────────────────────────────────
// While somebody speaks the picture shows their face, over the own shoulder, in the part of the window the card leaves free. Where less movement is
// wanted it is a cut and nothing glides.
const FOV = 40, ARM = 2.35, LEAST = 1.25, GAP = 0.25, BODY = 0.75;
const ANGLES = [0.5, -0.5, 0.8, -0.8, 0.28, -0.28, 1.2, -1.2, 0, 1.6, -1.6];         // radians beside the own line of sight, best first
const LOOK_MS = 500;                           // how often a wall in the way is looked for

function createLens(folk) {
  const { app } = folk, { THREE } = app.engine, face = new THREE.Vector3(), spot = [0, 0, 0], dir = [0, 0, 0];
  let free = 0.6, off = null;

  /** The part of the window above the card. */
  function above(card) { const top = card.getBoundingClientRect().top; if (top > 0) free = Math.min(1, Math.max(0.2, top / innerHeight)); }

  function on(figure) {
    if (!figure) return () => {};
    let angle = ANGLES[0], arm = ARM, look = 0, first = true;
    const { pose } = figure, tall = () => (figure.avatar?.height ?? 1.8) - 0.17;
    const toMe = () => Math.atan2(app.player.x - pose.x, app.player.z - pose.z);
    /** Somebody who stands about between the camera and the face, or so close to the picture that the back of a head fills it: how far one can go before that. */
    function bodies(want) {
      let least = want;
      const test = (x, y, z) => {
        const dx = x - pose.x, dz = z - pose.z, along = dx * dir[0] + dz * dir[2];
        if (along > 0.2 && along < want + 0.5 && Math.abs(dx * dir[2] - dz * dir[0]) < BODY && Math.abs(y - pose.y) < 2) least = Math.min(least, Math.max(0, along - 0.6));
      };
      for (const f of folk.figures?.all() ?? []) if (f !== figure && f.pose.there !== undefined) test(f.pose.x, f.pose.y, f.pose.z);
      for (const p of app.players.all()) if (!p.me) test(p.x, p.y, p.z);
      return least;
    }
    /** How far a camera can stand off in this direction before something is in between. */
    function room(a, want) {
      const yaw = toMe() + a;
      dir[0] = Math.sin(yaw); dir[1] = 0.02; dir[2] = Math.cos(yaw);
      spot[0] = pose.x; spot[1] = pose.y + tall(); spot[2] = pose.z;
      const hit = app.physics.ray(spot, dir, want + GAP);
      return Math.min(bodies(want), hit ? Math.max(0, hit.t - GAP) : want);
    }
    function settle(want) {
      if (room(angle, want) >= want) { arm = want; return; }
      let best = 0;
      for (const a of ANGLES) { const r = room(a, want); if (r > best + 0.05) { best = r; angle = a; } if (r >= want) break; }
      arm = Math.max(LEAST, best);
    }
    let now = 0, near = ARM, sky = free;
    off?.();
    off = app.camera.push('folk.talk', {
      update(cam, dt) {
        const want = cam.aspect < 1 ? ARM * 1.25 : ARM;
        look -= dt * 1000;
        if (first || look <= 0) { look = LOOK_MS; settle(want); }
        const k = first || folk.calm() ? 1 : Math.min(1, dt * 4);
        now += (toMeAngle() - now) * k; near += (arm - near) * k; sky += (free - sky) * k;
        first = false;
        face.set(pose.x, pose.y + tall(), pose.z);
        cam.position.set(face.x + Math.sin(now) * near, face.y + 0.07, face.z + Math.cos(now) * near);
        cam.fov = FOV;
        cam.lookAt(face);
        cam.rotateX(-Math.atan((1 - sky) * Math.tan(FOV * Math.PI / 360)));          // the face in the middle of what the card leaves free
      },
    }, { blend: folk.calm() ? 0 : 450, priority: 40 });
    /** The direction without a jump at half a turn. */
    function toMeAngle() { let a = toMe() + angle; if (first) return a; while (a - now > Math.PI) a -= Math.PI * 2; while (a - now < -Math.PI) a += Math.PI * 2; return a; }
    return () => { off?.(); off = null; };
  }

  /** A small gesture that fits the words. */
  function act(figure, scene) {
    if (!figure?.play) return;
    if (scene.up) figure.play('cheer');
    else if (scene.mood === 'glad' && Math.random() < 0.5) figure.play('clap', { loop: false });
    else if (scene.note === undefined && scene.friend <= 1) figure.play('wave');
  }
  return { above, on, act };
}

export function create(folk) {
  const { app } = folk, { h, icon } = app.ui, lens = createLens(folk);
  let who = null, asking = false;

  const plain = text => text.replace(/\[\[([\w.:-]+)\]\]/g, (all, action) => app.input.glyph(action) || 'the button');
  const nameOf = id => personOf(id) ?? { name: folk.figures?.get(id)?.name ?? 'Somebody', trade: '' };

  /** The picture of the head. People of other squads have their own recipe, known to their figure only. */
  async function portrait(id) {
    const known = await folk.face(id, 192), f = folk.figures?.get(id);
    return known ?? (f?.recipe ? app.tryUse('avatars')?.portrait?.(f.recipe, 192, { name: f.name }) : null) ?? null;
  }

  function bulbs(points, was) {
    const lit = Math.min(BULBS, Math.ceil(points / BULBS)), before = Math.min(BULBS, Math.ceil(was / BULBS));
    return h('span.folk-talk-bulbs', { 'aria-hidden': 'true' }, ...Array.from({ length: BULBS }, (_, i) => h('i', { class: i < lit ? (i >= before ? 'on new' : 'on') : '' })));
  }

  const panel = app.ui.panel({
    id: 'folk.talk', title: 'Talk', icon: 'message-circle', size: 'lg', bare: true,
    mount(el, begin) {
      const id = begin.who, person = nameOf(id), figure = folk.figures?.get(id);
      let scene = null, points = begin.friend, busy = false, open = true, timer = 0;

      const picture = h('div.folk-talk-face', { 'aria-hidden': 'true' }), friend = h('p.folk-talk-friend'), words = h('p.folk-talk-text'), note = h('p.folk-talk-note'), things = h('div.folk-talk-things', { role: 'group', 'aria-label': 'Your things' });
      const heard = h('div.folk-talk-words', { role: 'status' }, words, note), answers = h('div.folk-talk-answers', { role: 'group', 'aria-label': 'Answers' });
      const card = h('div.folk-talk', null, picture,
        h('div.folk-talk-main', null,
          h('header.folk-talk-head', null, h('b', null, person.name), h('span', null, person.trade), friend, h('button.ghost.square.small', { onclick: () => pick('bye'), 'aria-label': 'Goodbye', title: 'Goodbye' }, icon('x', 18))),
          heard, things, answers));
      el.append(card);
      portrait(id).then(url => { if (open && url) picture.append(h('img', { src: url, alt: '' })); }, () => {});

      function draw(s) {
        const byKeys = answers.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
        scene = s;
        card.dataset.mood = s.aside ? 'aside' : s.mood;
        words.textContent = s.text;
        words.classList.remove('is-new'); void words.offsetWidth; words.classList.add('is-new');
        note.replaceChildren(...(s.from === 'model' ? [h('span.folk-talk-chip', null, icon('cpu', 14), 'Improvised by the language model of this computer')] : []), ...(s.note ? [plain(s.note)] : []));
        note.hidden = !s.note && s.from !== 'model';
        note.classList.toggle('is-up', Boolean(s.up));
        friend.replaceChildren(bulbs(s.friend, points), h('span', null, friendWord(s.friend)));
        points = s.friend;
        things.hidden = !s.gifts;
        const eco = app.tryUse('economy');
        things.replaceChildren(...(s.gifts ?? []).map(g => h('button.folk-talk-thing', { onclick: () => pick(`give:${g.stack}`), 'aria-label': `${g.title}${g.qty > 1 ? `, you have ${g.qty}` : ''}` }, eco?.picture?.(g.item, 56) ?? icon('gift', 28), h('span', null, g.title), g.qty > 1 ? h('em', null, `×${g.qty}`) : null)));
        answers.dataset.n = s.options.length;
        answers.replaceChildren(...s.options.map((o, i) => h('button', { class: o.kind === 'favour' ? 'is-favour' : o.kind === 'bye' ? 'is-bye' : '', data: { kind: o.kind }, 'data-autofocus': i === 0 && !s.gifts && app.input.device === 'pad' ? '' : null, onclick: () => pick(o.id) }, h('kbd', { 'aria-hidden': 'true' }, String(i + 1)), h('span', null, o.label))));
        if (byKeys || app.input.device === 'pad') (things.querySelector('button') ?? answers.querySelector('button'))?.focus({ focusVisible: true });
        if (s.up) app.audio.play('folk:closer');
        if (!s.aside) { speak(app, id, figure?.pose, s.text); lens.act(figure, s); }
        lens.above(card);
      }

      async function pick(option) {
        if (busy) return;
        busy = true;
        card.classList.add('is-busy');
        timer = setTimeout(() => card.classList.add('is-slow'), SLOW);
        try {
          const next = await folk.try('choose', { who: id, pick: option });
          if (!open) return;
          if (next?.end) farewell(next.say);
          else if (next) draw(next);
          else if (option === 'bye' || !app.net.online) panel.close();
        } finally {
          busy = false;
          clearTimeout(timer);
          card.classList.remove('is-busy', 'is-slow');
        }
      }
      /** The last word is said to your back: over the head, not in the card. */
      function farewell(text) {
        panel.close();
        if (!text) return;
        figure?.say(text, 4200);
        figure?.play('wave');
        speak(app, id, figure?.pose, text);
        app.tryUse('shell')?.caption?.(text, { who: person.name, ms: 4200 });
      }

      const keys = e => {
        const n = Number(e.key);
        if (!(n >= 1 && n <= 4) || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('.dialog')) return;
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat && scene?.options[n - 1]) pick(scene.options[n - 1].id);
      };
      addEventListener('keydown', keys, true);
      const sizes = new ResizeObserver(() => lens.above(card));
      sizes.observe(card);
      figure?.face(true);
      const release = lens.on(figure);
      draw(begin);
      return () => {
        open = false;
        who = null;
        clearTimeout(timer);
        removeEventListener('keydown', keys, true);
        sizes.disconnect();
        release();
        figure?.face(false);
        folk.ask('bye', { who: id }).catch(() => {});
      };
    },
  });

  app.bus.on('world:leave', () => { if (panel.isOpen) panel.close(); });

  return {
    start() { defineVoices(app); modelTab(folk); },
    async open(id) {
      if (who || asking) return;
      asking = true;
      try {
        const scene = await folk.try('talk', { who: id });
        if (!scene) return;
        app.ui.closeAll();
        who = id;
        panel.open(scene);
      } finally { asking = false; }
    },
    /** The sound of somebody saying this text: a few notes in their own pitch, from where they stand. */
    voice: (id, pose, text) => speak(app, id, pose, String(text ?? '')),
    /** The id of whoever is spoken to right now, or null. */
    with: () => who,
  };
}
