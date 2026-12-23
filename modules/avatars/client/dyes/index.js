// Dyeing: finishes for the drawing code, and the bench the mirror room shows for one owned thing. Everything is seen on the figure at once;
// nothing is changed before the button is pressed.
import { COLORS, FINISHES, finishOf, potOf } from '../../shared/dyes.js';
import { swatches, tile } from '../parts.js';

const PICTURE = 128, CALM = 320;                     // px; ms without a change before the pictures are drawn in the new colours
const NAMES = { 1: ['Colour'], 2: ['Main colour', 'Second colour'], 3: ['Main colour', 'Second colour', 'Accent'] };
const same = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);
const pots = n => (n === 1 ? '1 pot' : `${n} pots`);

/** A brush in a full pot: a dip, two drops. */
function dip(ctx, out, at) {
  for (const [f, to, t, d, v] of [[240, 90, 0, 0.16, 0.6], [620, 1150, 0.14, 0.07, 0.3], [820, 1500, 0.27, 0.06, 0.22]]) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.setValueAtTime(f, at + t);
    osc.frequency.exponentialRampToValueAtTime(to, at + t + d);
    g.gain.setValueAtTime(0, at + t);
    g.gain.linearRampToValueAtTime(v, at + t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, at + t + d);
    g.gain.linearRampToValueAtTime(0, at + t + d + 0.01);
    osc.connect(g).connect(out);
    osc.start(at + t);
    osc.stop(at + t + d + 0.02);
  }
}

export function createDyes(app) {
  for (const f of FINISHES) if (f.tone) app.avatars.finish(f.id, f.tone);
  app.audio.define('avatars:dye', { bus: 'ui', volume: 0.55, seconds: 0.45, make: dip });

  const potsOf = finish => (app.store.get('items') ?? []).reduce((n, s) => n + (s.item === potOf(finish) ? s.qty : 0), 0);

  /** Fills el with the dye bench for one stack. onPreview({ c, f }) while choosing, null = as it is; onDone(stack) after the server agreed. Returns an Off. */
  function panel(el, { stack, onPreview, onDone }) {
    const { h, icon } = app.ui, def = app.reg.items.get(stack.item), made = def.data.colors.slice(0, 3).map(c => c.toLowerCase());
    const before = { c: made.map((c, i) => stack.meta?.dye?.[i] ?? c), f: finishOf(stack.meta?.finish)?.id ?? 'plain' };
    let c = [...before.c], f = before.f, busy = false, gone = false, timer = 0;

    const changed = () => f !== before.f || !same(c, before.c);
    const show = (colors, finish) => onPreview?.(finish === before.f && same(colors, before.c) ? null : { c: [...colors], f: finish === 'plain' ? null : finish });
    const now = () => show(c, f);

    // ── colours ──
    const rows = made.map((original, i) => {
      const label = NAMES[made.length][i], with_ = hex => c.map((v, k) => (k === i ? hex : v));
      const field = swatches(app, {
        colors: COLORS, value: c[i], label, free: true,
        onPick: hex => { c = with_(hex.toLowerCase()); now(); update(); },
        onHover: hex => (hex ? show(with_(hex), f) : now()),
      });
      const chip = h('i.avatars-dyes-now', { 'aria-hidden': 'true' });
      const back = h('button.quiet.avatars-dyes-back', { type: 'button', onclick: () => { c = with_(original); field.set(original); now(); update(); } }, 'As made');
      return { el: h('section.avatars-dyes-row', null, h('div.avatars-dyes-head', null, chip, h('h3.avatars-dyes-label', null, label), back), field.el), field, chip, back, original, i };
    });

    // ── finishes ──
    const grid = h('div.avatars-tiles.avatars-dyes-finishes', { role: 'group', 'aria-label': 'Finish' });
    const choices = FINISHES.map(finish => ({ finish, el: null, drawn: '' }));
    const said = finish => { const n = finish.tone ? potsOf(finish.id) : 0; return finish.id === before.f ? 'On it now' : !finish.tone ? 'Free' : n ? pots(n) : h('span.coins', null, String(finish.price)); };
    function tiles() {
      const picture = app.tryUse('avatars')?.picture;
      for (const t of choices) {
        const key = c.join();
        if (t.drawn === key) continue;
        t.drawn = key;
        const fresh = tile(app, {
          label: t.finish.title, sub: said(t.finish), on: f === t.finish.id, tone: t.finish.tone ? `var(--${t.finish.rarity})` : null,
          load: () => picture?.(def.id, PICTURE, { c: [...c], f: t.finish.tone ? t.finish.id : null }),
          onclick: () => { f = t.finish.id; now(); update(); },
        });
        fresh.addEventListener('pointerenter', () => show(c, t.finish.id));
        fresh.addEventListener('pointerleave', now);
        const old = t.el, focused = old && old === document.activeElement;
        t.el = fresh;
        if (old) {                                    // the old picture stays until the new one is there, so nothing blinks
          const from = old.querySelector('img'), to = fresh.querySelector('img');
          if (from?.src) { to.style.background = `center / contain no-repeat url("${from.src}")`; to.style.opacity = 1; }
          old.replaceWith(fresh);
          if (focused) fresh.focus({ preventScroll: true });
        } else grid.append(fresh);
      }
    }

    // ── the button ──
    const say = h('p.sub.grow', { role: 'status' }), again = h('button', { type: 'button', onclick: undo }, 'Undo'), go = h('button.primary', { type: 'button', 'data-act': 'apply', onclick: apply });
    function undo() { c = [...before.c]; f = before.f; for (const r of rows) r.field.set(c[r.i]); now(); update(); }

    function update() {
      const finish = finishOf(f), needs = f !== before.f && !!finish.tone, own = needs ? potsOf(f) : 0, coins = app.store.get('coins', 0) ?? 0, short = needs && !own ? Math.max(0, finish.price - coins) : 0;
      for (const r of rows) { r.chip.style.background = c[r.i]; r.back.hidden = c[r.i] === r.original; }
      for (const t of choices) { t.el?.setAttribute('aria-pressed', String(f === t.finish.id)); t.el?.querySelector('.avatars-tile-sub')?.replaceChildren(said(t.finish)); }
      again.disabled = busy || !changed();
      go.disabled = busy || !changed() || short > 0;
      go.replaceChildren(icon('paint-bucket', 18), needs && !own ? 'Buy a pot and dye' : 'Dye it', needs && !own ? h('span.coins.avatars-dyes-price', null, String(finish.price)) : '');
      say.textContent = !changed() ? 'Colours cost nothing. A new finish takes one pot.'
        : short ? `A pot of ${finish.title.toLowerCase()} costs ${finish.price} coins. You need ${short} more.`
          : needs && own ? `This uses one of your ${own === 1 ? 'pots: the last one' : pots(own)}.` : needs ? 'You have no pot of this yet.' : before.f !== 'plain' && f === 'plain' ? 'The finish comes off. Its pot does not come back.' : 'Free, as often as you like.';
      clearTimeout(timer);
      if (choices.some(t => t.drawn !== c.join())) timer = setTimeout(() => { if (!gone) { tiles(); update(); } }, CALM);
    }

    async function apply() {
      if (busy || !changed()) return;
      busy = true;
      update();
      try {
        const finish = finishOf(f);
        if (f !== before.f && finish.tone && !potsOf(f)) await app.net.request('avatars.pot', { finish: f, price: finish.price });
        const { stack: done } = await app.net.request('avatars.dye', { stack: stack.id, colors: c, finish: f });
        app.audio.play('avatars:dye');
        app.ui.toast(`${def.title}: dyed.`, { kind: 'good', icon: 'paint-bucket' });
        busy = false;
        if (!gone) onDone?.(done);
      } catch (err) {
        busy = false;
        app.ui.toast(err.message, { kind: 'warn' });
        if (!gone) update();
      }
    }

    tiles();
    const box = h('div.avatars-dyes', null, ...rows.map(r => r.el), h('section.avatars-dyes-row', null, h('div.avatars-dyes-head', null, h('h3.avatars-dyes-label', null, 'Finish')), grid), h('div.avatars-dyes-bar', null, say, again, go));
    el.append(box);
    update();
    const offs = [app.store.on('items', update), app.store.on('coins', update)];                // pots and coins may arrive while one is choosing

    return () => {
      if (gone) return;
      gone = true;
      clearTimeout(timer);
      for (const off of offs) off();
      box.remove();
      onPreview?.(null);
    };
  }

  return { panel };
}
