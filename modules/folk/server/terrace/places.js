// Where people of the city stay for a while, and through which points one gets there. The browsers know where exactly each of them stands (client/terrace/town.js);
// here it is only about the way from a door to that corner.

const RAD = Math.PI / 180;
const BEHIND = 9;                             // degrees before a stop: whoever crosses the street there passes behind the car that stands

/** [{ name, points: [[x, y, z], ...], off }]: the last point is the place. off: whoever comes or goes does it on the far side of this. stops: TRAM of shared/defs/life.js, or nothing where no tram runs. */
export function placesOf(world, mark, stops = []) {
  const out = [], glass = mark(world, 'glass');
  const from = (m, ahead, right) => { const s = Math.sin(m.yaw), c = Math.cos(m.yaw); return [m.x + s * ahead + c * right, m.y, m.z + c * ahead - s * right]; };
  const cook = mark(world, 'folk-noodle-cook'), busker = mark(world, 'busker');
  if (busker) out.push({ name: 'busker', points: [from(busker, 6, 0)] });
  if (cook) out.push({ name: 'queue', points: [from(cook, 1.6, -4.4)], off: cook }, { name: 'bowl', points: [from(cook, 1.9, 5.2)], off: cook });
  if (!glass) return out;
  const polar = (deg, r) => [glass.x + Math.cos(deg * RAD) * r, glass.y, glass.z + Math.sin(deg * RAD) * r];
  out.push({ name: 'game', points: [polar(7.5, 40)] });
  stops.forEach(({ deg }, i) => out.push({ name: `stop${i}`, points: [polar(deg - BEHIND, 60), polar(deg - BEHIND, 43.6), polar(deg - 1.4, 46.2)] }));
  return out;
}
