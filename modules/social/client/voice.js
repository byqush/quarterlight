// Voice between people who stand close to each other. Off until the player switches it on. This file knows the setting, the microphone, the key,
// the lamp on the HUD and who is near enough; the connections are in voice-peers.js. Owner: W10.5.
//
// Listening needs no microphone. The microphone is open only while voice is on, and it is put on the lines only while the key is held.
import { FLAGS, ORDER } from '../../../shared/constants.js';
import { MOST, NEAR } from '../shared/messages.js';
import { createPeers } from './voice-peers.js';

const ON = 'social.voice', VOLUME = 'social.voice.volume', SILENCED = 'social.voice.silenced', KEY = 'social.talk', KEY_BUILD = 'social.talk.build';
const LOOK = 500;                        // ms between two looks at who is near
const STEP = 0.05;                       // seconds between two looks at where they are
const LINGER = 3;                        // metres a line is kept beyond the last one that can be heard
const TAIL = 180;                        // ms the microphone stays on after the key was let go, for the end of the last word
const AGAIN = 3000;                      // ms before the server is asked again when it had no time for an answer
const NOT_YET = /did not answer|have to be in a world/;
const BUTTON = 'Talk';                   // what stands on the round button of a phone
const FACES = 4;                         // speakers named on the HUD at once
const WANTED = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };

const TROUBLE = {
  insecure: 'Browsers open the microphone only over https or on the computer that runs Quarterlight, so from here you can listen but not talk.',
  refused: 'Your browser keeps the microphone closed. Allow it beside the address of this page to talk; you can listen all the same.',
  missing: 'No microphone was found. You can listen all the same.',
  busy: 'The microphone did not start, perhaps another program is using it. You can listen all the same.',
  unplugged: 'The microphone is gone. Plug it in again to talk; you can listen all the same.',
};

export function createVoice(c) {
  const { app, kit } = c, { h, icon } = app.ui;
  let here = false;                      // standing in a world, not between two
  let active = false;                    // voice runs in this world
  let joined = false;                    // and the server has told everybody
  let run = 0;                           // counts starts and stops: whatever took longer than its run is thrown away
  let mic = null;                        // { stream, track, source, meter }
  let state = 'none';                    // of the microphone: none, asking, ready, or a word of TROUBLE
  let held = false, talking = false, tail = 0, hinted = false;
  let out = null;                        // { ctx, out, end }: where all voices meet
  let timer = 0, clock = 0;
  let unask = null;                      // takes the question whether to switch voice on back

  app.settings.define(ON, { label: 'Talk with people nearby', group: 'Sound', type: 'toggle', default: false, help: `Off until you want it. You hear people within ${NEAR.voice} metres, and they hear you while you hold the talk key. Your computers connect directly with each other.` });
  app.settings.define(VOLUME, { label: 'Voices', group: 'Sound', type: 'range', default: 1, min: 0, max: 1, step: 0.05 });

  const silenced = () => { const list = app.settings.get(SILENCED); return Array.isArray(list) ? list : []; };
  const peers = createPeers({
    me: () => kit.me() ?? '', log: app.log, changed: () => draw(), sound: speaker,
    signal: (to, data) => app.net.request('social.voice.signal', { to, data }),
  });

  // ── where voices are heard ──────────────────────────────────────────────
  function loudness() {
    const away = document.hidden && app.settings.get('sound.background') === false;
    return away ? 0 : (app.settings.get(VOLUME) * app.audio.volume('master')) ** 2;
  }
  function speaker() {
    const { ctx } = app.audio;
    if (!ctx || !active) return null;
    if (!out) {
      const gain = ctx.createGain(), end = ctx.createDynamicsCompressor();       // eight people at once must not distort
      gain.gain.value = loudness();
      end.threshold.value = -10; end.ratio.value = 8;
      gain.connect(end).connect(ctx.destination);
      out = { ctx, out: gain, end };
    }
    return out;
  }
  const level = () => { if (out) out.out.gain.setTargetAtTime(loudness(), out.ctx.currentTime, 0.05); };
  for (const key of [VOLUME, 'sound.master', 'sound.background']) app.settings.on(key, level);
  document.addEventListener('visibilitychange', level);

  // ── the microphone ──────────────────────────────────────────────────────
  function closeMic() {
    talk(false, true);
    if (mic) {
      mic.track.onended = null;
      for (const t of mic.stream.getTracks()) t.stop();
      mic.source?.disconnect();
      mic.meter?.disconnect();
    }
    mic = null;
    peers.track(null);
  }
  /** A page over plain http from another computer never gets a microphone, whatever one presses. */
  const reachable = () => window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);
  function trouble(word, say = true) {
    state = word;
    if (say) app.ui.toast(TROUBLE[word], { kind: 'warn', icon: 'mic-off', ms: 8000 });
    draw();
  }

  /** Asks the browser for the microphone. Says why when there is none, unless quiet. */
  async function openMic(quiet = false) {
    if (state === 'asking' || state === 'ready') return;
    if (!reachable()) { trouble('insecure', !quiet); return; }
    const mine = run;
    state = 'asking';
    draw();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: WANTED }); } catch (err) {
      if (mine !== run) return;
      trouble(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'refused' : err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError' ? 'missing' : 'busy', !quiet);
      return;
    }
    const [track] = stream.getAudioTracks();
    if (mine !== run || !track) { for (const t of stream.getTracks()) t.stop(); return; }      // switched off while the browser was asking
    mic = { stream, track, source: null, meter: null, wave: null };
    state = 'ready';
    track.onended = () => { closeMic(); trouble('unplugged'); };
    peers.track(track);
    if (held) talk(true);
    draw();
  }
  /** Voice was already on when we came: ask only where the browser will not put up a question nobody has provoked. */
  async function resumeMic() {
    if (!reachable()) { trouble('insecure', false); return; }
    const mine = run;
    let allowed = false;
    try { allowed = (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch { /* some browsers do not tell: then the talk key asks */ }
    if (mine === run && allowed) openMic(true);
  }
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (active && (state === 'missing' || state === 'unplugged')) { state = 'none'; resumeMic(); } });

  /** Draws how loud the microphone is. Made at the first word, because the sound card may sleep until then. */
  function strength() {
    const s = speaker();
    if (!mic || !s) return 0;
    if (!mic.meter) {
      mic.source = s.ctx.createMediaStreamSource(mic.stream);
      mic.meter = s.ctx.createAnalyser();
      mic.meter.fftSize = 512;
      mic.wave = new Float32Array(512);
      mic.source.connect(mic.meter);
    }
    mic.meter.getFloatTimeDomainData(mic.wave);
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += mic.wave[i] * mic.wave[i];
    return Math.min(1, Math.sqrt(sum / 512) * 5);
  }

  // ── speaking ────────────────────────────────────────────────────────────
  function talk(on, now = false) {
    clearTimeout(tail);
    if (on === talking) return;
    if (!on && !now) { tail = setTimeout(talk, TAIL, false, true); return; }
    talking = on;
    peers.talk(on);
    app.player.flags = on ? app.player.flags | FLAGS.TALKING : app.player.flags & ~FLAGS.TALKING;
    app.audio.play('relay:click', { volume: 0.5, rate: on ? 1.15 : 0.9 });
    draw();
  }

  /** speaker: somebody nearby is talking, and on a phone there is no key to say so with. */
  function offer(speaker = null) {
    const how = reachable() ? `Hold ${glyph()} to speak. You hear everybody nearby who does the same.` : `You hear everybody nearby who speaks. ${TROUBLE.insecure}`;
    unask = c.ask({
      id: 'social.voice', icon: 'mic', tone: 'bulb', title: speaker ? `${speaker} is talking. Switch voice on?` : 'Talk with the people around you?', text: how,
      yes: 'Switch voice on', no: 'Not now', seconds: 20, onYes: () => app.settings.set(ON, true),
    });
  }
  // The build mode turns blocks upside down with T, so builders have a key of their own. A finger has one button for both, and only while voice is on.
  const building = () => app.store.get('mode') === 'build', fingers = () => app.input.device === 'touch';
  const glyph = () => (kit.byTouch() ? BUTTON : app.input.glyph(building() ? KEY_BUILD : KEY));
  const hold = {
    down() {
      if (!active) { if (!app.settings.get(ON)) offer(); return; }
      held = true;
      if (state === 'ready') talk(true); else openMic();
    },
    up() { held = false; if (talking) talk(false); },
  };
  app.input.action(KEY, { label: 'Hold to talk to people nearby', group: 'People', keys: ['T'], touch: { label: BUTTON, order: 60 }, when: () => here && (fingers() ? active && reachable() : !building()) }, hold);
  app.input.action(KEY_BUILD, { label: 'Hold to talk while building', group: 'People', keys: ['Backquote'], when: () => here && building() && !fingers() }, hold);

  // ── on, off, and from world to world ────────────────────────────────────
  function start(asked) {
    if (active || !here) return;
    active = true;
    unask?.();
    unask = null;
    state = 'none';
    run++;
    show(true);
    timer = setInterval(look, LOOK);
    if (asked) openMic(); else resumeMic();
    join();
  }
  /** Tells the server that voice is on. Every line begins without that mark: after a restart, or a break of more than half a minute, we have a new body there. */
  async function join() {
    const mine = run;
    try { await app.net.request('social.voice.on', { on: true }); } catch (err) {
      if (mine !== run || err.offline || !app.net.online) return;                // net:back asks again
      if (NOT_YET.test(err.message)) { setTimeout(() => { if (mine === run && !joined) join(); }, AGAIN); return; }       // a slow moment of the server is no reason to switch a setting off
      app.settings.set(ON, false);
      app.ui.toast(err.message, { kind: 'warn', icon: 'mic-off' });
      return;
    }
    if (mine !== run) return;
    joined = true;
    peers.anew();
    look();
  }
  app.bus.on('net:lost', () => { joined = false; });          // lines that stand go on; nothing new is begun until the server knows us again
  app.bus.on('net:back', () => { if (active) join(); else if (here && app.settings.get(ON)) start(false); });      // not active: another tab played meanwhile, and this one was taken back
  /** Lets go of everything: lines, sound, microphone. */
  function stop() {
    if (!active) return;
    held = false;
    closeMic();
    active = joined = false;
    run++;
    clearInterval(timer);
    peers.close();
    out?.out.disconnect();
    out?.end.disconnect();
    out = null;
    state = 'none';
    show(false);
  }
  app.settings.on(ON, on => {
    if (on) { start(true); return; }
    const was = active;
    stop();
    if (was && here) app.net.request('social.voice.on', { on: false }).catch(() => {});       // leaving the world does the same
  });
  app.bus.on('world:enter', () => { here = true; if (app.settings.get(ON)) start(false); });
  app.bus.on('world:leave', () => { stop(); here = false; });
  app.net.on('kicked', stop);
  app.net.on('social.voice.signal', d => { if (joined) { look(); peers.receive(d.from, d.data); } });
  app.net.on('social.voice.off', d => { app.settings.set(ON, false); app.ui.toast(d.reason, { kind: 'warn', icon: 'mic-off' }); });

  // ── who is near ─────────────────────────────────────────────────────────
  const speaks = p => !p.me && p.extra.voice === true;
  const far = p => Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z);

  function look() {
    if (glyph() !== named) draw();                             // another device is in the hands now
    if (!joined) return;
    const near = app.players.all().filter(speaks).map(p => ({ id: p.id, d: far(p) })).filter(p => p.d <= NEAR.voice + (peers.has(p.id) ? LINGER : 0))
      .sort((a, b) => a.d - b.d).slice(0, MOST.voicePeers);
    peers.want(near.map(p => p.id));
    const quiet = [...silenced(), ...c.mutes.list()];
    peers.each(p => peers.silence(p, quiet.includes(p.id)));
  }

  const place = p => {
    const who = app.players.get(p.id), m = app.engine.camera.matrixWorld.elements;
    if (!who) return;
    const x = who.x - app.player.x, y = who.y - app.player.y, z = who.z - app.player.z;            // from head to head, turned the way the camera looks
    peers.place(p, x * m[0] + y * m[1] + z * m[2], x * m[4] + y * m[5] + z * m[6], x * m[8] + y * m[9] + z * m[10]);
  };
  app.engine.onUpdate(dt => {
    clock += dt;
    if (clock < STEP) return;
    clock = 0;
    if (!active) return;
    peers.each(place);
    if (talking) { app.player.flags |= FLAGS.TALKING; lamp?.style.setProperty('--level', strength().toFixed(2)); }
    speakers();
  }, ORDER.LATE);

  // Somebody talks and we do not hear it: say once how to join in.
  setInterval(() => {
    if (hinted || active || !here || app.ui.anyOpen()) return;
    const p = app.players.all().find(x => speaks(x) && !c.mutes.has(x.id) && x.flags & FLAGS.TALKING && far(x) < NEAR.voice / 2);
    if (!p) return;
    hinted = true;
    if (kit.byTouch()) offer(p.name); else app.ui.toast(`${p.name} is talking. Press ${glyph()} to switch voice on.`, { icon: 'ear', ms: 7000 });
  }, 2000);

  // ── the lamp on the HUD ─────────────────────────────────────────────────
  let lamp = null, words = null, sub = null, sign = null, heard = null, shown = '', named = '';
  const part = app.ui.hud({
    id: 'social.voice', slot: 'bottom-right', order: -10,
    mount(el) {
      heard = h('div.social-voice-heard');
      words = h('strong'); sub = h('span'); sign = h('i.social-voice-bulb', { 'aria-hidden': 'true' });
      lamp = h('button.social-voice-lamp', { onclick: () => { lamp.blur(); app.settings.set(ON, false); }, title: 'Switch voice off' }, sign, h('span.social-voice-words', null, words, sub));
      el.append(h('div.social-voice', { role: 'group', 'aria-label': 'Voice' }, heard, lamp));
    },
  });
  function show(on) { part.show(on); shown = ''; heard?.replaceChildren(); draw(); }

  function draw() {
    if (!lamp || !active) return;
    const n = peers.count(), key = named = glyph(), can = state === 'ready' || state === 'none';
    lamp.dataset.state = talking ? 'live' : can ? 'ready' : state === 'asking' ? 'asking' : 'deaf';
    sign.replaceChildren(icon(can || talking || state === 'asking' ? 'mic' : 'ear', 20));
    words.textContent = talking ? 'ON AIR' : state === 'asking' ? 'Allow the microphone' : can ? `Hold ${key} to ${kit.byTouch() ? 'speak' : 'talk'}` : 'Listening';
    sub.textContent = n ? `${n} ${n === 1 ? 'person' : 'people'} in voice range` : 'nobody in voice range';
  }
  app.settings.on('input.bindings', draw);
  app.store.on('mode', draw);

  /** Names the people who are speaking right now. Touches the page only when that changes. */
  function speakers() {
    let key = '';
    const now = [];
    peers.each(p => {
      const who = p.live && !p.silent && now.length < FACES ? app.players.get(p.id) : null;
      if (who && who.flags & FLAGS.TALKING && far(who) < NEAR.voice) { now.push(who); key += `${who.id} `; }
    });
    if (key === shown) return;
    shown = key;
    heard.replaceChildren(...now.map(p => h('div.social-voice-one', { data: { user: p.id } }, kit.face({ ...p, avatar: p.recipe ?? null }, 28), h('span', null, p.name), h('i.social-voice-bars', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')))));
  }
  part.show(false);

  // ── not this person ─────────────────────────────────────────────────────
  app.ui.playerMenu({
    id: 'social.voice', order: 60, icon: 'volume-x', when: p => !c.mutes.has(p.id) && (p.extra?.voice === true || silenced().includes(p.id)),
    label: p => (silenced().includes(p.id) ? `Hear ${p.name} again` : `Do not hear ${p.name}`),
    run(p) {
      const list = silenced(), was = list.includes(p.id);
      app.settings.set(SILENCED, was ? list.filter(id => id !== p.id) : [...list, p.id].slice(-200));
      look();
      app.ui.toast(was ? `You hear ${p.name} again.` : `You no longer hear ${p.name}. They are not told.`, { icon: was ? 'volume-2' : 'volume-x' });
    },
  });

  c.mutes.watch(look);

  return {};
}
