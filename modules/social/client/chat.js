// The chat: the line you type into, the lines others see, and the bubbles above their heads. Owner: W10.1.
//
// createChat(c) returns
//   say(text)            says something in this world, as if typed. Returns a promise
//   whisper(userId)      opens the line, ready to whisper to this person
import { CHANNELS, MOST } from '../shared/messages.js';
import { createBubbles } from './bubbles.js';
import { createLog } from './chat-log.js';

const RECALL = 40;                       // own lines that arrow up brings back
const COUNT_FROM = 40;                   // characters left when the counter appears
const ICONS = { here: 'message-circle', party: 'users-round', row: 'flag', whisper: 'ear' };

export function createChat(c) {
  const { app } = c, { h, icon } = app.ui, { input } = app;
  const bubbles = createBubbles(c), log = createLog(c, { onName: id => c.kit.openPerson(id) });

  let part = null, field = null, chip = null, left = null, hint = null, go = null;
  let isOpen = false, draft = '', channel = 'here', target = null, partner = null, worldId = null;
  // The mouse: had says whether the game held it when the line opened, want that it should get it back as soon as the browser lets go,
  // later that something else (a panel, a journey) stands in between.
  let had = false, want = false, later = false;
  const sent = [];
  let recall = 0;

  // ── who hears it ────────────────────────────────────────────────────────
  const party = () => c.party?.get?.() ?? null, row = () => c.rows?.mine?.() ?? null;
  const possible = { here: () => true, party: () => Boolean(party()), row: () => Boolean(row()), whisper: () => Boolean(target ?? partner) };

  function nameOf(id) {
    const met = app.players.get(id) ?? (partner?.id === id ? partner : null)
      ?? [c.friends?.list?.(), party()?.members, c.rows?.members?.()].flatMap(list => (Array.isArray(list) ? list : [])).find(p => p?.id === id);
    return met?.name ?? 'this person';
  }

  function choose(next) {
    channel = possible[next]?.() ? next : 'here';
    if (channel === 'whisper') target ??= partner;
    if (!part) return;
    const world = app.store.get('world')?.name ?? 'this world';
    const label = { here: 'Here', party: 'Party', row: 'Row', whisper: `To ${target?.name}` }[channel];
    const invite = { here: `Say something in ${world}`, party: 'Say something to your party', row: `Say something to ${row()?.name ?? 'your Row'}`, whisper: `Whisper to ${target?.name}` }[channel];
    part.dataset.channel = channel;
    chip.replaceChildren(icon(ICONS[channel], 17), h('span.truncate', null, label));
    field.placeholder = invite;
    field.setAttribute('aria-label', invite);
    const others = CHANNELS.some(id => id !== channel && possible[id]());
    hint.replaceChildren(...[['Enter', 'send'], others ? ['Tab', 'who hears you'] : null, ['Esc', 'close']].filter(Boolean).map(([key, what]) => h('span', null, h('kbd', null, key), ` ${what}`)), h('span', null, h('kbd', null, '/help'), ' more'));
  }

  function turn(step) {
    let i = CHANNELS.indexOf(channel);
    do i = (i + step + CHANNELS.length) % CHANNELS.length; while (!possible[CHANNELS[i]]());
    if (CHANNELS[i] !== channel) app.audio.play('ui:tab');
    choose(CHANNELS[i]);
  }

  // ── opening and closing ─────────────────────────────────────────────────
  const hidden = () => app.ui.root.classList.contains('hidden-hud');

  function open(who = null) {
    if (!part || hidden()) return;
    if (!isOpen) {
      had = input.locked;
      want = later = false;
      input.unlock();
      isOpen = true;
      part.classList.add('is-open');
      field.value = draft;
      recall = sent.length;
      target = null;
    }
    if (who) { target = who; choose('whisper'); } else choose(channel);
    count();
    log.open(true);
    field.focus({ preventScroll: true });
  }

  /** back: the player goes on playing, so the mouse returns to the game at once. */
  function close(back) {
    if (!isOpen) return;
    isOpen = false;
    part.classList.remove('is-open');
    log.open(false);
    field.blur();
    if (back) catchMouse(); else later = had;
  }
  function catchMouse() {
    later = false;
    if (!had) return;
    want = true;
    input.lock();
  }

  // The browser hands the mouse over a moment after it was asked. What happened in between decides who gets it.
  document.addEventListener('pointerlockchange', () => {
    if (input.locked) {
      want = later = false;
      if (isOpen) { had = true; input.unlock(); }
    } else if (want && !isOpen) { want = false; input.lock(); }
  });
  app.bus.on('panel:open', () => close(false));
  app.bus.on('panel:close', () => queueMicrotask(() => { if (later && !app.ui.anyOpen()) catchMouse(); }));

  // ── typing ──────────────────────────────────────────────────────────────
  function count() {
    const n = MOST.chat - field.value.length;
    left.textContent = n <= COUNT_FROM ? n : '';
    left.classList.toggle('is-out', n === 0);
  }
  function write(text) {
    field.value = text;
    field.setSelectionRange(text.length, text.length);
    count();
  }

  function send() {
    const text = field.value.trim(), turnTo = { '/p': 'party', '/r': 'row' }[text.toLowerCase()];
    if (turnTo && possible[turnTo]()) { write(''); choose(turnTo); return; }          // the command without a text only changes who hears you
    draft = '';
    close(true);
    if (!text) return;
    if (sent.at(-1) !== text) sent.push(text);
    if (sent.length > RECALL) sent.shift();
    const message = { channel, text };
    if (channel === 'whisper') message.to = target.id;
    app.net.request('social.say', message).catch(err => {
      log.note(err.message, 'bad');
      app.audio.play('ui:error');
      if (isOpen) { if (!field.value) write(text); } else draft ||= text;             // nothing that was written is lost
    });
  }

  function browse(step) {
    const next = Math.min(sent.length, Math.max(0, recall + step));
    if (next === recall) return;
    if (recall === sent.length) draft = field.value;
    recall = next;
    write(next === sent.length ? draft : sent[next]);
  }

  const keys = {
    Enter: send,
    Escape() { draft = ''; close(true); },
    Tab: e => turn(e.shiftKey ? -1 : 1),
    ArrowUp: () => browse(-1),
    ArrowDown: () => browse(1),
    PageUp: () => log.scroll(-1),
    PageDown: () => log.scroll(1),
  };
  const oncePerPress = new Set(['Enter', 'Escape', 'Tab']);

  /** Nothing typed here may reach the game, or Escape would open the menu and arrows would move the focus. Releases may: the game has to know that W is up. */
  function onKey(e) {
    if (/^F\d+$/.test(e.key)) return;
    e.stopPropagation();
    if (e.isComposing || !Object.hasOwn(keys, e.key)) return;
    e.preventDefault();
    if (!(e.repeat && oncePerPress.has(e.key))) keys[e.key](e);
  }

  function onBlur() {
    if (!isOpen || !document.hasFocus()) return;                     // another window is in front: the line waits
    draft = field.value;
    close(false);
  }

  app.ui.hud({
    id: 'social.chat', slot: 'bottom-left', order: 0,
    mount(el) {
      chip = h('button.social-channel', { title: 'Who hears you', 'aria-label': 'Change who hears you', tabindex: '-1', onclick: () => turn(1) });
      left = h('span.social-left', { 'aria-hidden': 'true' });
      field = h('input', { type: 'text', maxlength: MOST.chat, autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', enterkeyhint: 'send', name: 'social-chat', onkeydown: onKey, oninput: count, onblur: onBlur });
      go = h('button.square.primary.social-send', { 'aria-label': 'Send', tabindex: '-1', onclick: send }, icon('send', 20));
      hint = h('div.social-keys', { 'aria-hidden': 'true' });
      part = h('div.social-chat', { data: { channel: 'here' } },
        log.el, h('div.social-write', null, chip, h('div.social-field', null, field, left), go), hint,
        h('button.square.social-talk', { 'aria-label': 'Chat', onclick: () => open() }, icon('message-circle', 22)));
      // A press on a name or on the channel must not take the focus away from the line, or it would close under the finger.
      part.addEventListener('mousedown', e => { if (isOpen && e.target !== field) e.preventDefault(); });
      el.append(part);
    },
  });

  input.action('social.chat', { label: 'Chat', group: 'People', keys: ['Enter'], when: () => !hidden() }, { down: () => open() });

  // ── what arrives ────────────────────────────────────────────────────────
  app.net.on('social.line', line => {
    log.add(line);
    bubbles.show(line);
    if (line.channel !== 'whisper') { if (line.channel !== 'here' && line.from?.id !== c.kit.me()) app.audio.play('social:line'); return; }
    const mine = line.from.id === c.kit.me();
    partner = mine ? line.to : { id: line.from.id, name: line.from.name };
    if (!mine) app.audio.play('social:whisper');
  });
  app.net.on('accounts.blocked', ({ ids }) => { if (ids?.length) { log.without(ids); bubbles.without(ids); } });

  app.bus.on('world:leave', () => { if (isOpen) draft = field.value; close(false); });
  app.bus.on('world:enter', ({ world }) => {
    if (world.id !== worldId) log.place(world.name);
    worldId = world.id;
    if (later && !app.ui.anyOpen()) catchMouse();
    app.net.request('social.history').then(({ lines }) => { for (const line of lines) log.add(line, { old: true }); },
      err => app.log.warn('What was said here before could not be loaded:', err.message));
  });

  app.ui.playerMenu({ id: 'social.whisper', label: 'Whisper', icon: ICONS.whisper, order: 10, run: p => whisper(p.id) });

  function whisper(userId) {
    const who = { id: userId, name: nameOf(userId) };
    if (app.ui.anyOpen()) app.ui.closeAll();
    open(who);
  }

  return {
    say: text => app.net.request('social.say', { channel: 'here', text }),
    whisper,
  };
}
