// Small helpers for all parts of ops in the browser. Frozen while the workers build: ask the lead.
const STYLE_LIMIT = 4000;                // ms; a slow style sheet must not hold up the platform

export function loadStyles(app, names) {
  return Promise.all(names.map(name => new Promise(done => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = app.url(`style/${name}.css`);
    link.onload = done;
    link.onerror = () => { app.log.error(`The style sheet ${name}.css could not be loaded`); done(); };
    setTimeout(done, STYLE_LIMIT);
    document.head.append(link);
  })));
}

/** 1 -> "1 block", 3000 -> "3,000 blocks" */
export const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;

/** Runs an async act of a button: the button sleeps meanwhile, and a refusal is said in the words of the server. True when it worked. */
export async function act(app, button, fn) {
  if (button?.disabled) return false;
  if (button) button.disabled = true;
  try { await fn(); return true; } catch (err) { app.ui.toast(err.message, { kind: 'bad', icon: 'triangle-alert' }); return false; } finally { if (button) button.disabled = false; }
}

/** "today, 21:40", "yesterday, 09:05", "3 January, 18:00" */
export function when(at, now = Date.now()) {
  const d = new Date(at), time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date(now).toDateString()) return `today, ${time}`;
  if (d.toDateString() === new Date(now - 86400000).toDateString()) return `yesterday, ${time}`;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}, ${time}`;
}

/** A question mark in the head of a panel that opens the handbook. page(): the page that fits right now. The way back leads here again. */
export function helpButton(app, el, page) {
  const { h, icon } = app.ui;
  const tools = el.closest('.panel')?.querySelector('.panel-tools');
  tools?.querySelector('.ops-help')?.remove();               // opened again while it is open, the panel keeps its head
  tools?.append(h('button.ghost.square.small.ops-help', { 'aria-label': 'How this works', title: 'How this works', onclick: () => app.ui.help(page()) }, icon('circle-help', 19)));
}

/** The server clock in the words of this computer. */
export const local = (app, at) => at - app.net.now() + Date.now();
