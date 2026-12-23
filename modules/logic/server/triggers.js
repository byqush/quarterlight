// Behaviour of the triggers (shared/defs/triggers.js): the things that notice people.
//
// What they show (room state of the gadget):
//   button, wall button   { n: presses, until: server time when it can be pressed again }
//   lever                 { on }
//   plate                 { n: people on it, on: enough of them }
//   zone                  { n: people inside }
//   beam                  { on: broken, at: metres from the first post to the body, off: switched off }
//   arrival bell          { n: rings }
// Who is where at this moment is never kept in g.state: that is saved with the world, people are not.
import { BODY, FLAGS } from '../../../shared/constants.js';

const HELLO_MS = 1500;                   // the bell waits until a newcomer can see and hear
const SEEN = 1000;                       // people a zone remembers for "once per person"
const BEAM_Y = 0.6;                      // height of the light: high enough to be seen, low enough to jump over
const THICK = BODY.width / 2;
const STRIDE = 3;                        // metres in one tick; more than that was a teleport and cuts nothing

/** Why somebody may not use it, in words that say what to do. */
const NOT_YOU = {
  players: 'This one is for players of the game. Join at the cabinet first.',
  'team-a': 'This one answers only to the Ember team.',
  'team-b': 'This one answers only to the Teal team.',
  builders: 'Only builders of this world can use this.',
};

export function triggers(k, { engine, who }) {
  const mayUse = (g, player) => { if (!who.passes(g.room, player, g.data.who)) k.fail(NOT_YOU[g.data.who] ?? 'This one is not for you.'); };

  // ── pressed and pulled by hand ──────────────────────────────────────────
  const restMs = g => g.data.rest * 1000;
  /** After a restart, or when the wright shortened the rest, nobody waits longer than the settings say. */
  const shorten = g => { g.state.until = Math.min(g.state.until ?? 0, g.now + restMs(g)); g.show({ until: g.state.until }); };
  const button = {
    setup: shorten,
    changed: shorten,
    use(g, player) {
      mayUse(g, player);
      const wait = g.state.until - g.now;
      if (wait > 1500) k.fail(`Not yet. ${Math.ceil(wait / 1000)} seconds to go.`);
      if (wait > 0) return {};                                   // too quick for a sentence: the cap is still down, that says enough
      g.state.until = g.now + restMs(g);
      g.show({ n: (g.pub.n ?? 0) + 1, until: g.state.until });
      g.out('pressed', 1, player);
      return {};
    },
  };
  engine.gadget('logic:button', button);
  engine.gadget('logic:button-wall', { ...button });

  function pull(g, on, player) {
    g.state.on = on;
    g.show({ on });
    g.out('on', on, player);
  }
  engine.gadget('logic:lever', {
    setup(g) { pull(g, g.state.on ?? g.data.start, null); },
    changed(g, before) { if (before.start !== g.data.start) pull(g, g.data.start, null); },
    use(g, player) { mayUse(g, player); pull(g, !g.state.on, player); return { on: g.state.on }; },
  });

  // ── noticed by itself ───────────────────────────────────────────────────
  engine.gadget('logic:plate', {
    setup(g) { g.show({ n: 0, on: false }); g.out('on', false); },
    tick(g) {
      const { here, came, went } = look(g, standing), enough = here.size >= g.data.people, was = g.pub.on;
      if (!came.length && !went.length && enough === was) return;
      g.show({ n: here.size, on: enough });
      g.out('on', enough, (enough ? came : went).at(-1) ?? null);
      if (enough) for (const p of came) g.out('stepped', 1, p);
      if (was) for (const p of went) g.out('left', 1, p);
    },
    remove: g => { crowds.delete(g); },
  });
  const standing = (g, p) => who.standsOn(p, g.prop, 1.6, 1.6, 0.08) && who.passes(g.room, p, g.data.who);

  engine.gadget('logic:zone', {
    setup(g) { g.show({ n: 0 }); g.out('people', 0); g.out('inside', false); },
    changed(g) { if (!g.data.once) delete g.state.seen; },
    tick(g) {
      const crowd = look(g, inside), { here, came, went } = crowd;
      if (!came.length && !went.length) return;
      g.show({ n: here.size });
      g.out('people', here.size, came.at(-1) ?? went.at(-1) ?? null);
      g.out('inside', here.size > 0, (here.size ? came : went).at(-1) ?? null);
      for (const p of came) if (counts(g, p)) { crowd.counted.add(p.id); g.out('entered', 1, p); }
      for (const [i, p] of went.entries()) if (crowd.counted.delete(crowd.wentIds[i])) g.out('left', 1, p);
    },
    remove: g => { crowds.delete(g); },
  });
  const inside = (g, p) => who.inBox(p, g.prop, g.data.w, g.data.h, g.data.d) && who.passes(g.room, p, g.data.who);
  /** "Once per person" is meant literally: the list is saved with the world, until the wright switches the setting off. */
  function counts(g, p) {
    if (!g.data.once) return true;
    const seen = g.state.seen ??= [];
    if (seen.includes(p.id)) return false;
    seen.push(p.id);
    if (seen.length > SEEN) seen.shift();
    return true;
  }

  // ── light beam ──────────────────────────────────────────────────────────
  const farPost = g => `logic.beam:${g.id}`;
  function post(g) {
    const { x, y, z, yaw, scale: s } = g.prop, l = g.data.length * s;
    g.room.colliders.set(farPost(g), [{ c: [x + Math.cos(yaw) * l, y + 0.6 * s, z - Math.sin(yaw) * l], h: [0.14 * s, 0.6 * s, 0.14 * s], yaw }], { kind: 'prop', id: g.id });
  }
  engine.gadget('logic:beam', {
    setup(g) { post(g); g.show({ on: false }); g.out('broken', false); },
    moved: post,
    changed: post,
    input() {},                                                  // the switch is read in every tick
    tick(g) {
      const lit = g.on('run', true), crowd = look(g, lit ? crossing : nobody), { here, came, went } = crowd;
      if (lit === !!g.pub.off) g.show({ off: lit ? null : true });
      if (!here.size) {
        if (!went.length) return;
        g.show({ on: false, at: null });
        g.out('broken', false, went.at(-1));
        return;
      }
      let at = Infinity;
      for (const id of here.keys()) at = Math.min(at, crowd.paths.get(id)?.at ?? Infinity);
      if (came.length || Math.abs(at - (g.pub.at ?? -9)) > 0.15) g.show({ on: true, at: Math.round(at * 100) / 100 });
      g.out('broken', true, came.at(-1) ?? null);
      for (const p of came) g.out('cut', 1, p);
    },
    remove(g) { crowds.delete(g); g.room.colliders.remove(farPost(g)); },
  });
  const nobody = (g, p, { paths }) => { paths.clear(); return false; };       // where people were before it went dark is no path
  /** Does this body stand in the light, or did it run through it since the last tick? */
  function crossing(g, p, { paths }) {
    const { prop } = g, s = prop.scale || 1, l = g.data.length * s, dx = p.x - prop.x, dz = p.z - prop.z, c = Math.cos(prop.yaw), n = Math.sin(prop.yaw);
    const x = dx * c - dz * n, z = dx * n + dz * c, y = prop.y + BEAM_Y * s, tall = p.flags & FLAGS.CROUCH ? BODY.crouch : BODY.height;
    const path = paths.get(p.id), jumped = !path || Math.hypot(x - path.x, z - path.z) > STRIDE;
    let at = -1;
    if (p.y < y && p.y + tall > y) {
      if (Math.abs(z) <= THICK) at = x;
      else if (!jumped && z * path.z < 0) at = path.x + (x - path.x) * path.z / (path.z - z);
      at = at > -THICK && at < l + THICK ? Math.max(0, Math.min(l, at)) : -1;
    }
    if (path) { path.x = x; path.z = z; path.at = at; } else paths.set(p.id, { x, z, at });
    return at >= 0 && who.passes(g.room, p, g.data.who);
  }

  // ── arrival bell ────────────────────────────────────────────────────────
  engine.gadget('logic:arrival', {
    setup(g) {
      const crowd = crowdOf(g);
      for (const p of g.room.players.values()) { crowd.here.set(p.id, p); crowd.counted.add(p.id); }        // they were here before the bell
      g.show({ n: 0 });
      g.out('people', crowd.here.size);
    },
    tick(g, dt, now) {
      const crowd = look(g, everybody), { here, came, went, counted, paths } = crowd;
      if (came.length || went.length) g.out('people', here.size, came.at(-1) ?? null);
      for (const p of came) paths.set(p.id, now + HELLO_MS);
      for (const id of crowd.wentIds) { paths.delete(id); if (counted.delete(id)) g.out('left', 1, null); }
      if (!paths.size) return;
      for (const [id, due] of paths) {
        if (now < due) continue;
        paths.delete(id);
        counted.add(id);
        g.show({ n: g.pub.n + 1 });
        g.out('arrived', 1, g.player(id));
      }
    },
    remove: g => { crowds.delete(g); },
  });
  const everybody = () => true;
}

// ── who is here ─────────────────────────────────────────────────────────────
const crowds = new WeakMap();            // gadget -> who it sees

function crowdOf(g) {
  let crowd = crowds.get(g);
  if (!crowd) crowds.set(g, crowd = { here: new Map(), came: [], went: [], wentIds: [], counted: new Set(), paths: new Map() });
  return crowd;
}

/**
 * Asks test(g, player, crowd) about everybody in the room and compares with the last tick. here: id -> player, came: players, went: players,
 * wentIds: their ids. Somebody who left the room stands in `went` as null, because nothing can be given to a person who is gone.
 */
function look(g, test) {
  const crowd = crowdOf(g), { here, came, went, wentIds, paths } = crowd, { players } = g.room;
  came.length = went.length = wentIds.length = 0;
  for (const [id, p] of here) if (players.get(id) !== p) { here.delete(id); paths.delete(id); went.push(null); wentIds.push(id); }
  for (const p of players.values()) {
    const yes = test(g, p, crowd), before = here.has(p.id);
    if (yes && !before) { here.set(p.id, p); came.push(p); } else if (!yes && before) { here.delete(p.id); went.push(p); wentIds.push(p.id); }
  }
  if (paths.size > players.size) for (const id of paths.keys()) if (!players.has(id)) paths.delete(id);
  return crowd;
}
