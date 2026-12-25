// W07.2: invitations. The tab with codes and calls, the card of a call that arrives, the place where a code is typed, and the entry on other players.
import { person, copy, whoStays } from './people.js';

const HOUR = 3600000, DAY = 24 * HOUR;
const DAYS = [[1, 'A day'], [7, 'A week'], [30, '30 days']];

function left(ms) {
  if (ms < HOUR) return 'less than an hour left';
  if (ms < 2 * DAY) return `${Math.round(ms / HOUR)} hours left`;
  return `${Math.round(ms / DAY)} days left`;
}

/** Buttons of which one is chosen. */
function choice(h, label, options, value, change) {
  const buttons = options.map(([v, text]) => h('button', { role: 'radio', 'aria-checked': v === value, onclick: () => { value = v; buttons.forEach((b, i) => b.setAttribute('aria-checked', options[i][0] === v)); change?.(v); } }, text));
  return { el: h('div.seg', { role: 'radiogroup', 'aria-label': label }, buttons), get value() { return value; } };
}

const calling = async (app, c, card, p) => {
  await c.ask('call', { world: card.id, userId: p.userId ?? p.id });
  app.audio.play('coin:one');
  app.ui.toast(`${p.name} has been asked to come. They have two minutes to answer.`, { icon: 'megaphone' });
};

export function invitesTab(s, el) {
  const { app, c, ui, h, icon, d } = s, { card, may } = d;

  // ── a call, for people who are online ──
  const called = s.called ??= new Set();
  el.append(h('section', null, h('h3', null, 'Ask a friend to come'), d.friends.length
    ? h('div.list', null, d.friends.map(p => person(s, p, { actions: [{ label: called.has(p.userId) ? 'Asked' : 'Ask to come', kind: 'good', run: b => s.try(async () => { await calling(app, c, card, p); called.add(p.userId); b.textContent = 'Asked'; }, b) }] })))
    : h('p.sub', null, 'Friends who are online and somewhere else show up here. You can also ask anybody you meet: walk up to them, greet them and pick "Invite to a world of yours".')));
  if (!may.manage) return;

  // ── codes ──
  const role = choice(h, 'What the code is for', [['visitor', 'To visit'], ['editor', 'To build']], 'visitor', () => say()), days = choice(h, 'How long it works', DAYS, 7);
  const what = h('p.field-help'), say = () => { what.textContent = role.value === 'editor' ? 'Works once, for one person, and makes them a builder.' : 'Lets up to 25 people in, even while the world is private.'; };
  say();
  const make = h('button.primary', { onclick: () => s.try(async () => {
    const { code } = await s.ask('invite', { role: role.value, days: days.value });
    app.audio.play('tape:click');
    s.draw();
    s.page.querySelector(`[data-code="${code}"]`)?.scrollIntoView({ block: 'nearest' });
  }, make) }, icon('ticket', 18), 'Make a code');
  el.append(h('section', null, h('h3', null, 'Invitation codes'),
    h('div.worlds-keep-make', null, role.el, days.el, make), what,
    d.invites.length ? h('div.worlds-keep-codes', null, d.invites.map(i => ticket(i))) : h('p.sub', null, 'No code is out there right now. Make one and send it any way you like.')));

  /** The code opens nothing any more. Whoever came with it and is in there now stays, so the owner is asked about them. */
  async function withdraw(i) {
    const guests = i.role === 'visitor' && i.used ? (await c.ask('keep', { world: card.id })).here.filter(p => p.code).map(p => p.userId) : [];
    await s.ask('uninvite', { code: i.code });
    app.audio.play('door:close');
    if (s.open()) s.draw();
    if (guests.length) await whoStays(s, p => !p.code && guests.includes(p.userId));
  }

  function ticket(i) {
    const used = i.role === 'editor' ? 'for one builder' : i.used ? `${i.used} of ${i.most} came: ${i.who.join(', ')}${i.used > i.who.length ? ' and more' : ''}${i.used < i.most ? '' : '. Nobody new gets in with it, but they can come back'}` : 'nobody has used it yet';
    return h('div.worlds-keep-ticket', { data: { code: i.code } },
      h('div.worlds-keep-code', null, h('span.screen', null, i.code), h('span', null, i.role === 'editor' ? 'TO BUILD' : 'TO VISIT')),
      h('div.row.spread.gap-s', null, h('span.field-help.grow', null, `${left(i.until - app.net.now())}, ${used}`),
        h('button.small', { onclick: () => copy(s, i.code) }, icon('copy', 16), 'Copy'),
        h('button.small.ghost', { onclick: e => s.try(() => withdraw(i), e.currentTarget) }, 'Withdraw')));
  }
}

export function setupInvites(app, c) {
  const { ui, store, input } = app, { h, icon } = ui, me = () => store.get('me')?.id;

  // Two notes of a shop bell over a door that opens somewhere.
  app.audio.define('worlds:keep-call', { bus: 'ui', volume: 0.5, seconds: 1.9, make(ctx, out, at) {
    for (const [t, f] of [[0, 659.26], [0.22, 987.77], [0.9, 659.26], [1.12, 987.77]]) for (const [ratio, part, length] of [[1, 0.16, 0.75], [2.76, 0.05, 0.28], [5.4, 0.02, 0.12]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = f * ratio;
      gain.gain.setValueAtTime(0, at + t);
      gain.gain.linearRampToValueAtTime(part, at + t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0003, at + t + length);
      osc.connect(gain).connect(out);
      osc.start(at + t);
      osc.stop(at + t + length + 0.02);
    }
  } });

  // ── a call arrives ──────────────────────────────────────────────────────
  const cards = new Map();                                    // call -> takes the card away
  const lone = loneCard(app), question = d => (app.tryUse('social')?.ask ?? lone)(d);
  c.on('called', d => {
    cards.get(d.call)?.();
    cards.delete(d.call);
    if (d.off || !d.card) return;
    const { sky } = d.card, gone = () => { cards.delete(d.call); }, open = d.card.visibility !== 'private';
    // The picture of a private world is not handed out before somebody is in it. Its sky is.
    const face = h('div.worlds-call-face', { 'aria-hidden': 'true' }, open ? c.picture(d.card) : h('i', { style: { background: `linear-gradient(${sky.zenith}, ${sky.horizon} 74%, ${sky.ground} 75%)` } }));
    const answer = yes => async () => {
      gone();
      if (yes) ui.closeAll();
      await c.ask('answer', { call: d.call, yes });
    };
    cards.set(d.call, question({
      id: `worlds:${d.call}`, face, title: d.card.name, text: `${d.from.name} asks you to come${d.party ? ' and join the party' : ''}.`, tone: 'ember', sound: 'worlds:keep-call', yes: 'Come', no: 'Not now',
      seconds: Math.max(2, (d.until - app.net.now()) / 1000), onYes: answer(true), onNo: answer(false), onGone: gone,
    }));
  });
  // ── somebody said yes, and I am somewhere else ──────────────────────────
  // The card of a party that moves on, for one person: a clock of six seconds, and then the server takes me there.
  let along = null;                                           // takes the card away
  c.on('follow', d => {
    along?.();
    if (d.off) return;
    const left = () => String(Math.max(0, Math.ceil((d.at - app.net.now()) / 1000))), count = h('b.worlds-call-count', { 'aria-hidden': 'true' }, left());
    const timer = setInterval(() => { count.textContent = left(); }, 200), over = () => { clearInterval(timer); along = null; };
    const answer = go => async () => { over(); if (go) ui.closeAll(); await c.ask('along', { go }); };
    const close = question({
      id: 'worlds:along', face: count, title: d.title, text: 'You are coming along.', tone: 'bulb', urgent: true, sound: 'worlds:keep-call', yes: 'Go now', no: 'Stay',
      seconds: Math.max(1, (d.at - app.net.now()) / 1000), onYes: answer(true), onNo: answer(false), onGone: over,
    });
    along = () => { over(); close(); };
  });
  app.bus.on('net:lost', () => { for (const close of cards.values()) close(); cards.clear(); along?.(); });

  // ── on other players ────────────────────────────────────────────────────
  const near = p => !!app.players.get(p.id);
  const open = () => { const w = store.get('world'); return !!w && (w.visibility !== 'private' || ['owner', 'editor'].includes(store.get('role'))); };
  ui.playerMenu({
    id: 'worlds.call', icon: 'megaphone', order: 28, label: p => (near(p) ? 'Invite to a world of yours' : 'Invite to this world'), when: p => p.id !== me() && (near(p) || open()),
    async run(p) {
      const card = near(p) ? await c.parts.atlas.pick({ title: `Where should ${p.name} come?`, mine: true }) : store.get('world');
      if (card) await calling(app, c, card, p);
    },
  });

  // ── a code is typed ─────────────────────────────────────────────────────
  const panel = ui.panel({
    id: 'worlds-code', title: 'Invitation', icon: 'ticket', size: 'sm', menu: { label: 'Enter an invitation', order: 22, group: 'play' },
    mount(el) {
      const shape = v => { const t = v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8); return t.length > 4 ? `${t.slice(0, 4)}-${t.slice(4)}` : t; };
      const wrong = h('p.field-error', { role: 'alert' });
      const field = h('input.worlds-keep-type', { id: 'worlds-code-field', type: 'text', maxlength: 12, placeholder: '····-····', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', data: { autofocus: '' },
        oninput: () => { const end = field.selectionStart === field.value.length; const v = shape(field.value); if (end && v !== field.value) field.value = v; wrong.textContent = ''; field.removeAttribute('aria-invalid'); go.disabled = v.length < 9; },
        onkeydown: e => { if (e.key === 'Enter' && !go.disabled) go.click(); } });
      const go = h('button.primary.big.wide', { disabled: true, onclick: async () => {
        go.disabled = true;
        go.textContent = 'Looking for the door';
        try {
          const { card } = await c.ask('redeem', { code: shape(field.value) });
          if (store.get('world')?.id === card.id) ui.toast(card.role === 'editor' ? `You are a builder of ${card.name} now.` : 'You are already here.', { kind: 'good' });
          if (field.isConnected) ui.closeAll();
        } catch (err) {
          app.audio.play('ui:error');
          wrong.replaceChildren(icon('circle-alert', 17), err.message);
          field.setAttribute('aria-invalid', 'true');
          field.focus();
          field.select();
          go.disabled = false;
          go.textContent = 'Go in';
        }
      } }, 'Go in');
      el.append(h('div.col', null, h('label.sub', { for: 'worlds-code-field' }, 'Somebody gave you a code? Type it here, and the door opens.'), field, wrong, go));
    },
  });
  return { code: () => panel.open(), question };
}

/** The same card the people of this place know from friends and parties, for a server that runs without the social module. */
function loneCard(app) {
  const { h } = app.ui;
  let now = null, box = null, hud = null;
  function end(q, how) {
    if (now !== q) return;
    now = null;
    clearTimeout(q.timer);
    box.replaceChildren();
    hud.show(false);
    const fn = how === 'yes' ? q.d.onYes : how === 'no' ? q.d.onNo : how === 'gone' ? q.d.onGone : null;
    Promise.resolve().then(() => fn?.()).catch(err => app.ui.toast(err.message, { kind: 'bad' }));
  }
  const when = () => !!now && !app.tryUse('social')?.ask;
  app.input.action('worlds.come', { label: 'Come when somebody asks you', group: 'People', keys: ['KeyY'], hidden: true, when }, { down: () => end(now, 'yes') });
  app.input.action('worlds.stay', { label: 'Stay when somebody asks you', group: 'People', keys: ['KeyN'], hidden: true, when }, { down: () => end(now, 'no') });

  return d => {
    hud ??= app.ui.hud({ id: 'worlds.call', slot: 'right', order: 51, mount(el) { el.append(box = h('div.worlds-call-box', { role: 'region', 'aria-label': 'Somebody asks you to come', 'aria-live': 'polite' })); } });
    if (now) end(now, 'no');                                                // one door at a time; the older question gets a polite no
    const q = now = { d, timer: setTimeout(() => end(q, 'gone'), d.seconds * 1000) };
    const key = id => h('kbd', { 'aria-hidden': 'true' }, app.input.glyph(id));
    box.replaceChildren(h('div.worlds-call.takes-clicks', { style: { '--fuse': `${d.seconds}s` } }, h('div.row', null, d.face, h('div.grow', null, h('strong', null, d.title), h('p', null, d.text))),
      h('div.row.gap-s', null, h('button.small.good', { onclick: () => end(q, 'yes') }, key('worlds.come'), d.yes), h('button.small.ghost', { onclick: () => end(q, 'no') }, key('worlds.stay'), d.no)), h('i.worlds-call-fuse', { 'aria-hidden': 'true' })));
    hud.show(true);
    app.audio.play(d.sound);
    return () => end(q, 'taken');
  };
}
