// The tab "Badges" in the panel You: every badge that can be earned here, how far you are, and which three your card shows.
import { MAX_PINS } from '../shared/messages.js';
import { GROUPS } from '../shared/badges.js';

const TILE = 68, LARGE = 136, SOCKET = 44;     // pins in pixels
const people = n => (n === 1 ? '1 person' : `${n} people`);

export function createBadgeTab(a, state, icon) {
  const { app, parts } = a, { ui } = app, { h } = ui, { own } = state, num = n => n.toLocaleString('en-US');
  let chosen = null;                          // stays when you come back to the tab

  const has = d => own.mine.has(d.id);
  const got = d => Math.min(d.goal, own.progress[d.key] ?? 0);
  const counts = d => d.goal > 1 && d.key;

  /** The pin of a tile. The name stands beside it, nobody has to hear it twice. */
  const quiet = el => { el.setAttribute('aria-hidden', 'true'); return el; };

  function draw() {
    const tiles = new Map(), all = state.all(), groups = GROUPS.map(g => ({ ...g, list: [] }));
    for (const d of all) (groups.find(g => g.id === d.group) ?? groups.at(-1)).list.push(d);
    for (const g of groups) g.list.sort((x, y) => (x.order ?? 999) - (y.order ?? 999) || x.title.localeCompare(y.title));
    const secrets = state.secrets(), newest = [...own.mine].sort((x, y) => y[1] - x[1]).map(([id]) => state.def(id)).find(Boolean);
    const known = id => all.some(d => d.id === id) || secrets.some(d => d.id === id);
    if (!known(chosen)) chosen = known(newest?.id) ? newest.id : all[0]?.id ?? null;

    const detail = h('aside.accounts-badge-detail', { 'aria-live': 'polite' }), sockets = h('div.accounts-badge-sockets');

    function pick(id) {
      if (id !== chosen) app.audio.play('ui:tab');
      chosen = id;
      for (const [key, tile] of tiles) tile.el.setAttribute('aria-pressed', String(key === id));
      drawDetail();
    }

    function tile(d) {
      const done = has(d), meter = h('i'), text = h('span.num');
      const under = done || !counts(d) ? null : h('span.accounts-badge-count', null, h('span.meter', null, meter), text);
      const el = h('button.accounts-badge-tile', { class: done ? 'is-mine' : '', 'aria-pressed': String(d.id === chosen), onclick: () => pick(d.id) }, quiet(icon(d, TILE, { blank: !done })), h('span.accounts-badge-name', null, d.title), under);
      const update = () => {
        if (!under) return;
        meter.style.width = `${got(d) / d.goal * 100}%`;
        text.textContent = `${num(got(d))} / ${num(d.goal)}`;
      };
      update();
      tiles.set(d.id, { el, update });
      return el;
    }

    function drawSockets() {
      sockets.replaceChildren(h('span.accounts-badge-sockets-label', null, 'On your card'), ...Array.from({ length: MAX_PINS }, (_, i) => {
        const d = state.def(own.pins[i]);
        return d ? h('button.accounts-badge-socket.is-full', { title: d.title, 'aria-label': `${d.title}, on your card`, onclick: () => { pick(d.id); tiles.get(d.id)?.el.scrollIntoView({ block: 'nearest' }); } }, icon(d, SOCKET))
          : h('span.accounts-badge-socket', { title: 'Room for a pin' });
      }));
    }

    function status(d) {
      const n = own.holders[d.id];
      if (has(d)) {
        const rest = n === undefined ? null : n > 1 ? `${people(n - 1)} here ${n === 2 ? 'has' : 'have'} it too.` : 'You are the only one here who has it.';
        return [h('p.accounts-badge-when', null, ui.icon('check', 16), `Earned ${parts.ago(own.mine.get(d.id))}`), rest ? h('p.dim', null, rest) : null];
      }
      return [
        counts(d) ? h('div.accounts-badge-far', null, h('span.meter', null, h('i', { style: { width: `${got(d) / d.goal * 100}%` } })), h('span.num', null, `${num(got(d))} of ${num(d.goal)}`)) : null,
        n === undefined ? null : h('p.dim', null, n ? `${people(n)} here ${n === 1 ? 'has' : 'have'} it.` : 'Nobody here has it yet.'),
      ];
    }

    function pinButton(d) {
      const on = own.pins.includes(d.id), full = !on && own.pins.length >= MAX_PINS;
      if (full) return h('p.dim', null, `Your card holds ${MAX_PINS} pins. Take one off to make room for this one.`);
      return h('button.wide', {
        class: on ? '' : 'primary',
        onclick: e => parts.attempt(e.currentTarget, async () => {
          await state.wear(on ? own.pins.filter(id => id !== d.id) : [...own.pins, d.id]);
          if (!on) app.audio.play('accounts:pin', { volume: 0.7 });
        }),
      }, ui.icon(on ? 'pin-off' : 'pin', 18), on ? 'Take it off your card' : 'Pin to your card');
    }

    function drawDetail() {
      const d = state.def(chosen);
      if (!d) { detail.replaceChildren(); return; }
      const group = GROUPS.find(g => g.id === d.group)?.title ?? (d.group === 'secret' ? 'Secret badge' :GROUPS.at(-1).title);
      detail.replaceChildren(h('div.accounts-badge-stage', null, quiet(icon(d, LARGE, { blank: !has(d) }))),
        h('div.accounts-badge-words', null, h('span.label', null, group), h('h3', null, d.title), h('p', null, d.blurb), ...status(d).filter(Boolean)),
        ...(has(d) ? [h('div.accounts-badge-act', null, pinButton(d))] : []));
    }

    const section = (title, count, list, note) => h('section.accounts-badge-group', null, h('header', null, h('h4', null, title), count ? h('span.dim.num', null, count) : null),
      note ? h('p.dim', null, note) : null, list.length ? h('div.accounts-badge-grid', null, list.map(tile)) : null);
    const mine = all.filter(has).length;

    drawSockets();
    drawDetail();
    const nodes = [
      h('header.accounts-badge-head', null, h('div', null, h('h3', null, 'Badges'), h('p.sub', null, `${mine} of ${all.length}${secrets.length ? `, and ${secrets.length} secret` : ''}. Every one is for something you did.`)), sockets),
      h('div.accounts-badge-body', null,
        h('div.accounts-badge-groups', null, groups.filter(g => g.list.length).map(g => section(g.title, `${g.list.filter(has).length} of ${g.list.length}`, g.list)),
          section('Secret badges', null, secrets, 'Some badges are not written down anywhere. You will know when it happens.')),
        detail),
    ];
    return { nodes, on: { pins() { drawSockets(); drawDetail(); }, progress() { for (const t of tiles.values()) t.update(); drawDetail(); } } };
  }

  a.panel.tab({
    id: 'badges', label: 'Badges', icon: 'award', order: 20,
    mount(el, data) {
      let view = null;
      if (data?.id) chosen = data.id;
      el.classList.add('accounts-badge-page');
      parts.fill(el, state.load, () => { view = draw(); return view.nodes; });
      const off = state.watch(what => {
        if (!view) return;
        if (what !== 'badge') { view.on[what]?.(); return; }
        const top = el.scrollTop, focus = el.contains(document.activeElement);       // a new pin moves everything a little: draw it again, stay in place
        view = draw();
        el.replaceChildren(...view.nodes);
        el.scrollTop = top;
        if (focus) el.querySelector('.accounts-badge-tile[aria-pressed=true]')?.focus({ preventScroll: true });
      });
      return () => { off(); el.classList.remove('accounts-badge-page'); };
    },
  });
}
