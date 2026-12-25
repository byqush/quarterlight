// Bringing friends in: the panel with the address and its QR code, and the tab Network. Owner: W20.1.
import { MSG } from '../shared/ids.js';
import { qr } from '../shared/qr.js';
import { addressOf } from '../shared/words.js';
import { act, helpButton, when } from './lib.js';

const COPIED_MS = 2200, EDGE = 4;        // four free modules around a code, or telephones do not find it
const HERE = /^(127\.0\.0\.1|localhost|\[::1\])$/;

/** create(ops) -> { api?, start? }. ops: see index.js. */
export function create(ops) {
  const { app } = ops, { ui } = app, { h, icon } = ui;
  const views = new Set();               // what is on the screen now: draw() of the panel and of the tab
  let door = null, asked = false, seen = null, chosen = 0;

  const draw = () => { for (const fn of [...views]) fn(); };
  async function refresh() {
    try { door = await app.net.request(MSG.door); } catch (err) { app.log.warn('The doors did not answer:', err.message); return; }
    if (chosen >= door.addresses.length) chosen = 0;
    draw();
  }

  // ── small pieces ──────────────────────────────────────────────────────────
  /** Browsers offer the clipboard only on safe addresses. A friend on the network needs the old way. */
  async function copy(text) {
    if (navigator.clipboard?.writeText) try { await navigator.clipboard.writeText(text); return true; } catch { /* not allowed here: the old way */ }
    const box = h('textarea.sr-only', { readOnly: true, value: text }), from = document.activeElement;
    ui.root.append(box);
    box.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    box.remove();
    from?.focus({ preventScroll: true });
    return ok;
  }

  function copyButton(text, cls = 'button') {
    let timer = 0;
    const say = (name, words) => button.replaceChildren(icon(name, 18), words);
    const button = h(cls, { onclick: async () => {
      if (!await copy(text)) { ui.toast('This browser does not let me copy. Select the address and copy it yourself.', { kind: 'warn' }); return; }
      app.audio?.play('ui:confirm');
      clearTimeout(timer);
      say('check', 'Copied');
      timer = setTimeout(() => say('copy', 'Copy the address'), COPIED_MS);
    } });
    say('copy', 'Copy the address');
    return button;
  }

  /** Dark on paper, never the other way round: many telephones do not read light codes on dark. */
  function code(text) {
    const { size, dark } = qr(text), all = size + EDGE * 2;
    let d = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (dark(x, y)) { let n = 1; while (dark(x + n, y)) n++; d += `M${x + EDGE} ${y + EDGE}h${n}v1h-${n}z`; x += n; }
    return h('svg.ops-doors-code', { viewBox: `0 0 ${all} ${all}`, role: 'img', 'aria-label': `QR code of ${text}` }, h('path', { d }));
  }

  const note = (kind, ...words) => h('p.ops-note', { class: kind }, ...words);
  const noLauncher = () => note('is-warn', h('b', null, 'Quarterlight cannot open its doors by itself this time. '), 'It was not started with START.bat. Close it, then double-click START-LAN.bat in its folder.');

  // ── opening and closing ───────────────────────────────────────────────────
  async function change(open, button) {
    const outside = !HERE.test(location.hostname);
    const means = open
      ? [['users', 'Everybody on the same network can come in with just a name. Good at home, wrong on public Wi-Fi.'],
        ['lamp', 'The server stops for a few seconds. Everything is saved, and everybody comes back to the same spot.'],
        ['shield', 'Windows may ask on the computer Quarterlight runs on whether Node.js may be reached. Allow it for private networks.']]
      : [['door-closed', 'Everybody who plays from another computer or a telephone has to leave, until you open the doors again.'],
        ['lamp', 'The server stops for a few seconds. Everything is saved.'],
        ...(outside ? [['triangle-alert', 'That means you too: you are playing from another device now. The doors can only be opened again on the computer Quarterlight runs on.']] : [])];
    const answer = await ui.dialog({
      title: open ? 'Open the doors to your network?' : 'Close the doors?',
      body: h('ul.ops-doors-means', null, means.map(([name, text]) => h('li', null, icon(name, 20), h('span', null, text)))),
      actions: [{ id: 'no', label: open ? 'Keep them closed' : 'Keep them open' }, { id: 'yes', label: open ? 'Open the doors' : 'Close the doors', primary: true, danger: !open }],
    });
    if (answer?.action !== 'yes') return;
    asked = await act(app, button, () => app.net.request(MSG.network, { open }));
    if (asked) { app.audio?.play('ui:confirm'); draw(); }
  }

  /** The button, or, once something is announced, the seconds and the way back. Returns [element, stop]. */
  function lever() {
    if (ops.closing.at === null) {
      const button = h(door.open ? 'button' : 'button.primary', { disabled: !door.launcher, onclick: () => change(!door.open, button) }, icon(door.open ? 'door-closed' : 'door-open', 18), door.open ? 'Close the doors' : 'Open the doors');
      return [button, () => {}];
    }
    const left = h('b.num'), tick = () => { const s = Math.max(0, Math.ceil(((ops.closing.at ?? 0) - app.net.now()) / 1000)); left.textContent = s ? `${s} s` : 'a moment'; };
    const back = h('button', { onclick: () => act(app, back, () => app.net.request(MSG.stay)) }, icon('undo-2', 18), 'Take it back'), timer = setInterval(tick, 250);
    tick();
    return [h('div.ops-doors-soon', { role: 'status' }, icon('lamp', 20), h('span', null, 'The server stops in ', left), back), () => clearInterval(timer)];
  }

  /** Draws into el now and whenever something changes, and keeps the focus where it was when that is possible. */
  function live(el, build) {
    let stop = () => {};
    const redraw = () => {
      const at = el.contains(document.activeElement) ? [...el.querySelectorAll('button')].indexOf(document.activeElement) : -1;
      stop();
      const [parts, end] = door ? build() : [[h('p.sub', null, 'Looking at the doors ...')], () => {}];
      stop = end;
      el.replaceChildren(...parts.filter(Boolean));
      if (at >= 0) (el.querySelectorAll('button')[at] ?? el.querySelector('button'))?.focus({ preventScroll: true });
    };
    views.add(redraw);
    redraw();
    refresh();
    return () => { views.delete(redraw); stop(); };
  }

  // ── the panel for everybody ───────────────────────────────────────────────
  function share() {
    const { addresses, port } = door, url = addressOf(addresses[chosen], port);
    return h('div.ops-doors-share', null, code(url), h('div.ops-doors-way', null,
      h('h3', null, 'Point a telephone camera here'),
      h('p.sub', null, 'It has to be on the same network, usually your home Wi-Fi. A name is enough to play.'),
      h('div.label', null, 'Or type this into any browser'),
      h('p.ops-doors-address', null, url),
      copyButton(url, 'button.primary'),
      addresses.length > 1 ? h('div.ops-doors-others', null, h('span.dim', null, 'It does not open? Try another address:'),
        h('div.seg', null, addresses.map((a, i) => h('button', { 'aria-pressed': i === chosen, onclick: () => { chosen = i; draw(); } }, a)))) : null));
  }

  const panel = ui.panel({
    id: 'ops.doors', title: 'Bring friends', icon: 'door-open', size: 'md', menu: { label: 'Bring friends', order: 60, group: 'people' },
    when: () => !!door && (door.open || door.may || !!door.first),
    mount(el) {
      helpButton(app, el, () => 'ops:friends');
      return live(el, () => {
        if (door.open && door.addresses.length) return [[share()], () => {}];
        if (door.open) return [[note('is-warn', h('b', null, 'The doors are open, but nobody can reach them. '), 'The computer Quarterlight runs on is not in a home network right now. Connect it to the Wi-Fi, then open this again.')], () => {}];
        if (door.first) {
          const { you } = app.tryUse('accounts') ?? {};
          return [[h('div.ops-doors-closed', null, icon('door-closed', 56), h('h3', null, 'Only this computer can play'),
            h('p.sub', null, 'Give your name a password first. Then you look after this place, and can open the doors for friends at home.'),
            you ? h('button.primary', { onclick: () => you('account') }, icon('key-round', 18), 'Give your name a password') : null)], () => {}];
        }
        if (!door.may) return [[h('div.empty', null, icon('door-closed', 40), h('p', null, 'The doors are closed right now. Whoever runs this place can open them.'))], () => {}];
        const [button, end] = lever();
        return [[h('div.ops-doors-closed', null, icon('door-closed', 56), h('h3', null, 'Only this computer can play'),
          h('p.sub', null, 'Open the doors, and friends at home join with a telephone or another computer. They get an address and a code to scan.'), door.launcher ? button : noLauncher())], end];
      });
    },
  });

  // ── the tab for admins ────────────────────────────────────────────────────
  function mountTab(el) {
    const box = h('div.ops-doors-tab');
    el.append(box);
    return live(box, () => {
      const { open, addresses, port, launcher, last } = door, [button, end] = lever();
      return [[
        h('div.ops-doors-state', { class: open ? 'is-open' : '' }, icon(open ? 'door-open' : 'door-closed', 40),
          h('div.grow', null, h('h3', null, open ? 'The doors are open' : 'The doors are closed'),
            h('p.sub', null, open ? 'Everybody on this network can join with a name.' : 'Only the computer Quarterlight runs on can play.')), button),
        launcher ? null : noLauncher(),
        open && addresses.length ? h('section', null, h('div.label', null, addresses.length > 1 ? 'Addresses for friends' : 'Address for friends'),
          h('div.list', null, addresses.map((a, i) => h('div.item', null, h('span.item-main.ops-doors-address', null, addressOf(a, port)), h('button.small', { onclick: () => { chosen = i; panel.open(); } }, icon('qr-code', 18), 'Show the code'))))) : null,
        open && !addresses.length ? note('is-warn', 'This computer is not in a home network right now, so nobody can reach it.') : null,
        last ? h('section', null, h('div.label', null, 'Last change'),
          h('p.ops-doors-last', { class: last.ok ? 'is-good' : 'is-bad' }, icon(last.ok ? 'check' : 'triangle-alert', 20), h('span', null, last.text, h('small', null, `${last.ok ? 'Done' : 'Not done'} ${when(last.at)}`)))) : null,
        open ? note('', h('b', null, 'A friend cannot get in? '), 'Both devices have to be in the same network. On the computer Quarterlight runs on, Windows has to allow Node.js for private networks. ', 'The next double-click on START.bat starts with closed doors again.')
          : note('', h('b', null, 'Always open at home? '), 'Double-click START-LAN.bat instead of START.bat. You choose again at every start, so a laptop never opens by itself somewhere else.'),
      ], end];
    });
  }

  return {
    start() {
      ops.api.tab({ id: 'ops.network', title: 'Network', icon: 'house-wifi', order: 70, mount: mountTab });
      app.net.on(MSG.closing, draw);
      app.bus.on('net:lost', draw);
      app.bus.once('ready', async () => { await refresh(); seen = door?.last?.id ?? null; });
      app.store.on('me', (me, old) => { if (me?.role !== old?.role && app.net.online) refresh(); });
      app.bus.on('net:back', async () => {
        await refresh();
        const { last } = door ?? {};
        if (!asked || !last || last.id === seen) { seen = last?.id ?? seen; return; }
        asked = false;
        seen = last.id;
        if (last.ok && door.open && !ui.anyOpen()) { app.audio?.play('ui:confirm'); panel.open(); return; }      // the code is what the doors were opened for
        ui.toast(last.text, { kind: last.ok ? 'good' : 'bad', icon: last.ok ? (door.open ? 'door-open' : 'door-closed') : 'triangle-alert' });
      });
    },
  };
}
