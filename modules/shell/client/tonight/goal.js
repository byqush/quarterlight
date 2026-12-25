// "Show me": the way to an open field. One goal at a time, one mark, always at the front of a thing and never in its middle. Inside a house the mark
// first stands before its entrance, and moves on to the door in there once somebody is close. Arriving takes it away; the field stays open.
import { STEPS, VISIT } from '../../shared/steps.js';
import { WAYS } from '../../shared/ids.js';
import { NAMES, fieldOf } from '../../shared/tonight.js';
import { createSight } from '../first/sight.js';
import { actionOn } from '../lib.js';

const LINE = 'shell.tonight', PRIORITY = 11;       // above the guide, below whatever happens right now
const ANSWER = 26;                 // for as long as its sentence is news: whoever has just asked for a way sees it, also while a Collector waits at a door
const HUB = 'overglass';
const FRONT = 2.2;                 // metres before a thing
const NEAR = 4.6, LEVEL = 6;       // metres that count as having arrived, and above or below it
const ENTRANCE = 7;                // the same for the entrance of a house: from here on the door inside is the goal
const READ_MS = 9000;              // the sentence has been read, the mark says the rest
const STAY_MS = 7000;              // it comes back at the end of the way, because that is where it is needed
const LASTS_MS = 3600000;          // whoever comes back after an hour has other plans
const TALL = 2.6;                  // height of the mark above the ground
const HOUSES = { 'club-door': 'club', 'arena-door': 'arena', 'race-door': 'race', 'arcade-door': 'arcade' };       // door inside -> middle of the house
const MAKER = STEPS.find(s => s.id === 'world');
const PAGE = 'Look around. Like it? The heart is on the page of this world.', ATLAS = 'worlds-atlas';
const PERSON = 'folk.p.', TALK = 'folk:', ASKS = 'folk.favours';      // of modules/folk: the way of somebody in the state of the room, the id under which one may talk to them, and the question who needs something
const HOMELESS = 'First you need a world of your own. This is where they are made.';

/** The point before a mark or a prop. Whatever has a yaw looks at its visitor with its +Z side. */
export function before(p, by = FRONT) {
  const yaw = p.data?.yaw ?? p.yaw;
  return Number.isFinite(yaw) ? [p.x + Math.sin(yaw) * by, p.y, p.z + Math.cos(yaw) * by] : [p.x, p.y, p.z];
}
/** The way into a house: [before its entrance, before the door inside]. The hall is as deep behind its middle as before it. */
export function throughHouse(door, hall) {
  const half = Math.hypot(door.x - hall.x, door.z - hall.z);
  return [before(door, half * 2 + 3.5), before(door)];
}

/** Where somebody is on a way of modules/folk at server time now: along the points p, since t0, v metres a second. */
export function along({ p, t0, v }, now) {
  let left = p.length > 1 && v > 0 ? Math.max(0, (now - t0) / 1000 * v) : Infinity;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay, az] = p[i - 1], [bx, by, bz] = p[i], d = Math.hypot(bx - ax, by - ay, bz - az);
    if (left < d) { const k = left / d; return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, z: az + (bz - az) * k }; }
    left -= d;
  }
  const [x, y, z] = p.at(-1);
  return { x, y, z };
}

export function createGoal(shell, { card }) {
  const { app, api, memory } = shell, at = [0, 0, 0], sight = createSight(app);
  let goal = null;                 // { id, path: [[x, y, z]], leg, text, short, label, keys, since, who: somebody the mark follows, end: when the last sentence goes }
  let drawn = '';
  let loud = 0;                    // until then the way answers the button that was pressed
  let asks = new Set(), met = false;        // who has something to ask this player, and whether that is known

  // The worlds of the house have no marquee. Whoever is sent to the page of this world there gets it with the key of the atlas, and not a sky full of lights
  // to look for it in. Once: after that the key does what it always does.
  app.bus.on('panel:open', ({ id }) => {
    if (id !== ATLAS || !goal?.page) return;
    goal.page = false;
    app.tryUse('worlds').page(world().id);
  });

  const world = () => app.store.get('world');
  const inCity = () => world()?.slug === HUB;
  const atHome = () => app.store.get('role') === 'owner' && !world()?.system;
  const away = (x, y, z) => Math.hypot(x - app.player.x, (y - app.player.y) * 1.5, z - app.player.z);
  const nearest = list => { let best = null, least = Infinity; for (const p of list) { const d = away(p.x, p.y, p.z); if (d < least) { least = d; best = p; } } return best; };
  const marks = name => world()?.marks?.[name] ?? [];

  // ── where a field is ────────────────────────────────────────────────────
  /** A door into the world of somebody else. Worlds of people before those of the house: somebody is waiting for that heart. */
  function doorOfOthers() {
    const mine = shell.tour?.novisit ?? [], doors = app.props.all('core:portal').filter(p => p.data?.world && !mine.includes(p.data.world) && !sight.hooded(p));
    const { house = [] } = card(), people = doors.filter(p => p.data.world.startsWith('w_') && !house.includes(p.data.world));
    return nearest(people.length ? people : doors.filter(p => p.data.world.startsWith('show:') || house.includes(p.data.world)));
  }
  /** Asks who needs a hand. Without an answer anybody will do. */
  async function meet() {
    try { asks = new Set((await app.net.request(ASKS, {})).people?.filter(p => p.asks).map(p => p.id)); } catch { /* somebody always needs a hand */ }
    met = true;
  }
  /** Where somebody is right now, also on their way, or null when they are not out here or are busy. */
  function whereIs(id) {
    const leg = app.store.get('state')?.[PERSON + id];
    return leg?.p?.length && !leg.busy ? { id, name: leg.who?.name ?? NAMES[id] ?? '', ...along(leg, app.net.now()) } : null;
  }
  /** The people of the city, those with something to ask before all others. */
  function people() {
    const out = Object.keys(app.store.get('state') ?? {}).filter(key => key.startsWith(PERSON)).map(key => whereIs(key.slice(PERSON.length))).filter(Boolean), asking = out.filter(p => asks.has(p.id));
    return asking.length ? asking : out;
  }
  /** One person, by their name. The mark stays with them, wherever they walk. */
  function person() {
    const p = nearest(people());
    return p && { who: p.id, path: [[p.x, p.y, p.z]], label: p.name || fieldOf('favour').label, text: fieldOf('favour').go.replace('{who}', p.name || 'here') };
  }

  /** The hall in which a field is done, while the player stands in it. */
  const hallOf = f => (f.inside && f.inside.world === world()?.slug ? f.inside : null);
  /** What begins it in there, or null when nothing has to be found. */
  function starter({ prop, data = {} }) {
    return prop ? nearest(app.props.all(prop).filter(p => Object.keys(data).every(key => p.data?.[key] === data[key]))) : null;
  }

  /** The way to a field from here, as points, or null when it is not in this world. */
  function pathOf(id) {
    if (!inCity()) return null;
    const f = fieldOf(id);
    if (id === 'heart') { const d = doorOfOthers(); return d && [before(d)]; }
    if (id === 'favour') { const p = nearest(people()); return p && [[p.x, p.y, p.z]]; }
    if (id === 'own' && !card().home) { const [m] = marks(MAKER.mark); return m ? [before(m)] : null; }
    const place = f.marks?.find(name => marks(name).length), m = place && nearest(marks(place)), hall = marks(HOUSES[place])[0];
    return !m ? null : hall ? throughHouse(m, hall) : [before(m)];
  }

  /** Metres to a field, null when it is not in this world. */
  function far(id) {
    if (hallOf(fieldOf(id))) return 0;
    const path = pathOf(id);
    return path ? away(...path[0]) : null;
  }

  // ── the line and the mark ───────────────────────────────────────────────
  const spot = () => at;
  function draw(now) {
    const { text, short, label, keys, since, end } = goal, arrived = end > 0;
    const form = arrived || now - since < READ_MS ? 'full' : goal.path ? 'dots' : 'short', high = !arrived && now < loud, next = `${goal.id}|${goal.who}|${goal.leg}|${form}|${arrived}|${high}`;
    if (next === drawn) return;
    drawn = next;
    api.objective(text, { id: LINE, priority: high ? ANSWER : PRIORITY, at: goal.path && !arrived ? spot : null, label, keys, form, short });
  }
  function drop() {
    if (!goal) return;
    if (!goal.end) memory.set('tonight.goal', null);
    goal = shell.goal = null;
    drawn = '';
    api.objective(null, { id: LINE });
  }
  function point() { const [x, y, z] = goal.path[goal.leg]; at[0] = x; at[1] = y + TALL; at[2] = z; }

  function begin(id, more) {
    const f = fieldOf(id);
    WAYS.forEach(shell.unmark);                                                     // one way at a time, and this one was chosen last
    goal = { id, path: null, leg: 0, text: f.go, short: f.title, label: f.label, keys: [], since: performance.now(), end: 0, ...more };
    shell.goal = id;
    drawn = '';
    memory.set('tonight.goal', { id, at: Date.now(), inside: !f.home && !inCity() });
    if (goal.path) point();
    draw(performance.now());
  }

  /** Points at a field that lies in this world. Says whether there was something to point at. led: the mark goes on behind a door by itself, without a word. */
  function here(id, led = false) {
    const f = fieldOf(id), hall = hallOf(f);
    if (hall) {
      const first = starter(hall);
      if (led && !first) return false;                                      // the hall says itself what happens in it
      begin(id, { path: first && [before(first)], text: hall.say, label: hall.label ?? '', short: hall.short ?? f.title, ...(led ? { since: -Infinity } : {}) });
      return true;
    }
    if (f.home) {
      if (!atHome()) return false;
      begin(id, { keys: ['logic.wires'] });
      return true;
    }
    if (id === 'heart' && !inCity() && !atHome()) {                         // a world of somebody else is all it takes
      const stand = nearest(app.props.all(VISIT.prop)), key = actionOn(app, 'KeyM'), page = typeof app.tryUse('worlds')?.page === 'function';
      begin(id, stand ? { path: [before(stand)], text: VISIT.say, label: VISIT.label } : { text: PAGE, short: 'Leave it a heart', keys: key ? [key] : [], page });
      return true;
    }
    const path = pathOf(id);
    if (!path) return false;
    begin(id, id === 'favour' ? person() : { path, ...(id === 'own' && !card().home ? { text: HOMELESS, label: MAKER.label } : {}) });
    return true;
  }

  // ── what the button does ────────────────────────────────────────────────
  /** Asks with one sentence, and goes there. The goal is remembered first, so that it is found again on the other side. */
  async function goThen(id, question, yes, go) {
    if (!await app.ui.confirm(question, { yes, no: 'Stay here' })) return;
    memory.set('tonight.goal', { id, at: Date.now() });
    try { await go(); } catch { memory.set('tonight.goal', null); }          // travel says itself what went wrong
  }

  async function show(id) {
    const f = fieldOf(id), { home } = card();
    drop();
    app.ui.closeAll();
    if (id === 'favour' && inCity()) await meet();
    loud = performance.now() + READ_MS;
    if (here(id)) {
      if (f.home) app.ui._panels?.().find(p => p.id === 'logic.shelf' && p.usable)?.open();
      return;
    }
    if (f.home && !home) {
      const worlds = app.tryUse('worlds');
      if (typeof worlds?.create !== 'function') { app.ui.toast('First you need a world of your own, and none can be made right now. Try again a little later.', { kind: 'warn' }); return; }
      if (await app.ui.confirm('That goes into a world of your own, and you have none yet. Make one now?', { yes: 'Make a world', no: 'Not yet' })) worlds.create();
      return;
    }
    if (f.home) { await goThen(id, `That is done in a world of your own. Go to ${home.name} now?`, 'Go there', () => app.travel.to(home.id)); return; }
    if (!inCity()) { await goThen(id, 'That is in Overglass. Go there now?', 'Go there', () => app.travel.home()); return; }
    app.ui.toast(id === 'heart' ? 'No door to somebody\'s world is lit right now. Open the atlas and pick a world there.' : id === 'favour' ? 'Nobody is out in the street right now. Try again a little later.' : 'That place is closed right now. Try again a little later.', { kind: 'warn' });
  }

  // ── on the way ──────────────────────────────────────────────────────────
  function walk(now) {
    if (!goal) return;
    if (card().done.includes(goal.id) || WAYS.some(shell.marked)) { drop(); return; }
    if (app.ui.root.classList.contains('has-banner')) { if (goal.since > 0) goal.since = now; return; }        // a sign hides the line: nobody has read it yet
    if (goal.end) { if (now > goal.end) drop(); return; }
    if (!goal.path) { draw(now); return; }
    if (goal.who) {
      const p = whereIs(goal.who), next = p ? null : person();
      if (p) goal.path[0] = [p.x, p.y, p.z]; else if (next) Object.assign(goal, next, { since: now }); else { drop(); return; }
      point();
      if (app.interact.current()?.id === TALK + goal.who) { memory.set('tonight.goal', null); goal.end = now + STAY_MS; }       // near them is not enough: they walk, and other things want the key
      draw(now);
      return;
    }
    const { player } = app, [x, y, z] = goal.path[goal.leg], d = Math.hypot(x - player.x, z - player.z), last = goal.leg === goal.path.length - 1;
    if (!last) {
      const [u, , v] = goal.path[goal.leg + 1];
      if (d < ENTRANCE || Math.hypot(u - player.x, v - player.z) < Math.hypot(u - x, v - z)) { goal.leg++; point(); }
    } else if (d < NEAR && Math.abs(y - player.y) < LEVEL) {
      // What is done behind the door goes on in there, and only there.
      memory.set('tonight.goal', inCity() && (goal.id === 'heart' || fieldOf(goal.id).inside) ? { id: goal.id, at: Date.now(), inside: true } : null);
      goal.end = now + STAY_MS;
    }
    draw(now);
  }

  /** After a journey: marks and lines are gone. In the right place the goal goes on, everywhere else the player has decided otherwise. */
  function enter() {
    const kept = memory.get('tonight.goal');
    goal = shell.goal = null;
    drawn = '';
    if (!kept) return;
    if (kept.id === 'favour' && !met && inCity()) { meet().then(() => { if (!goal && inCity()) enter(); }); return; }
    if (Date.now() - kept.at > LASTS_MS || !fieldOf(kept.id)?.go || card().done.includes(kept.id) || !card().fields.includes(kept.id) || (kept.inside && (inCity() || atHome())) || !here(kept.id, !!kept.inside)) memory.set('tonight.goal', null);
  }

  return { show, stop: drop, walk, enter, far, atHome, get current() { return goal && !goal.end ? goal.id : null; } };
}
