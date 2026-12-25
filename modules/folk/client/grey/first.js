// The first visit as the player it is for lives through it: this file waits until nobody else speaks, then tells the server that the Collector may come, and from
// there on says one thing at a time: who calls, what to do now, what one got, where there is more. The server decides everything else (server/raid/first.js).
// Whoever shall keep quiet meanwhile can ask for the class `folk-called` on the root of the interface, and for `folk-evening` during Every lamp at once.
import { FIRST, REACH } from '../../shared/raid.js';
import { every } from '../lib.js';

const QUIET_MS = 8000;                        // nothing on the screen for so long, and in that time once a moment without a step: whoever waits for that has had their chance
const GUEST_MS = 15000, GUEST_AGE = 66000;    // the same while accounts may still ask a guest to keep the name (accounts/client/way.js waits 12 s, and until the page is a minute old)
const STILL_MS = 3000, LATEST_MS = 90000;     // somebody who never stands still is not left out: so long after they came, any quiet moment will do
const ASK_MS = 3000, NEWS_MS = 3000;
const CALL_MS = 5200, PAID_MS = 5500, NEXT_MS = 13500, NEXT_FOR = 16000;      // how long the call is read; after the win: the street alone, then the pay, then one thing more
const AT_METER = 7, HELP = 30;                // metres
const ALWAYS = [0, 0.1];                      // near by a mark fades by itself; with this it does not
const CALLED = 'folk-called', PRIORITY = 25;
const SIGNS = '.has-banner, .cinema, .hidden-hud, .worlds-igniting, .is-racing, .arena-fights, .arena-asks';
const WORDS = '.toast, .shell-slip, .social-ask, .shell-hint, .shell-cap:not(.is-sound)';

const list = names => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? 'Somebody');

/** meters and men: the maps of client/raid.js. */
export function createFirstVisit(folk, { meters, men }) {
  const { app } = folk, { root } = app.ui, shell = () => app.tryUse('shell'), me = () => app.store.get('me')?.id ?? null, t = () => performance.now();
  let due = false, news = null, entered = 0, quietFrom = 0, stillFrom = 0, stoodStill = false, line = '', asking = false, nextAsk = 0, kept = false;
  let off = null, said = '', from = 0;        // the sentence that stands there, and from when on one may
  let unmark = null, marked = '';             // the one mark of the lesson
  const later = [];                           // [{ at, run, calm }] what comes after the win. calm: only while no raid is on

  // ── is it quiet? ────────────────────────────────────────────────────────
  const seen = el => el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
  function speaking() {
    const { player, store, ui } = app;
    return store.get('mode') !== 'play' || app.travel.busy || ui.anyOpen() || root.matches(SIGNS) || Boolean(ui._filming?.()) || Boolean(store.get('logic.game')) || Boolean(store.get('state')?.['folk.raid']) || Boolean(folk.raid?.great?.on())
      || player.mode === 'seat' || player.alive === false || Boolean(folk.talk?.with?.()) || Boolean(app.input._typing?.()) || [...root.querySelectorAll(WORDS)].some(seen);
  }
  function quiet() {
    const now = t(), { player } = app, words = guided() ? root.querySelector('.shell-objective')?.innerText ?? '' : '';
    if (speaking() || words !== line) { line = words; quietFrom = stillFrom = now; stoodStill = false; return 0; }      // a line of the guide that has stood there for a while is no news
    if (Math.hypot(player.vx, player.vz) > 0.4) stillFrom = now;
    stoodStill ||= now - stillFrom > STILL_MS;
    return now - quietFrom;
  }
  app.bus.on('dialog:close', ({ action }) => { if (action === 'not-now' || action === 'go') kept = true; });       // the question about the name has been answered
  function longEnough(ms) {
    const asked = kept || !app.store.get('me')?.guest;
    if (!asked && t() < GUEST_AGE) return false;
    return (stoodStill && ms > (asked ? QUIET_MS : GUEST_MS)) || (ms > STILL_MS && t() - entered > LATEST_MS);
  }

  async function ask(ready) {
    if (asking) return;
    asking = true; nextAsk = t() + ASK_MS;
    try {
      const a = await app.net.request(FIRST.message, { ready });
      due = a.due && !a.begun;
      news = a.news ?? news;
    } catch (err) { if (!err.offline) app.log.warn('The first visit could not be asked for:', err.message); } finally { asking = false; }
  }
  function tellNews() {
    const { name } = news, others = news.by.filter(who => who !== app.store.get('me')?.name);
    news = null;
    app.ui.toast(others.length ? `${list(others)} took the hood off the door of ${name} while you were away. Its sign burns.` : `The hood is off the door of ${name}. Its sign burns.`, { icon: 'lightbulb', ms: 7000 });
  }

  // ── what to do now ──────────────────────────────────────────────────────
  function say(text, o = {}) {
    const key = `${text}${o.at ?? ''}`;                                    // the same words may lead to another place: after a restart the ring has dealt its doors anew
    if (key === said) return;
    said = key; off?.(); off = null;
    if (text) off = shell()?.objective?.(text, { id: 'folk.first', priority: PRIORITY, ...o }) ?? null;
  }
  const guided = () => { const el = root.querySelector('[data-hud="shell.objective"]'); return Boolean(el && !el.hidden); };
  const far = (x, z) => Math.hypot(app.player.x - x, app.player.z - z);
  const doorOf = man => app.props.get?.(man.leg.door) ?? app.props.all('core:portal').find(p => p.id === man.leg.door) ?? null;
  /** The visit that concerns this player: their own, else one close enough to lend a hand. */
  function visit() {
    let near = null;
    for (const man of men.values()) {
      if (!man.leg.first) continue;
      const door = doorOf(man), hood = [...meters.values()].find(m => m.prop.data.first === man.leg.first) ?? null;
      if (!door || (!hood && man.hung)) continue;                            // it is over, he walks home
      if (hood) man.hung = true;
      const v = { door, hood, man, name: man.leg.name, mine: man.leg.first === me() };
      if (v.mine) return v;
      if (hood && far(door.x, door.z) < HELP) near = v;
    }
    return near;
  }
  /** It hangs over the door he comes to, then over the meter. always: also for whoever stands before it. */
  function mark(at, label = '', always = false) {
    const key = at ? `${label}${at}${always}` : '';
    if (key === marked) return;
    marked = key; unmark?.(); unmark = null;
    if (at) unmark = shell()?.marker?.({ id: 'folk.first', at, label, kind: 'goal', ...(always && { near: ALWAYS }) }) ?? null;
  }
  function guide() {
    const near = visit(), v = near?.mine || !later.length ? near : null, called = Boolean(v?.mine) || later.length > 0 || Boolean(folk.raid?.great?.on());      // whoever has just won is left in peace, also when the hood of somebody else hangs next door
    if (root.classList.contains(CALLED) !== called) root.classList.toggle(CALLED, called);
    if (!v?.mine) mark(null);
    else if (t() < from) { /* somebody is calling */ } else if (!v.hood) mark([v.door.x, v.door.y + 5.9, v.door.z], 'Collector');
    else mark([v.hood.at[0], v.door.y + 2.5, v.hood.at[2]], 'Your meter', v.hood.left === v.hood.of);      // until the first bolt is out nobody has to ask which thing it is
    if (!v) { if (!later.length) say(''); return; }
    if (t() < from) return;
    // the mark says what waits there, not the name of the world: their own door under the coin carries that name too, and stands beside this one
    const { hood, name } = v;
    if (!hood) { if (v.mine) say(`A Collector is coming for the door of ${name}. Go and see what he wants there.`); }
    else if (!v.mine) say(`A Collector has put out the sign of ${name}. Lend a hand with the bolts of the meter.`);
    else if (far(hood.at[0], hood.at[2]) > AT_METER) say(`He has put out the sign of ${name}. Follow the mark and take his meter off.`);
    else if (hood.left < 2) say('One bolt left.', { sound: null });
    else if (far(hood.at[0], hood.at[2]) > REACH.bolt) say('His meter stands beside the door. Two bolts hold it: go up to it.');
    else say('Two bolts hold the meter. Press while the needle is in the light, and one jumps out.');           // no key here: the dial shows it, and so does the prompt
  }

  /** A raid has its own words and its own clock at the upper edge, and "They come again some evening" would be untrue in the middle of it. */
  function makeRoom() {
    if (!later.some(e => e.calm) || !app.store.get('state')?.['folk.raid']) return;
    later.splice(0, later.length, ...later.filter(e => !e.calm));
    say('');
  }

  // ── what the server says ────────────────────────────────────────────────
  app.net.on(FIRST.message, d => {
    if (d.what === 'call') {
      due = false; from = t() + CALL_MS;
      root.classList.add(CALLED);
      app.audio.play('folk:call');
      shell()?.caption?.(d.text, { who: d.who, ms: CALL_MS });
      return;
    }
    if (d.what !== 'won') return;
    const mine = d.paid.find(p => p.id === me()), owner = d.user === me();
    say('');
    if (!mine && !owner) return;
    // the coins have a message of their own, from economy
    const others = d.by.filter(name => name !== app.store.get('me')?.name), thanks = others.length ? `The sign of ${d.name} burns again, thanks to ${list(others)}.` : '', bolt = mine ? `You keep a brass bolt from the door of ${d.name}.` : '';
    if (bolt || thanks) later.push({ at: t() + PAID_MS, run: () => app.ui.toast([thanks, bolt].filter(Boolean).join(' '), { kind: 'good', icon: 'lightbulb', ms: 6500 }) });
    if (!owner) return;
    say(' ', { form: 'dots', sound: null });                                // the upper edge stays empty: the guide of the shell has patience
    const office = folk.mark('amalgam-office');
    later.push({ calm: true, at: t() + NEXT_MS, run: () => say('') });       // whoever still has the guide hears from it what comes next, and that is enough
    if (!office) return;
    later.push({ calm: true, at: t() + NEXT_MS + 700, run: () => {
      if (guided()) return;
      say('They come again some evening. If you do not want to wait: their office has a bell.', far(office.x, office.z) > 60 ? { at: [office.x, office.y + 3.4, office.z], label: 'Amalgam office', priority: 5 } : { priority: 5 });
    } });
    later.push({ calm: true, at: t() + NEXT_MS + NEXT_FOR, run: () => say('') });
  });

  app.bus.on('net:back', () => { if (entered && folk.inCity()) ask(false); });      // it may have ended while the line was gone, or the server was, and then the hood has to be hung again
  const look = every(250, () => {
    const now = t();
    makeRoom();
    while (later.length && later[0].at <= now) later.shift().run();
    guide();
    if (!due && !news) return;
    const ms = quiet();
    if (news && ms > NEWS_MS) { tellNews(); return; }
    if (due && now > nextAsk && longEnough(ms)) ask(true);
  });

  return {
    update: look,
    enter() { entered = quietFrom = stillFrom = t(); stoodStill = false; if (folk.inCity()) ask(false); },
    leave() { due = false; news = null; later.length = 0; off = unmark = null; said = marked = ''; from = 0; root.classList.remove(CALLED); },
    /** The visit that concerns this player, { door, hood, man, name, mine }, or null. */
    visit,
    /** Is the visit of this player going on? */
    called: () => root.classList.contains(CALLED),
    /** For tests: what is known, and how long nobody has spoken. */
    state: () => ({ due, news, said, quiet: t() - quietFrom, stoodStill, speaking: speaking(), later: later.length }),
  };
}
