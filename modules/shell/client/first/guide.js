// Where the current step can be done, what to say about it, and what its button does. It looks at the world and decides; it draws nothing.
import { AT_HOME, HOMELESS, OWN_DOOR, STEPS, VISIT, VISIT_BOOK, stepOf } from '../../shared/steps.js';
import { actionOn } from '../lib.js';

const HUB = 'overglass';
const LOOK_MS = 1000;             // between two searches for the nearest thing
const LOYAL = 5;                  // metres another thing must be nearer before the mark jumps over to it
const STAIRS = 3;                 // a metre up or down counts as much as this many along the street
const CLOSE_BY = 30;              // for the walk: something farther away is no destination for the first steps
const TAKEN = new Set(STEPS.map(s => s.prop).filter(Boolean));

export function createGuide(shell) {
  const { app } = shell;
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
    if (step.id === 'door') return prop.type === step.prop && !!prop.data?.world && !shell.tour.novisit.includes(prop.data.world);       // a door home is no visit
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

  function nearest(list, ok) {
    let best = null, least = Infinity;
    for (const p of list) {
      if (ok && !ok(p)) continue;
      const d = far(p) - (target?.source === p ? LOYAL : 0);
      if (d < least) { least = d; best = p; }
    }
    return best;
  }

  function find(step) {
    if ((AT_HOME.includes(step.id) && !atHome()) || (step.id === 'walk' && !inCity())) return null;
    const prop = step.prop || !step.mark ? nearest(app.props.all(), p => fits(step, p)) : null;
    if (prop && (step.id !== 'walk' || far(prop) < CLOSE_BY)) {
      const def = app.reg.props.get(prop.type);
      return { source: prop, kind: 'prop', title: def?.title ?? '', high: Math.min(6, (def?.size?.[1] ?? 1) * (prop.scale || 1)) + 0.3 };
    }
    const marks = step.mark && inCity() ? world().marks?.[step.mark] : null;
    const mark = marks?.length ? nearest(marks) : null;
    return mark && { source: mark, kind: 'mark', title: '', high: 2.4 };
  }

  function look(step, now) {
    if (targetOf === step.id && now - looked < LOOK_MS) return;
    if (targetOf !== step.id) target = null;
    looked = now;
    targetOf = step.id;
    target = find(step);
    if (target) { const { x, y, z } = target.source; spot[0] = x; spot[1] = y + target.high; spot[2] = z; }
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

  // ── what to say ─────────────────────────────────────────────────────────
  const at = () => (target ? spot : null);
  const known = ids => ids.filter(id => id === 'walk' || app.input.glyph(id));
  const onKey = code => { const id = code ? actionOn(app, code) : null; return id ? [id] : []; };

  function keysFor(step, here) {
    if (AT_HOME.includes(step.id) && !here) return onKey('KeyM');
    if (target && step.keys.length) return known(step.keys);
    const own = onKey(step.key);
    return own.length || step.key !== undefined ? own : known(step.keys);
  }

  /** The line for a step as it is right now. at stays the same function, so the mark follows without a new line. */
  function line(step, now, home) {
    look(step, now);
    if (homeless(step, home)) return { text: HOMELESS, short: HOMELESS, label: '', keys: onKey('KeyM'), at: null };
    if (step.making && atHome() && building()) return { text: step.making, short: step.making, label: '', keys: known(step.makingKeys), at: null, making: true };
    const here = AT_HOME.includes(step.id) ? atHome() : !!target;
    return {
      text: here ? step.say.replace('{thing}', target?.title.toLowerCase().replace(/^(?:the|an?) /, '') ?? '') : step.away,
      short: step.short ?? step.title, label: step.label ?? target?.title ?? '', keys: keysFor(step, here), at: target && !building() ? at : null,        // nothing hangs before a wall somebody is working on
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
    line, button, ownDoor, atHome,
    /** In a world somebody else made. */
    visiting: () => !!world() && !inCity() && !atHome(),
    /** What to say to a visitor here. */
    visit: () => (!app.props.all(VISIT.prop).length && app.props.all(VISIT_BOOK.prop).length ? VISIT_BOOK : VISIT),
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
