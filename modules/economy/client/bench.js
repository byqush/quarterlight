// W11.3: the Mending Bench. The workbench as a thing in the world, and the panel where parts become toys, better parts and artifacts, and
// toys become parts again.
import { BENCH, GROUPS, RECIPES, fewestToSave, recipeOf, saved, timesPossible } from '../shared/recipes.js';
import { createRest, fmt, keepField, land } from './cards.js';
import { stall, workbench } from './models/bench.js';
import { soundsOf } from './synth.js';

const FAR = 90;                                  // metres from which a bench is drawn
const SOLD = { material: 'Bits & Bulbs', tool: 'Small Fireworks' };

export function create(eco) {
  const { app, looks, pictures, cards } = eco, { h, icon } = app.ui, { title, defOf } = cards;

  // ── in the world ────────────────────────────────────────────────────────
  app.props.model(BENCH, {
    distance: FAR, build: kit => workbench(kit),
    async use(prop) {
      const { left } = await app.props.use(prop.id);
      app.audio.play('economy:drawer', { at: [prop.x, prop.y + 0.8, prop.z] });
      panel.open({ left });
    },
  });
  app.props.model('economy:bench-stall', { distance: FAR, build: kit => stall(kit, looks) });

  const def = soundsOf(app.audio);
  def('drawer', { volume: 0.4, seconds: 0.6, near: 2, far: 16 }, k => {
    k.noise({ f: 380, to: 720, q: 0.9, gain: 0.5, a: 0.05, d: 0.24 });
    k.tone({ f: 190, to: 120, gain: 0.5, a: 0.001, d: 0.08, t: 0.26 });
    k.grains(7, 0.12, 0.25, (t, r) => k.tone({ f: 2400 + r * 2600, gain: 0.04 + r * 0.05, a: 0.001, d: 0.06, t }));
  });
  def('made', { bus: 'ui', volume: 0.55, seconds: 1.2, jitter: 0.03 }, k => {
    for (const [t, f] of [[0, 1450], [0.13, 1520], [0.26, 1700]]) { k.noise({ f: 2600, q: 1.2, gain: 0.45, a: 0.001, d: 0.03, t }); k.tone({ f, gain: 0.22, a: 0.001, d: 0.14, t }); k.tone({ f: f * 2.71, gain: 0.08, a: 0.001, d: 0.09, t }); }
    [784, 1174.7].forEach((f, i) => k.tone({ f, gain: 0.16, a: 0.005, d: 0.5, t: 0.42 + i * 0.09, type: 'triangle' }));
  });
  def('undone', { bus: 'ui', volume: 0.5, seconds: 0.9, jitter: 0.04 }, k => {
    k.grains(6, 0, 0.26, (t, r) => k.noise({ f: 900 + r * 700, q: 5, gain: 0.35, a: 0.001, d: 0.03, t }));
    k.grains(8, 0.3, 0.4, (t, r) => k.tone({ f: 1500 + r * 2300, gain: 0.08 + r * 0.06, a: 0.001, d: 0.11, t }));
  });

  // ── the panel ───────────────────────────────────────────────────────────
  const items = () => app.store.get('items', []);
  const have = item => items().reduce((n, s) => n + (s.item === item ? s.qty : 0), 0);
  const named = (item, qty) => (qty > 1 ? `${fmt(qty)} × ${title(item)}` : title(item));
  const recipes = RECIPES.filter(r => defOf(r.makes.item));
  const panel = app.ui.panel({ id: 'economy.bench', title: 'The Mending Bench', icon: 'hammer', size: 'lg', mount });
  app.bus.on('world:leave', () => { if (panel.isOpen) panel.close(); });

  function mount(el, { left = {} } = {}) {
    let page = 'make', picked = null, amount = 1, busy = false, table = null, staged = '', trail = [], open = true;
    const list = h('div.economy-bench-list'), stage = h('div.economy-bench-stage'), story = h('div.economy-bench-story'), foot = h('div.economy-bench-foot'), side = h('aside.economy-bench-side', null, stage, story, foot);
    const tab = (id, label) => h('button', { role: 'tab', data: { page: id }, onclick: () => turnTo(id) }, label), tabs = h('div.tabs.economy-bench-tabs', { role: 'tablist' }, tab('make', 'Make'), tab('undo', 'Take apart'));
    el.classList.add('economy-bench-body');
    el.replaceChildren(h('div.economy-bench', null, tabs, h('div.economy-bench-main', null, list, side)));

    const leftOf = r => (r.group === 'artifacts' ? left[r.makes.item] ?? 0 : Infinity), can = r => timesPossible(r, have, leftOf(r));
    const lacking = r => r.from.filter(p => have(p.item) < p.qty).length;
    /** Toys in the bag that can be taken apart, each kind once: { item, qty, stack }. */
    const toys = () => {
      const out = new Map();
      for (const s of items()) if (saved(s.item, 1)) { const known = out.get(s.item); if (known) known.qty += s.qty; else out.set(s.item, { item: s.item, qty: s.qty, stack: s.id }); }
      return [...out.values()];
    };
    const recipe = () => recipes.find(r => r.makes.item === picked) ?? null, toy = () => toys().find(t => t.item === picked) ?? null;

    // ── left: what there is ──
    function drawList() {
      const focus = document.activeElement?.closest?.('.economy-tile')?.dataset.item, high = list.scrollTop;
      const tile = (item, o) => { const t = cards.tile({ item, on: item === picked, onclick: () => pick(item), ...o }); t.dataset.item = item; return t; };
      if (page === 'make') {
        list.replaceChildren(...GROUPS.flatMap(g => [h('h3.label', null, g.title), h('div.economy-tiles', { role: 'group', 'aria-label': g.title }, recipes.filter(r => r.group === g.id).map(r => {
          const times = can(r), none = leftOf(r) < 1, short = lacking(r);
          const t = tile(r.makes.item, { qty: r.makes.qty, mark: times ? 'check' : null, sub: none ? 'All made' : times ? 'You can make this' : `${short} ${short === 1 ? 'part' : 'parts'} short` });
          t.classList.toggle('is-ready', times > 0);
          return t;
        }))]));
      } else {
        const mine = toys();
        list.replaceChildren(mine.length ? h('div.economy-tiles', { role: 'group', 'aria-label': 'Your toys' }, mine.map(t => tile(t.item, { qty: t.qty, sub: t.qty < fewestToSave(t.item) ? `Needs ${fewestToSave(t.item)}` : null })))
          : cards.empty('wrench', 'You have no toys to take apart. Make one here, or buy one at Small Fireworks in the market of Overglass.'));
      }
      list.scrollTop = high;
      if (focus) list.querySelector(`[data-item="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
    }

    // ── right: one of them ──
    function drawStage() {
      if (staged === picked) return;
      staged = picked;
      table?.stop();
      table = null;
      stage.replaceChildren();
      side.classList.toggle('is-empty', !picked);
      side.dataset.rarity = defOf(picked)?.rarity ?? 'common';
      if (!picked) return;
      table = pictures.turntable(picked, { size: 148 });
      stage.append(table.el);
    }

    function part({ item, qty }) {
      const mine = have(item), need = qty * amount, enough = mine >= need, own = recipeOf(item);
      const words = [pictures.picture(item, 40), h('span.economy-bench-part-name', null, title(item), enough ? null : h('span.sub', null, own ? 'Can be made here' : SOLD[defOf(item)?.kind] ? `Sold at ${SOLD[defOf(item).kind]}` : 'Lost somewhere')),
        h('span.num.economy-bench-count', null, `${fmt(mine)} / ${fmt(need)}`), icon(enough ? 'check' : own ? 'arrow-right' : 'x', 16)];
      const cls = enough ? 'is-enough' : 'is-short', bar = enough ? null : h('span.meter', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.floor(mine / need * 100)}%` } }));
      return h('li', { class: cls }, own ? h('button.economy-bench-part', { title: `How to make ${title(item)}`, onclick: () => { trail.push(picked); pick(item, true); } }, words) : h('div.economy-bench-part', null, words), bar);
    }

    function drawStory() {
      if (!picked) { story.replaceChildren(h('p.sub', null, 'Choose something to have a closer look.')); return; }
      if (page === 'undo') {
        const t = toy(), back = t ? saved(t.item, amount) : [];
        story.replaceChildren(cards.about({ item: picked }), h('h4.label', null, 'You get back'),
          back.length ? h('ul.economy-bench-parts', null, back.map(p => h('li.is-enough', null, h('div.economy-bench-part', null, pictures.picture(p.item, 40), h('span.economy-bench-part-name', null, title(p.item)), h('span.num.economy-bench-count', null, `+${fmt(p.qty)}`)))))
            : h('p.sub', null, `Nothing would be left of so few. It takes ${fewestToSave(picked)} of them.`), h('p.sub', null, 'You get back half of the parts at most. The rest was glue and good will.'));
        return;
      }
      const r = recipe(), editions = r.group === 'artifacts' ? leftOf(r) : null, of = defOf(picked).data?.edition;
      const before = trail.at(-1);
      story.replaceChildren(...[before ? h('button.small.ghost.economy-bench-back', { onclick: () => { trail.pop(); pick(before, true); } }, icon('arrow-left', 16), `Back to ${title(before)}`) : null,
        cards.about({ item: picked }),
        editions === null ? null : h('p.economy-bench-left', null, icon('gem', 16), editions < 1 ? 'All of them have been made.' : of === 1 ? 'There will only ever be one.' : `${editions} of ${of} can still be made.`),
        h('h4.label', null, 'It takes'), h('ul.economy-bench-parts', null, r.from.map(part)), h('p.economy-bench-hint', null, r.hint)].filter(Boolean));
    }

    function stepper(most, label) {
      const input = h('input.num', { type: 'number', min: 1, max: most, step: 1, value: amount, 'aria-label': label, onchange: () => set(Number(input.value)), oninput: () => { const n = Math.round(Number(input.value)); if (n >= 1 && n <= most) { amount = n; drawStory(); drawButton(); } } });
      const set = n => { amount = Math.max(1, Math.min(most, Math.round(n) || 1)); input.value = amount; drawStory(); drawButton(); };
      return h('div.economy-bench-amount', null, h('span.field-label', null, label), h('div.row.gap-s', null, h('button.square', { 'aria-label': 'Less', onclick: () => set(amount - 1) }, icon('minus', 18)), input,
        h('button.square', { 'aria-label': 'More', onclick: () => set(amount + 1) }, icon('plus', 18)), most > 5 ? h('button.small.ghost', { onclick: () => set(most) }, 'All') : null));
    }

    const button = h('button.primary.big.wide', { onclick: () => go() }), note = h('p.economy-bench-note', { role: 'status' });
    let said = '';
    const rest = createRest(() => drawButton());         // after every piece of work, and when another thing has come under the button by itself
    function drawButton() {
      if (page === 'make') {
        const r = recipe(), times = r ? can(r) : 0;
        button.disabled = busy || rest.on || !times;
        button.replaceChildren(icon('hammer'), r && r.makes.qty * amount > 1 ? `Make ${fmt(r.makes.qty * amount)}` : 'Make it');
        note.textContent = said || (!r || times ? '' : leftOf(r) < 1 ? 'Nobody can make another one.' : 'New parts lie in the worlds every day.');
      } else {
        const t = toy();
        button.disabled = busy || rest.on || !t || !saved(t.item, amount).length;
        button.replaceChildren(icon('wrench'), amount > 1 ? `Take ${fmt(amount)} apart` : 'Take it apart');
        note.textContent = said;
      }
      note.classList.toggle('is-good', !!said);
      note.hidden = !note.textContent;
    }
    function drawFoot() {
      const hold = foot.contains(document.activeElement) && document.activeElement === button;
      const most = page === 'make' ? (recipe() ? can(recipe()) : 0) : Math.min(999, toy()?.qty ?? 0);
      amount = Math.max(1, Math.min(amount, most || 1));
      keepField(foot, () => foot.replaceChildren(...(picked ? [most > 1 ? stepper(most, page === 'make' ? 'How many times' : 'How many') : null, note, button].filter(Boolean) : [])));
      drawButton();
      if (hold) button.focus();
    }

    // ── doing ──
    async function go() {
      if (busy || button.disabled) return;
      const held = foot.contains(document.activeElement);
      busy = true;
      said = '';
      drawButton();
      try { await (page === 'make' ? make(recipe()) : undo(toy())); rest.start(); } catch (err) {
        app.audio.play('ui:error');
        app.ui.toast(err.message, { kind: 'warn' });
      } finally {
        busy = false;
        if (open) { redraw(); if (held) land(button.disabled ? null : button, list.querySelector('[aria-pressed=true]'), el.closest('.panel')); } else rest.clear();
      }
    }
    async function make(r) {
      const { made, left: now } = await app.net.request('economy.make', { recipe: r.id, times: amount });
      left = now;
      app.audio.play('economy:made');
      if (r.group === 'artifacts') {
        app.ui.banner(title(made.item), { sub: made.meta?.of === 1 ? 'The only one there will ever be. You made it.' : `No. ${made.meta?.no} of ${made.meta?.of}, made by you`, tone: 'bulb', ms: 5000 });
        const { x, y, z } = app.player;
        app.fx.burst('confetti', [x, y + 2, z]);
      }
      said = `${named(made.item, made.qty)} ${made.qty > 1 ? 'are' : 'is'} in your bag.`;
      cheer();
    }
    async function undo(t) {
      const { back } = await app.net.request('economy.undo', { stack: t.stack, qty: amount });
      app.audio.play('economy:undone');
      said = `Saved: ${back.map(p => named(p.item, p.qty)).join(', ')}.`;
      cheer();
    }
    /** The lamp over the turntable flares up for a moment. */
    function cheer() { stage.classList.remove('is-done'); void stage.offsetWidth; stage.classList.add('is-done'); }

    // ── keeping it true ──
    function pick(item, jump = false) {
      if (!jump) trail = [];
      rest.clear();
      picked = item;
      amount = 1;
      said = '';
      redraw();
      if (jump) { story.scrollTop = 0; list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); story.querySelector('button')?.focus({ preventScroll: true }); }
    }
    function turnTo(next) {
      page = next;
      picked = null;
      amount = 1;
      said = '';
      trail = [];
      list.scrollTop = 0;
      redraw();
    }
    function redraw() {
      const before = picked;
      if (page === 'undo' && picked && !toy()) picked = null;
      picked ??= page === 'make' ? (recipes.find(r => can(r) > 0) ?? recipes[0])?.makes.item ?? null : toys()[0]?.item ?? null;
      for (const t of tabs.children) t.setAttribute('aria-selected', String(t.dataset.page === page));
      drawList(); drawStage(); drawFoot(); drawStory();
      if (before && picked && picked !== before) rest.start();         // the last one was used up and another toy came up: nobody chose to take that apart
    }
    redraw();
    const off = app.store.on('items', () => { if (!busy) redraw(); });
    return () => { open = false; rest.clear(); off(); table?.stop(); el.classList.remove('economy-bench-body'); };
  }

  return { open: () => panel.open({}) };
}
