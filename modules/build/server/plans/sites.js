// The Raising: a blueprint stands in a world as a ghost, everybody who comes by pours blocks into it, and with the last pour it rises.
// A site belongs to a world and lives in the table build_sites until its cornerstone is set. What is still missing is never stored:
// it is read from the world, so blocks that were already right, placed by hand or taken away again always count as what they are.
import { LIMITS, roleAtLeast } from '../../../../shared/constants.js';
import { MSG, LIMIT } from '../../shared/ids.js';
import { clipCells, clipProps, countCells, mirrorClip, packClip, turnClip, unpackClip } from '../../shared/clip.js';
import { LEAD_MS, POUR_MS, Progress, REACH, gapTo, packBits, pourSize, standsIn, timeline } from '../../shared/raising.js';

const LAG_REACH = 2.5;                   // the body may be a little farther than the server thinks
const TELL_MS = 200;                     // news about one site are sent at most this often
const NAMES = 24, SHOWN = 8;             // names on a stone, and on the plate while people pour
const FRESH = 200;                       // so many deeds are remembered while the disk is slow
const STONE = { away: 1.3, width: 1.5, height: 1.45, up: 3, down: 8 };
const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]];

export function createSites(k, library) {
  const { db } = k, worlds = new Map();             // world id -> Map(site id -> site), only while a room of that world is open
  db.migrate([
    `CREATE TABLE build_sites (
      id TEXT PRIMARY KEY, world_id TEXT NOT NULL, blueprint_id TEXT NOT NULL, title TEXT NOT NULL, by_id TEXT NOT NULL, by_name TEXT NOT NULL, clip TEXT NOT NULL,
      x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL, side INTEGER NOT NULL, helpers TEXT NOT NULL DEFAULT '{}', finale INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL
    ) STRICT`,
    'CREATE INDEX build_sites_world ON build_sites (world_id, created)',
    "ALTER TABLE build_sites ADD COLUMN fresh TEXT NOT NULL DEFAULT '[]'",
  ]);
  let pouring = null;                               // the site whose pour is changing blocks right now: that work is written down there

  const sitesOf = room => worlds.get(room.world.id) ?? new Map();
  const readerOf = room => (x, y, z) => room.voxels.get(x, y, z);

  // ── what everybody may see ──────────────────────────────────────────────
  const ranked = site => Object.entries(site.helpers).map(([id, { name, n }]) => ({ id, name, n })).sort((a, b) => b.n - a.n);
  function view(site, room) {
    const helpers = ranked(site), { total, left } = site.rooms.get(room);
    return {
      id: site.id, title: site.title, blueprint: site.blueprintId, at: site.at, size: site.clip.size, total, left, by: { id: site.byId, name: site.byName },
      helpers: helpers.slice(0, SHOWN), count: helpers.length, created: site.created, finale: site.finale,
    };
  }
  function tell(site) {
    if (site.timer) return;
    const wait = Math.max(0, site.told + TELL_MS - k.now());
    if (wait) { site.timer = k.after(wait, () => { site.timer = null; if (worlds.get(site.worldId)?.has(site.id)) news(site); }); return; }
    news(site);
  }
  function news(site) {
    site.told = k.now();
    for (const room of site.rooms.keys()) room.send(MSG.SITE_NEWS, { site: view(site, room) });
  }

  // ── keeping ─────────────────────────────────────────────────────────────
  // The world writes its blocks about once a second, and this row is written at once. So the row also holds what was done since the last blocks went to
  // the disk, site.fresh: [how many blocks were left then, who, how many of theirs]. After a crash that shows whose blocks are gone, and the names go with them.
  const save = site => db.run('UPDATE build_sites SET helpers = ?, finale = ?, fresh = ? WHERE id = ?', JSON.stringify(site.helpers), site.finale, JSON.stringify(site.fresh.map(f => f.slice(0, 3))), site.id);
  function note(site, room, userId, n) {
    const { fresh } = site;
    while (fresh.length && (fresh.length >= FRESH || room.saved(fresh[0][3]))) fresh.shift();
    if (n || fresh.length) fresh.push([site.rooms.get(room).left, userId, n, k.now()]);
  }
  function credit(site, room, userId, n) {
    const name = k.users.get(userId)?.name;
    if (!name || n <= 0) return;
    const mine = site.helpers[userId] ??= { name, n: 0 };
    mine.name = name; mine.n += n;
    note(site, room, userId, n);
    save(site);
  }
  /** Takes back what never reached the disk: more is missing in the world than after it was done. */
  function settle(site, left) {
    let lost = false;
    for (let last; (last = site.fresh.at(-1)) && last[0] < left; lost = true) {
      const [, id, n] = site.fresh.pop(), mine = site.helpers[id];
      if (mine && (mine.n -= n) <= 0) delete site.helpers[id];
    }
    site.fresh = [];
    if (lost) site.finale = 0;                                                      // it was complete, and is not any more
  }
  function forget(site, why) {
    site.timer?.();
    db.run('DELETE FROM build_sites WHERE id = ?', site.id);
    worlds.get(site.worldId)?.delete(site.id);
    for (const room of site.rooms.keys()) room.send(MSG.SITE_GONE, { id: site.id, why });
  }
  const siteOf = r => ({
    id: r.id, worldId: r.world_id, blueprintId: r.blueprint_id, title: r.title, byId: r.by_id, byName: r.by_name, clip: unpackClip(JSON.parse(r.clip)), at: [r.x, r.y, r.z], side: r.side,
    helpers: JSON.parse(r.helpers), fresh: JSON.parse(r.fresh ?? '[]'), finale: r.finale, created: r.created, rooms: new Map(), told: 0, timer: null, ending: false,
  });
  const enter = (site, room) => site.rooms.set(room, new Progress(site.clip, site.at, readerOf(room)));

  function watch(room) {
    let sites = worlds.get(room.world.id);
    const known = Boolean(sites);
    if (!sites) {
      const rows = db.all('SELECT * FROM build_sites WHERE world_id = ? ORDER BY created', room.world.id);
      worlds.set(room.world.id, sites = new Map());
      for (const r of rows) try { sites.set(r.id, siteOf(r)); } catch (err) { k.log.error(`The Raising "${r.title}" could not be read and stays away`, err); }
    }
    for (const site of [...sites.values()]) {
      enter(site, room);
      if (!known) settle(site, site.rooms.get(room).left);
      if (site.finale) ending(site);                                                // the server went down, or everybody left, while it rose
      else if (site.rooms.get(room).left === 0) finish(site);
    }
  }
  k.bus.on('room:open', ({ room }) => watch(room));
  k.bus.on('room:close', ({ room }) => {
    const sites = worlds.get(room.world.id);
    if (!sites) return;
    for (const site of sites.values()) site.rooms.delete(room);
    if (k.rooms.byWorld(room.world.id).every(r => r === room)) worlds.delete(room.world.id);
  });
  k.bus.on('room:join', ({ room, player }) => { for (const site of sitesOf(room).values()) if (site.rooms.has(room)) player.send(MSG.SITE_NEWS, { site: view(site, room) }); });
  k.bus.on('world:remove', ({ world }) => { worlds.delete(world.id); db.run('DELETE FROM build_sites WHERE world_id = ?', world.id); });

  // ── every block that changes, whoever changed it ────────────────────────
  k.bus.on('edit', ({ room, userId, cells }) => {
    const sites = worlds.get(room.world.id);
    if (!sites?.size) return;
    for (const site of [...sites.values()]) {
      let right = 0, moved = 0;
      for (const [other, progress] of site.rooms) {
        for (let i = 0; i < cells.length; i += 4) {
          const x = cells[i], y = cells[i + 1], z = cells[i + 2], d = progress.look(x, y, z, other === room ? cells[i + 3] : other.voxels.get(x, y, z));
          if (d) { moved++; if (d > 0 && other === room) right++; }
        }
      }
      if (!moved || site.finale || pouring === site) continue;
      if (userId && right) credit(site, room, userId, right);                       // placed by hand is helping too
      else if (site.fresh.length) { note(site, room, '', 0); save(site); }
      if (site.rooms.get(room)?.left === 0) finish(site); else tell(site);
    }
  });

  // ── the end ─────────────────────────────────────────────────────────────
  function finish(site) {
    site.finale = Math.round(k.now() + LEAD_MS);
    save(site);
    for (const room of site.rooms.keys()) room.send(MSG.FINALE, { site: view(site, room), startAt: site.finale });
    ending(site);
  }
  function ending(site) {
    if (site.ending) return;
    site.ending = true;
    k.after(Math.max(50, site.finale + timeline(site.clip).length - k.now()), () => complete(site));
  }

  /** The things of a blueprint that this server knows, where they are going to stand. */
  const thingsOf = (clip, at) => clipProps(clip, at).filter(p => k.reg.props.has(p.type));

  /** The light has gone out: the stone is set, things take their places, and the Raising is history. */
  function complete(site) {
    const [room] = site.rooms.keys();
    if (!room || !worlds.get(site.worldId)?.has(site.id)) return;                   // everybody left: it is done when the world opens again
    const helpers = ranked(site), put = p => { try { return Boolean(room.props.add({ ...p, by: site.byId })); } catch (err) { k.log.warn(`The Raising "${site.title}" could not set a thing down: ${err.message}`); return false; } };
    // The names first: benches can be put down by hand afterwards, the stone cannot.
    const stone = !helpers.length || put({ type: 'build:cornerstone', ...restingPlace(room, site), data: { title: site.title, names: helpers.slice(0, NAMES).map(p => p.name), more: Math.max(0, helpers.length - NAMES), blocks: site.rooms.get(room).total, at: Math.round(k.now()) } });
    const things = thingsOf(site.clip, site.at), missing = things.filter(p => !put(p)).length;
    if (!stone || missing) {
      const full = room.props.all().length >= LIMITS.propsPerWorld, lost = [!stone && 'the cornerstone', missing && `${missing} ${missing === 1 ? 'thing' : 'things'}`].filter(Boolean).join(' and ');
      room.send('notice', { text: `"${site.title}" stands without ${lost}: ${full ? 'this world is full.' : 'there was no place for that.'}${missing ? ` ${full ? 'Take something away, then the' : 'The'} missing things can be put down by hand.` : ''}`, kind: 'warn' });
    }
    forget(site, 'raised');
    k.bus.emit('build:raised', { room, blueprintId: site.blueprintId, userIds: helpers.map(p => p.id) });
  }

  /** A free place just outside the building, first at the corners of the side from which it was called, so that it blocks no door. */
  function restingPlace(room, site) {
    const [w, , d] = site.clip.size, [x0, y0, z0] = site.at, { voxels, space } = room, spots = [];
    for (let s = 0; s < 4; s++) {
      const [nx, nz] = SIDES[(site.side + s) & 3], long = nx ? d : w, yaw = Math.atan2(nx, nz);
      const spot = t => ({ x: nx ? (nx > 0 ? x0 + w + STONE.away : x0 - STONE.away) : x0 + t, z: nx ? z0 + t : (nz > 0 ? z0 + d + STONE.away : z0 - STONE.away), yaw });
      const inset = Math.min(STONE.width / 2, long / 2);
      for (const t of [long - inset, inset, long * 0.8, long * 0.2, long / 2]) spots.push(spot(t));
    }
    for (const { x, z, yaw } of spots) {
      if (x < 1 || z < 1 || x > voxels.size[0] - 1 || z > voxels.size[2] - 1) continue;
      for (let y = Math.min(voxels.size[1] - 2, y0 + STONE.up); y > Math.max(0, y0 - STONE.down); y--) {
        if (!voxels.solid(x, y - 1, z)) continue;
        if (space.fits(x, y + 0.01, z, STONE.width, STONE.height)) return { x, y, z, yaw };
        break;
      }
    }
    const { x, z, yaw } = spots[0];
    return { x, y: y0, z, yaw };
  }

  // ── what people ask for ─────────────────────────────────────────────────
  function need(room, id) {
    const site = sitesOf(room).get(id);
    if (!site || !site.rooms.has(room)) k.fail('This Raising is over.');
    return site;
  }
  const overlap = (a, as, b, bs) => a.every((v, i) => v < b[i] + bs[i] && b[i] < v + as[i]);

  k.net.on(MSG.RAISE, { schema: { id: 'id', at: 'vec3', turns: 'int:0..3', mirror: ['', 'x', 'z'] }, rate: [10, 30], room: true }, ({ user, room, player }, d) => {
    if (!k.worlds.can(user, room.world, 'build', { room })) k.fail('Only people who may build here can start a Raising. In a world of your own you always can.');
    if (!d.at.every(Number.isInteger)) k.fail('That place does not exist.');
    const { title, clip: flat } = library.open(d.id, user), turned = turnClip(flat, d.turns), clip = d.mirror ? mirrorClip(turned, d.mirror) : turned, { at } = d, { size } = room.voxels;
    if (!countCells(clip)) k.fail('This blueprint holds things but no blocks, so there is nothing to pour. Put it down instead.');
    if (at.some((v, i) => v < 0 || v + clip.size[i] > size[i])) k.fail('There is no room for it: the world ends here. Try it further in.');
    if (gapTo(at, clip.size, player.x, player.y, player.z) > LIMIT.reach * 1.25) k.fail('That is too far away from you.');
    const sites = sitesOf(room);
    if (sites.size >= LIMIT.sites) k.fail(`There are ${LIMIT.sites} Raisings in this world already. Finish one of them first, or call it off.`);
    for (const s of sites.values()) if (overlap(at, clip.size, s.at, s.clip.size)) k.fail(`"${s.title}" is being raised there already. Find a place beside it.`);
    const cells = clipCells(clip, at);
    if (!k.worlds.can(user, room.world, 'build', { room, cells })) k.fail('You cannot build in that place. Try another one.');
    const progress = new Progress(clip, at, readerOf(room));
    if (!progress.left) k.fail('Exactly this stands there already.');
    // Its things and its stone come last, after all the work. The other Raisings here want theirs as well.
    const coming = [...sites.values()].reduce((n, s) => n + thingsOf(s.clip, s.at).length + 1, thingsOf(clip, at).length + 1);
    if (room.props.all().length + coming > LIMITS.propsPerWorld) k.fail(`This world is too full for it: ${LIMITS.propsPerWorld.toLocaleString('en-US')} things is the limit, and the blueprint brings ${coming === 1 ? 'a cornerstone' : 'some of its own and a cornerstone'}. Take some things away first.`);
    const dx = player.x - at[0] - clip.size[0] / 2, dz = player.z - at[2] - clip.size[2] / 2, side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2;
    const row = { id: k.uid('rs'), world_id: room.world.id, blueprint_id: d.id, title, by_id: user.id, by_name: user.name, clip: JSON.stringify(packClip(clip)), x: at[0], y: at[1], z: at[2], side, helpers: '{}', finale: 0, created: k.now() };
    db.run(`INSERT INTO build_sites (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, ...Object.values(row));
    const site = siteOf(row);
    sites.set(site.id, site);
    for (const other of k.rooms.byWorld(room.world.id)) enter(site, other);
    news(site);
    return { site: view(site, room) };
  });

  k.net.on(MSG.SITE, { schema: { site: 'id' }, rate: [30, 10], room: true }, ({ room }, d) => {
    const site = need(room, d.site);
    return { site: view(site, room), clip: packClip(site.clip), missing: packBits(site.rooms.get(room).open) };
  });

  k.net.on(MSG.POUR, { schema: { site: 'id', at: 'vec3' }, rate: [70, 10], room: true }, ({ user, room, player }, d) => {
    const site = need(room, d.site), progress = site.rooms.get(room), now = k.now();
    if (site.finale) k.fail('It is complete. Look up.');
    if (now - (player.data.buildPouredAt ?? -Infinity) < POUR_MS) return { placed: 0, left: progress.left };          // after a bump in the line two arrive together, and nobody did anything wrong
    if (gapTo(site.at, site.clip.size, player.x, player.y, player.z) > REACH + LAG_REACH) k.fail('That is too far away. Come closer to the light.');
    player.data.buildPouredAt = now;
    const people = [...room.players.values()].filter(p => gapTo(site.at, site.clip.size, p.x, p.y, p.z) < 1);
    const cells = progress.next(pourSize(progress.total), d.at, (x, y, z) => !people.some(p => standsIn(p, x, y, z))), before = progress.left;
    // It is built with the right of whoever called for it, or of the one who pours. Both may have lost it since, and then it rests.
    const may = who => Boolean(who) && k.worlds.can(who, room.world, 'build', { room, cells });
    if (!may(k.users.get(site.byId)) && !may(user)) k.fail(site.byId === user.id ? 'This Raising rests: you started it, and you may not build here now. Ask the owner of the world, or call it off.' : `This Raising rests: ${site.byName} started it and may not build here now. ${site.byName} or the owner of the world can call it off.`);
    if (!cells.length) k.fail(people.length === 1 && people[0] === player ? 'You are standing where the next blocks belong. Step aside and pour again.' : 'Somebody stands where the next blocks belong.');
    pouring = site;
    try { room.edit(cells, { by: user.id }); } finally { pouring = null; }
    const placed = before - progress.left;
    credit(site, room, user.id, placed);
    if (progress.left === 0) finish(site); else tell(site);
    return { placed, left: progress.left };
  });

  k.net.on(MSG.CALL_OFF, { schema: { site: 'id' }, rate: [10, 10], room: true }, ({ user, room }, d) => {
    const site = need(room, d.site);
    if (user.id !== site.byId && !roleAtLeast(user.role, 'mod') && !k.worlds.can(user, room.world, 'manage')) k.fail('Only the one who started this Raising or the owner of the world can call it off.');
    if (site.finale) k.fail('It is complete, and nobody can stop it now.');
    forget(site, 'off');
    return {};
  });
}
