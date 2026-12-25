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
  const bubbles = createBubbles(c), log = createLog(c, { onName: id => c.kit.openPerson(id), isMuted: id => c.mutes.has(id) });

  let part = null, field = null, chip = null, left = null, hint = null, go = null;
  // to: whom the open line is for. A person for a whisper, the party or the Row for these two, null for everybody here. whom: the person of a whisper while the line
  // is turned to others for a moment. partner: who whispered last.
  let isOpen = false, channel = 'here', to = null, whom = null, partner = null, worldId = null;
  // The mouse: had says whether the game held it when the line opened, want that it should get it back as soon as the browser lets go,
  // later that something else (a panel, a journey) stands in between.
  let had = false, want = false, later = false;
  const sent = [];                       // { channel, to, text }
  let recall = 0, base = null;           // base: the line as it was before arrow up
  // What was written and not sent, each with its addressee: a line never comes back addressed to anybody else. The newest one is last.
  const drafts = new Map();

  // ── who hears it ────────────────────────────────────────────────────────
  const party = () => c.party?.get?.() ?? null, row = () => c.rows?.mine?.() ?? null;
  const companyOf = { here: () => null, party, row, whisper: () => (channel === 'whisper' && to) || whom || partner };
  const possible = id => id === 'here' || Boolean(companyOf[id]());
  const keyOf = line => `${line.channel} ${line.to?.id ?? ''}`;

  function nameOf(id) {
    const met = app.players.get(id) ?? (partner?.id === id ? partner : null)
      ?? [c.friends?.list?.(), party()?.members, c.rows?.members?.()].flatMap(list => (Array.isArray(list) ? list : [])).find(p => p?.id === id);
    return met?.name ?? 'this person';
  }

  /** The writer turns the line to somebody else, or a new line begins. Only here may it become wider than it was. */
  function choose(next) {
    const who = possible(next) ? companyOf[next]() : null;
    address(who ? next : 'here', who && { id: who.id, name: who.name });
  }
  /** Shows whom the line is for. Whether these people can be reached is for the server to say: a line for a party that is over stays one, and is refused. */
  function address(next, who) {
    if (channel === 'whisper') whom = to;
    channel = next;
    to = who;
    if (!part) return;
    const world = app.store.get('world')?.name ?? 'this world';
    const label = { here: 'Here', party: 'Party', row: 'Row', whisper: `To ${to?.name}` }[channel];
    const invite = { here: `Say something in ${world}`, party: 'Say something to your party', row: `Say something to ${to?.name ?? 'your Row'}`, whisper: `Whisper to ${to?.name}` }[channel];
    part.dataset.channel = channel;
    chip.replaceChildren(icon(ICONS[channel], 17), h('span.truncate', null, label));
    field.placeholder = invite;
    field.setAttribute('aria-label', invite);
    const others = CHANNELS.some(id => id !== channel && possible(id));
    hint.replaceChildren(...[['Enter', 'send'], others ? ['Tab', 'who hears you'] : null, ['Esc', 'close']].filter(Boolean).map(([key, what]) => h('span', null, h('kbd', null, key), ` ${what}`)), h('span', null, h('kbd', null, '/help'), ' more'));
  }

  function turn(step) {
    if (channel === 'whisper' && step > 0 && partner && to && partner.id !== to.id && whom?.id !== partner.id) {        // somebody else has whispered meanwhile: they come first
      app.audio.play('ui:tab');
      address('whisper', partner);
      return;
    }
    let i = CHANNELS.indexOf(channel);
    do i = (i + step + CHANNELS.length) % CHANNELS.length; while (!possible(CHANNELS[i]));
    if (CHANNELS[i] !== channel) app.audio.play('ui:tab');
    choose(CHANNELS[i]);
  }

  // ── lines that wait ─────────────────────────────────────────────────────
  function keep(line) {
    if (!line.text.trim()) return;
    drafts.delete(keyOf(line));
    drafts.set(keyOf(line), line);
  }
  /** Puts a line that waited back into the field, with the people it was written for. */
  function resume(line) {
    drafts.delete(keyOf(line));
    address(line.channel, line.to);
    write(line.text);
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
      if (channel !== 'whisper') to = null;                                          // a party can be another one by now; a whisper goes on with the same person
      whom = null;
    } else if (who && !(channel === 'whisper' && to?.id === who.id)) keep({ channel, to, text: field.value });
    else { field.focus({ preventScroll: true }); return; }
    recall = sent.length;
    base = null;
    write('');
    const waiting = who ? drafts.get(keyOf({ channel: 'whisper', to: who })) : [...drafts.values()].at(-1);
    if (waiting) resume(waiting); else if (who) address('whisper', who); else if (to) address('whisper', to); else choose(channel);
    log.open(true);
    field.focus({ preventScroll: true });
  }

  /** back: the player goes on playing, so the mouse returns to the game at once. done: the line was sent or thrown away, otherwise it waits. */
  function close(back, done = false) {
    if (!isOpen) return;
    isOpen = false;
    if (!done) keep({ channel, to, text: field.value });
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
    if (turnTo && possible(turnTo)) { write(''); choose(turnTo); return; }          // the command without a text only changes who hears you
    const line = { channel, to, text }, message = { channel, text };
    close(true, true);
    if (!text) return;
    if (!sent.length || sent.at(-1).text !== text || keyOf(sent.at(-1)) !== keyOf(line)) sent.push(line);
    if (sent.length > RECALL) sent.shift();
    if (to) message.to = to.id;
    app.net.request('social.say', message).catch(err => {
      log.note(err.message, 'bad');
      app.audio.play('ui:error');
      if (drafts.has(keyOf(line))) return;                                            // something newer waits for the same people
      if (isOpen && !field.value && keyOf(line) === keyOf({ channel, to })) write(text); else keep(line);       // nothing that was written is lost
    });
  }

  function browse(step) {
    const next = Math.min(sent.length, Math.max(0, recall + step));
    if (next === recall) return;
    if (recall === sent.length) base = { channel, to, text: field.value };
    recall = next;
    // A line that went to a few comes back for those few. One that everybody heard is for whoever the line is for now.
    const line = next === sent.length ? base : sent[next], people = line.channel === 'here' ? base : line;
    address(people.channel, people.to);
    write(line.text);
  }

  const keys = {
    Enter: send,
    Escape() { close(true, true); },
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
    if (line.from && c.mutes.has(line.from.id)) return;                               // no sign, no sound, and no whisper to answer: it only waits in the log
    bubbles.show(line);
    if (line.channel !== 'whisper') { if (line.channel !== 'here' && line.from?.id !== c.kit.me()) app.audio.play('social:line'); return; }
    const mine = line.from.id === c.kit.me();
    partner = mine ? line.to : { id: line.from.id, name: line.from.name };
    if (!mine) app.audio.play('social:whisper');
  });
  app.net.on('accounts.blocked', ({ ids }) => { if (ids?.length) { log.without(ids); bubbles.without(ids); } });
  c.mutes.watch(() => { log.sift(); bubbles.without(c.mutes.list()); });

  app.bus.on('world:leave', () => close(false));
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
