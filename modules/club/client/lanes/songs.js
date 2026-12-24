// The bands behind the songs of the lanes: everything but the tune, which is what one plays. Chords and form come from shared/chart.js, so both always agree.
// The format of a track is described in client/kernel/audio-tracks.js. After its last bar a song is silent.
import { SONGS, barsOf } from '../../shared/chart.js';

export const trackOf = id => `club:song-${id}`;

/** What a bar needs to know: its section, its place in it, the chord. half: second bar of a pair. */
const at = (list, s) => { const b = list[s.bar]; return b && { ...b, root: b.chord[0], up: b.chord[1], half: b.bar % 2 === 1, last: b.bar === b.of - 1, open: b.bar === 0 }; };

const BANDS = {
  // ── a warm evening, a small electric piano, brushes ──
  'first-coin': {
    volume: 0.98, wow: 1, dust: 0.03, room: { seconds: 1.8, tone: 3000 }, echo: { steps: 3, feedback: 0.3, tone: 2200 },
    strips: {
      pad: { patch: 'strings', level: 0.2, cut: 900, chorus: 1, room: 0.4 }, keys: { patch: 'keys', level: 0.42, pan: -0.25, cut: 2400, room: 0.25, echo: 0.12 },
      bass: { patch: 'bass', level: 0.42, cut: 900 }, pluck: { patch: 'pluck', level: 0.42, pan: 0.35, cut: 1900, room: 0.25, echo: 0.3 },
    },
    drums: { softkick: { level: 1.2 }, brush: { level: 0.95, pan: 0.1, room: 0.2 }, hat: { level: 0.5, pan: 0.3 }, rim: { level: 0.9, pan: -0.25, room: 0.25 }, shaker: { level: 0.5, pan: -0.3 }, tick: { level: 0.7 } },
    bar(s, b) {
      const { name, root, up, half, last } = b, high = name === 'c' || name === 'c2', full = name !== 'in' && name !== 'out';
      s.cut('pad', name === 'b' || high ? 1700 : 850);
      s.chord('pad', 0, up, 15, name === 'out' ? 0.6 : 0.5);
      s.note('bass', 0, root, full ? 5 : 14, 0.8);
      if (full) { s.note('bass', 6, root + (half ? 7 : 12), 2, 0.5); s.note('bass', 8, root, 4, 0.7); s.note('bass', 14, root + (half ? 5 : 7), 2, 0.5); }
      if (name !== 'out') for (const step of high ? [2, 6, 10, 14] : [2, 7, 10]) s.chord('keys', step, up.slice(0, 3), 2, 0.42);
      if (name === 'b' || high) for (let i = 0; i < 16; i += 2) s.note('pluck', i, up[(i / 2 + (half ? 1 : 0)) % up.length] + 12, 1.5, i % 4 ? 0.3 : 0.45);
      if (name === 'in') { for (let i = 0; i < 16; i += 4) s.hit('tick', i, i ? 0.6 : 0.9, i ? 1 : 1.25); return; }
      if (!full) return;
      s.hit('softkick', 0, 0.95); s.hit('softkick', half ? 7 : 10, 0.6); if (high) s.hit('softkick', 8, 0.8);
      s.hit('brush', 4, 0.75); s.hit('brush', 12, 0.85);
      for (let i = 0; i < 16; i += 2) s.hit(high ? 'hat' : 'shaker', i, i % 4 === 2 ? 0.8 : 0.4);
      if (last) for (const [i, v] of [[13, 0.4], [14, 0.55], [15, 0.7]]) s.hit('rim', i, v);
    },
  },
  // ── rain at night, wet chords, hardly a drum ──
  rain: {
    volume: 1.2, wow: 1.6, dust: 0.05, room: { seconds: 3, tone: 2600 }, echo: { steps: 6, feedback: 0.42, tone: 1800 },
    strips: {
      pad: { patch: 'choir', level: 0.17, cut: 800, chorus: 1.2, room: 0.6 }, drop: { patch: 'glass', level: 0.3, pan: 0.4, room: 0.5, echo: 0.5 },
      keys: { patch: 'keys', level: 0.36, pan: -0.3, cut: 1700, room: 0.35, echo: 0.2 }, bass: { patch: 'sub', level: 0.24 },
    },
    drums: { softkick: { level: 1.05 }, brush: { level: 0.85, room: 0.35 }, shaker: { level: 0.42, pan: 0.3 }, tick: { level: 0.8, pan: -0.35, room: 0.4, echo: 0.35 }, rim: { level: 0.8, pan: 0.25, room: 0.4 } },
    bar(s, b) {
      const { name, root, up, half, last } = b, wide = name === 'b' || name === 'c', on = name !== 'in' && name !== 'out';
      s.cut('pad', wide ? 1500 : 750);
      s.chord('pad', 0, up, 16, 0.6, 0.2);
      s.note('bass', 0, root < 40 ? root : root - 12, on ? 9 : 15, 0.8);
      if (on) s.note('bass', half ? 12 : 10, (root < 40 ? root : root - 12) + 7, 4, 0.6);
      if (name !== 'out') for (const [i, step] of (half ? [2, 6, 10] : [2, 5, 8, 13]).entries()) s.note('keys', step, up[(i + b.bar) % up.length], 3, 0.42);
      // drops from the gutter: always the same ones in the same bar
      const fall = s.form.shuffle([1, 3, 5, 7, 9, 11, 13, 15]);
      for (let i = 0; i < (wide ? 4 : 2); i++) s.note('drop', fall[(i + b.bar * 2) % 8], up[(i + b.bar) % up.length] + 24, 2, 0.35 + 0.2 * s.rnd());
      if (name === 'in') { for (let i = 0; i < 16; i += 4) s.hit('tick', i, i ? 0.55 : 0.85, i ? 1 : 1.25); return; }
      if (!on) return;
      s.hit('softkick', 0, 0.85); s.hit('softkick', half ? 11 : 10, 0.5);
      s.hit('brush', 8, 0.8); if (wide) for (let i = 0; i < 16; i += 2) s.hit('shaker', i, i % 4 ? 0.35 : 0.6);
      if (last) { s.hit('rim', 12, 0.5); s.hit('rim', 15, 0.6); } else s.hit('tick', half ? 13 : 5, 0.6);
    },
  },
  // ── the last tram is already ringing ──
  'last-tram': {
    volume: 0.96, wow: 0.5, pump: { depth: 0.5 }, room: { seconds: 1.5, tone: 3600 }, echo: { steps: 3, feedback: 0.36, tone: 2600 },
    strips: {
      pad: { patch: 'strings', level: 0.27, cut: 1100, chorus: 0.9, pump: true, room: 0.3 }, bass: { patch: 'drive', level: 0.42, cut: 800, q: 1.2, pump: true },
      arp: { patch: 'pluck', level: 0.6, pan: 0.3, cut: 2400, pump: true, room: 0.2, echo: 0.3 }, sub: { patch: 'sub', level: 0.18, pump: true }, bell: { patch: 'bell', level: 0.3, pan: -0.4, room: 0.4, echo: 0.35 },
    },
    drums: { kick: { level: 0.78 }, snare: { level: 0.75, room: 0.2 }, clap: { level: 0.6, room: 0.25 }, hat: { level: 0.8, pan: 0.2 }, openhat: { level: 0.6, pan: -0.15 }, tom: { level: 0.65, room: 0.2 }, crash: { level: 0.65 }, tick: { level: 0.8 } },
    bar(s, b) {
      const { name, root, up, half, last, open, turn } = b, low = root >= 36 ? root - 12 : root, big = name === 'b' || name === 'b2', calm = name === 'c';
      if (name === 'in') {
        for (let i = 0; i < 16; i += 4) s.hit('tick', i, i ? 0.6 : 0.9, i ? 1 : 1.25);
        s.chord('pad', 0, up, 15, 0.5); s.note('sub', 0, low + 12, 14, 0.7);
        for (const i of [0, 3]) s.note('bell', i, up[3] + 12, 3, 0.7);                        // the driver steps on the bell
        return;
      }
      if (name === 'out') { if (!half) { s.hit('crash', 0, 0.7); s.hit('kick', 0, 0.95); } s.chord('pad', 0, up, half ? 8 : 16, 0.55); s.note('sub', 0, low + 12, half ? 8 : 15, 0.75); for (const i of half ? [] : [8, 11]) s.note('bell', i, up[3] + 12, 3, 0.6); return; }
      s.cut('bass', calm ? 420 : big ? 1500 : 850 + turn * 40); s.cut('arp', big ? 3200 : 1700); s.cut('pad', big ? 2100 : 950);
      s.chord('pad', 0, up, 15, big ? 0.6 : 0.45);
      if (calm) s.note('sub', 0, low + 12, 15, 0.75); else for (let i = 0; i < 16; i += 2) s.note('bass', i, low + 12 + (i % 8 === 6 ? 12 : i === 10 ? 7 : 0), 1.4, i % 4 ? 0.8 : 0.6);
      for (let i = 0; i < 16; i++) if ((i + (half ? 2 : 0)) % 3 !== 2) s.note('arp', i, up[(i * 3 + b.bar) % 4] + (big ? 12 : 0), 1, i % 4 ? 0.3 : 0.45);
      if (!calm) { for (let i = 0; i < 16; i += 4) s.hit('kick', i, 0.9); for (const i of [4, 12]) { s.hit('snare', i, 0.75); if (big) s.hit('clap', i, 0.7); } }
      for (let i = 0; i < 16; i += calm ? 4 : 1) if (i % 4 !== 2) s.hit('hat', i, i % 2 ? 0.3 : 0.6);
      if (big) for (let i = 2; i < 16; i += 4) s.hit('openhat', i, 0.6);
      if (calm && last) for (let i = 0; i < 16; i++) s.hit('snare', i, 0.2 + i * 0.035);
      else if (last) for (const [i, r] of [[12, 1.2], [13, 1.1], [14, 0.95], [15, 0.8]]) s.hit('tom', i, 0.6, r);
      if (open && (big || turn === 1)) s.hit('crash', 0, 0.65);
    },
  },
  // ── a waltz for a small machine: bass, clack, clack ──
  'two-left-feet': {
    volume: 1.02, wow: 1.2, dust: 0.03, room: { seconds: 1.6, tone: 3200 }, echo: { steps: 4, feedback: 0.28, tone: 2400 },
    strips: {
      reed: { patch: 'brass', level: 0.2, cut: 1500, chorus: 0.7, room: 0.3 }, bass: { patch: 'bass', level: 0.48, cut: 850 }, pluck: { patch: 'pluck', level: 0.55, pan: -0.3, cut: 2300, room: 0.2 },
      choir: { patch: 'choir', level: 0.13, cut: 1200, chorus: 1, room: 0.5 }, top: { patch: 'glass', level: 0.26, pan: 0.4, room: 0.4, echo: 0.3 },
    },
    drums: { softkick: { level: 1.1 }, rim: { level: 0.75, pan: 0.25, room: 0.2 }, tick: { level: 0.75, pan: -0.25 }, brush: { level: 0.7, pan: 0.1, room: 0.2 }, shaker: { level: 0.4, pan: 0.35 }, tom: { level: 0.5, room: 0.2 } },
    bar(s, b) {
      const { name, root, up, half, last } = b, bright = name === 'c' || name === 'c2', soft = name === 'b', end = name === 'out' && b.bar >= 2;
      s.cut('reed', bright ? 2400 : 1300);
      if (end) { if (b.bar === 2) { s.chord('choir', 0, up, 20, 0.7); s.note('bass', 0, root - 12, 16, 0.8); s.hit('softkick', 0, 0.9); s.note('top', 0, up[0] + 24, 6, 0.6); } return; }
      s.note('bass', 0, half ? root + (root < 40 ? 7 : -5) : root, 3.4, 0.85);
      for (const i of [4, 8]) { s.chord('pluck', i, up.slice(0, 3), 1.6, 0.5); if (!soft) s.chord('reed', i, up.slice(1), 1.4, 0.4); }
      if (soft || bright) s.chord('choir', 0, up, 12, 0.55);
      if (bright) for (const [i, step] of [0, 4, 8].entries()) s.note('top', step + 2, up[(i + b.bar) % up.length] + 24, 2, 0.45);
      s.hit('softkick', 0, 0.9);
      for (const i of [4, 8]) s.hit(name === 'in' ? 'tick' : i === 4 ? 'rim' : 'tick', i, 0.6);
      if (name === 'in') return;
      if (bright) for (let i = 0; i < 12; i += 2) s.hit('shaker', i, i % 4 ? 0.4 : 0.65);
      if (soft && half) s.hit('brush', 8, 0.6);
      if (last) { s.hit('tom', 8, 0.5, 1.2); s.hit('tom', 10, 0.55, 1); }                    // and here somebody always stumbles
    },
  },
};

/** The tracks for app.reg.tracks. */
export function createTracks() {
  return SONGS.map(song => {
    const list = barsOf(song), { bar, ...band } = BANDS[song.id];
    return {
      id: trackOf(song.id), title: song.title, bpm: song.bpm, beats: song.beats, root: song.root, scale: song.scale, form: song.bars + 1, ...band,
      bar(s) { const b = at(list, s); if (b) bar(s, b); },
    };
  });
}
