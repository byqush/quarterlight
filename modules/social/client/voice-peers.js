// The connections between browsers that carry voices, and the place in space each voice comes from. Owner: W10.5.
//
// Between two people the one with the smaller id calls ({ k: 'offer', n, sdp }), the other answers ({ k: 'answer', n, sdp }); n is the number of the attempt,
// so that an answer to an older one is recognised. Whoever waits for a call that does not come asks for it ({ k: 'ask' }). { k: 'end' } comes from the server.
// Addresses are collected before anything is sent, so one attempt is two messages. No outside server is asked: this works on one computer and in one network.
//
// Every line is open in both directions from the start. The microphone is put on it only while somebody speaks, in between nothing is sent.
import { NEAR } from '../shared/messages.js';

const GATHER = 1200;                     // ms to wait for the last own address
const CALL_LIMIT = 9000;                 // ms an attempt may take
const WOBBLE = 6000;                     // ms a line may be interrupted before it is given up
const ASK_AFTER = 1800;                  // ms without a call until the other one is asked for it
const REFUSED = 45000;                   // ms before a person whom the server does not connect us with is tried again
const GLIDE = 0.06;                      // seconds a voice needs to follow its speaker

/**
 * createPeers({ me, signal, sound, changed })
 *   me() -> own user id, signal(to, data) -> promise, sound() -> { ctx, out } or null while there is no sound yet, changed() after every line that opens or closes
 */
export function createPeers({ me, signal, sound, changed, log }) {
  const peers = new Map();
  let track = null, talking = false, serial = Date.now() % 1e9;

  const calls = p => me() < p.id;
  const quietly = promise => { promise?.catch?.(() => {}); };              // a line may close while something is still being set on it

  // ── the sound of one person ─────────────────────────────────────────────
  function hear(p) {
    const s = sound();
    if (!s || !p.stream || p.source) return;
    // Without an element that plays it, silently, Chromium hands no sound of a remote stream to the audio graph.
    p.element = new Audio();
    p.element.muted = true;
    p.element.srcObject = p.stream;
    quietly(p.element.play());
    p.source = s.ctx.createMediaStreamSource(p.stream);
    p.gain = s.ctx.createGain();
    p.gain.gain.value = p.silent ? 0 : 1;
    p.panner = new PannerNode(s.ctx, { panningModel: 'HRTF', distanceModel: 'linear', refDistance: NEAR.voiceFull, maxDistance: NEAR.voice, rolloffFactor: 1, positionZ: -NEAR.voice });
    p.source.connect(p.gain).connect(p.panner).connect(s.out);
    p.placed = false;
  }
  function hush(p) {
    p.source?.disconnect(); p.gain?.disconnect(); p.panner?.disconnect();
    if (p.element) { p.element.pause(); p.element.srcObject = null; }
    for (const t of p.stream?.getTracks() ?? []) t.stop();
    p.source = p.gain = p.panner = p.element = p.stream = null;
  }

  // ── one line ────────────────────────────────────────────────────────────
  function hang(p) {
    const { pc } = p, was = p.live;
    p.pc = p.sender = null;
    p.live = false;
    p.since = performance.now();
    p.wobble = 0;
    hush(p);
    if (pc) { pc.ontrack = pc.onconnectionstatechange = null; pc.close(); }
    if (was) changed();
  }
  /** This attempt came to nothing. The next one waits longer each time. */
  function fail(p) {
    hang(p);
    p.tries++;
    p.next = performance.now() + Math.min(40000, 1000 * 2 ** p.tries);
  }

  function dial(p) {
    hang(p);
    const pc = p.pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
    pc.ontrack = e => { p.stream = new MediaStream([e.track]); hear(p); };
    pc.onconnectionstatechange = () => {
      if (p.pc !== pc) return;
      const state = pc.connectionState;
      if (state === 'failed') { fail(p); return; }
      if (state === 'disconnected') { p.wobble ||= performance.now(); return; }
      if (state !== 'connected') return;
      p.wobble = p.tries = 0;
      if (!p.live) { p.live = true; changed(); }
    };
    return pc;
  }
  function gathered(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(done => {
      const end = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', look); done(); };
      const look = () => { if (pc.iceGatheringState === 'complete') end(); };
      const timer = setTimeout(end, GATHER);
      pc.addEventListener('icegatheringstatechange', look);
    });
  }
  function ready(p, transceiver) {
    p.sender = transceiver.sender;
    if (talking && track) quietly(p.sender.replaceTrack(track));
  }

  /** Runs one step of an attempt; whatever goes wrong in it ends only this attempt, and only while it is still the current one. */
  async function attempt(p, pc, step) {
    try { await step(() => p.pc === pc && peers.get(p.id) === p); } catch (err) {
      if (p.pc !== pc) return;
      log.debug(`voice with ${p.id}:`, err?.message ?? err);
      fail(p);
      if (err?.refused) p.next = performance.now() + REFUSED;
    }
  }
  const tell = (to, data) => signal(to, data).catch(err => { throw Object.assign(err, { refused: !err.offline }); });

  function call(p) {
    const pc = dial(p), n = p.n = ++serial;
    ready(p, pc.addTransceiver('audio', { direction: 'sendrecv' }));
    return attempt(p, pc, async current => {
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (current()) await tell(p.id, { k: 'offer', n, sdp: pc.localDescription.sdp });
    });
  }
  function answer(p, { n, sdp }) {
    const pc = dial(p);
    return attempt(p, pc, async current => {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      const line = pc.getTransceivers()[0];
      if (!current() || !line) return;
      line.direction = 'sendrecv';
      ready(p, line);
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      if (current()) await tell(p.id, { k: 'answer', n, sdp: pc.localDescription.sdp });
    });
  }

  function receive(from, data) {
    const p = peers.get(from);
    if (!p || !data || typeof data !== 'object') return;
    const right = Number.isFinite(data.n) && typeof data.sdp === 'string';
    if (data.k === 'end') { hang(p); p.next = performance.now() + 3000; }      // the next attempt will be told why
    else if (data.k === 'offer' && right && !calls(p)) answer(p, data);
    else if (data.k === 'answer' && right && calls(p) && data.n === p.n && p.pc?.signalingState === 'have-local-offer') {
      const { pc } = p;
      attempt(p, pc, () => pc.setRemoteDescription({ type: 'answer', sdp: data.sdp }));
    } else if (data.k === 'ask' && calls(p) && (!p.pc || performance.now() - p.since > ASK_AFTER)) call(p);
  }

  function remove(p) { hang(p); peers.delete(p.id); }

  return {
    receive,
    /** The people to be connected with, as ids. Called again and again: lines open, close and are repaired here. */
    want(ids) {
      const now = performance.now();
      let gone = false;
      for (const p of [...peers.values()]) if (!ids.includes(p.id)) { remove(p); gone = true; }
      for (const id of ids) {
        let p = peers.get(id);
        if (!p) peers.set(id, p = { id, pc: null, sender: null, n: 0, live: false, since: now, wobble: 0, tries: 0, next: 0, silent: false, placed: false, stream: null, source: null, gain: null, panner: null, element: null });
        if (p.live) {
          if (p.wobble && now - p.wobble > WOBBLE) fail(p);
          hear(p);                                                 // the sound card may have woken up only now
        } else if (p.pc) { if (now - p.since > CALL_LIMIT) fail(p); }
        else if (now >= p.next) {
          if (calls(p)) call(p);
          else if (now - p.since > ASK_AFTER) {
            p.next = now + 4000 * (1 + p.tries);
            tell(id, { k: 'ask' }).catch(err => { if (err.refused) p.next = performance.now() + REFUSED; });
          }
        }
      }
      if (gone) changed();
    },
    /** The server knows us again: whoever it did not connect us with meanwhile is tried at once. */
    anew() { for (const p of peers.values()) if (!p.live) { hang(p); p.tries = p.next = 0; } },
    has: id => peers.has(id),
    live: id => peers.get(id)?.live === true,
    count() { let n = 0; for (const p of peers.values()) if (p.live) n++; return n; },
    each(fn) { for (const p of peers.values()) fn(p); },

    /** The microphone, or null. It goes on the lines only while talk(true) holds. */
    track(t) { track = t; this.talk(talking); },
    talk(on) {
      talking = on;
      for (const p of peers.values()) if (p.sender) quietly(p.sender.replaceTrack(on ? track : null));
    },
    /** Where a voice comes from, as seen by the own head: x to the right, y up, z towards the back. */
    place(p, x, y, z) {
      if (!p.panner) return;
      const t = p.panner.context.currentTime;
      if (p.placed) {
        p.panner.positionX.setTargetAtTime(x, t, GLIDE); p.panner.positionY.setTargetAtTime(y, t, GLIDE); p.panner.positionZ.setTargetAtTime(z, t, GLIDE);
        return;
      }
      p.placed = true;
      p.panner.positionX.value = x; p.panner.positionY.value = y; p.panner.positionZ.value = z;
    },
    silence(p, on) {
      if (p.silent === on) return;
      p.silent = on;
      p.gain?.gain.setTargetAtTime(on ? 0 : 1, p.gain.context.currentTime, 0.03);
    },
    close() { for (const p of [...peers.values()]) remove(p); },
  };
}
