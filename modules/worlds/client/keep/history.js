// W07.2: what was, and who came. The tabs Saved states and Visitors.

const stamp = at => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// ── Saved states ──────────────────────────────────────────────────────────
export function statesTab(s, el) {
  const { app, c, ui, h, icon, d } = s, { manage } = d.may, most = d.most.states, full = d.states.length >= most;
  const label = h('input', { id: 'worlds-keep-label', type: 'text', maxlength: 60, placeholder: 'Before the big tower', autocomplete: 'off', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } } });
  const save = h('button.primary', { disabled: full && !manage, onclick: () => s.try(async () => {
    await s.ask('save', { label: label.value.trim() || stamp(app.net.now()) });
    app.audio.play('tape:click');
    ui.toast('Saved. You can come back to this.', { kind: 'good', icon: 'history' });
    s.draw();
  }, save) }, 'Save now');

  const back = state => async e => {
    const button = e.currentTarget;
    if (!await ui.confirm(`Go back to "${state.label}"?\nEvery block and thing goes back to how it was then (saved ${c.ago(state.created)}). What is here now is saved first, so you can change your mind.`, { yes: 'Go back', no: 'Stay' })) return;
    const inside = s.here();
    ui.busy(true, 'Putting every block back');
    // For everybody inside the world opens anew, which closes this panel. The words come after that.
    if (await s.try(() => s.ask('restore', { state: state.id }), button)) {
      const said = () => ui.toast(`This is "${state.label}" again.`, { kind: 'good', icon: 'history' });
      if (inside && app.travel.busy) app.bus.once('world:enter', said); else said();
      if (s.open()) { await s.fresh(); s.draw(); }
    }
    ui.busy(false);
  };

  el.append(
    h('section', null, h('h3', null, 'Save how it is'), h('div.field', null, h('label.field-label', { for: 'worlds-keep-label' }, 'A name to recognise it by'), h('div.row.gap-s', null, label, save)),
      h('p.field-help', null, !full ? 'Blocks, things and the arrival point. Not the sky, not the rules.' : manage ? `All ${most} places are taken. The next one takes the place of the oldest.` : `All ${most} places are taken. Only the owner can save over the oldest one.`)),
    h('section', null, h('div.row.spread', null, h('h3', null, 'Saved states'), h('span.field-help.num', null, `${d.states.length} of ${most}`)),
      d.states.length ? h('div.list', null, d.states.map(state => h('div.item', { data: { state: state.id } }, icon(state.label.startsWith('Before "') ? 'undo-2' : 'history'),
        h('div.item-main', null, h('div.item-title.worlds-keep-wrap', null, state.label), h('div.item-sub', { title: stamp(state.created) }, c.ago(state.created))),
        manage ? h('button.small', { onclick: back(state) }, 'Go back') : null)))
        : h('div.empty', null, icon('history'), h('p', null, 'Nothing is saved yet. Save before you try something big, then nothing can go wrong for good.'))),
  );
}

// ── Visitors ──────────────────────────────────────────────────────────────
const DATE = { timeZone: 'UTC', day: 'numeric', month: 'short' };                // days are counted from midnight to midnight UTC on the server
const one = (n, word, more = `${word}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? word : more}`;
function span(ms) {
  const min = ms / 60000;
  return min < 1 ? 'under a minute' : min < 60 ? `${Math.round(min)} min` : `${(min / 60).toFixed(min < 600 ? 1 : 0)} h`;
}

export function visitorsTab(s, el) {
  const { h, icon, d } = s, { days, stays, card } = d;
  if (!stays.people) {
    el.append(h('div.empty', null, icon('footprints'), h('p', null, 'Nobody has come by yet. You do not count.'),
      h('p', null, card.visibility === 'private' ? 'The doors are closed. Send somebody an invitation, or open them under People.' : 'Call a friend over, that is how every good place began.')));
    return;
  }
  const stat = (value, text) => h('div.stat', null, h('b', null, value), h('span', null, text));
  el.append(h('div.worlds-keep-stats', null,
    stat(stays.people.toLocaleString('en-US'), stays.people === 1 ? 'person came' : 'people came'), stat(stays.times.toLocaleString('en-US'), stays.times === 1 ? 'visit' : 'visits'),
    stat(stays.returned.toLocaleString('en-US'), 'came back'), stat(stays.ms ? span(stays.ms / stays.times) : '–', 'a visit lasts')));

  // One bar a day. The line below the title tells the day under the pointer, or the one chosen with the arrow keys.
  const top = Math.max(1, ...days.map(x => x.people)), when = (day, more) => new Date(day).toLocaleDateString('en-GB', { ...DATE, ...more });
  const tell = (x, i) => `${i === last ? 'Today' : when(x.day, { weekday: 'long', month: 'long' })}: ${x.people ? `${one(x.people, 'person', 'people')}, ${one(x.times, 'visit')}${x.ms ? `, ${span(x.ms)} in all` : ''}` : 'nobody'}`;
  const line = h('p.worlds-keep-told.num', { 'aria-live': 'polite' }), last = days.length - 1;
  let at = last;
  const bars = days.map((x, i) => h('div.worlds-keep-bar', { onpointerenter: () => choose(i), data: { people: x.people } }, h('i', { style: { height: x.people ? `max(4px, ${x.people / top * 100}%)` : '0' } })));
  const plot = h('div.worlds-keep-plot', { tabindex: '0', role: 'group', 'aria-label': `Visitors on each of the last ${days.length} days. Arrow keys go from day to day.`,
    onpointerleave: () => choose(last),
    onkeydown: e => {
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      choose(Math.min(last, Math.max(0, to)));
    } }, bars);
  function choose(i) {
    bars[at].classList.remove('is-on');
    at = i;
    bars[at].classList.add('is-on');
    line.textContent = tell(days[at], at);
  }
  choose(last);
  el.append(h('section', null, h('h3', null, 'People per day, last four weeks'), line,
    h('div.worlds-keep-chart', null, h('span.worlds-keep-top.num', { 'aria-hidden': 'true' }, String(top)), plot),
    h('div.worlds-keep-axis.num', { 'aria-hidden': 'true' }, h('span', null, when(days[0].day)), h('span', null, when(days[14].day)), h('span', null, 'today'))),
  h('p.field-help', null, 'Counted from people who really came in. The owner is no visitor. A day begins at midnight, universal time.'));
}
