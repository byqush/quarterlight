// Parties: invitations, travelling together, the ready check. The page in the People panel is party-page.js. Owner: W10.3.
// The frames on the HUD and the marks above party members are drawn by the shell, from the server's service "social".
//
// createParty(c) returns
//   get()             the party as the server described it last, or null
//   has(userId)       true for somebody in my party
//   invite(userId)    returns a promise
import { createPartyPage } from './party-page.js';
import { createRally } from './rally.js';
import { notes } from './tones.js';
import { MOST } from '../shared/messages.js';

/** Struck reeds of a small harmonium. list: [seconds, Hz, volume, length]. */
const reeds = list => notes(list, [[1, 1], [2.003, 0.3], [3.01, 0.12]], { type: 'triangle', attack: 0.03 });
const D4 = 293.66, FS4 = 369.99, A4 = 440, B4 = 493.88, D5 = 587.33, E5 = 659.26;

const WAKE = 45000;                      // ms: a sleeping world has to be woken first
const WAYS = { door: 'Your party moves on together.', yes: 'Your party is there already.', bring: 'You are wanted there.' };

export function createParty(c) {
  const { app, kit } = c, { net, ui, audio } = app, { h } = ui;
  const watchers = new Set(), waits = new Map();        // id of the card -> { id, person, line, yes, no, since, answer(yes), close }
  let party = null, asked = [];
  let trip = null;                       // { close, timer, world, at } while the countdown is on screen
  let question = null;                   // { until, close, open } the ready check I was asked

  audio.define('social:party-ask', { bus: 'ui', volume: 0.5, seconds: 1.3, make: reeds([[0, D4, 0.24, 0.5], [0.14, A4, 0.24, 0.9]]) });
  audio.define('social:party-join', { bus: 'ui', volume: 0.45, seconds: 1.4, make: reeds([[0, FS4, 0.2, 0.5], [0.09, A4, 0.2, 0.6], [0.18, D5, 0.22, 1]]) });
  audio.define('social:party-move', { bus: 'ui', volume: 0.5, seconds: 1.5, make: reeds([[0, D4, 0.22, 0.4], [0.16, FS4, 0.22, 0.4], [0.32, B4, 0.24, 1]]) });
  audio.define('social:party-ready', { bus: 'ui', volume: 0.5, seconds: 1.5, make: reeds([[0, A4, 0.2, 0.7], [0.1, D5, 0.2, 0.9], [0.2, E5, 0.12, 1.1]]) });

  const request = (verb, data) => net.request(`social.party.${verb}`, data);
  const has = id => Boolean(party?.members.some(m => m.id === id));
  const nameOf = id => party?.members.find(m => m.id === id)?.name ?? 'Somebody';

  // ── what the server says ────────────────────────────────────────────────
  function apply(d) {
    const before = party, was = before?.check;
    party = d.party ?? null;
    asked = d.asked ?? [];
    if (party && before?.id === party.id ? party.members.length > before.members.length : party && loaded) audio.play('social:party-join');
    if (!party) { endTrip(); endQuestion(); }
    ask(party?.check ?? null);
    if (party?.check?.done && !was?.done && result(party.check).good) audio.play('social:party-ready');
    tally.draw();
    redraw();
    loaded = true;
  }
  let loaded = false;                    // the first answer only says how things stand

  net.on('social.party', apply);
  kit.whenOnline(async () => apply(await request('get')));

  // ── questions that wait for me ───────────────────────────────────────────
  // A panel hides the card at the edge, so each of them stands on the page Party as well. Whatever is pressed first answers both.
  const redraw = () => { for (const fn of [...watchers]) fn(); };
  function gone(id) { if (waits.delete(id)) { c.people.badge('party', waits.size); redraw(); } }
  function takeBack(id) { waits.get(id)?.close(); gone(id); }
  /** words: { title, text, yes } of the card, and line, what the page says under the name. reply(yes) sends the answer. */
  function wait(id, person, until, words, reply) {
    takeBack(id);
    const say = yes => { gone(id); return reply(yes); };
    const close = c.ask({
      id, face: kit.face(person, 44), tone: 'teal', sound: 'social:party-ask', no: 'Not now', seconds: Math.max(3, (until - net.now()) / 1000), ...words,
      onYes: () => say(true), onNo: () => say(false), onGone: () => gone(id),
    });
    waits.set(id, { id, person, no: 'Not now', ...words, since: performance.now(), close, answer(yes) { close(); return say(yes); } });
    c.people.badge('party', waits.size);
    redraw();
  }

  // ── invitations ─────────────────────────────────────────────────────────
  net.on('social.party.invited', d => {
    if (d.off || !d.from) { takeBack(`party:${d.party}`); return; }
    wait(`party:${d.party}`, d.from, d.until, {
      title: `Travel with ${d.from.name}?`, yes: 'Come along',
      line: party ? 'Invites you into a party. If you say yes, you leave yours.' : d.size > 1 ? `Invites you into a party of ${d.size}.` : 'Would like to travel with you.',
      text: party ? `${d.from.name} invites you into a party. If you say yes, you leave yours.` : d.size > 1 ? `There is a place for you in a party of ${d.size}.` : 'A party goes through every door together.',
    }, yes => request('answer', { party: d.party, yes }));
  });

  const sent = () => ui.toast('Your invitation is on its way.', { kind: 'good', icon: 'users-round' });
  async function invite(to) {
    const { travels, joined } = await request('invite', { to });
    if (joined) return;                                                         // they had asked us already, and the server says that they are in
    if (!travels) { sent(); return; }
    const words = `${travels} is in a party already.\nAsk whether you can come along?${party ? ' If they say yes, you leave yours.' : ''}`;
    if (!await ui.confirm(words, { yes: 'Ask to come along', no: 'Not now' })) return;
    const { leader, invited } = await request('knock', { to });
    if (invited) sent();
    else if (leader) ui.toast(`${leader} leads that party and has your question.`, { kind: 'good', icon: 'users-round' });
  }

  /** Somebody would like to come along with the party I lead. */
  net.on('social.party.knocked', d => {
    if (d.off || !d.from) { takeBack(`knock:${d.id}`); return; }
    wait(`knock:${d.id}`, d.from, d.until, { title: `${d.from.name} would like to come along`, text: 'There is a place in your party.', yes: 'Take along', line: 'Would like to come along.' }, yes => request('let', { id: d.id, yes }));
  });
  ui.playerMenu({
    id: 'social.party', label: 'Invite into your party', icon: 'users-round', order: 30,
    when: p => !has(p.id) && (party?.members.length ?? 1) < MOST.party, run: p => invite(p.id),
  });

  // ── the way after the leader ────────────────────────────────────────────
  function endTrip() {
    if (!trip) return;
    clearInterval(trip.timer);
    trip.close();
    trip = null;
  }
  /** Whoever writes or is on their way cannot answer in six seconds. The server gives them more time and then says it once more. */
  const handsFull = () => ['travel', 'typing'].includes(ui.occupied('panel', 'scene'));
  net.on('social.party.move', d => {
    if (trip && trip.world === d.world?.id && trip.at === d.at) return;        // told again after a short break: the card stands, and a new one would take no key at first
    endTrip();
    if (d.off || !d.world) return;
    if (!d.waits && handsFull()) request('wait').catch(() => askTrip(d)); else askTrip(d);
  });
  function askTrip(d) {
    const left = () => Math.max(0, Math.ceil((d.at - net.now()) / 1000)), count = h('b.social-party-count', { 'aria-hidden': 'true' }, left());
    const over = then => () => { clearInterval(trip?.timer); trip = null; return then?.(); };
    const copy = app.store.get('world')?.id === d.world.id;          // the same world, but not the same room
    trip = {
      world: d.world.id, at: d.at,
      timer: setInterval(() => { count.textContent = left(); }, 200),
      close: c.ask({
        id: 'party.move', face: count, title: `Following ${d.by} to ${copy ? 'another room of ' : ''}${d.world.name}`, text: WAYS[d.how] ?? WAYS.door, tone: 'bulb', sound: 'social:party-move', urgent: true,
        yes: 'Go now', no: 'Stay', seconds: Math.max(1, (d.at - net.now()) / 1000),
        onYes: over(async () => { await net.request('social.party.go', {}, { timeout: WAKE }); ui.closeAll(); }), onNo: over(() => request('stay')), onGone: over(),
      }),
    };
  }

  /** I lead, and somebody could not follow: who, why, and the one thing that helps. */
  net.on('social.party.behind', d => {
    const names = d.who.map(p => p.name), title = `${list(names)} could not come along`;
    const act = d.call.length ? { yes: 'Ask them to come', onYes: () => callAll(d.who.filter(p => d.call.includes(p.id))) }
      : d.join ? { yes: `Back to ${d.who.find(p => p.id === d.join).name}`, onYes: () => c.friends.join(d.join) } : null;
    if (!act) { ui.toast(`${title}. ${d.text}`, { icon: 'users-round', kind: 'warn', ms: 8000 }); return; }
    c.ask({ id: 'party.behind', face: kit.face(d.who[0], 44), title, text: d.text, tone: 'bulb', no: 'Go on alone', seconds: 40, ...act });
  });
  async function callAll(people) {
    for (const p of people) {
      try { await c.friends.call(p.id, p.name); } catch (err) { ui.toast(err.message, { kind: 'bad' }); }
    }
  }

  /** The party went on or ended while I was away. */
  net.on('social.party.over', d => {
    if (!d.who.length) { ui.toast(d.text, { icon: 'users-round', ms: 8000 }); return; }
    c.ask({
      id: 'party.over', icon: 'users-round', title: d.text, text: `You travelled with ${list(d.who)}.`, tone: 'teal', sound: 'social:party-ask', seconds: 60,
      yes: d.going ? 'Go back in' : 'Form it again', no: 'Not now',
      onYes: async () => { if ((await request('back')).asked) ui.toast('Your invitation is on its way.', { kind: 'good', icon: 'users-round' }); },
    });
  });

  // ── everybody ready? ────────────────────────────────────────────────────
  function endQuestion() { question?.close(); question = null; }
  function ask(check) {
    const me = kit.me(), open = check && !check.done && check.who.includes(me) && !(me in check.answers);
    if (!open) { endQuestion(); return; }
    if (question?.until === check.until) return;
    endQuestion();
    const answer = yes => () => { question = { until: check.until, close() {} }; return request('ready', { yes }); };
    question = {
      until: check.until,
      close: c.ask({
        id: 'party.check', icon: 'list-checks', title: 'Ready?', text: `${nameOf(check.by)} is waiting for everybody.`, tone: 'bulb', sound: 'social:party-ask',
        yes: 'Ready', no: 'Not yet', seconds: Math.max(1, (check.until - net.now()) / 1000), onYes: answer(true), onNo: answer(false),
      }),
    };
  }

  const list = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  function result(check) {
    const not = check.who.filter(id => check.answers[id] === false).map(nameOf), silent = check.who.filter(id => !(id in check.answers)).map(nameOf);
    if (!not.length && !silent.length) return { good: true, text: 'Everybody is ready.' };
    const words = [];
    if (not.length) words.push(`${list(not)} ${not.length > 1 ? 'need' : 'needs'} a moment.`);
    if (silent.length) words.push(`No answer from ${list(silent)}.`);
    return { good: false, text: words.join(' ') };
  }

  /** Who has answered what: for the leader at once, for everybody else after their own answer. */
  const tally = (() => {
    let box = null;
    function draw() {
      const check = party?.check, me = kit.me();
      if (!box) return;
      box.hidden = !check || (!check.done && check.who.includes(me) && !(me in check.answers));
      if (box.hidden) { box.replaceChildren(); return; }
      const yes = check.who.filter(id => check.answers[id]).length, said = check.done ? result(check) : null;
      box.classList.toggle('is-good', Boolean(said?.good));
      box.classList.toggle('is-bad', Boolean(said && !said.good));
      box.replaceChildren(
        h('strong', null, said ? said.text : `${yes} of ${check.who.length} ready`),
        h('div.social-party-lamps', null, party.members.filter(m => check.who.includes(m.id)).map(m => {
          const a = check.answers[m.id], state = a === undefined ? 'wait' : a ? 'yes' : 'no';
          return h('span.social-party-lamp', { data: { answer: state }, title: `${m.name}: ${{ wait: 'no answer yet', yes: 'ready', no: 'not yet' }[state]}` },
            kit.face(m, 34), h('i', null, state === 'wait' ? null : ui.icon(state === 'yes' ? 'check' : 'hourglass', 11)), h('span', null, m.name));
        })),
      );
    }
    ui.hud({ id: 'social.party.check', slot: 'right', order: 49, mount(el) { el.append(box = h('div.social-party-tally', { hidden: true, role: 'status' })); draw(); } });
    return { draw };
  })();

  // ── for the page ────────────────────────────────────────────────────────
  createPartyPage(c, {
    get: () => party, asked: () => asked, waits: () => [...waits.values()], has, invite, request,
    /** To the leader, also into a world that opens only for the party. */
    async take() { if ((await net.request('social.party.take', {}, { timeout: WAKE })).there) ui.closeAll(); },
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },
  });
  createRally(c);

  return { get: () => party, has, invite };
}
