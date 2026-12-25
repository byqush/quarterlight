// Dancing along: one press beside a regular, and the own figure does the same steps in time, face to face, until its owner moves or presses again. A jump is
// part of the dance. The server only passes on who dances with whom (extra 'club.along'); the steps every screen works out by itself. Nobody is ever held:
// this never touches the movement.
import { FLAGS } from '../../../../shared/constants.js';
import { ALONG, REACH, besideOf } from '../../shared/crowd.js';
import { ALONG_KEY, ALONG_WAY, MSG } from '../../shared/ids.js';

const WALKS = 0.6;                                       // metres per second from which somebody walks and does not dance
const LEFT = REACH + 1.5;                                // metres after which the two are not together any more, however that happened
const KNOWS = 2;                                         // seconds the server may take to know of a dance; then it is told again, for example after it has started anew

export function createAlong(club, crowd) {
  const { app } = club, { avatars, input, player } = app, offs = [], partners = new Map(), seen = new Map();   // partners: regular -> { x, y, z, n, way }, the middle of the n people who dance with them, and where one of them looks. seen: user id -> { p, who, on, over }
  const middles = crowd.figures.map(() => ({ x: 0, y: 0, z: 0, n: 0, way: 0 })), spot = { x: 0, z: 0 };
  let mine = -1, asked = 0, unknown = 0, way = 0;

  // The same steps the other way round, because the two look at each other: when she goes right, he goes left.
  for (const f of crowd.figures) {
    const own = {};
    offs.push(avatars.emote(`club:along-${f.i}`, { title: 'Dancing along', ms: 4000, loop: true, full: true, run(p, t, s) {
      Object.assign(own, f.me);
      own.hop = -1; own.look = own.nod = 0; own.role = own.act === 'pair' || own.act === 'air' ? '' : f.me.role;
      if (own.act === 'pair') own.act = 'step';
      if (own.was === 'pair' || own.was === 'air' || own.was === 'walk') own.was = own.act;
      own.swap = !own.swap;
      crowd.moves.pose(p, own, s);
    } }));
  }

  const danced = part => part === 'groove' || part === 'thin' || part === 'heart' || part === 'hush';
  const stands = p => p.mode === 'walk' && (p.flags & FLAGS.GROUND) !== 0 && (p.flags & FLAGS.CROUCH) === 0 && Math.hypot(p.vx, p.vz) < WALKS;

  function tell(who) { return app.net.request(MSG.along, { who }); }
  function begin(f) {
    if (player.seat || player.mode !== 'walk') { app.ui.toast('Stand on the floor to dance along.', { kind: 'info' }); return; }
    mine = f.i; way = player.yaw;
    app.audio.play('club:float-tile', { volume: 0.5, rate: 0.75 });
    ask();
  }
  function ask() {
    const turn = ++asked, who = mine;
    unknown = 0;
    tell(who).catch(err => { if (turn === asked && mine === who) { mine = -1; app.ui.toast(err.message, { kind: 'warn' }); } });
  }
  function end() {
    if (mine < 0) return;
    mine = -1; asked++;
    tell(-1).catch(() => {});                            // the server forgets it by itself when the person has moved away or gravity goes
  }
  // Somebody chose a gesture in the wheel: that is what the figure does now, and ours must not be the one to stop it.
  offs.push(app.net.on('avatars.emote', ({ user }) => { const rec = seen.get(user); if (rec) rec.over = true; if (rec?.p.me) end(); }));

  offs.push(app.interact.add({
    id: 'club:along', range: REACH + 0.6, priority: 0,
    // While one dances the prompt is always at hand, wherever one looks.
    at: () => { if (mine >= 0) { const e = player.eye(), d = player.look(); return [e[0] + d[0], e[1] + d[1], e[2] + d[2]]; } const f = crowd.near(player); return f && danced(part) ? [f.x, f.y + 1.2, f.z] : null; },
    label: () => { if (mine >= 0) return 'Stop dancing'; const f = crowd.near(player); return f?.who.name ? `Dance with ${f.who.name}` : 'Dance along'; },
    enabled: () => danced(part),
    run() { if (mine >= 0) { end(); return; } const f = crowd.near(player); if (f) begin(f); },
  }));

  /** What a figure does follows from who dances with whom: also for somebody who comes in the middle of it, and after a jump. */
  function show(p, who) {
    let rec = seen.get(p.id);
    if (rec && rec.who !== who) { if (rec.on && !rec.over) p.avatar.stop(); seen.delete(p.id); rec = null; }
    if (who < 0) return;
    if (!rec) seen.set(p.id, rec = { p, who, on: false, over: false });
    if (rec.over) return;
    const f = crowd.figures[who], ready = stands(p), looks = p.extra?.[ALONG_WAY] ?? (p.me ? way : p.yaw);
    if (ready && !rec.on) {
      // Towards the place the other one comes to. The pair stays where it is.
      if (f.who.role === 'pair') { spot.x = f.x; spot.z = f.z; } else besideOf(p.x, p.z, looks, spot);
      p.avatar.play(`club:along-${who}`, { loop: true, face: Math.atan2(p.x - spot.x, p.z - spot.z) });
    }
    rec.on = ready;
    const m = middles[who], n = ++m.n;
    m.x += (p.x - m.x) / n; m.y += (p.y - m.y) / n; m.z += (p.z - m.z) / n;
    m.way = looks;
    partners.set(who, m);
  }
  let part = '';

  return {
    partners,
    /** Once a picture, before the regulars are placed. */
    update(now, people, dt) {
      part = now;
      if (mine >= 0) {
        // Somebody who goes to their bench or takes a rest is done with the dance: asked again now, the server could only refuse.
        const f = crowd.figures[mine], { move } = input, rests = !ALONG.has(f.me.act) && f.me.act !== 'hush';
        if (!danced(part) || !f.avatar || rests || move.x || move.z || (player.mode !== 'walk' && player.mode !== 'air') || player.crouching || Math.hypot(player.x - f.x, player.z - f.z) > LEFT) end();
      }
      partners.clear();
      for (const m of middles) m.x = m.y = m.z = m.n = 0;
      for (const p of people) {
        if (p.me && mine >= 0) { unknown = p.extra?.[ALONG_KEY] === mine ? 0 : unknown + dt; if (unknown > KNOWS && app.net.online && part !== 'hush') ask(); }
        const who = danced(part) ? (p.me ? mine : p.extra?.[ALONG_KEY] ?? -1) : -1; if (who >= 0 || seen.has(p.id)) show(p, who);
      }
      for (const [id, rec] of seen) if (!app.players.get(id)) seen.delete(id);
    },
    get with() { return mine; },
    dispose() { if (mine >= 0) end(); for (const rec of seen.values()) if (rec.on && !rec.over) rec.p.avatar.stop(); seen.clear(); partners.clear(); for (const off of offs) off(); },
  };
}
