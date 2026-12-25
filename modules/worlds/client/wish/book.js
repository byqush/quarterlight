// The guest book: a sheet of ruled paper with what visitors wrote, in a panel of its own and on the page of a world.
import { MOST } from '../../shared/messages.js';

const SURE_MS = 3500;                    // how long "Cross it out?" waits for the second press

export function createBook(app, c) {
  const { ui, audio } = app, { h, icon } = ui;

  /** Puts the guest book of a world into an element. write: it was opened to write in, so the cursor waits in the line. Returns the clean-up. */
  function book(el, card, { write: ready = false } = {}) {
    let gone = false, keeper = false, next = null, timer = 0;
    const sheet = h('ol.worlds-book-sheet', { 'aria-label': 'Entries, the newest first' }), write = h('div.worlds-book-write'), older = h('button.small', { hidden: true, onclick: turn }, 'Older lines');
    const root = h('div.worlds-book', null, write, sheet, older);
    el.append(root);

    // ── writing ───────────────────────────────────────────────────────────
    const wrong = h('p.field-error', { role: 'alert' }), room = h('span.num.dim.worlds-book-room', { 'aria-hidden': 'true' });
    const line = h('input', { type: 'text', maxlength: MOST.line, 'aria-label': 'Your line in the guest book', placeholder: 'Leave a line', autocomplete: 'off', oninput: measure, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sign(); } } });
    const pen = h('button.primary', { onclick: sign, disabled: true }, icon('pen-line'), 'Sign');
    function measure() {
      const left = MOST.line - line.value.length;
      room.textContent = left <= 40 ? String(left) : '';
      pen.disabled = !line.value.trim() || pen.classList.contains('is-busy');
      wrong.textContent = '';
    }
    /** may: why this person cannot write, or ''. */
    function allow(may) {
      if (may) write.replaceChildren(h('p.worlds-book-may', null, icon('pen-off', 18), h('span', null, may)));
      else if (!line.isConnected) write.replaceChildren(h('div.row.gap-s', null, h('div.grow.worlds-book-line', null, line, room), pen), wrong);
      measure();
    }
    async function sign() {
      const text = line.value.trim();
      if (!text || pen.classList.contains('is-busy')) return;
      pen.classList.add('is-busy');
      pen.disabled = true;
      try {
        const { entry } = await c.ask('sign', { world: card.id, text });
        if (gone) return;
        audio.play('worlds:book-pen');
        line.value = '';
        sheet.querySelector('.worlds-book-none')?.remove();
        const row = rowFor(entry);
        row.classList.add('is-new');
        sheet.prepend(row);
        const hadFocus = write.contains(document.activeElement);
        await ask();
        if (hadFocus && !gone) (line.isConnected ? line : row.querySelector('button'))?.focus();
      } catch (err) { if (!gone) { pen.classList.remove('is-busy'); measure(); wrong.textContent = err.message; } } finally { pen.classList.remove('is-busy'); if (!gone && !wrong.textContent) measure(); }
    }
    /** Whether there is still room for another line: the server counts. */
    async function ask() { try { const { may } = await c.ask('book', { world: card.id }); if (!gone) allow(may); } catch { /* the next try to sign will tell */ } }

    // ── reading ───────────────────────────────────────────────────────────
    function rowFor(e) {
      const row = h('li.worlds-book-entry', null, h('p', null, e.text),
        h('div.worlds-book-by', null, h('i.dot', { style: { '--tone': e.color } }), h('b', null, e.name), h('span', { title: new Date(e.at).toLocaleString('en-GB') }, c.ago(e.at)), e.mine || keeper ? cross(e, () => row) : null));
      return row;
    }
    function cross(e, rowOf) {
      const label = h('span', null, 'Cross out');
      let sure = 0;
      const calmDown = () => { clearTimeout(sure); sure = 0; label.textContent = 'Cross out'; button.classList.remove('is-sure'); };
      const button = h('button.ghost.small', { 'aria-label': `Cross out the line of ${e.name}`, onblur: () => { if (sure) calmDown(); }, async onclick() {
        if (!sure) { sure = setTimeout(calmDown, SURE_MS); label.textContent = 'Cross it out?'; button.classList.add('is-sure'); return; }
        calmDown();
        const row = rowOf(), beside = row.nextElementSibling ?? row.previousElementSibling, had = document.activeElement === button;
        button.disabled = true;
        row.classList.add('is-crossed');
        audio.play('worlds:book-pen', { rate: 1.3 });
        try {
          await c.ask('unsign', { world: card.id, entry: e.id });
          await new Promise(r => { setTimeout(r, 420); });
          if (gone) return;
          row.remove();
          if (!sheet.children.length) { if (next) await turn(); else none(); }
          if (had) (beside?.querySelector('button') ?? (line.isConnected ? line : root.querySelector('button')))?.focus();
          if (e.mine) await ask();
        } catch (err) { if (!gone) { row.classList.remove('is-crossed'); button.disabled = false; c.say(err); } }
      } }, label);
      return button;
    }
    const none = () => sheet.replaceChildren(h('li.worlds-book-none', null, line.isConnected ? 'The first page is still empty. It could begin with you.' : 'The first page is still empty.'));

    async function turn() {
      older.disabled = true;
      try {
        const page = await c.ask('book', next ? { world: card.id, before: next } : { world: card.id });
        if (gone) return;
        const first = next === null;
        keeper = page.keeper;
        next = page.more;
        if (first) { allow(page.may); sheet.replaceChildren(); }
        if (first && ready && line.isConnected && app.input?.device === 'keys' && (!document.activeElement || document.activeElement.matches('body, .panel'))) line.focus({ preventScroll: true });      // not on a phone, where the keyboard would cover the page, and not away from what somebody has chosen meanwhile
        const rows = page.entries.map(rowFor), had = document.activeElement === older;
        sheet.append(...rows);
        older.hidden = !next;
        older.disabled = false;
        if (!sheet.children.length) none();
        if (had) (next ? older : rows[0]?.querySelector('button') ?? line).focus({ preventScroll: !next });
      } catch (err) {
        if (gone) return;
        older.hidden = older.disabled = false;
        if (next === null) { sheet.replaceChildren(h('li.worlds-book-none', null, err.message)); older.textContent = 'Try again'; } else c.say(err);
        return;
      }
      older.textContent = 'Older lines';
    }

    // A page that stays open for a while must not keep saying "just now".
    timer = setInterval(() => { if (!gone && !root.isConnected) off(); }, 5000);
    function off() { gone = true; clearInterval(timer); root.remove(); }
    turn();
    return off;
  }

  const panel = ui.panel({
    id: 'worlds-book', title: 'Guest book', icon: 'book-open', size: 'md',
    mount(el, ref = app.store.get('world')?.id) {
      let off = null, gone = false;
      c.ask('card', { world: ref }).then(({ card }) => {
        if (gone) return;
        el.append(h('div.row.spread.worlds-book-of', null, h('p.sub', null, 'What people wrote in ', h('b', null, card.name), '.'), c.heart(card)));
        off = book(el, card, { write: true });
      }).catch(err => { if (!gone) el.append(h('div.empty', null, icon('book-open'), h('p', null, err.message))); });
      return () => { gone = true; off?.(); };
    },
  });

  app.props.model('worlds:guest-book', { build: lectern, use: () => { audio.play('worlds:book-page'); panel.open(); } });
  return { book, open: ref => panel.open(ref) };
}

/** A reading desk of dark wood with an open book on it and a small brass lamp bent over the pages. */
function lectern(kit, data) {
  const wood = kit.mat({ color: '#4a2f2a', rough: 0.66 }), edge = kit.mat({ color: '#6b4535', rough: 0.66 }), brass = kit.mat({ color: '#c49a52', rough: 0.33, metal: 0.75 });
  const paper = kit.mat({ color: '#f1e6d0', rough: 0.83 }), page = kit.mat({ color: '#d9c9ab', rough: 0.83 }), ink = kit.mat({ color: '#3d3550', rough: 0.83 }), cover = kit.mat({ color: data.cover ?? '#96233f', rough: 0.66 }), ribbon = kit.mat({ color: '#ff7a3d', rough: 0.66 });
  const flat = { bevel: 0 };
  const foot = kit.group(
    kit.box(0.62, 0.08, 0.5, wood, [0, 0.04, 0]), kit.box(0.5, 0.05, 0.4, edge, [0, 0.105, 0]),
    kit.box(0.2, 0.82, 0.16, wood, [0, 0.52, 0]), kit.box(0.045, 0.7, 0.18, edge, [0, 0.52, 0], flat),
    kit.box(0.34, 0.07, 0.28, edge, [0, 0.93, 0]));

  // The desk leans towards the reader, who stands at +Z.
  const desk = kit.group(kit.box(0.86, 0.045, 0.6, wood, [0, 0, 0]), kit.box(0.86, 0.05, 0.035, edge, [0, 0.035, 0.29]), kit.box(0.74, 0.018, 0.5, cover, [0, 0.033, -0.01], { bevel: 0.005 }));
  for (const s of [-1, 1]) {
    const half = kit.group(kit.box(0.335, 0.035, 0.45, page, [0, 0, 0], { bevel: 0.006 }), kit.box(0.33, 0.004, 0.44, paper, [0, 0.0195, 0], flat));
    for (let i = 0; i < 7; i++) {                              // two and a half messages, seen from above
      const long = [0.24, 0.2, 0.12, 0.25, 0.17, 0.22, 0.1][(i + (s > 0 ? 3 : 0)) % 7];
      if (s > 0 && i > 4) continue;
      half.add(kit.box(long, 0.002, 0.008, ink, [-0.13 + long / 2, 0.0225, -0.16 + i * 0.052], flat));
    }
    half.position.set(s * 0.172, 0.062, -0.01);
    half.rotation.z = s * 0.07;
    desk.add(half);
  }
  desk.add(kit.box(0.022, 0.004, 0.5, ribbon, [0.02, 0.078, 0.02], flat), kit.box(0.022, 0.05, 0.004, ribbon, [0.02, 0.055, 0.272], flat));
  const pen = kit.cyl(0.006, 0.009, 0.2, brass, [0.37, 0.036, 0.06], 6);
  pen.rotation.set(Math.PI / 2, 0, 0.18);
  desk.add(pen);
  desk.position.set(0, 1.02, 0.01);
  desk.rotation.x = 0.42;

  const lamp = kit.group(kit.tube([[0.36, 1.1, -0.24], [0.37, 1.34, -0.26], [0.27, 1.47, -0.16], [0.1, 1.45, -0.05]], 0.012, brass), kit.cyl(0.022, 0.07, 0.07, brass, [0.08, 1.425, -0.04], 12), kit.ball(0.036, kit.mat({ color: '#ffe2a8', glow: true, glowPower: 2.4 }), [0.08, 1.39, -0.04]));
  return kit.group(foot, desk, lamp);
}
