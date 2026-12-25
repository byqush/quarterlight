// The panel "Rooms of this world", and the line for whoever lands in room 2 or later. Owner: W08.4.
// In the code such a room is a copy: "room" means every open world there, a private round as well. Players only ever read "room", because a copy sounds like a backup.
//
// createCopies(c) -> { open() }
// A copy shares its blocks with all the others, but people only meet inside one. Switching keeps the spot one stands on.

const REFRESH = 4000;                    // ms between two looks while the panel is open
const NOTICE = 12000, TICK = 400;        // ms the line about the landing stays, not counting the time in which a sign covers it
const HEX = /^#[0-9a-f]{6}$/i;

/** 'Ann', 'Ann and Ben', 'Ann, Ben and 3 more'. */
export function listOf(names, most = 3) {
  if (names.length <= 1) return names[0] ?? '';
  const shown = names.length > most ? names.slice(0, most - 1) : names.slice(0, -1), rest = names.length - shown.length;
  return `${shown.join(', ')} and ${names.length > most ? `${rest} more` : names.at(-1)}`;
}

/** What somebody hears who has just landed in this copy, in one line; null in the first copy and in a private round. */
export function landingLine({ here, copies }) {
  const own = copies.find(x => x.instance === here);
  if (!own || own.number < 2) return null;
  const away = copies.filter(x => x !== own && x.friends.length).sort((a, b) => b.friends.length - a.friends.length)[0], first = copies.find(x => x.number === 1);
  const start = first?.full ? `Room 1 is full, so this is room ${own.number}.` : `This is room ${own.number} of this world.`;
  if (away) return `${start} ${listOf(away.friends.map(f => f.name))} ${away.friends.length === 1 ? 'is' : 'are'} in room ${away.number}.`;
  if (own.friends.length) return `${start} ${listOf(own.friends.map(f => f.name))} ${own.friends.length === 1 ? 'is' : 'are'} here too.`;
  return start;
}

export function createCopies({ app }) {
  const { h, icon } = app.ui, ask = () => app.net.request('net.copies');
  let last = null, chosen = null, notice = null, timer = 0;

  // ── the panel ───────────────────────────────────────────────────────────
  const person = f => h('span.net-copy-friend', null, h('i.dot', { style: { '--tone': HEX.test(f.color) ? f.color : 'var(--teal)' } }), f.name);

  function go(copy) {
    const { player } = app, world = app.store.get('world');
    chosen = { instance: copy.instance, number: copy.number };
    app.travel.to(world.id, { instance: copy.instance, at: [player.x, player.y, player.z], yaw: player.yaw, pitch: player.pitch })
      .catch(() => { chosen = null; });                      // travel has said why already
  }

  function row(copy, here, best) {
    const mine = copy.instance === here, full = copy.full && !mine;
    const end = mine ? h('strong.net-copy-here', null, 'You are here')
      : full ? h('button.small', { disabled: true, 'aria-label': `Room ${copy.number} is full` }, 'Full')
        : h('button.small', { class: copy === best ? 'good' : '', data: copy === best ? { autofocus: '' } : {}, 'aria-label': `Go to room ${copy.number}`, onclick: () => go(copy) }, 'Go there');
    return h('div.item.net-copy', { class: mine ? 'is-here' : '' },
      h('span.net-copy-number', { 'aria-hidden': 'true' }, String(copy.number)),
      h('div.item-main', null,
        h('div.net-copy-line', null, h('b.item-title', null, `Room ${copy.number}`), h('span.item-sub.num', null, `${copy.people} of ${copy.most} people`)),
        h('span.meter', { 'aria-hidden': 'true', style: { '--tone': copy.full || copy.people >= copy.most ? 'var(--rose)' : mine ? 'var(--bulb)' : 'var(--teal)' } }, h('i', { style: { width: `${Math.min(100, copy.people / copy.most * 100)}%` } })),
        copy.friends.length ? h('div.net-copy-friends', null, copy.friends.map(person)) : null),
      end);
  }

  function draw(el, { here, copies }) {
    const others = copies.filter(x => x.instance !== here), round = !copies.some(x => x.instance === here);
    const best = others.filter(x => !x.full && x.friends.length).sort((a, b) => b.friends.length - a.friends.length)[0] ?? null;
    const most = app.store.get('world')?.rules?.maxPlayers;
    el.replaceChildren(...[
      others.length || round ? h('p.sub.net-copy-intro', null, round ? 'You are in a private round. These are the rooms everybody can walk into.' : 'It is the same world in every room, with the same blocks. You only meet the people in your own.') : null,
      copies.length ? h('div.list', null, copies.map(x => row(x, here, best))) : null,
      others.length === 0 && !round ? h('p.net-copy-alone', null, icon('layers', 18), h('span', null, `There is only this one right now. The next one opens by itself when ${most ?? 'too many'} people are here.`)) : null,
    ].filter(Boolean));
  }

  const panel = app.ui.panel({
    id: 'net.copies', title: 'Rooms of this world', icon: 'layers', size: 'sm', key: 'KeyU', menu: { label: 'Rooms of this world', order: 70, group: 'people' },      // on a phone the title takes two lines, see together.css
    when: () => Boolean(app.store.get('world')),
    mount(el) {
      let drawn = '', open = true;
      hush();
      const body = h('div.net-copies', null, h('p.sub', { role: 'status' }, 'Counting the rooms ...'));
      el.append(body);
      const look = () => ask().then(d => {
        const text = JSON.stringify(d);
        if (!open || text === drawn) return;
        const at = [...body.querySelectorAll('button')].indexOf(document.activeElement);
        draw(body, d);
        if (!drawn) body.querySelector('[data-autofocus]')?.focus({ preventScroll: true }); else if (at >= 0) body.querySelectorAll('button')[at]?.focus({ preventScroll: true });
        drawn = text;
      }, err => {
        if (open && !drawn) body.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, err.message), h('button.small', { onclick: look }, 'Try again')));
      });
      look();
      const again = setInterval(look, REFRESH);
      return () => { open = false; clearInterval(again); };
    },
  });

  // ── landing ─────────────────────────────────────────────────────────────
  function hush() { clearInterval(timer); notice?.remove(); notice = null; }
  function say(text) {
    hush();
    let part = null, left = NOTICE;
    notice = app.ui.hud({
      id: 'net.landing', slot: 'top', order: 40,
      mount(el) {
        part = el;
        el.append(h('button.net-copy-notice', { role: 'status', tabindex: '-1', onclick: () => panel.open() }, icon('layers', 20), h('span', null, text),
          h('span.net-copy-key', null, app.input.device === 'touch' ? null : h('kbd', null, app.input.glyph('panel.net.copies')), 'Rooms')));
      },
    });
    // Badges and other signs put out everything at the top of the screen while they are up. Such seconds do not count, and the sound waits as well.
    timer = setInterval(() => {
      if (document.hidden || !part.offsetParent || part.closest('.has-banner')) return;
      if (left === NOTICE) app.audio.play('ui:notice', { volume: 0.6 });
      left -= TICK;
      if (left <= 0) hush();
    }, TICK);
  }

  app.bus.on('world:enter', async ({ world }) => {
    const wish = chosen;
    chosen = null;
    let d;
    try { d = await ask(); } catch (err) { app.log.debug('Which copy this is was not to be learned:', err.message); return; }
    if (app.store.get('world')?.id !== world.id) return;
    const key = `${world.id}:${d.here}`, own = d.copies.find(x => x.instance === d.here);
    if (key === last && !wish) return;                       // the same place again, after a broken line or with new rights
    last = key;
    if (!wish) { const line = landingLine(d); if (line) say(line); return; }
    if (wish.instance === d.here) app.ui.toast(`You are in room ${wish.number} now.${own?.friends.length ? ` ${listOf(own.friends.map(f => f.name))} ${own.friends.length === 1 ? 'is' : 'are'} here.` : ''}`, { kind: 'good', icon: 'layers' });
    else app.ui.toast(`Room ${wish.number} filled up just now.${own ? ` You are in room ${own.number}.` : ''}`, { kind: 'warn', icon: 'layers' });
  });
  app.bus.on('world:leave', hush);

  return { open: () => panel.open() };
}
