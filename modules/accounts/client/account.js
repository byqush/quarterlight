// The tab "Sign-in": password, recovery code, devices, leaving for good. Owner: W09.1.
import { month } from '../shared/time.js';
import { createForms } from './account-forms.js';

const READ_MS = 2400, DARK_MS = 2200;      // the farewell: first it can be read, then the light goes out
const PHONE = /iPhone|Android|iPad/;

export function createAccount(a) {
  const { app, parts } = a, { ui } = app, { h, icon } = ui, forms = createForms(a);
  let code = null;                       // a printed code that nobody has confirmed yet: it waits here when the tab is left
  let claiming = false;

  const put = (el, ...nodes) => parts.swap(el, ...nodes.flat().filter(Boolean));
  const load = () => app.http.get('/api/account');

  /** The name on its sign. The bulbs over it burn once it has a password. */
  const plate = (me, sub) => h('header.accounts-account-plate', { class: me.guest ? 'is-dark' : '' }, h('i.bulbs', { 'aria-hidden': 'true', style: { '--lit': me.guest ? '0%' : '110%' } }),
    h('strong', null, me.name), h('p', null, sub));

  /** Whoever came here for one thing finds the cursor in its field. The panel takes the focus first, once it stands. */
  const land = part => setTimeout(() => { const field = part.querySelector('input:not([hidden])'); field?.focus({ preventScroll: true }); field?.scrollIntoView({ block: 'center' }); }, 60);

  // ── a guest ─────────────────────────────────────────────────────────────
  function guest(el, me, now) {
    const promise = (sign, title, text) => h('li', null, icon(sign, 22), h('div', null, h('b', null, title), h('p', null, text)));
    const form = forms.passwords({
      fields: [{ key: 'password', label: `A password for ${me.name}`, fresh: true }], action: 'Keep this name', icon: 'key-round',
      async send({ password }) {
        claiming = true;
        try { return await app.http.post('/api/claim', { password }); } finally { claiming = false; }
      },
      done({ me: mine }) {
        app.store.set('me', mine);
        app.audio?.play('marquee:ignite');
        ui.toast(`${mine.name} is yours now.`, { kind: 'good' });
        if (el.isConnected) { draw(el); a.way.asked('code'); }     // the code is the next thing on this page
      },
    });
    el.replaceChildren(plate(me, 'You are playing as a guest'),
      h('div.accounts-account-offer', null,
        h('section', null, h('h3', null, 'Make this name yours'), h('p.sub', null, 'One password is all it takes. No e-mail, no phone number, and you keep everything you have.'), form),
        h('ul', null,
          promise('log-in', 'Come back from anywhere', 'Sign in with any browser that can reach this place.'),
          promise('shield-check', 'Nobody can take it', 'Your name, your worlds and your things belong to you alone.'),
          promise('cookie', 'Until then it can get lost', 'If this browser forgets you, nobody can bring the name back.'))),
      leaving(() => load(), 'Delete this guest', 'You do not have to: a guest who never returns bothers nobody. But if you like things tidy, everything goes at once.'));
    if (now) land(form);
  }

  // ── an account ──────────────────────────────────────────────────────────
  function own(el, me, first, now) {
    let info = first;
    const password = h('section.accounts-section'), recovery = h('section.accounts-section'), devices = h('section.accounts-section');
    const heading = (title, sub) => [h('h3', null, title), sub && h('p.sub', null, sub)];

    function drawPassword(open = info.recovered) {
      const { recovered } = info;
      password.classList.toggle('is-urgent', recovered);
      const close = () => { drawPassword(false); password.querySelector('button')?.focus(); };
      const form = () => forms.passwords({
        fields: [...(recovered ? [] : [{ key: 'current', label: 'Your password now' }]), { key: 'next', label: 'New password', fresh: true }],
        action: recovered ? 'Save new password' : 'Change password', cancel: recovered ? null : close,
        send: ({ current, next }) => app.http.post('/api/account/password', { ...(current && { current }), next }),
        done(fresh) {
          const others = info.devices.length - 1, paper = info.hasRecovery && !fresh.hasRecovery;
          info = fresh;
          a.way.asked('own');
          if (!fresh.hasRecovery) code = null;               // it may still stand there unconfirmed, and nobody should write down a dead one
          drawPassword(false); drawRecovery(); drawDevices();
          ui.toast(`${others > 0 ? 'Saved. Every other browser has been signed out.' : 'Your new password is saved.'}${paper ? ' The recovery code you had printed has ended too: print a new one below.' : ''}`, { kind: 'good' });
        },
      });
      put(password, recovered
        ? heading('Choose a new password', 'You came in with your recovery code, and it is used up now. Set a new password while you are here. Nobody will ask for the old one.')
        : heading('Password', open ? `Changing it signs out every other browser.${info.hasRecovery || code ? ' The recovery code you have printed ends as well, and you print a new one afterwards.' : ''}` : null),
      open ? form() : h('button', { onclick: () => { drawPassword(true); password.querySelector('input:not([hidden])').focus(); } }, 'Change password'));
    }

    function drawRecovery(asking = false, fresh = false) {
      recovery.hidden = info.recovered;                      // printing one needs the password, and that comes first
      if (code) {
        put(recovery, h('h3', null, 'Your recovery code'), forms.ticket(code, () => {
          code = null;
          drawRecovery();
          ui.toast('Good. Keep it where you will find it again.', { kind: 'good' });
        }, { fresh }));
        return;
      }
      const has = info.hasRecovery;
      const status = has ? h('p.accounts-account-status.is-good', null, icon('ticket-check', 20), h('span', null, `Printed ${parts.ago(info.recoveryAt)}. It works once, then you print a new one.`))
        : h('p.accounts-account-status', null, icon('ticket', 20), h('span', null, 'Nobody can send you a forgotten password. A recovery code on paper lets you in without it.'));
      const form = () => forms.passwords({
        fields: [{ key: 'password', label: 'Your password' }], action: 'Print', icon: 'printer', cancel: () => { drawRecovery(); recovery.querySelector('button')?.focus(); },
        send: ({ password: secret }) => app.http.post('/api/account/recovery', { password: secret }),
        done(answer) {
          code = answer.code;
          info = { ...info, hasRecovery: true, recoveryAt: app.net.now() };
          drawRecovery(false, true);
          recovery.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        },
      });
      put(recovery, h('h3', null, 'Recovery code'), status, asking
        ? [has && h('p.sub', null, 'The code you have now stops working as soon as the new one is printed.'), form()]
        : [has && h('p.sub', null, 'If somebody else may have seen it, print a new one: that ends the old one. A new password ends it as well.'),
          h('button', { class: has ? '' : 'primary', onclick: () => { drawRecovery(true); recovery.querySelector('input:not([hidden])').focus(); } }, icon('printer', 18), has ? 'Print a new one' : 'Print a recovery code')]);
    }

    function drawDevices() {
      const others = info.devices.filter(d => !d.current);
      const end = body => async e => {
        const fresh = await parts.attempt(e.currentTarget, () => app.http.post('/api/account/signout', body));
        if (!fresh) return;
        info = fresh;
        drawDevices();
        ui.toast(body.others ? 'Every other browser has been signed out.' : 'That browser has been signed out.', { kind: 'good' });
      };
      const row = d => h('div.item', null, h('span.accounts-account-device', { class: d.current ? 'is-here' : '' }, icon(PHONE.test(d.label) ? 'smartphone' : 'monitor', 22)),
        h('span.item-main', null, h('span.item-title', null, d.label),
          h('span.item-sub', null, d.current ? 'Signed in ' : d.online ? 'Playing right now, signed in ' : `Last here ${parts.ago(d.seen)}, signed in `, parts.ago(d.created))),
        d.current ? h('span.badge.good', null, 'You are here') : h('button.small', { onclick: end({ id: d.id }), 'aria-label': `Sign out ${d.label}` }, 'Sign out'));
      put(devices, heading('Where you are signed in', others.length ? 'Something here that is not yours? Sign it out, then change your password.' : 'Only here.'),
        h('div.list', null, info.devices.map(row)),
        others.length > 1 && h('button.accounts-account-all', { onclick: end({ others: true }) }, icon('log-out', 18), 'Sign out all others'));
    }

    const changing = now === 'own', printing = now && !changing && !info.hasRecovery && !info.recovered && !code;
    drawPassword(changing || info.recovered); drawRecovery(printing); drawDevices();
    if (changing) land(password); else if (printing) land(recovery);
    el.replaceChildren(plate(me, `Yours, and here since ${month(info.created)}`), password, recovery, devices,
      leaving(load, 'Delete account', 'Deletes your worlds, your things and your name. You will see exactly what goes before anything happens.'));
  }

  // ── leaving for good ────────────────────────────────────────────────────
  function leaving(fresh, label, sub) {
    const button = h('button.danger', { onclick: async () => {
      const info = await parts.attempt(button, fresh);       // the list of worlds should be true at this moment
      if (!info || !await forms.remove(info)) return;
      const { name } = app.store.get('me');
      app.net._stop();                                       // the server ends the line a moment after its answer; left alone it would dial again and say "you are signed out" over the farewell
      code = null;                                           // a code nobody has written down opens nothing any more, and the farewell is no place to be reminded of it
      ui.closeAll();
      ui.banner(`GOODNIGHT, ${name.toUpperCase()}`, { sub: 'Your light is out. Thank you for playing.', tone: 'ash', ms: READ_MS + DARK_MS + 1000 });
      setTimeout(() => ui.fade(1, DARK_MS).then(() => location.assign(location.pathname)), READ_MS);       // a fresh page is the way back to the title
    } }, label);
    return h('section.accounts-section', null, h('h3', null, 'Leave for good'), h('p.sub', null, sub), button);
  }

  // ── the tab ─────────────────────────────────────────────────────────────
  /** now: what somebody came for: 'own', a new password; anything else, the first password or the printing of the code. */
  function draw(el, now = false) {
    const me = app.store.get('me');
    if (me.guest) guest(el, me, now);
    else parts.fill(el, load, info => { const box = h('div'); own(box, me, info, now); return box; });
  }

  a.panel.tab({
    id: 'account', label: 'Sign-in', icon: 'key-round', order: 40,
    mount(el, data) {
      const box = h('div.accounts-account');
      let wasGuest = app.store.get('me').guest, timer = 0;
      el.append(box);
      draw(box, data?.now);
      // The name can also get its password elsewhere, for example in the menu. The new session needs a moment to arrive here.
      const off = app.store.on('me', me => {
        if (me.guest === wasGuest) return;
        wasGuest = me.guest;
        if (!claiming) timer = setTimeout(() => { if (box.isConnected) draw(box); }, 600);
      });
      return () => {
        off();
        clearTimeout(timer);
        if (code) ui.toast('Your recovery code is still waiting under Sign-in. Write it down before you close this page.', { kind: 'warn' });
      };
    },
  });

  // Whoever came in with a recovery code needs a new password next.
  app.bus.on('ready', async () => {
    if (app.store.get('me')?.guest !== false) return;
    try { if ((await load()).recovered) a.panel.open('account'); } catch (err) { app.log.debug('account:', err.message); }
  });

  return {};
}
