// The Ring and the Lot in the browser: signing up, stakes, score, watching, results. Owner: W15.4.
// The server owns lists, stakes and points (server/rings.js). Here stand the panel at the post, the one question that is open at a time, and what one sees and hears of a match.
// api: open(place) opens the list of 'ring' or 'lot'; asks() is true while a line of theirs stands at the top, asks(true) only while it is a question with a yes.
import { MARK, MSG, STATE, TELL } from '../shared/ids.js';
import { RULES, STAKES } from '../shared/defs/rings.js';
import { clang, noise, tone } from './lib.js';
import { boards, clock } from './rings/board.js';
import { models } from './rings/models.js';

const ASK = 14;                            // metres round a post within which one is asked whether to join
const WIDE = 0.65;                         // metres from the middle of a post within which the line of sight has to pass it: its own width and a little
const ROOM = 23;                           // rem beside the card of a person that an offer needs (.arena-ring-over)
const AGAIN = 25000;                       // ms after the end in which the key still means "once more"
const SURE = 4000;                         // ms in which a second press gives the match up
const CARD = 8000;                         // ms the result stays
const SETTLE = 600;                        // ms after a card of somebody else has gone in which our keys count for nothing: they were meant for it
const NAME = { ring: 'the Ring', lot: 'the Lot' }, PLACES = ['ring', 'lot'];
const coins = n => `${n} coins`, forStake = n => (n ? `for ${n} coins` : 'without coins');

export function create(arena) {
  const { app } = arena, { ui, input, net } = app, { h } = ui;
  const stateOf = place => app.store.get('state')?.[STATE[place]] ?? null, myId = () => app.store.get('me')?.id, purse = () => app.store.get('coins', 0);
  const last = { place: null, at: -Infinity, machine: false };
  let sureUntil = 0, no = '', card = null, barred = '';      // barred: why I may not fight for coins, as the server says it

  models(arena);
  const { current } = boards(arena);
  sounds(app.audio);
  const play = (id, opts) => app.audio.play(`arena:ring-${id}`, opts);
  const send = (what, place, more = {}) => net.request(MSG.ring, { do: what, place, ...more });
  const ask = (...args) => send(...args).catch(err => ui.toast(err.message, { kind: 'warn' }));
  /** Asked before anybody chooses: a stake one may not set is not offered. */
  const learn = () => (arena.inYard() ? send('terms', 'ring').then(({ no: why }) => { barred = why; }).catch(() => {}) : Promise.resolve());

  /** Where my name stands: [place, list, entry] or null. */
  function mine() {
    const id = myId();
    for (const place of PLACES) { const s = stateOf(place), e = s?.list?.find(x => x.id === id); if (e) return [place, s, e]; }
    return null;
  }

  // ── the panel at the post ───────────────────────────────────────────────
  const panel = ui.panel({
    id: 'arena.rings', title: 'Next match', icon: 'swords', size: 'md', when: () => arena.inYard(),
    mount(root, start = 'ring') {
      const place = PLACES.includes(start) ? start : 'ring', lot = place === 'lot', first = stateOf(place);
      let stake = first?.list?.[0]?.stake ?? 0, mode = first?.list?.[0]?.mode === 'lamp' ? 'lamp' : 'teams', busy = false, touched = false, error = '';
      const body = h('div.arena-ring-panel', { class: `is-${place}` });
      root.append(body);

      async function go(what, more) {
        if (busy) return;
        busy = true; error = '';
        try { await send(what, place, more); if (what === 'sign' || what === 'ready') { play('coin'); ui.closeAll(); return; } } catch (err) { error = err.message; }
        busy = false;
        draw();
      }
      const focus = () => body.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      const choose = () => { touched = true; error = ''; draw(); };           // what the server refused was the choice before; its words stand where the sentence about the stake stands
      function draw() {
        const s = stateOf(place), list = s?.list ?? [], me = list.find(e => e.id === myId()), others = list.filter(e => e !== me), host = list[0], has = purse(), key = focus();
        const bound = lot && others.length > 0 && host !== me;             // in the Lot the first one sets the terms
        if (bound) { stake = host.stake; mode = host.mode; } else if (!touched) { stake = me?.stake ?? others[0]?.stake ?? stake; if (stake > has) stake = STAKES.filter(n => n <= has).at(-1) ?? 0; if (barred) stake = 0; }
        const running = s?.match && s.match.phase !== 'over', short = stake > has || (!!stake && !!barred), same = others.length > 0 && others.every(e => e.stake === stake && (!lot || e.mode === mode)), unchanged = me && me.stake === stake && (!lot || me.mode === mode);
        const n = Math.max(2, list.length + (me ? 0 : 1)), pot = stake * (lot ? n : 2);
        const label = !me ? (!others.length ? 'Put my name down' : lot ? `Join ${forStake(stake)}` : same ? `Fight ${others[0].name} ${forStake(stake)}` : `Offer ${coins(stake)} instead`) : unchanged ? 'I am ready' : others.length && same ? `Agree to ${coins(stake)}` : 'Change my offer';
        body.replaceChildren(...[
          h('p.arena-ring-rule', null, lot ? 'Two sides, two to eight people. With an odd number the smaller side gets shields.' : 'One against one. Whoever wins two rounds first has won. A round lasts a minute at most.'),
          h('section', null, h('h3', null, running ? 'After the match that is on' : 'On the list'),
            list.length ? h('ul.arena-ring-list', null, list.map(e => h('li', { class: e === me ? 'is-me' : '' }, h('i', { 'aria-hidden': 'true' }), h('b', null, e === me ? 'You' : e.name), h('span', null, e.stake ? `${e.stake} coins` : 'without coins'), e.away ? h('em', null, 'offline') : lot && e.ready ? h('em', null, 'ready') : null)))
              : h('p.arena-ring-nobody', null, "YOU'VE GOT NEXT")),
          lot ? h('section', null, h('h3', null, 'What wins'), h('div.arena-ring-modes', { role: 'group', 'aria-label': 'What wins' },
            [['teams', 'Lights out', `The first side that puts out ${RULES.to.teams} lights.`], ['lamp', 'Three lamps', `Stand by a lamp to turn it. Each one you hold gives a point a second. ${RULES.to.lamp} win.`]].map(([id, title, text]) =>
              h('button.card', { type: 'button', disabled: bound, 'aria-pressed': String(mode === id), data: { key: id }, onclick: () => { mode = id; choose(); } }, h('span.card-title', null, title), h('span.card-meta', null, text))))) : null,
          h('section', null, h('h3', null, 'At stake, each'), h('div.arena-ring-stakes', { role: 'group', 'aria-label': 'Stake of each person' },
            STAKES.map(v => h('button', { type: 'button', disabled: bound || v > has || (!!v && !!barred), 'aria-pressed': String(stake === v), data: { key: `s${v}` }, onclick: () => { stake = v; choose(); } }, v ? h('span.coins', null, String(v)) : 'Nothing'))),
            h('p.arena-ring-note', { class: error ? 'is-short is-error' : short ? 'is-short' : '', role: error ? 'alert' : null }, error ? error : barred ? `${barred} ${bound && stake ? 'Wait for the next match: everybody may fight without coins.' : 'Everybody may fight without coins, and a win is a win.'}` : short ? `You have ${has} coins. Wait for the next match, or start one for less.`
              : !stake ? (has < STAKES[1] ? `You have ${has} coins, so this one is for the fun of it.` : 'For the fun of it. It still counts as a win.')
              : bound ? `${host.name} has set this. ${lot ? 'The winners share' : 'The winner takes'} ${pot} coins. A draw gives everything back.` : `${lot ? 'The winners share' : 'The winner takes'} ${pot} coins. It counts only when everybody has chosen ${stake}. A draw gives it back.`)),
          h('div.foot', null, me ? h('button.ghost', { type: 'button', data: { key: 'off' }, onclick: () => go('leave') }, 'Take my name off') : null,
            h('button.primary.big', { type: 'button', disabled: busy || short || (unchanged && (!others.length || !s.agreed)), data: { key: 'go' }, onclick: () => (unchanged ? go('ready') : go('sign', { stake, ...(lot ? { mode } : {}) })) }, unchanged && !others.length ? 'Waiting for somebody' : unchanged && !s.agreed ? 'Waiting for an answer' : label)),
        ].filter(Boolean));
        (key ? body.querySelector(`[data-key="${key}"]:not(:disabled)`) : null)?.focus();
      }
      draw();
      const offs = [app.bus.on('state', ({ key }) => { if (key === STATE[place]) draw(); }), app.store.on('coins', draw)];
      learn().then(() => { if (body.isConnected) draw(); });
      return () => offs.forEach(off => off());
    },
  });
  const open = place => { if (arena.me().bout && arena.me().kind !== 'court') { ui.toast('Finish this fight first.', { kind: 'warn' }); return; } panel.open(place); };

  // ── one question at a time ──────────────────────────────────────────────
  // { key, text, sub, yes: [label, run] or null, no: [label, run] or null, until }
  /** Why this stake is not for me, in a few words, or ''. */
  const cannot = stake => (!stake ? '' : barred ? barred.split('. ')[0].replace(/\.?$/, '.') : stake > purse() ? `You have ${purse()} coins.` : '');
  function question() {
    if (!arena.inYard()) return null;
    const me = arena.me(), now = arena.now(), at = mine();
    if (me.bout && me.kind !== 'court' && !at) return null;
    if (at) {
      const [place, s, e] = at, others = s.list.filter(x => x !== e), title = place === 'ring' ? 'THE RING' : 'THE LOT', running = s.match && s.match.phase !== 'over', off = ['Take my name off', () => ask('leave', place)];
      const other = others.find(x => x.stake !== e.stake || x.mode !== e.mode);
      if (other) {
        const poor = cannot(other.stake), key = `${place}:terms:${other.stake}:${other.mode}`;
        return { key, title, text: `${other.name} wants to fight ${forStake(other.stake)}. You said ${coins(e.stake)}.`, sub: poor, yes: poor ? null : [`Agree to ${coins(other.stake)}`, () => ask('sign', place, { stake: other.stake, ...(place === 'lot' ? { mode: other.mode } : {}) })], no: off };
      }
      if (others.length && running) return { key: `${place}:next`, title, text: `You and ${others.length === 1 ? others[0].name : `${others.length} others`} are next.`, sub: `Playing ${forStake(e.stake)}`, no: off };
      const gone = others.find(x => x.away);
      if (gone) return { key: `${place}:gone:${e.ready}`, title, text: `${gone.name} is offline.`, sub: s.go ? 'The place is kept for' : '', until: s.go, yes: e.ready ? null : ['Ready', () => ask('ready', place)], no: off };
      if (others.length) return { key: `${place}:ready:${e.ready}`, title, text: e.ready ? 'Waiting for the others.' : `${others.length === 1 ? `${others[0].name} is` : `${others.length} others are`} there. Ready?`, sub: `${e.stake ? `${e.stake} coins each. ` : ''}${s.go ? 'Starts by itself in' : ''}`, until: s.go, yes: e.ready ? null : ['Ready', () => ask('ready', place)], no: off };
      if (s.offer && no !== `${place}:machine`) return { key: `${place}:machine`, title, text: 'Nobody yet. Will a machine do?', sub: 'Without a stake, and it does not count as a win.', yes: ['Fight a machine', () => ask('machine', place)], no: ['Keep waiting', () => { no = `${place}:machine`; }] };
      return { key: `${place}:wait`, title, text: 'Your name is on the list. Waiting for somebody.', sub: e.stake ? `${e.stake} coins at stake` : 'Without coins', no: off };
    }
    for (const place of PLACES) {
      const s = stateOf(place), [a] = s?.list ?? [], m = app.store.get('world')?.marks?.[MARK[`${place}Corner`]]?.[0];
      if (!a || !m || s.list.length >= RULES.size[place] || Math.hypot(app.player.x - m.x, app.player.z - m.z) > ASK) continue;
      const key = `${place}:join:${a.id}:${a.stake}:${a.mode}`, poor = cannot(a.stake), free = place === 'ring' && !!barred;
      if (no === key) continue;
      const what = place === 'ring' ? '' : a.mode === 'lamp' ? ', three lamps' : ', lights out';
      return {
        key, join: true, title: place === 'ring' ? 'THE RING' : 'THE LOT', text: `${a.name} waits${s.list.length > 1 ? ` with ${s.list.length - 1} more` : ''}. ${a.stake ? `${a.stake} coins each` : 'Without coins'}${what}.`,
        sub: poor ? `${poor}${place !== 'ring' ? ' Wait for the next one.' : free ? '' : ' Offer less at the post.'}` : '',
        yes: poor ? (free ? ['Fight without coins', () => ask('sign', place, { stake: 0 })] : place === 'ring' ? ['Offer less', () => open(place)] : null) : [place === 'ring' ? `Fight ${forStake(a.stake)}` : `Join ${forStake(a.stake)}`, () => ask('sign', place, { stake: a.stake, ...(place === 'lot' ? { mode: a.mode } : {}) })],
        no: ['Not now', () => { no = key; }],
      };
    }
    return null;
  }
  // Where two wait for a fight they stand in front of the post, and a person in front of it covers it. Whoever has the post behind the crosshair means the post; whoever looks past it at a person beside it means the person.
  for (const place of PLACES) {
    app.interact.add({
      id: `arena.post.${place}`, priority: 10, range: 5, label: 'Put your name down', run: () => open(place), enabled: () => app.player.mode !== 'seat',
      at() {
        const m = arena.inYard() && app.store.get('world')?.marks?.[MARK[`${place}Corner`]]?.[0];
        if (!m) return null;
        const lens = app.engine.camera.matrixWorld.elements, dx = -lens[8], dz = -lens[10], x = m.x - lens[12], z = m.z - lens[14];       // of the picture: the eyes look at the person in between
        return x * dx + z * dz > 0 && Math.abs(x * dz - z * dx) < WIDE * Math.hypot(dx, dz) ? [m.x, m.y + 1.4, m.z] : null;
      },
    });
  }

  const el = {};
  let q = null, drawn = '', cardAt = -Infinity, aside = false;
  /** The card of a person lies over the line at the top. Where there is room, an offer that runs moves beside it then (on a phone the card fills the screen, and the offer is back when it closes), and its keys go on meaning it. Those of a gamepad belong to the card, and all of them to a question that lies over it. */
  function beside() {
    const over = q?.yes && ui.root.querySelector('#panel-player:not([hidden])');
    return !!over && over.getBoundingClientRect().left > ROOM * parseFloat(getComputedStyle(document.documentElement).fontSize);
  }
  const deaf = () => cardUp() || !!ui.root.querySelector('.dialog-back') || (input.device === 'pad' && ui.anyOpen());
  function stand(over) {
    if (over && !el.over) ui.root.append(el.over = h('div.arena-ring-over'));
    const to = over ? el.over : el.home;
    if (el.box.parentNode !== to) to.append(el.box);
  }
  for (const e of ['panel:open', 'panel:close', 'dialog:open', 'dialog:close']) app.bus.on(e, () => queueMicrotask(() => { if (q) look(); }));
  /** A card at the edge of the screen listens to the same two keys. While it is there, ours are its own: the line shows none, and a question that is new waits until the card has been answered. */
  const cardUp = () => { if (ui.root.querySelector('.social-ask')) cardAt = performance.now(); return performance.now() - cardAt < SETTLE; };
  const line = ui.hud({ id: 'arena.ring.ask', slot: 'top', order: 12, mount(root) { el.home = root; root.append(el.box = h('section.arena-ring-ask', { role: 'status' })); } });
  line.show(false);
  const answer = which => { const a = q?.[which]; if (!a) return; app.audio.play('ui:click'); if (which === 'yes' && aside) ui.closeAll(); a[1](); look(); };
  const keyed = (id, [text], which) => h(`button.small${which === 'yes' ? '.good' : '.ghost'}`, { type: 'button', onclick: () => answer(which) }, deaf() ? null : h('kbd', null, input.glyph(id)), text);
  function look() {
    const busy = cardUp();
    q = question();
    if (q && busy && q.join && q.key !== drawn.split('|')[0]) q = null;
    stand(aside = beside());
    const left = q?.until ? clock(q.until - arena.now()) : '', stamp = q ? [q.key, q.text, q.sub, left, q.yes?.[0], deaf() || input.glyph('arena.ring.yes')].join('|') : '';
    if (stamp === drawn) return;
    const fresh = q && q.key !== drawn.split('|')[0];
    drawn = stamp;
    line.show(!!q);
    el.box.hidden = !q;
    ui.root.classList.toggle('arena-asks', !!q?.yes);                  // everybody else can read from it that a badge or an offer has to wait
    if (!q) return;
    el.box.className = `arena-ring-ask is-${q.title === 'THE LOT' ? 'lot' : 'ring'}`;
    el.box.replaceChildren(h('header', null, q.title), h('p', null, q.text), q.sub || left ? h('small', null, q.sub, left ? h('b', null, ` ${left}`) : null) : '', h('footer', null, q.yes ? keyed('arena.ring.yes', q.yes, 'yes') : null, q.no ? keyed('arena.ring.no', q.no, 'no') : null));
    if (fresh && q.yes) play('ask');
    if (fresh && q.yes && mine() && ui.anyOpen() && !panel.isOpen) ui.toast(q.text);          // behind an open panel nobody reads the line at the top
  }
  const asked = which => () => !!q?.[which] && (!ui.anyOpen() || aside) && !deaf();
  input.action('arena.ring.yes', { label: 'Say yes in the Ring or the Lot', group: 'Fighting', keys: ['KeyY'], pad: 'Right', priority: -5, allowInUi: true, when: asked('yes'), touch: { label: 'Yes', order: 20 } }, { down: () => answer('yes') });
  input.action('arena.ring.no', { label: 'Say no in the Ring or the Lot', group: 'Fighting', keys: ['KeyN'], pad: 'Left', priority: -5, allowInUi: true, when: asked('no'), touch: { label: 'No', order: 21 } }, { down: () => answer('no') });

  // ── once more, and giving up ────────────────────────────────────────────
  const fights = () => { const c = current(); return c && arena.me().bout === c[1].bout && c[1].phase !== 'over' ? c : null; };
  const mayAgain = () => !!last.place && arena.inYard() && performance.now() - last.at < AGAIN && !mine() && !fights();
  input.action('arena.ring.again', { label: 'Once more in the Ring or the Lot', group: 'Fighting', keys: ['KeyR'], pad: 'RB', priority: 5, when: () => mayAgain() && !ui.anyOpen(), touch: { label: 'Again', order: 22 } }, { down() { const { place } = last; card?.(); ask('again', place); } });
  input.action('arena.ring.leave', { label: 'Give the match up', group: 'Fighting', keys: ['Backspace'], priority: 5, when: () => !!fights() && !ui.anyOpen(), touch: { label: 'Leave', order: 23 } }, { down() {
    const [place, m] = fights();
    if (performance.now() < sureUntil) { sureUntil = 0; ask('leave', place); return; }
    sureUntil = performance.now() + SURE;
    // Where every word about the match stands. A message would lie over the keys of the hand on a phone.
    call('LEAVE THE MATCH?', `${m.machine ? '' : `You lose it${m.stake ? ` and your ${m.stake} coins` : ''}. `}Press ${input.glyph('arena.ring.leave')} once more to leave.`, 'bulb', SURE);
  } });

  // ── what one sees and hears of a match ──────────────────────────────────
  const callEl = {}, before = { ring: null, lot: null };
  let callTimer = 0;
  const callHud = ui.hud({ id: 'arena.ring.call', slot: 'top', order: 11, mount(root) { root.append(callEl.box = h('div.arena-ring-call', { role: 'status', 'aria-live': 'polite' })); } });
  callHud.show(false);
  function call(title, sub, tint = 'bulb', ms = 2600) {
    clearTimeout(callTimer);
    callEl.box.className = `arena-ring-call is-${tint}`;
    callEl.box.replaceChildren(h('strong', null, title), sub ? h('span', null, sub) : '');
    callHud.show(true);
    callTimer = setTimeout(() => callHud.show(false), ms);
  }
  function follow(place, m) {
    const old = before[place];
    before[place] = m;
    const c = current();
    if (!m || c?.[1] !== m) return;
    const me = arena.me(), i = me.bout === m.bout ? (me.side === 'teal' ? 1 : 0) : -1, same = old?.id === m.id, at = app.store.get('world')?.marks?.[MARK[place]]?.[0], spot = i < 0 && at ? { at: [at.x, at.y + 3, at.z] } : undefined;
    if (m.phase === 'count' && (!same || old.phase !== 'count')) {
      app.tryUse('shell')?.count?.(3, { until: m.until, go: 'FIGHT' });
      if (!same) {
        const versus = i >= 0 ? (place === 'ring' ? `You against ${m.sides[1 - i].name}` : `You are ${i ? 'teal' : 'ember'}`) : `${m.sides[0].name} against ${m.sides[1].name}`;
        const rule = m.kind === 'duel' ? 'First to two rounds.' : m.kind === 'lamp' ? `Hold the lamps. ${m.to} points win.` : `Put out ${m.to} lights.`;
        call(versus, `${rule} ${m.machine ? 'A machine, no stake.' : m.stake ? `${m.stake} coins each.` : ''}`, i === 1 ? 'teal' : i === 0 ? 'ember' : 'bulb', Math.max(1200, m.until - arena.now() - 3000));
        play('bell', spot);
        ui.closeAll();
      }
    }
    if (!same) return;
    if (i >= 0 && old.phase === 'play' && m.phase !== 'play') arena.fight?.still?.();
    if (m.phase === 'play' && old.phase === 'count') play('bell', spot);
    if (m.phase === 'round' && old.phase !== 'round') {
      const { side, why } = m.last ?? {}, s = side === 'teal' ? 1 : 0;
      play('bell', { ...spot, rate: 0.8 });
      call(!side ? 'NOBODY GETS IT' : s === i ? 'YOUR ROUND' : `ROUND TO ${m.sides[s].name}`.toUpperCase(), !side ? (why === 'time' ? 'Both had the same health after a minute.' : 'Both fell at once.') : why === 'time' ? 'Time is up. More health wins the round.' : `${m.sides[Math.max(0, i)].score} : ${m.sides[i < 0 ? 1 : 1 - i].score}`, side ?? 'bulb', RULES.between - 300);
    }
    if (m.phase === 'over' && old.phase !== 'over' && i < 0) call(m.why === 'cancelled' ? 'NO RESULT' : m.winner ? `${m.sides[m.winner === 'teal' ? 1 : 0].name} WINS`.toUpperCase() : 'A DRAW', `${m.sides[0].score} : ${m.sides[1].score}`, m.winner ?? 'bulb', 5000);
    if (m.extra && !old.extra) call('THE NEXT POINT WINS', '', 'bulb', 3000);
    if (m.waits && !old.waits) call(`WAITING FOR ${m.waits.name}`.toUpperCase(), `They are offline. After ${RULES.lost / 1000} seconds the match is over for them.`, 'bulb', 5000);
  }
  app.bus.on('state', ({ key, value }) => { for (const place of PLACES) if (key === STATE[place]) { follow(place, value?.match ?? null); look(); } });

  net.on(TELL.ring, d => {
    if (d.do === 'result') { result(d); return; }
    const c = current();
    if (c?.[0] !== 'lot') return;
    const me = arena.me(), us = me.bout === c[1].bout ? me.side : null;
    if (d.do === 'lamp') { const at = app.store.get('world')?.marks?.[MARK.lotLamp]?.[d.n]; play(us && d.side !== us ? 'lost' : 'lamp', at ? { at: [at.x, at.y + 4, at.z] } : undefined); if (at) app.fx.burst('sparks', [at.x, at.y + 4.5, at.z], { count: 18, color: d.side === 'teal' ? '#38d6c4' : '#ff7a3d' }); if (us) call(d.side === us ? 'THIS LAMP IS YOURS' : 'THEY TOOK A LAMP', LAMPS[d.n] ?? '', d.side, 1900); return; }
    if (d.do === 'out') { play(!us || d.side === us ? 'point' : 'lost'); if (c[1].kind !== 'lamp') call(d.by ? `${d.by} put out ${d.name}'s light` : `${d.name}'s light went out`, '', d.side, 2000); }
  });

  /** The card at the end: what happened, what it brought, and what comes next. */
  function result(d) {
    last.place = d.place; last.at = performance.now(); last.machine = d.machine;
    card?.();
    play(d.won ? 'win' : d.won === null ? 'bell' : 'lose');
    const title = d.why === 'left' && d.machine ? 'STOPPED' : d.won === null ? 'A DRAW' : d.won ? 'YOU WIN' : d.place === 'lot' ? 'THEY WIN' : `${d.other} WINS`.toUpperCase();
    const how = d.gone ? (d.why === 'line' ? `${d.gone} did not come back online.` : `${d.gone} gave up.`) : d.why === 'time' ? 'Time was up.' : d.why === 'extra' ? 'The last point decided it.' : d.why === 'rounds' ? 'Five rounds were enough.' : `Against ${!d.machine ? d.other : d.place === 'ring' ? `${d.other}, a machine` : 'machines'}.`;
    const money = !d.stake ? null : d.won ? `The stakes are yours: ${d.each} coins` : d.won === null ? `Your ${d.stake} coins came back` : `Your ${d.stake} coins are gone`;
    const wins = d.total ? `${d.total === 1 ? 'Your first win' : `${d.total} wins`} on the board of the Ring` : d.machine ? 'Machines do not count. People do.' : !d.played ? 'Too short to count.' : !d.counted ? 'You have earned enough from each other today. This one was for fun.' : null;
    let cancelled = false, close = null;
    card = () => { cancelled = true; close?.(); card = null; };
    ui.banner(({ layer, end }) => {
      if (cancelled) { end(); return; }
      const box = h('div.arena-ring-result', { class: d.won ? 'is-won' : d.won === null ? 'is-even' : 'is-lost', role: 'status' },
        h('div', null, h('strong', null, title), h('span.arena-ring-digits', null, `${d.score[0]} : ${d.score[1]}`), h('span', null, how)),
        h('ul', null, money ? h('li', null, money) : null, d.coins ? h('li', null, `${d.coins} coins from the house`) : null, wins ? h('li', null, wins) : null, h('li.arena-ring-next', null, h('kbd', null, input.glyph('arena.ring.again')), d.machine ? 'Once more' : d.won === false ? 'Ask for a rematch' : 'Give them another chance')));
      layer.append(box);
      const timer = setTimeout(() => close?.(), CARD);
      close = () => { close = null; clearTimeout(timer); box.classList.add('is-leaving'); setTimeout(() => { box.remove(); end(); }, 240); };
    });
  }

  // ── the way to go ───────────────────────────────────────────────────────
  // While somebody fights the line at the top belongs to the match: whatever else wants to be said there waits. With lamps the mark stands over the nearest one to turn.
  const LAMPS = ['Ember side', 'Middle lamp', 'Teal side'];               // stands on a mark at the edge of a phone too
  let goal = '', goalOff = null;
  function point(m) {
    const me = arena.me(), marks = app.store.get('world')?.marks?.[MARK.lotLamp] ?? [];
    let to = -1, far = Infinity;
    if (m?.lamps && m.phase !== 'over') m.lamps.forEach((l, i) => { const d = marks[i] && l.side !== me.side ? Math.hypot(marks[i].x - app.player.x, marks[i].z - app.player.z) - (goal === `${m.id}:${i}` ? 4 : 0) : Infinity; if (d < far) { far = d; to = i; } });
    const key = m && m.phase !== 'over' ? `${m.id}:${to}` : '';
    if (key === goal) return;
    goal = key;
    goalOff?.();
    goalOff = key ? app.tryUse('shell')?.objective?.('Fight', { id: 'arena.ring', priority: 40, sound: null, form: 'dots', ...(to >= 0 ? { at: [marks[to].x, marks[to].y + 6, marks[to].z], label: LAMPS[to] } : {}) }) ?? null : null;
  }

  // ── every frame, and coming and going ───────────────────────────────────
  let held = false, wait = 0;
  const hold = on => { if (on !== held) { held = on; app.player.hold('arena.ring', on); } };
  app.engine.onUpdate(dt => {
    const c = stateOf('ring')?.match || stateOf('lot')?.match ? current() : null, m = c?.[1];
    hold(!!m && m.phase === 'count' && arena.me().bout === m.bout && arena.now() < m.until);
    if ((wait -= dt) > 0) return;
    wait = 0.25;
    look();
    point(m && arena.me().bout === m.bout ? m : null);
  }, 700);
  app.bus.on('world:enter', () => { for (const place of PLACES) before[place] = stateOf(place)?.match ?? null; barred = ''; learn().then(look); look(); });
  for (const key of ['me', 'coins']) app.store.on(key, () => { if (barred) learn(); });          // a password or enough coins, and the stakes are open
  app.bus.on('world:leave', () => { hold(false); card?.(); point(null); q = null; drawn = ''; no = ''; line.show(false); ui.root.classList.remove('arena-asks'); callHud.show(false); clearTimeout(callTimer); before.ring = before.lot = null; last.place = null; last.at = -Infinity; });
  return { api: { open, /** Is a question open at the top? Then nothing else should be said. */ asks: withYes => !!(withYes ? q?.yes : q) } };
}

function sounds(audio) {
  const def = (name, volume, seconds, caption, make, more = {}) => audio.define(`arena:ring-${name}`, { bus: 'sfx', volume, seconds, near: 14, far: 90, caption, make, ...more });
  def('bell', 0.7, 1.8, 'The bell of the ring', (ctx, out, at) => { for (const t of [0, 0.17]) clang(ctx, out, at + t, { f: 1046, gain: 0.34, d: 1.3, bright: 0.8 }); tone(ctx, out, at, { f: 523, gain: 0.12, d: 1.1 }); });
  def('ask', 0.5, 0.6, '', (ctx, out, at) => { tone(ctx, out, at, { f: 660, gain: 0.22, d: 0.14, type: 'triangle' }); tone(ctx, out, at + 0.11, { f: 880, gain: 0.22, d: 0.26, type: 'triangle' }); }, { bus: 'ui' });
  def('coin', 0.6, 0.8, 'A coin on glass', (ctx, out, at) => { [0, 0.09, 0.15, 0.19].forEach((t, i) => clang(ctx, out, at + t, { f: 2100 + i * 90, gain: 0.16 / (i + 1), d: 0.25, bright: 0.7 })); }, { bus: 'ui' });
  def('point', 0.55, 0.5, 'A point', (ctx, out, at) => { [523, 784].forEach((f, i) => tone(ctx, out, at + i * 0.08, { f, gain: 0.2, d: 0.24, type: 'square' })); }, { bus: 'ui' });
  def('lost', 0.55, 0.6, 'A point for the others', (ctx, out, at) => { [330, 233].forEach((f, i) => tone(ctx, out, at + i * 0.11, { f, gain: 0.2, d: 0.28, type: 'triangle' })); }, { bus: 'ui' });
  def('lamp', 0.8, 1, 'A lamp turns', (ctx, out, at) => { noise(ctx, out, at, { f: 900, to: 2600, gain: 0.3, a: 0.02, d: 0.1, q: 2 }); clang(ctx, out, at + 0.05, { f: 700, gain: 0.2, d: 0.5 }); tone(ctx, out, at + 0.06, { f: 392, to: 588, gain: 0.25, a: 0.05, d: 0.6, type: 'triangle' }); });
  def('win', 0.6, 1.8, 'You win', (ctx, out, at) => { [392, 523, 659, 784, 1046].forEach((f, i) => { tone(ctx, out, at + i * 0.1, { f, gain: 0.2, d: i === 4 ? 1 : 0.22, type: 'square' }); tone(ctx, out, at + i * 0.1, { f: f / 2, gain: 0.16, d: 0.3, type: 'triangle' }); }); }, { bus: 'ui' });
  def('lose', 0.6, 1.4, 'You lose', (ctx, out, at) => { [392, 349, 311, 262].forEach((f, i) => tone(ctx, out, at + i * 0.16, { f, to: f * 0.985, gain: 0.2, d: i === 3 ? 0.8 : 0.22, type: 'triangle' })); }, { bus: 'ui' });
}
