// The panel "First steps": every step with its bulb, a button that really does it, and the switch that sends the guide away or calls it back.
import { AT_HOME, HOMELESS, PRIZE, stepOf } from '../../shared/steps.js';

export function createPanel(shell, { guide, turn }) {
  const { app } = shell, { h, icon } = app.ui;
  let body = null, tour = null;         // tour: what is drawn, always shell.tour of the last draw

  app.ui.panel({
    id: 'shell.first', title: 'First steps', icon: 'footprints', size: 'md', menu: { label: 'First steps', order: 90, group: 'play' },
    mount(el) { body = el; draw(); return () => { body = null; }; },
  });

  /** What there is to do. Two of the steps happen in a world of one's own, and whoever stands in it is not sent there. */
  const task = step => (!AT_HOME.includes(step.id) ? step.away : guide.atHome() ? step.say : tour.home ? guide.named(step.away, tour.home) : HOMELESS);

  function row(id, i) {
    const step = stepOf(id), done = tour.done.includes(id), now = tour.step === id, act = done ? null : guide.button(step, tour.home), words = done ? step.done : task(step);
    return h('li.shell-first-row', { class: done ? 'is-done' : now ? 'is-now' : '', 'aria-current': now ? 'step' : null },
      h('span.shell-first-bulb', { 'aria-hidden': 'true' }, done ? icon('check', 18) : String(i + 1)),
      h('div.shell-first-words', null, h('div.item-title', null, step.title, h('span.sr-only', null, done ? ', done' : now ? ', next' : '')), h('div.item-sub', null, words)),
      act ? h('button.small', { class: now ? 'primary' : '', data: now ? { autofocus: '' } : {}, onclick: () => { app.ui.closeAll(); act.run(); } }, act.label) : null);
  }

  function status() {
    const n = tour.steps.filter(id => tour.done.includes(id)).length, of = tour.steps.length;
    const head = tour.state === 'finished' ? 'ALL LIT. YOU\'VE GOT NEXT.' : tour.state === 'skipped' ? 'THE GUIDE IS OFF' : `${n} OF ${of} LIT`;
    const side = tour.paid ? 'PAID OUT' : `◎ ${PRIZE} AT THE END`;
    return h('div.shell-first-glass.screen', { role: 'status' }, h('span', null, head), h('span', null, side));
  }

  function foot() {
    if (tour.state === 'finished') return h('div.foot', null, h('button.primary', { onclick: () => app.ui.closeAll(), data: { autofocus: '' } }, 'Back to the world'));
    const on = tour.state === 'on';
    return h('div.foot.shell-first-foot', null, h('p.item-sub.grow', null, on ? 'What you do counts in any order.' : 'The guide is quiet until you call it back. What you do still counts.'),
      h('button', { class: on ? 'ghost' : 'primary', data: on ? {} : { autofocus: '' }, onclick: e => flip(!on, e.currentTarget) }, on ? 'Send the guide away' : 'Call the guide back'));
  }

  function flip(on, button) {
    button.disabled = true;
    turn(on).then(() => { if (on) app.ui.closeAll(); }, err => { button.disabled = false; app.ui.toast(err.message, { kind: 'bad' }); });
  }

  function draw() {
    if (!body) return;
    ({ tour } = shell);
    if (!tour) { body.replaceChildren(h('div.empty', null, icon('footprints', 32), h('p', null, 'The first steps have not arrived yet. Close this and open it again in a moment.'))); return; }
    body.replaceChildren(status(), h('ol.shell-first-list', null, tour.steps.map(row)), foot());
  }

  return {
    /** Called with every news from the server. */
    refresh: draw,
  };
}
