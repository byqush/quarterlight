// Where the current step can be done, what to say about it, and what its button does. It looks at the world and decides; it draws nothing.
import { AT_HOME, HOMELESS, MENU, OWN_DOOR, PLAY, STEPS, WORKSHOP, stepOf } from '../../shared/steps.js';
import { actionOn, signOf } from '../lib.js';
import { createSight } from './sight.js';

const HUB = 'overglass';
const LOOK_MS = 1000;             // between two searches for the nearest thing
const LOYAL = 5;                  // metres another thing must be nearer before the mark jumps over to it
const TRUE = 100;                 // the same for a door that was called by its name: on the way there the sentence does not change its mind, but whoever stands before the other house is not called away
const STAIRS = 3;                 // a metre up or down counts as much as this many along the street
const REACH = 90;                 // the same for a thing to use
const CLOSE_BY = 30;              // for the walk: something farther away is no destination for the first steps
const ENTRANCE = 6;               // metres before a house from which the way goes on inside
const HIDDEN = 60;                // metres a door that cannot be seen from here counts as farther away
const SHOWROOM = 1000;            // the same for a door into one of the empty samples: only when there is no other
const QUIET = 400;                // and for every world of which nobody knows whether there is something to play in it
const TAKEN = new Set(STEPS.map(s => s.prop).filter(Boolean));

export function createGuide(shell) {
  const { app } = shell, sight = createSight(app);
  const spot = [0, 0, 0];          // where the mark stands; one array for ever, because the mark reads it every frame
  let target = null, targetOf = null, looked = 0, desk = null, ownFound = false, ownLooked = -Infinity;

  // ── where am I ──────────────────────────────────────────────────────────
  const world = () => app.store.get('world') ?? null;
  const inCity = () => world()?.slug === HUB;
  const atHome = () => app.store.get('role') === 'owner' && !world()?.system;
  const building = () => app.store.get('mode') === 'build';

  const service = (step, member) => { const { act } = step, api = act ? app.tryUse(act.service) : null; return typeof api?.[member ?? act?.call] === 'function' ? api : null; };

  // ── the nearest thing ───────────────────────────────────────────────────
  const far = p => Math.hypot(p.x - app.player.x, (p.y - app.player.y) * STAIRS, p.z - app.player.z);

  /** Something simple to use: no door, and nothing that has a step of its own. */
  function simple(prop) {
    const def = app.reg.props.get(prop.type);
    return !!def?.use && !TAKEN.has(prop.type) && !def.tags?.includes('portal') && !def.tags?.includes('door');
  }
  function fits(step, prop) {
    if (step.id === 'door') return prop.type === step.prop && !!prop.data?.world && !shell.tour.novisit.includes(prop.data.world) && !sight.hooded(prop);       // a door home is no visit
    if (step.id === OWN_DOOR.id) return isOwn(prop);
    if (step.prop) return prop.type === step.prop;
    return (step.id === 'use' || step.id === 'walk') && simple(prop);
  }

  /** One door for everybody, and each of us reads another name on it: its data says nothing about whose it is. */
  const isOwn = prop => prop.type === OWN_DOOR.prop;
  /** Does the door of the player stand in this city, and is there a lit name to read on it? */
  function ownDoor(now) {
    if (!inCity() || !shell.tour.lit.length) return false;
    if (now - ownLooked >= LOOK_MS) { ownLooked = now; ownFound = app.props.all(OWN_DOOR.prop).some(isOwn); }
    return ownFound;
  }

  /** more: metres that are added to the way for whatever makes this one the worse choice. loyal: how much nearer another one must be than the one that is kept. */
  function nearest(list, more = null, loyal = LOYAL) {
    let best = null, least = Infinity;
    for (const p of list) {
      const d = far(p) - (target?.source === p ? loyal : 0) + (more ? more(p) : 0);
      if (d < least) { least = d; best = p; }
    }
    return best;
  }

  /** The nearest thing to use that can be seen from here, and that stands in the open unless the player is under a roof as well. None is better than one behind a wall. */
  function inSight(step, now) {
    const list = app.props.all().filter(p => fits(step, p) && far(p) < (step.id === 'walk' ? CLOSE_BY : REACH)).sort((a, b) => far(a) - far(b)), inside = sight.inside(), kept = target?.source, ok = p => (inside || sight.open(p)) && sight.seen(p, now, kept);
    const best = list.find(p => ok(p) && sight.shown(p)) ?? list.find(ok) ?? null;
    return best && kept && best !== kept && list.includes(kept) && far(kept) - LOYAL < far(best) && ok(kept) ? kept : best;
  }
  /** Somebody who is not at home finds the way there: the door under the coin, as long as it leads to the world the sentence names. */
  function homeward(home) {
    const { lit } = shell.tour;
    return home && inCity() && (!lit.length || lit[0] === home.id) ? nearest(app.props.all(OWN_DOOR.prop)) : null;
  }
  function choose(step, now, home) {
    if (AT_HOME.includes(step.id) && !atHome()) return homeward(home);
    if (step.id === 'use' || step.id === 'walk') return inSight(step, now);
    if (!step.prop) return null;
    const list = app.props.all().filter(p => fits(step, p));
    return step.id === 'door' ? nearest(list, p => (p.data.world.startsWith('show:') ? SHOWROOM : PLAY[p.data.world]?.way ?? QUIET) + (sight.seen(p, now, target?.source) ? 0 : HIDDEN), place() ? TRUE : LOYAL) : nearest(list);
  }

  function find(step, now, home) {
    if (step.id === 'walk' && !inCity()) return null;
    const prop = choose(step, now, home);
    if (prop) {
      const def = app.reg.props.get(prop.type);
      return { source: prop, kind: 'prop', title: def?.title ?? '', high: Math.min(6, (def?.size?.[1] ?? 1) * (prop.scale || 1)) + 0.3 };
    }
    const marks = step.mark && inCity() ? world().marks?.[step.mark] : null;
    const mark = marks?.length ? nearest(marks) : null;
    return mark && { source: mark, kind: 'mark', title: '', high: 2.4 };
  }

  /** Where the mark hangs: over the thing. A door inside a house has its mark before the entrance until one can see it, otherwise one walks along a wall. */
  function hangsAt({ source }, now) {
    const marks = world()?.marks?.[place()?.front], way = m => Math.hypot(m.x - source.x, m.z - source.z);
    const front = marks?.length && !sight.seen(source, now, source) ? marks.reduce((a, b) => (way(b) < way(a) ? b : a)) : null;
    return front && far(front) > ENTRANCE ? front : source;
  }

  /** The house behind the door of the current step, by name. */
  const place = () => (targetOf === 'door' && PLAY[target?.source.data?.world]) || null;

  function look(step, now, home) {
    if (targetOf === step.id && now - looked < LOOK_MS) return;
    if (targetOf !== step.id) target = null;
    looked = now;
    targetOf = step.id;
    target = find(step, now, home);
    if (target) { const { x, y, z } = hangsAt(target, now); spot[0] = x; spot[1] = y + target.high; spot[2] = z; }
    setDesk(step);
  }

  /** The city keeps a place for a thing that nobody has put there: then the place itself answers to the use key. */
  function setDesk(step) {
    const want = target?.kind === 'mark' && step.act && service(step) ? `${step.id}:${spot}` : null;
    if ((desk?.key ?? null) === want) return;
    desk?.off();
    desk = want && { key: want, off: app.interact.add({ id: 'shell.first', at: [spot[0], spot[1] - 1.2, spot[2]], range: 4, label: step.act.label, run: () => act(step) }) };
  }

  /** A step for the own world, and there is none: it was never made, or taken down again. */
  const homeless = (step, home) => AT_HOME.includes(step.id) && !home && !atHome();

  /** The player's own world by its name. */
  const named = (text, home) => text.replace('{home}', home?.name ?? 'your own world');

  // ── what to say ─────────────────────────────────────────────────────────
  const at = () => (target ? spot : null);
  const known = ids => ids.filter(id => id === 'walk' || app.input.glyph(id));
  const onKey = code => { const id = code ? actionOn(app, code) : null; return id ? [id] : []; };

  function keysFor(step, here) {
    if (AT_HOME.includes(step.id) && !here) return target ? known(['interact.use']) : onKey('KeyM');
    if (target && step.keys.length) return known(step.keys);
    const own = onKey(step.key);
    return own.length || step.key !== undefined ? own : known(step.keys);
  }

  /** Is there something to press for this on the device in the hands? A letter opens nothing on a gamepad or a phone. */
  function atHand(id) { const sign = signOf(app, id); return !!sign && !sign.way; }
  /** A sentence with its keys, or, where no hand finds them, with the way through the menu. */
  function told(text, short, keys, menu) {
    if (!menu || !keys.length || keys.every(atHand)) return { text, short, keys };
    const way = `Menu, then ${menu}`;
    return { text: `${text} ${way}.`, short: way, keys: [] };
  }

  /** A mouse tells everybody at once how one turns. Whoever plays without one has to be told, as long as they have not walked. */
  const turning = (step, text) => (step.turns && app.input.device === 'keys' && app.input.mouse === false ? `${text} ${app.input.glyph('turn.left')} and ${app.input.glyph('turn.right')} turn you.` : text);

  /** The line for a step as it is right now. at stays the same function, so the mark follows without a new line. */
  function line(step, now, home) {
    look(step, now, home);
    if (homeless(step, home)) return { ...told(HOMELESS, HOMELESS, onKey('KeyM'), MENU.make), label: '', at: null };
    if (step.making && atHome() && building()) {
      const text = app.input.device === 'touch' ? 'Tap the ground and place your first block.' : step.making;
      const bare = app.tryUse('build')?.signs?.(['build.main'])[0] === app.input.glyph('build.bare.main');        // somebody builds with the keyboard alone, and there is another key for it
      return { text, short: text, label: '', keys: known(step.makingKeys.map(id => (bare && id === 'build.main' ? 'build.bare.main' : id))), at: null, making: true };
    }
    const homely = AT_HOME.includes(step.id), here = homely ? atHome() : !!target, door = homely && !here && !!target;
    const house = here ? place() : null, words = house ? step.named.replace('{place}', house.name) : step.say;
    const text = turning(step, here ? words.replace('{thing}', target?.title.toLowerCase().replace(/^(?:the|an?) /, '') ?? '') : named(door ? step.door : step.away, home));
    return {
      ...told(text, step.short ?? step.title, keysFor(step, here), homely && !here ? (home ? `Go to ${home.name}` : MENU.worlds) : step.menu),        // that button stands at the foot of the menu
      label: door ? OWN_DOOR.label : house?.name ?? step.label ?? target?.title ?? '', at: target && !building() ? at : null,        // nothing hangs before a wall somebody is working on
    };
  }

  // ── what the button does ────────────────────────────────────────────────
  /** { label, run } for the button of a step in the panel, or null when there is nothing to press. */
  function button(step, home) {
    if (homeless(step, home)) { if (step.id !== shell.tour.step) return null; step = stepOf('world'); }        // one button for it is enough
    if (AT_HOME.includes(step.id) && !atHome()) return home ? { label: `Go to ${home.name}`, run: () => app.travel.to(home.id).catch(() => {}) } : null;      // travel says itself what went wrong
    if (!service(step)) return null;
    return { label: step.act.label, run: () => act(step) };
  }
  function act(step) {
    const api = service(step);
    if (!api) return;
    const id = world()?.id;
    Promise.resolve().then(() => (step.act.call === 'page' ? api.page(id) : api[step.act.call]())).catch(err => app.ui.toast(err.message, { kind: 'warn' }));
  }

  return {
    line, button, ownDoor, inCity, atHome, named, turning,
    /** Does a door of the ring that leads into a world of the player stand this close? The door under the coin is the one that is spoken of, but this one is theirs as well. */
    byRingDoor: metres => inCity() && shell.tour.lit.length > 0 && app.props.all('core:portal').some(p => shell.tour.lit.includes(p.data?.world) && Math.hypot(p.x - app.player.x, p.y - app.player.y, p.z - app.player.z) < metres),
    workshop: () => world()?.slug === WORKSHOP,
    /** The id under which the thing of the step can be used, or null. A walk is about no thing. */
    thing: () => (target?.kind === 'prop' && targetOf !== 'walk' ? `prop:${target.source.id}` : null),
    /** Metres to what the mark points at, Infinity when it points nowhere. */
    distance: () => (target ? Math.hypot(target.source.x - app.player.x, target.source.y - app.player.y, target.source.z - app.player.z) : Infinity),
    /** Another world, or nothing left to show. */
    forget() { target = targetOf = null; desk?.off(); desk = null; ownLooked = -Infinity; },
  };
}

/** The browser services the first steps can work with, for the server: present, and with every member the steps call. */
export function services(app) {
  const wanted = new Map();
  for (const step of STEPS) for (const [name, member] of Object.entries(step.needs?.client ?? {})) wanted.set(name, [...(wanted.get(name) ?? []), member]);
  return [...wanted].filter(([name, members]) => { const api = app.tryUse(name); return !!api && members.every(m => typeof api[m] === 'function'); }).map(([name]) => name);
}
