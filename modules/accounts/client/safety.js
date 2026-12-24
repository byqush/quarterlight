// Reporting somebody, being told about a warning or a mute, and the way to the desk of the staff. Owner: W09.4.
import { TELL } from '../shared/messages.js';
import { createReport } from './report.js';
import { createDesk } from './desk.js';
import { createHost } from './host.js';

const READ = 'ql.accounts.warned';        // the last warning this browser has shown and somebody has closed with the button
const DAY = 86400000;

/** The end of a mute by the clock on the wall: "today at 21:40", "on 3 January at 09:00". */
export function clockTime(at, now = Date.now()) {
  const d = new Date(at), time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date(now).toDateString()) return `today at ${time}`;
  if (d.toDateString() === new Date(now + DAY).toDateString()) return `tomorrow at ${time}`;
  return `on ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(at - now > 300 * DAY && { year: 'numeric' }) })} at ${time}`;
}

export function createSafety(a) {
  const { app } = a, { ui } = app, { h } = ui;
  const report = createReport(a), desk = createDesk(a);
  createHost(a, desk);

  // ── being told ──────────────────────────────────────────────────────────
  const shown = new Set();                // measures this page has already explained: a line that drops and returns must not ask twice
  let quiet = false, queue = Promise.resolve();
  const inTurn = fn => { queue = queue.then(fn).catch(err => app.log.error('telling about a measure', err)); };
  const remembered = () => { try { return localStorage.getItem(READ); } catch { return null; } };
  const words = (reason, ...more) => h('div', null, h('blockquote.accounts-safety-reason', null, reason), more.map(line => h('p', null, line)));

  app.net.on(TELL.muted, ({ id, until, reason }) => {
    if (until === null) {
      if (quiet) ui.toast('You can speak again.', { kind: 'good', icon: 'message-circle' });
      quiet = false;
      return;
    }
    quiet = true;
    if (shown.has(id)) return;
    shown.add(id);
    const now = app.net.now(), end = until ? `It ends by itself ${clockTime(until, now)}.` : 'It stays until a moderator lifts it.';
    inTurn(() => ui.dialog({
      title: 'You are muted for now',
      body: words(reason, end, 'Until then nobody hears or reads you: no chat, no letters, no new words on your card, on signs or on worlds.', 'You can still play, build and read along.'),
      actions: [{ id: 'ok', label: 'I understand', primary: true }],
    }));
  });

  app.net.on(TELL.warned, ({ id, reason, at }) => {
    const key = `${id}:${at}`;
    if (shown.has(id) || remembered() === key) return;
    shown.add(id);
    inTurn(async () => {
      const answer = await ui.dialog({
        title: 'A moderator asks you to stop', body: words(reason, 'This is a warning. If you stop now, nothing else happens.'),
        actions: [{ id: 'ok', label: 'I understand', primary: true }],
      });
      if (answer) try { localStorage.setItem(READ, key); } catch { /* a browser without storage shows it again next time */ }
    });
  });

  // ── the menu on a person ────────────────────────────────────────────────
  ui.playerMenu({ id: 'accounts.report', label: 'Report', icon: 'flag', group: 'more', order: 90, run: p => report({ kind: 'user', id: p.id, name: p.name }) });
  ui.playerMenu({ id: 'accounts.staff', label: 'Look up at the Front desk', icon: 'concierge-bell', group: 'more', order: 95, when: () => desk.isStaff(), run: p => desk.person(p.id) });

  return { report };
}
