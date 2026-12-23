// The report form: six reasons, a few words if you like, and "Block as well". Owner: W09.4.
// It never asks for a quote: the server adds what it has heard itself, so there is nothing to copy and nothing to invent.
import { REPORT_REASONS, REPORT_TEXT } from '../shared/messages.js';

/** Returns open({ kind: 'user' | 'world', id, name }). */
export function createReport(a) {
  const { app, parts } = a, { ui } = app, { h, icon } = ui;

  function thanks(el, target, answer, blocked) {
    const next = answer.again
      ? `Your report about ${target.name} is still waiting. It has not been forgotten.`
      : answer.watched ? 'Somebody who looks after this place is here right now and has just been told.' : 'Whoever looks after this place finds it on the desk as soon as they are here.';
    el.replaceChildren(h('div.accounts-report-thanks', { role: 'status' },
      icon(answer.again ? 'hourglass' : 'check', 34),
      h('h3', null, answer.again ? 'You have told us already' : 'Thank you for speaking up'),
      h('p', null, next),
      h('p.sub', null, `You will hear when it was looked at, but not what was done. ${target.kind === 'user' ? `${target.name} is never told who reported them.` : 'Nobody is told who reported it.'}`),
      blocked ? h('p.accounts-report-blocked', null, icon('ban', 16), h('span', null, `${target.name} is blocked. Undo it under You, Privacy.`)) : null,
      h('button.primary', { onclick: () => panel.close(), data: { autofocus: '' } }, 'Done')));
    el.querySelector('button').focus();
  }

  function mount(el, target) {
    if (!target?.id) return;
    const isUser = target.kind === 'user', person = isUser ? app.players.get(target.id) ?? { name: target.name } : null;
    const canBlock = isUser && !a.privacy.isBlocked(target.id), problem = h('p.field-error', { role: 'alert' });
    const send = h('button.primary', { type: 'submit', disabled: true }, 'Send the report');
    const left = h('span.num', null, ''), text = h('textarea', {
      id: 'accounts-report-text', maxlength: REPORT_TEXT, rows: 3, placeholder: isUser ? 'Where and when, or anything we could not see ourselves' : 'What should we look at, and where is it?',
      oninput: () => { left.textContent = text.value.length > REPORT_TEXT - 100 ? `${REPORT_TEXT - text.value.length} left` : ''; },
    });
    const block = canBlock ? h('input#accounts-report-block', { type: 'checkbox', role: 'switch' }) : null;
    const reasons = REPORT_REASONS.map((r, i) => h('label.accounts-report-reason', null,
      h('input', { type: 'radio', name: 'accounts-report-reason', value: r.id, data: i === 0 ? { autofocus: '' } : {}, onchange: () => { send.disabled = false; } }), h('span', null, r.label)));

    async function submit(e) {
      e.preventDefault();
      const reason = form.querySelector('input[type=radio]:checked')?.value;
      if (!reason) return;
      problem.textContent = '';
      const answer = await parts.attempt(send, () => app.net.request('accounts.report', { kind: target.kind, id: target.id, reason, text: text.value.trim() }), message => { problem.textContent = message; });
      if (!answer) return;
      let blocked = false;
      if (block?.checked) {
        try { await a.privacy.block(target.id, true); blocked = true; } catch (err) { ui.toast(`The report was sent, but blocking did not work: ${err.message}`, { kind: 'warn' }); }
      }
      if (el.isConnected) thanks(el, target, answer, blocked);
    }

    const form = h('form.accounts-report-form', { onsubmit: submit, novalidate: true },
      h('div.accounts-report-who', null, isUser ? parts.face(person, 48) : h('span.accounts-report-world', null, icon('globe', 26)),
        h('div', null, h('h3.truncate', null, target.name), h('p.sub', null, isUser ? 'What happened?' : 'What is wrong with this world?'))),
      h('fieldset.accounts-report-reasons', null, h('legend.sr-only', null, 'Reason'), reasons),
      h('div.field', null, h('label.field-label.row.spread', { for: 'accounts-report-text' }, h('span', null, 'In your own words, if you like'), left), text,
        isUser ? h('p.field-help', null, 'No need to copy what was said: the server adds the last things you heard from them.') : null),
      block ? h('div.field.is-toggle.accounts-report-block', null, h('label', { for: 'accounts-report-block' }, h('b', null, 'Block as well'), h('span', null, 'You will no longer see or hear each other.')), block) : null,
      problem,
      h('div.foot', null, h('button', { onclick: () => panel.close() }, 'Cancel'), send));
    el.append(form);
  }

  const panel = ui.panel({ id: 'accounts.report', title: 'Report', icon: 'flag', size: 'sm', mount });
  return target => panel.open({ kind: target.kind ?? 'user', id: target.id, name: String(target.name ?? (target.kind === 'world' ? 'This world' : 'This person')) });
}
