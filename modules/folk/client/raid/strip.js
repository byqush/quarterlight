// What a raid looks like in the interface: a strip that counts hoods and bags, the sentence that says what to do now, the stamped card, and the end. Owner: W19.5.
// The sentence goes into the line under the compass, where every other "do this next" stands too, but only for whoever is near or has taken a hand in it.

const PRIORITY = 20, CARD_MS = 2000;
const two = n => String(n).padStart(2, '0');

export function createStrip(folk) {
  const { app } = folk, { h } = app.ui;
  const title = h('b.folk-raid-title'), clock = h('span.folk-raid-clock.num'), hoods = h('span.folk-raid-count'), bags = h('span.folk-raid-count'), line = h('p.folk-raid-line'), next = h('p.folk-raid-next'), row = h('div.folk-raid-row', null, title, hoods, bags, clock);
  const box = h('div.folk-raid', { role: 'status' }, row, line, next);
  const part = app.ui.hud({ id: 'folk.raid', slot: 'top', order: 5, modes: ['play'], mount(el) { el.append(box); } });
  const who = h('b'), card = h('div.folk-card', { hidden: true, role: 'status' }, h('small', null, 'AMALGAMATED AMUSEMENTS'), h('span', null, 'Form 14, seen at a door'), who, h('i', { 'aria-hidden': 'true' }, 'SEEN'));
  app.ui.root.append(card);
  part.show(false);
  let shown = false, said = null, off = null, seconds = -1, cardOff = 0, drawn = '';

  const pips = (el, name, full, of) => {
    const parts = [h('small', null, name)];
    for (let i = 0; i < of; i++) parts.push(h('i', { class: i < full ? '' : 'done' }));
    el.replaceChildren(...parts);
    el.setAttribute('aria-label', `${name}: ${full} of ${of} left`);
  };
  function show(on) { if (on !== shown) part.show(shown = on); }

  /** The one sentence. null takes it back. */
  function say(text) {
    if (text === said) return;
    said = text;
    off?.(); off = null;
    const shell = app.tryUse('shell');
    if (shell?.objective) { if (text) off = shell.objective(text, { id: 'folk.raid', priority: PRIORITY, sound: null }) ?? null; line.hidden = true; } else { line.hidden = !text; line.textContent = text ?? ''; }
  }

  return {
    say,
    /** raid: STATE.raid. hung: hoods that are up now. */
    run(raid, hung) {
      const key = `${raid.phase}|${hung}|${raid.bags}|${raid.doors.map(d => (d.done ? 1 : 0)).join('')}`;
      show(true);
      if (key === drawn) return;
      drawn = key; seconds = -1;
      box.dataset.phase = raid.phase;
      row.hidden = false; next.hidden = true; clock.hidden = raid.phase !== 'on';
      title.textContent = raid.phase === 'warn' ? 'The Collectors are coming' : 'Collectors in the city';
      hoods.hidden = bags.hidden = raid.phase === 'warn';
      pips(hoods, 'Doors', raid.doors.filter(d => !d.done).length, raid.doors.length);
      pips(bags, 'Bags', raid.bags, raid.men);
    },
    /** The end: a line in lights, who did it, what one got, how many doors are missing until the great evening, and one next thing. */
    end({ won, head, by, mine, count, then }) {
      show(true);
      drawn = '';
      box.dataset.phase = won ? 'won' : 'gone';
      title.textContent = head;
      clock.hidden = hoods.hidden = bags.hidden = true;
      line.hidden = false; line.textContent = [by, mine].filter(Boolean).join(' ');
      const more = [count, then].filter(Boolean).join(' ');
      next.hidden = !more; next.textContent = more;
    },
    hide() { show(false); say(null); drawn = ''; line.hidden = true; next.hidden = true; },
    /** Every frame while a raid runs; writes once a second. */
    tick(until, now) {
      if (cardOff && now > cardOff) { cardOff = 0; card.hidden = true; }
      if (!shown || clock.hidden) return;
      const s = Math.max(0, Math.ceil((until - now) / 1000));
      if (s === seconds) return;
      seconds = s;
      clock.textContent = `${Math.floor(s / 60)}:${two(s % 60)}`;
      clock.classList.toggle('late', s <= 30);
    },
    /** He stamps your card. For two seconds that is all you can do. */
    card(no) {
      who.textContent = `Collector No. ${no}`;
      card.hidden = true;
      void card.offsetWidth;
      card.hidden = false;
      cardOff = folk.now() + CARD_MS;
    },
    get stamped() { return cardOff > 0; },
  };
}
