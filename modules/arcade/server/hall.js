// The hall, its front in the city, and the cabinet that is out of order. Owner: W16.5.
// Everything that can be used is set on the marks when a room opens and never saved, so a new version of a machine is there after a restart.
// Its id comes from its mark and is the same after every start: whoever stands at a machine while the server restarts still stands at that machine.
import { CITY, MARK, PROP, SLUG } from '../shared/ids.js';
import { createBroken } from './hall/broken.js';

const HOUSE = 'arcade';                    // written into `by`: the ring of doors round the Glass hands out only those that belong to nobody
const FRONT = ['coin', 'tram', 'rings'];   // in the order of the marks; the second stands nearest to where people arrive
const ROSE = '#ff4f7b';
const REST_MS = 5000;
const STEP = 2.4;                          // metres in front of the machines on the pavement, where one stands after the hall

export function create(arcade) {
  const { k } = arcade;
  const broken = createBroken(arcade);

  /** mark: the name of the mark it stands on, i: which one of that name. */
  function place(room, type, mark, i, { x, y, z, data: m = {} }, data) {
    if (!k.reg.props.has(type)) return;
    room.props.add({ id: `arcade:${room.world.slug}:${mark}:${i}`, type, x, y, z, yaw: m.yaw ?? 0, scale: m.scale ?? 1, by: HOUSE, data }, { save: false });
  }

  function front(room, marks) {
    (marks['arcade-front'] ?? []).forEach((m, i) => { if (FRONT[i]) place(room, PROP.cabinet, 'arcade-front', i, m, { game: FRONT[i] }); });
    const door = marks['arcade-door']?.[0];
    if (door && k.worlds.bySlug(SLUG)) place(room, 'core:portal', 'arcade-door', 0, door, { world: SLUG, accent: ROSE });
  }

  function hall(room, marks) {
    const each = (mark, type, data) => (marks[mark] ?? []).forEach((m, i) => place(room, typeof type === 'function' ? type(m) : type, mark, i, m, data?.(m)));
    each(MARK.cabinet, m => (m.data.wide ? PROP.double : PROP.cabinet), m => ({ game: m.data.game }));
    each(MARK.counter, PROP.counter);
    each(MARK.wall, PROP.table, m => ({ game: m.data.game ?? '' }));
    each(MARK.broken, PROP.broken);
    each(`_${MARK.part}`, PROP.part, m => ({ part: m.data.part }));
    each(MARK.exit, PROP.exit);
    room.every(REST_MS, () => broken.rest(room));
  }

  /** Where one stands after leaving: on the pavement, the hall behind and the city ahead. Without these marks at the place where everybody arrives. */
  function outside() {
    const city = k.worlds.bySlug(CITY), door = city?.marks['arcade-door']?.[0], front = city?.marks['arcade-front']?.[0];
    if (!city) k.fail('The way to the city is closed right now. Try again in a moment.');
    if (!door || !front) return { world: city.id };
    const yaw = door.data?.yaw ?? 0, sin = Math.sin(yaw), cos = Math.cos(yaw), far = (front.x - door.x) * sin + (front.z - door.z) * cos + STEP;
    return { world: city.id, at: [door.x + sin * far, front.y, door.z + cos * far], yaw: yaw + Math.PI };
  }
  k.props.handle(PROP.exit, { use: outside });

  k.bus.on('room:open', ({ room }) => {
    const { world } = room;
    if (!world.system) return;
    if (world.slug === CITY) front(room, world.marks);
    if (world.slug === SLUG) hall(room, world.marks);
  });

  return { api: { mine: broken.mine }, start: broken.start };
}
