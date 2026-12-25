// What every browser part of this squad works with. createCore(app) makes one object, `c`:
//   c.ask(verb, data)        a question to the server, 'worlds.<verb>'; rejects with a sentence for people
//   c.on(what, fn)           what the server tells on its own, names in TELL of shared/messages.js
//   c.mini                   miniatures: mesh, show, still (view.js)
//   c.thumb(idOrCard)        -> Promise<url> of a 16:9 picture: the owner's cover, the poster of a house world (posters.js), or a miniature in the world's own light
//   c.picture(card, attrs)   an element that shows this picture as soon as it can be seen. A poster is painted right into it, sharp in every size and without a wait
//   c.heart(card)            the like button
//   c.go(card)               closes everything and travels there
//   c.changed(card)          tell the others that a card has news: bus event 'worlds:card' { card }
//   c.say(err)               shows an error as a toast
//   c.copy(text)             puts a text on the clipboard -> Promise<boolean>
//   c.skies()                all moods to choose from: ours, then those of the atmosphere squad
//   c.calm()                 true while nothing may fly or turn
//   c.steady()               true while no light may blink or run: 'Flashing light' is off, or everything is calm
//   c.parts                  the other parts, filled by client/index.js: wish, keep, atlas, ignite, stage. Read it when you need it, not in setup
import { ASK, TELL, COVER } from '../../shared/messages.js';
import { MOODS } from '../../shared/moods.js';
import { posterOf } from './posters.js';
import { createMini } from './view.js';

const PICTURES = 160;
/** A free moment of the page, or soon after when it has none. */
const freeMoment = () => new Promise(go => { if (globalThis.requestIdleCallback) requestIdleCallback(go, { timeout: 400 }); else setTimeout(go, 30); });

export function createCore(app) {
  const { ui } = app, { h, icon } = ui, pictures = new Map(), queue = [], posters = [];
  let drawing = false, eyes = null, hanging = false;

  const c = {
    app, parts: {}, mini: createMini(app),
    ask(verb, data = {}) {
      if (!ASK[verb]) throw new Error(`worlds: shared/messages.js has no message "${verb}"`);
      return app.net.request(`worlds.${verb}`, data);
    },
    on: (what, fn) => app.net.on(TELL[what], fn),
    say: err => ui.toast(err.message, { kind: 'bad' }),
    calm: () => ui.root.classList.contains('calm'),
    steady: () => c.calm() || app.settings.get('shell.flashes') === false,
    skies() {
      const more = app.tryUse('atmos')?.skies?.() ?? [], known = new Set(MOODS.map(m => m.id));
      return [...MOODS, ...more.filter(m => m?.id && m.env && !known.has(m.id)).map(m => ({ line: '', ...m }))];
    },
    /** On a page without a certificate, a computer in the same house for example, only the old way works. */
    async copy(text) {
      try { await navigator.clipboard.writeText(text); return true; } catch { /* the old way */ }
      const box = h('textarea.sr-only', { value: text, readonly: true }), had = document.activeElement;
      (had?.closest('.panel') ?? ui.root).append(box);
      box.select();
      let done = false;
      try { done = document.execCommand('copy'); } catch { /* then by hand */ }
      box.remove();
      had?.focus?.({ preventScroll: true });
      return done;
    },
    changed: card => app.bus.emit('worlds:card', { card }),
    async go(card, opts) {
      ui.closeAll();
      if (app.store.get('world')?.id === card.id) { ui.toast('You are already here.'); return; }
      await app.travel.to(card.id, opts).catch(err => app.log.warn('Travel did not work:', err.message));       // travel tells the player itself
    },
    /** 'just now', '5 minutes ago', 'on 3 May' */
    ago(at) {
      const s = Math.max(0, (app.net.now() - at) / 1000), one = (n, word) => `${n} ${word}${n === 1 ? '' : 's'} ago`;
      if (s < 60) return 'just now';
      if (s < 3600) return one(Math.floor(s / 60), 'minute');
      if (s < 86400) return one(Math.floor(s / 3600), 'hour');
      if (s < 86400 * 14) return one(Math.floor(s / 86400), 'day');
      return `on ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    },
  };

  // ── pictures ────────────────────────────────────────────────────────────
  // Drawn one after the other, each in a free moment: a list of sixty worlds must not stop the game, nor eight screens in the city the arrival.
  async function poster(paint) {
    const canvas = Object.assign(document.createElement('canvas'), { width: COVER.w * 2, height: COVER.h * 2 });          // the page of a world shows it large
    paint(canvas.getContext('2d'), canvas.width, canvas.height);
    const blob = await app.use('core.pictures').blob(canvas, 'image/webp', 0.9);
    if (!blob) throw new Error('This browser cannot draw the picture.');
    return blob;
  }
  async function next() {
    if (drawing) return;
    drawing = true;
    while (queue.length) {
      await freeMoment();
      const { card, resolve, reject } = queue.shift();
      try {
        const paint = posterOf(card), blob = paint ? await poster(paint) : await c.mini.still({ world: card.id, updated: card.updated }, card.sky, { width: COVER.w / (globalThis.devicePixelRatio || 1), height: COVER.h / (globalThis.devicePixelRatio || 1), turn: 0.7 + (parseInt(card.id.slice(-3), 36) || 0) % 7 * 0.2, tilt: 0.36, near: 0.56 });
        resolve(URL.createObjectURL(blob));
      } catch (err) { reject(err); }
    }
    drawing = false;
  }
  function thumbOf(card) {
    if (card.cover) return Promise.resolve(`/api/worlds/cover/${encodeURIComponent(card.id)}?v=${card.cover}`);
    const known = pictures.get(card.id), stamp = `${card.updated}:${JSON.stringify(card.sky)}`;
    if (known?.stamp === stamp) return known.url;
    const url = new Promise((resolve, reject) => { queue.push({ card, resolve, reject }); });
    pictures.delete(card.id);
    pictures.set(card.id, { stamp, url });
    url.catch(() => { if (pictures.get(card.id)?.url === url) pictures.delete(card.id); });          // asked again the next time
    const drop = old => old.url.then(u => setTimeout(() => URL.revokeObjectURL(u), 20000), () => {});
    if (known) drop(known);
    if (pictures.size > PICTURES) { const [id, old] = pictures.entries().next().value; pictures.delete(id); drop(old); }
    next();
    return url;
  }
  c.thumb = async ref => thumbOf(typeof ref === 'string' ? (await c.ask('card', { world: ref })).card : ref);

  /** Posters that can be seen: as many as fit into a few milliseconds at once, the rest with the next frames. */
  function hang() {
    hanging = false;
    const end = performance.now() + 6;
    while (posters.length && performance.now() < end) posters.shift()();
    if (posters.length) { hanging = true; requestAnimationFrame(hang); }
  }
  function posterInto(el, canvas, paint) {
    const wide = Math.round(Math.min(1600, Math.max(160, el.clientWidth * (globalThis.devicePixelRatio || 1))));
    canvas.width = wide; canvas.height = Math.round(wide * COVER.h / COVER.w);
    paint(canvas.getContext('2d'), canvas.width, canvas.height);
  }

  c.picture = (card, attrs = {}) => {
    const { zenith, horizon, ground } = card.sky, paint = card.cover ? null : posterOf(card);
    const img = paint ? h('canvas', { 'aria-hidden': 'true' }) : h('img', { alt: '', draggable: false }), el = h('div.worlds-picture', { ...attrs, style: { background: `linear-gradient(${zenith}, ${horizon} 72%, ${ground} 73%)`, ...attrs.style } }, img);
    img.addEventListener('load', () => el.classList.add('is-there'));
    eyes ??= new IntersectionObserver(seen => {
      for (const e of seen) {
        if (!e.isIntersecting) continue;
        eyes.unobserve(e.target);
        e.target.worldsShow?.();
      }
    }, { rootMargin: '120px' });
    el.worldsShow = paint ? () => { posters.push(() => posterInto(el, img, paint)); if (!hanging) hang(); }
      : () => thumbOf(card).then(url => { img.src = url; }, () => {});                    // the sky of the world stays, which is a picture too
    eyes.observe(el);
    return el;
  };

  // ── the heart ─────────────────────────────────────────────────────
  c.heart = card => {
    const count = h('span.num', null, String(card.likes));
    const el = h('button.worlds-heart', { disabled: card.mine }, icon('heart', 16), count);
    const paint = () => {
      const words = `${card.likes} ${card.likes === 1 ? 'heart' : 'hearts'}`;
      el.setAttribute('aria-pressed', String(card.liked));
      el.setAttribute('aria-label', card.mine ? `${words} from your visitors` : `Give it a heart, ${words}`);
      el.title = card.mine ? 'Hearts from your visitors' : card.liked ? 'You gave it a heart' : 'Give it a heart';
      count.textContent = String(card.likes);
    };
    paint();
    el.addEventListener('click', async e => {
      e.stopPropagation();
      const had = document.activeElement === el;                    // a button that is switched off loses the keyboard
      el.disabled = true;
      try {
        Object.assign(card, await c.ask('like', { world: card.id, on: !card.liked }));
        app.audio.play(card.liked ? 'coin:one' : 'ui:click');
        paint();
        c.changed(card);
      } catch (err) { c.say(err); }
      el.disabled = card.mine;
      if (had && document.activeElement === document.body) el.focus({ preventScroll: true });
    });
    return el;
  };
  return c;
}
