// Moving things: vehicles, balls, creatures. The server or one player owns each of them; everybody else sees it interpolated.
import { ORDER } from '../../shared/constants.js';
import { encodeEState } from '../../shared/protocol.js';
import { Track, eyesOf, lagOf, playhead, stride } from './players.js';

const SEND_MS = 50;               // an owner reports 20 times a second
const LONG_AGO = 500;             // ms; before everything that will be drawn
const AFTERGLOW = 3;              // reports still sent after driving stopped, so the last one surely tells where it rests

export function createEnts(app) {
  const { THREE, scene } = app.engine;
  const types = new Map(), byId = new Map(), byNet = new Map(), group = new THREE.Group();
  const pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, mode: '', flags: 0 };
  const lag = lagOf(app), clock = playhead(app.net, lag);
  let list = [], frame = 0;
  group.name = 'ents';
  scene.add(group);

  /** Runs one function of the module that knows this type; its mistakes stay with it. */
  function ask(ent, step, ...args) {
    const h = types.get(ent.type), fn = h?.[step];
    if (typeof fn !== 'function') return undefined;
    try { return fn.call(h, ent, ...args); } catch (err) { app._report(h.owner, err, `${ent.type}.${step}`); return undefined; }
  }

  function build(ent) {
    const h = types.get(ent.type);
    if (!h || ent._built) return;
    ent._built = true;
    const object = ask(ent, 'create') ?? null;
    if (byId.get(ent.id) !== ent) return;                      // it was removed while it was being made
    ent.object = object;
    if (object?.isObject3D) {
      if (!object.parent) group.add(object);
      app.engine.lit(object);
      show(ent);
    }
    if (h.use) {
      const { label, range = 3, run } = h.use;
      ent._off = app.interact.add({
        id: `ent:${ent.id}`, range, at: () => [ent.x, ent.y + 0.8, ent.z],
        label: typeof label === 'function' ? () => label(ent) : label,
        run() { try { run(ent); } catch (err) { app._report(h.owner, err, `${ent.type}.use`); } },
      });
    }
  }

  function unbuild(ent) {
    ent._off?.();
    ent._off = null;
    if (!ent._built) return;
    const { object } = ent, own = typeof types.get(ent.type)?.dispose === 'function';
    ask(ent, 'dispose');
    if (object?.isObject3D) {
      object.removeFromParent();
      if (!own) app.engine.dispose(object);
    }
    ent.object = null;
    ent._built = false;
  }

  function show(ent) {
    const o = ent.object;
    o.position.set(ent.x, ent.y, ent.z);
    o.quaternion.set(ent.q[0], ent.q[1], ent.q[2], ent.q[3]);
  }

  const isMine = owner => owner !== null && owner !== undefined && owner === app.store.get('me')?.id;

  /** Known already: the server corrects us. That happens to what we drive ourselves, because snapshots of it are ignored here. */
  function correct(ent, E) {
    ent.state = E.state ?? {};
    setOwner(ent.id, E.owner);
    ent.x = E.x; ent.y = E.y; ent.z = E.z; ent.vx = E.vx ?? 0; ent.vy = E.vy ?? 0; ent.vz = E.vz ?? 0;
    ent.q[0] = E.qx ?? 0; ent.q[1] = E.qy ?? 0; ent.q[2] = E.qz ?? 0; ent.q[3] = E.qw ?? 1;
    if (!ent.mine) { ent._track = new Track(); ent._track.push(app.net.now() - lag.delay, E); }
    ask(ent, 'state', ent.state);
    app.bus.emit('ent:correct', { ent });
  }

  function add(E) {
    const known = byId.get(E.id);
    if (known && known.type === E.type && known.netId === E.netId) { correct(known, E); return; }
    if (known) remove(E.id);
    const ent = {
      id: E.id, netId: E.netId, type: E.type, owner: E.owner ?? null, mine: isMine(E.owner), state: E.state ?? {}, object: null,
      x: E.x, y: E.y, z: E.z, q: [E.qx ?? 0, E.qy ?? 0, E.qz ?? 0, E.qw ?? 1], vx: E.vx ?? 0, vy: E.vy ?? 0, vz: E.vz ?? 0, data: {},
    };
    for (const [key, value] of Object.entries({ _track: new Track(), _built: false, _off: null, _wait: 0, _sent: 0, _left: 0 })) {
      Object.defineProperty(ent, key, { value, writable: true });
    }
    ent._track.push(app.net.now() - LONG_AGO, E);
    byId.set(ent.id, ent);
    byNet.set(ent.netId, ent);
    list = [...byId.values()];
    build(ent);
  }

  function remove(id) {
    const ent = byId.get(id);
    if (!ent) return;
    byId.delete(id);
    if (byNet.get(ent.netId) === ent) byNet.delete(ent.netId);
    list = [...byId.values()];
    unbuild(ent);
  }

  function setOwner(id, owner) {
    const ent = byId.get(id);
    if (!ent) return;
    const was = ent.mine;
    ent.owner = owner ?? null;
    ent.mine = isMine(owner);
    if (was && !ent.mine) {                                    // from here on others move it: start their path where we left it
      ent._track = new Track();
      ent._track.push(app.net.now() - lag.delay, { x: ent.x, y: ent.y, z: ent.z, qx: ent.q[0], qy: ent.q[1], qz: ent.q[2], qw: ent.q[3], vx: ent.vx, vy: ent.vy, vz: ent.vz });
    }
  }

  function setState(id, patch) {
    const ent = byId.get(id);
    if (!ent) return;
    for (const [k, v] of Object.entries(patch ?? {})) if (v === null) delete ent.state[k]; else ent.state[k] = v;
    ask(ent, 'state', patch ?? {});
  }

  function follow(ent, dt, t) {
    const { q } = ent;
    pose.x = ent.x; pose.y = ent.y; pose.z = ent.z;
    ent._track.sample(t, dt, pose);
    if (ent._track.moving) lag.saw(ent._track.missed);
    ent.x = pose.x; ent.y = pose.y; ent.z = pose.z; ent.vx = pose.vx; ent.vy = pose.vy; ent.vz = pose.vz;
    q[0] = pose.qx; q[1] = pose.qy; q[2] = pose.qz; q[3] = pose.qw;
  }

  function report(ent, now) {
    if (!ent._left || now - ent._sent < SEND_MS) return;
    ent._sent = now - ent._sent > SEND_MS * 2 ? now : ent._sent + SEND_MS;   // keeps an even rhythm at any frame rate
    ent._left--;
    pose.netId = ent.netId;
    pose.x = ent.x; pose.y = ent.y; pose.z = ent.z; pose.vx = ent.vx; pose.vy = ent.vy; pose.vz = ent.vz;
    [pose.qx, pose.qy, pose.qz, pose.qw] = ent.q;
    app.net.sendBinary(encodeEState(pose));
  }

  app.engine.onUpdate(dt => {
    const t = clock(dt), now = performance.now(), eyes = eyesOf(app), view = (app.engine.quality.get('view') ?? 288) * 0.95;
    frame++;
    for (let i = 0; i < list.length; i++) {
      const ent = list[i];
      if (ent.mine) report(ent, now); else follow(ent, dt, t);
      if (!ent._built) continue;
      const d = Math.hypot(ent.x - eyes.x, ent.y - eyes.y, ent.z - eyes.z);
      if (ent.object?.isObject3D) show(ent);
      ent._wait += dt;
      if (d > view || (!ent.mine && (frame + i) % stride(d))) continue;
      const step = ent._wait;
      ent._wait = 0;
      ask(ent, 'update', step);
    }
  }, ORDER.ENTITIES);

  return {
    type(type, h) {
      if (types.has(type)) throw new Error(`The entity type "${type}" already has a look.`);
      types.set(type, { ...h, owner: app.owner });
      for (const ent of list) if (ent.type === type) build(ent);
    },
    get: id => byId.get(id) ?? null,
    all: type => (type === undefined ? list.slice() : list.filter(e => e.type === type)),
    drive(id, t) {
      const ent = byId.get(id);
      if (!ent?.mine) return;
      ent.x = t.x; ent.y = t.y; ent.z = t.z; ent.vx = t.vx ?? 0; ent.vy = t.vy ?? 0; ent.vz = t.vz ?? 0;
      for (let i = 0; i < 4; i++) ent.q[i] = t.q[i];
      ent._left = AFTERGLOW;
    },

    _enter(ents) { for (const E of ents) add(E); },
    _add: add, _remove: remove, _state: setState, _owner: setOwner,
    _snap(states, serverTime) {
      const way = app.net.now() - serverTime;
      for (let i = 0; i < states.length; i++) {
        const ent = byNet.get(states[i].netId);                    // what we drive ourselves may be among them: we know better
        if (!ent || ent.mine) continue;
        const gap = ent._track.push(serverTime, states[i]);
        if (gap !== null) lag.hear(way + gap);
      }
    },
    _clear() { for (const id of [...byId.keys()]) remove(id); },
  };
}
