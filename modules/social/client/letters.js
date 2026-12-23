// Letters: the box, reading, writing, and what falls out of the envelope. This file knows the letters and the draft,
// letters-page.js draws them. Owner: W10.5.
//
// createLetters(c) returns
//   write(userId)     opens an empty letter to this person, or the choice of a person when none is given
import { MOST } from '../shared/messages.js';
import { createLettersPage } from './letters-page.js';

const emptyDraft = () => ({ to: null, text: '', coins: 0, gifts: [], key: null });      // gifts: [{ stack, qty }], to: a person

export function createLetters(c) {
  const { app } = c, watchers = new Set(), known = new Set();
  let first = true, heap = [], heapTimer = 0;
  defineSounds(app);

  const box = {
    letters: [], most: MOST.letters, noGifts: null, loaded: false, draft: emptyDraft(),
    /** fn runs after every change of the box. Returns Off. */
    on(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    get: id => box.letters.find(l => l.id === id) ?? null,

    async load() {
      take(await app.net.request('social.letters'));
      const fresh = box.letters.filter(l => !l.opened && !known.has(l.id));
      for (const l of box.letters) known.add(l.id);
      if (fresh.length && !c.people.isOpen('letters')) {
        const who = [...new Set(fresh.map(l => l.name))], from = who.length === 1 ? ` from ${who[0]}` : '';
        say(fresh.length === 1 ? `A letter${from} is waiting for you.` : `${fresh.length} letters${from} are waiting for you.`);
      }
      first = false;
    },

    /** Marks a letter as read. It counts as read at once, the server hears of it on the side. */
    open(l) {
      if (l.opened) return;
      l.opened = true;
      app.net.request('social.letter.open', { id: l.id }).catch(err => app.log.warn('The letter stays unread on the server:', err.message));
      changed();
    },

    async drop(l) {
      await app.net.request('social.letter.drop', { id: l.id });
      box.letters = box.letters.filter(x => x.id !== l.id);
      changed();
    },

    /** Sends the draft. The key stays with it until it has arrived, so pressing twice, or again after a lost line, sends one letter. */
    async send() {
      const d = box.draft;
      d.key ??= `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
      await app.net.request('social.letter.send', { to: d.to.id, text: d.text.trim(), coins: d.coins, gifts: d.gifts.map(({ stack, qty }) => ({ stack, qty })), key: d.key });
      box.draft = emptyDraft();
      return d;
    },
    clear() { box.draft = emptyDraft(); },

    /** Everybody this player may write to: [{ person, how }], friends first. */
    people() {
      const found = new Map(), me = c.kit.me(), add = (person, how) => { if (person?.id && person.id !== me && !found.has(person.id)) found.set(person.id, { person, how }); };
      for (const p of c.friends.list()) add(p, 'Friend');
      for (const p of c.rows.members()) add(p, 'In your Row');
      for (const l of box.letters) add(l.from, 'Wrote to you');
      return [...found.values()];
    },
    may: id => box.people().some(p => p.person.id === id),
  };

  function changed() {
    c.people.badge('letters', box.letters.filter(l => !l.opened).length);
    for (const fn of [...watchers]) fn();
  }
  function take(d) {
    box.letters = Array.isArray(d.letters) ? d.letters : [];
    box.most = d.most ?? MOST.letters;
    box.noGifts = d.noGifts ?? null;
    box.loaded = true;
    changed();
  }
  function say(text) {
    app.ui.toast(`${text} Press ${app.input.glyph('panel.social.people')} to read.`, { kind: 'info', icon: 'mail', ms: 6500 });
    app.audio.play('social:letter');
  }

  app.net.on('social.letters', d => { for (const l of d.letters ?? []) if (box.get(l.id) || l.opened) known.add(l.id); take(d); });
  app.net.on('social.letter', l => {
    if (!box.get(l.id)) box.letters.unshift(l);
    const news = !known.has(l.id);
    known.add(l.id);
    changed();
    if (!news || first) return;
    if (c.people.isOpen('letters')) { app.audio.play('social:letter'); return; }
    heap.push(l);
    heapTimer ||= setTimeout(tellHeap, 350);
  });
  /** Letters that come together are told together. */
  function tellHeap() {
    const [l] = heap, n = heap.length, who = new Set(heap.map(x => x.name)), rattles = heap.some(x => x.coins || x.gifts.length);
    heap = [];
    heapTimer = 0;
    if (c.people.isOpen('letters')) return;
    say(`${n === 1 ? 'A letter' : `${n} letters`}${who.size === 1 ? ` from ${l.name}` : ''}.${rattles ? ` Something rattles in ${n === 1 ? 'it' : 'them'}.` : ''}`);
  }
  c.kit.whenOnline(() => box.load());

  c.people.tab({ id: 'letters', title: 'Letters', icon: 'mail', order: 50, mount: createLettersPage(c, box) });

  /** The person as far as this browser knows them: from the lists, or from the world around us. */
  function personOf(id) {
    const listed = box.people().find(p => p.person.id === id)?.person, p = listed ? null : app.players.get(id);
    return listed ?? (p && { id, name: p.name, color: p.color, initials: p.initials, avatar: p.recipe ?? null, row: p.extra.row ?? null });
  }
  function write(userId) {
    c.people.open('letters', { write: true, to: userId ? personOf(userId) : null });
  }
  app.ui.playerMenu({ id: 'social.letter', label: 'Write a letter', icon: 'mail', order: 40, when: p => box.may(p.id), run: p => write(p.id) });

  return { write };
}

// ── sounds: paper, a stamp, a thing that lands on a desk ──────────────────
function defineSounds(app) {
  const add = (id, volume, seconds, make) => app.audio.define(`social:${id}`, {
    bus: 'ui', volume, seconds, jitter: 0.03,
    make(ctx, out, at) {
      const level = (peak, t, a, d) => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at + t);
        g.gain.exponentialRampToValueAtTime(peak, at + t + a);
        g.gain.exponentialRampToValueAtTime(0.0001, at + t + a + d);
        g.connect(out);
        return g;
      };
      const run = (src, t, length) => { src.start(at + t); src.stop(at + t + length); };
      make({
        note(f, t, peak, d, type = 'sine') {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = f;
          o.connect(level(peak, t, 0.004, d));
          run(o, t, d + 0.05);
        },
        paper(f, t, peak, d, q = 0.8) {
          const length = Math.ceil(ctx.sampleRate * (d + 0.06)), buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
          let crackle = 0;
          for (let i = 0; i < length; i++) {                 // paper is noise in small crackles, not a steady hiss
            if (i % 90 === 0) crackle = 0.25 + 0.75 * Math.random() ** 2;
            data[i] = (Math.random() * 2 - 1) * crackle;
          }
          const src = ctx.createBufferSource(), band = ctx.createBiquadFilter();
          src.buffer = buffer;
          band.type = 'bandpass'; band.frequency.value = f; band.Q.value = q;
          src.connect(band).connect(level(peak, t, 0.012, d));
          run(src, t, d + 0.05);
        },
      });
    },
  });
  add('letter', 0.42, 0.9, k => { k.paper(2600, 0, 0.3, 0.12); k.note(587.3, 0.1, 0.2, 0.32, 'triangle'); k.note(880, 0.2, 0.17, 0.5, 'triangle'); });
  add('paper', 0.36, 0.6, k => { k.paper(1900, 0, 0.35, 0.14); k.paper(3100, 0.13, 0.28, 0.1); k.paper(2300, 0.27, 0.22, 0.2); });
  add('stamp', 0.5, 0.5, k => { k.note(92, 0, 0.7, 0.14); k.note(138, 0.004, 0.35, 0.08, 'triangle'); k.paper(900, 0, 0.35, 0.06); k.paper(2400, 0.16, 0.16, 0.16); });
  add('gift', 0.44, 0.5, k => { k.note(220, 0, 0.45, 0.09, 'triangle'); k.note(330, 0.012, 0.2, 0.06); k.note(1174.7, 0.03, 0.1, 0.32); });
}
