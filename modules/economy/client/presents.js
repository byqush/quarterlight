// One present a day, the browser's half: the button on the card of somebody one meets, the hand that is held out, the question to the other one, what both
// of them read afterwards, and what the bag says about presents. How it looks is in presents-scene.js and models/presents.js.
import { DEEDS, GIVE, PARCEL, storyOf } from '../shared/presents.js';
import { POCKET, TELL } from '../shared/rules.js';
import { create as createModels } from './models/presents.js';
import { createScene } from './presents-scene.js';

const CALM_MS = 7000;                            // after something great has happened it stays alone for so long, then comes the quiet word
const LOOK_AGAIN = 1500, PATIENCE = 40;          // ms, and how often it is looked whether there is room for a sentence now

export function create(eco) {
  const { app, cards, use } = eco, { h, icon } = app.ui, { defOf } = cards;
  const ask = (verb, data = {}) => app.net.request(`economy.${verb}`, data);
  const warn = err => app.ui.toast(err.message, { kind: 'warn' });
  const items = () => app.store.get('items', []), parcel = () => items().find(s => s.item === PARCEL) ?? null;
  const busy = () => app.ui.root.classList.contains('has-banner') || app.ui.anyOpen();
  let out = null;                                // { gift, id, name }: the person I am holding mine out to
  const asked = new Map();                       // gift id -> takes back the card on the screen
  createModels(eco);
  createScene(eco);

  /** Runs fn as soon as nothing else is being celebrated or read. Gives up when still() says that it is no longer true. */
  function calmly(fn, after, still = () => true) {
    let tries = 0;
    const look = () => { if (!still() || ++tries > PATIENCE) return; if (busy()) setTimeout(look, LOOK_AGAIN); else fn(); };
    setTimeout(look, after);
  }

  // ── holding it out ──────────────────────────────────────────────────────
  const chipText = h('strong'), chipFuse = h('i.economy-fuse', { 'aria-hidden': 'true' }), chipKey = h('span');
  const chip = app.ui.hud({ id: 'economy.present-out', slot: 'right', order: 53, mount(el) {
    el.append(h('div.economy-asking.economy-present-out.takes-clicks', { role: 'status' }, icon('gift', 22), h('div.grow', null, chipText, h('p', null, 'Stay close. You do not know what is in it either.')), h('button.small.ghost', { onclick: () => back() }, chipKey, 'Take it back'), chipFuse));
  } });
  chip.show(false);
  app.input.action('economy.present-back', { label: 'Put your present away again', group: 'People', keys: ['KeyN'], pad: 'Left', priority: -11, when: () => !!out }, { down: () => back() });

  function lower() { out = null; chip.show(false); }
  function back() {
    if (!out) return;
    lower();
    ask('give-back').catch(warn);
  }
  async function give(p) {
    if (out) { back(); return; }
    try {
      const { gift, seconds } = await ask('give', { user: p.id });
      out = { gift, id: p.id, name: p.name };
      app.ui.closeAll();
      const key = (app.ui.root.dataset.device ?? app.input.device) === 'touch' ? '' : app.input.glyph('economy.present-back');
      chipKey.replaceChildren(...(key ? [h('kbd', { 'aria-hidden': 'true' }, key)] : []));
      chipText.textContent = `You hold out your present to ${p.name}`;
      chipFuse.style.setProperty('--fuse', `${seconds}s`);
      chipFuse.getAnimations?.().forEach(a => { a.cancel(); a.play(); });
      chip.show(true);
      app.audio.play('economy:present-paper', { volume: 0.5 });
    } catch (err) { warn(err); }
  }
  app.ui.playerMenu({ id: 'economy.present', label: p => (out?.id === p.id ? 'Put your present away again' : 'Give your present'), icon: 'gift', order: 15, when: p => !p.me && !!parcel(), run: give });

  // ── somebody holds one out to me ────────────────────────────────────────
  app.net.on(TELL.held, ({ gift, from, seconds }) => {
    const until = performance.now() + seconds * 1000;
    const answer = yes => {
      asked.delete(gift);
      ask('give-answer', { gift, yes }).catch(err => {
        warn(err);
        const left = (until - performance.now()) / 1000;
        if (yes && left > 3 && /first/.test(err.message)) show(left);                        // a few steps too far away: the hand is still there
      });
    };
    function show(left) {
      const q = { id: `economy.present:${from.id}`, icon: 'gift', tone: 'teal', title: `${from.name} has a present for you`, text: 'Nobody knows what is in it. It costs nothing, and you owe nothing.', yes: 'Take it', no: 'Not now', seconds: Math.round(left), onYes: () => answer(true), onNo: () => answer(false), onGone: () => asked.delete(gift) };
      asked.set(gift, question(q));
    }
    show(seconds);
  });
  /** Shows a question at the edge, where every question of another player stands. Returns what takes it back. */
  const question = q => (app.tryUse('social')?.ask ?? plainAsk)(q);
  /** Without the module for people the question stands in the middle. */
  function plainAsk(q) {
    let shut = false;
    app.ui.dialog({ title: q.title, body: q.text, actions: [{ id: 'no', label: q.no }, { id: 'yes', label: q.yes, primary: true }] }).then(a => { if (!shut) q[a?.action === 'yes' ? 'onYes' : 'onNo'](); });
    return () => { if (!shut) { shut = true; app.ui.closeAll(); } };
  }

  app.net.on(TELL.down, ({ gift, text }) => {
    if (out?.gift === gift) lower();
    asked.get(gift)?.();
    asked.delete(gift);
    if (text) app.ui.toast(text, { icon: 'gift' });
  });
  function clear() { lower(); for (const close of asked.values()) close(); asked.clear(); }
  app.bus.on('world:leave', clear);
  app.bus.on('net:lost', clear);

  // ── what both of them read afterwards ───────────────────────────────────
  const known = new Set();                       // news that is on its way to the screen already
  app.net.on(TELL.given, news => {
    if (known.has(news.gift)) return;
    known.add(news.gift);
    const left = Math.max(0, GIVE.scene + 200 - (app.net.now() - news.at));
    calmly(() => { (news.mine ? taken : arrived)(news); ask('give-seen', { gift: news.gift }).catch(() => known.delete(news.gift)); }, Math.max(left, 1200));
  });
  function arrived({ name, item }) {
    app.ui.toast(`${name} has your present now: ${titled(item)}. Tomorrow there is a new one in your bag.`, { kind: 'good', icon: 'gift', ms: 7000 });
  }
  const titled = item => { const t = defOf(item)?.title ?? 'something'; return `"${t}"`; };
  /** One thing, one next step. Whoever does not want it now finds it in the bag. */
  function taken({ name, item, stack }) {
    const def = defOf(item), now = () => items().find(s => s.id === stack);
    if (!def) return;
    const put = def.data.gift === 'put', wear = def.data.gift === 'wear', doIt = () => { const s = now(); if (!s) return; if (wear) use.equip(s.id).then(() => app.audio.play('economy:pocket'), warn); else if (put) eco.bag.open?.(s.id); else use.use(s); };
    const title = `From ${name}: ${def.title}`, text = `${def.data.for} It says for good who gave it to you.`;
    if (!app.tryUse('social')?.ask) { app.ui.toast(`${title}. ${text} It is in your bag.`, { kind: 'good', icon: 'gift', ms: 8000 }); return; }
    // Whoever finds it in the bag first and uses it there is not asked any more.
    const past = s => s?.meta?.used || s?.meta?.stands || (wear && s?.equipped);
    const off = app.store.on('items', () => { if (past(now())) { off(); shut(); } });
    const shut = question({ id: 'economy.present-in', icon: 'gift', tone: 'bulb', title, text, yes: wear ? 'Put it on' : put ? 'Look at it' : def.data.verb, no: 'Into the bag', seconds: 20, onYes() { off(); doIt(); }, onNo: () => off(), onGone: () => off() });
  }

  // ── the quiet word ──────────────────────────────────────────────────────
  app.net.on(TELL.nudge, ({ id, name, deed, first }) => {
    const still = () => !!parcel() && !out && !!app.players.get(id);
    calmly(() => app.tryUse('shell')?.hint?.(`economy.present.${new Date().toDateString()}`,
      `${first ? 'Everybody has one present a day, for somebody else. ' : ''}You and ${name} ${DEEDS[deed]}, and yours is still in your bag. [[interact.use]] beside ${name} to give it.`, { once: true, ms: first ? 13000 : 10000, still }), CALM_MS, still);
  });

  // ── what the bag says ───────────────────────────────────────────────────
  /** What can be done with something out of a present, or null when it is like with everything else (clothes). */
  function deeds(stack, act) {
    const def = defOf(stack.item), { gift, verb, move } = def.data;
    if (gift === 'parcel' || (def.data.once && stack.meta?.used)) return [];
    if (gift === 'wear') return null;
    const wait = use.waiting(stack), off = wait > 0, stands = stack.meta?.stands;
    const now = { id: 'use', label: off ? `Ready in ${Math.ceil(wait / 1000)} s` : stands ? move : verb, icon: off ? 'hourglass' : gift === 'put' ? 'map-pin' : 'sparkles', off, run: () => act.use(stack) };
    if (gift === 'put') return stands ? [now, { id: 'down', label: 'Take it down', icon: 'undo-2', run: () => ask('put-away', { stack: stack.id }).catch(warn) }] : [now];
    const inside = stack.equipped === POCKET;
    return [now, { id: 'pocket', label: inside ? 'Take out' : 'Put in pocket', icon: inside ? 'undo-2' : 'hand', run: () => act.equip(stack, 'economy:pocket') }];
  }
  /** The line above the buttons, or null for the usual one. */
  function note(stack) {
    const { gift } = defOf(stack.item)?.data ?? {}, { stands, used } = stack.meta ?? {};
    if (gift === 'parcel') return ['Walk up to somebody, open their card and choose "Give your present". Tomorrow there is a new one.'];
    if (stands) return [`It stands in ${stands.name}.`];
    if (gift === 'put') return ['It needs a world where you may build. It stays yours wherever it stands.'];
    return used ? ['It is over, but it stays with you.'] : null;
  }
  return { deeds, note, give, out: () => out, storyOf: stack => storyOf(defOf(stack.item), stack.meta) };
}
