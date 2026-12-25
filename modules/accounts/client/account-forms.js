// The paperwork of the tab "Sign-in": password forms, the printed ticket with the recovery code, and the questions before an account is deleted.
// Owner: W09.1.

const SHORTEST = 8;                      // characters of a password; the server decides, this only counts along
const COPIED_MS = 2200;

const more = n => `${n} more character${n === 1 ? '' : 's'}`;
/** ABCDEFGHJKLMNPQR -> ABCD-EFGH-JKLM-NPQR, easier to write down and to compare. */
export const groups = code => code.match(/.{1,4}/g) ?? [];

/** "Fern Gully, The Attic and 3 more". */
export function someOf(names, most = 3) {
  if (names.length <= most) return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${names.slice(0, most - 1).join(', ')} and ${names.length - most + 1} more`;
}

export function createForms(a) {
  const { app, parts } = a, { ui } = app, { h, icon } = ui;
  let count = 0;

  // ── one password ────────────────────────────────────────────────────────
  /** f: { key, label, fresh }. fresh: a new password, which counts how long it is. */
  function passwordField(f) {
    const id = `accounts-account-${++count}`, help = f.fresh ? h('p.field-help', { id: `${id}-help` }, `At least ${SHORTEST} characters`) : null;
    const error = h('p.field-error', { id: `${id}-error`, role: 'alert' });
    const input = h('input', {
      id, name: f.key, type: 'password', maxlength: 200, autocomplete: f.fresh ? 'new-password' : 'current-password', autocapitalize: 'off', spellcheck: 'false',
      'aria-describedby': `${help ? `${help.id} ` : ''}${error.id}`, oninput: () => { complain(''); measure(); },
    });
    const eye = h('button.ghost.square', { 'aria-label': 'Show the password', 'aria-pressed': false, onclick: () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      eye.setAttribute('aria-pressed', String(show));
      eye.replaceChildren(icon(show ? 'eye-off' : 'eye', 18));
    } }, icon('eye', 18));

    function measure() {
      if (!help) return;
      const missing = SHORTEST - input.value.normalize('NFC').length;
      help.classList.toggle('is-enough', missing <= 0);
      help.textContent = !input.value ? `At least ${SHORTEST} characters` : missing > 0 ? more(missing) : 'Long enough';
    }
    function complain(text) {
      error.textContent = text;
      if (help) help.hidden = !!text;
      if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    }
    const el = h('div.field', null, h('label.field-label', { for: id }, f.label), h('div.accounts-account-line', null, input, eye), help, error);
    return { key: f.key, input, el, complain };
  }

  /**
   * A form of passwords with one button. send(values) talks to the server; its refusal appears under the field it is about.
   * opts: { fields, action, primary, danger, icon, send, done, cancel }
   */
  function passwords({ fields, action, primary = true, icon: sign, send, done, cancel }) {
    const rows = fields.map(passwordField), me = app.store.get('me');
    const button = h('button', { type: 'submit', class: primary ? 'primary' : '' }, sign ? icon(sign, 18) : null, action);
    function refuse(message) {
      const about = rows.find(r => (r.key === 'password' || r.key === 'current') && /not your password|too many tries|enter your password/i.test(message)) ?? rows.at(-1);
      about.complain(message);
      about.input.focus();
      about.input.select();
      app.audio?.play('ui:error');
    }
    return h('form.accounts-account-form', {
      novalidate: true,
      onsubmit: async e => {
        e.preventDefault();
        for (const r of rows) r.complain('');
        const values = Object.fromEntries(rows.map(r => [r.key, r.input.value])), empty = rows.find(r => !r.input.value);
        if (empty) { empty.complain('Type something here first.'); empty.input.focus(); return; }
        const answer = await parts.attempt(button, () => send(values), refuse);
        if (answer) done(answer);
      },
    },
    // Password managers want to know whose password this is.
    h('input', { type: 'text', name: 'username', autocomplete: 'username', value: me.name, hidden: true, readOnly: true, tabindex: '-1' }),
    rows.map(r => r.el), h('div.row.wrap', null, button, cancel ? h('button.ghost', { onclick: cancel }, 'Cancel') : null));
  }

  // ── the ticket ──────────────────────────────────────────────────────────
  app.audio?.define('accounts:print', {
    bus: 'ui', volume: 0.42, seconds: 1.25, jitter: 0.02, caption: 'A ticket is printed',
    make(ctx, out, at) {
      const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate), data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const strike = (t, seconds, f, gain) => {
        const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), amp = ctx.createGain();
        src.buffer = noise;
        band.type = 'bandpass'; band.frequency.value = f; band.Q.value = 1.4;
        amp.gain.setValueAtTime(gain, at + t);
        amp.gain.exponentialRampToValueAtTime(0.0008, at + t + seconds);
        src.connect(band).connect(amp).connect(out);
        src.start(at + t);
        src.stop(at + t + seconds);
      };
      // Four lines of needles with a feed of the paper between them, then the tear.
      for (let line = 0; line < 4; line++) {
        for (let n = 0; n < 7; n++) strike(line * 0.21 + n * 0.021, 0.018, 2500 + (n % 3) * 420, 0.5);
        strike(line * 0.21 + 0.155, 0.05, 620, 0.55);
      }
      strike(0.93, 0.2, 3600, 0.6);
    },
  });

  /** Browsers only offer the clipboard on safe addresses. Over the local network the old way still works. */
  async function copy(text) {
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); return true; } catch { /* not allowed here: the old way */ }
    }
    const box = h('textarea.sr-only', { readOnly: true, value: text }), from = document.activeElement;
    ui.root.append(box);
    box.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    box.remove();
    from?.focus({ preventScroll: true });
    return ok;
  }

  /** The recovery code on paper. It is shown until done() is called by "I have written it down". */
  function ticket(code, done, { fresh = false } = {}) {
    const me = app.store.get('me'), date = new Date(app.net.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
    let timer = 0;
    const copyButton = h('button', { onclick: async () => {
      if (!await copy(groups(code).join('-'))) { ui.toast('Copying does not work in this browser. Write the code down instead.', { kind: 'warn' }); return; }
      clearTimeout(timer);
      copyButton.replaceChildren(icon('check', 18), 'Copied');
      timer = setTimeout(() => copyButton.replaceChildren(icon('copy', 18), 'Copy'), COPIED_MS);
    } }, icon('copy', 18), 'Copy');
    if (fresh) app.audio?.play('accounts:print');
    return h('div.accounts-account-print', null,
      h('div.accounts-account-slot', { class: fresh ? 'is-fresh' : '' },
        h('div.accounts-account-ticket', { role: 'group', 'aria-label': 'Your recovery code' },
          h('div.accounts-account-ticket-main', null,
            h('p.accounts-account-ticket-top', null, h('span', null, 'RECOVERY CODE'), h('span', null, date)),
            h('p.accounts-account-code', { 'aria-label': [...code].join(' ') }, groups(code).map(g => h('span', null, g))),
            h('p.accounts-account-ticket-low', null, h('span.truncate', null, `FOR ${me.name}`), h('span', null, 'GOOD FOR ONE SIGN-IN'))),
          h('div.accounts-account-stub', { 'aria-hidden': 'true' }, h('span', null, 'KEEP THIS')))),
      h('p.sub', null, 'Write it down or keep it with your passwords. It is shown only now, because the server does not keep the code itself. When you need it, type it in place of your password.'),
      h('div.row.wrap', null, h('button.primary', { onclick: done }, 'I have written it down'), copyButton));
  }

  // ── leaving for good ────────────────────────────────────────────────────
  const line = (sign, text) => h('li', null, icon(sign, 16), h('span', null, text));

  /** last: nobody else looks after this place, and nobody else has an account here. */
  function whatHappens(info, problem, last) {
    const coins = app.store.get('coins', 0), things = app.store.get('items', []).reduce((n, i) => n + i.qty, 0), { worlds } = info;
    const bag = [coins ? `${coins.toLocaleString('en-US')} coin${coins === 1 ? '' : 's'}` : null, things ? `${things.toLocaleString('en-US')} thing${things === 1 ? '' : 's'} in your bag` : null].filter(Boolean).join(' and ');
    return h('div.accounts-account-leave', null,
      problem ? h('p.field-error', { role: 'alert' }, icon('triangle-alert', 16), h('span', null, problem)) : null,
      h('div.accounts-account-lists', null,
        h('section.is-gone', null, h('h3', null, 'Gone for good'), h('ul', null,
          worlds.length ? line('x', `${worlds.length === 1 ? 'Your world' : `Your ${worlds.length} worlds:`} ${someOf(worlds)}`) : null,
          bag ? line('x', bag) : null,
          line('x', 'Friends, badges and scores'),
          line('x', 'Your name. Anybody can take it'),
          last ? line('x', 'Running this place. The next name that gets a password on this computer does it') : null)),
        h('section.is-kept', null, h('h3', null, 'Stays, without your name'), h('ul', null,
          line('minus', 'What you built in worlds of other people'),
          app.tryUse('social') ? line('minus', 'Letters you have sent') : null,
          line('minus', 'The list of coins that changed hands')))),
      h('p', null, 'If a moderator ever had to act on this account, the log keeps that entry, name included. Nobody can bring the rest back.'));
  }

  /** Asks until it is done or given up. Resolves true when the account is gone. */
  async function remove(info) {
    const me = app.store.get('me');
    const last = me.role === 'admin' && await app.net.request('accounts.last').then(r => r.last, () => false);
    let problem = null, typed = '';
    for (;;) {
      const answer = await ui.dialog({
        title: `Delete ${me.name}?`, body: whatHappens(info, problem, last),
        fields: [{ key: 'name', label: `Type ${me.name} to confirm`, type: 'text', value: typed, max: 40 }, ...(me.guest ? [] : [{ key: 'password', label: 'Your password', type: 'password', autocomplete: 'current-password', max: 200 }])],
        actions: [{ id: 'stay', label: 'Keep it' }, { id: 'go', label: 'Delete for good', primary: true, danger: true }],
      });
      if (answer?.action !== 'go') return false;
      typed = answer.values.name;
      try { await app.http.post('/api/account/delete', answer.values); return true; } catch (err) {
        problem = err.message;
        app.audio?.play('ui:error');
      }
    }
  }

  return { passwords, ticket, remove };
}
