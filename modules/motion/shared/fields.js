// What a thing does to the space around it. One pure function per type, used by the server and every browser, so that both feel the same.
// Owner: L03, frozen. A function gets the prop and returns any of
//   zones: [{ c, h, props }]                         changed physics, as in colliders.zone
//   lines: [{ points, kind: 'rail' | 'wire', closed }]    paths to ride, as in colliders.line
//   solid: { boxes: [{ c, h, yaw }], tag }           boxes with a tag of their own (bounce); rays still find the prop
import { airFields } from './defs/air.js';
import { lineFields } from './defs/lines.js';
import { weightFields } from './defs/weight.js';
import { courseFields } from './defs/course.js';

export const FIELDS = { ...airFields, ...lineFields, ...weightFields, ...courseFields };

/** Puts the fields of a prop into colliders. Returns the ids, for clearFields. */
export function layFields(colliders, prop) {
  const f = FIELDS[prop.type]?.(prop), ids = [], next = what => { const id = `motion:${prop.id}:${what}${ids.length}`; ids.push(id); return id; };
  if (!f) return ids;
  for (const z of f.zones ?? []) colliders.zone(next('z'), { c: z.c, h: z.h }, z.props);
  for (const l of f.lines ?? []) colliders.line(next('l'), l.points, l, { prop: prop.id });
  if (f.solid) colliders.set(next('s'), f.solid.boxes, { ...f.solid.tag, kind: 'prop', id: prop.id });
  return ids;
}
export function clearFields(colliders, ids) { for (const id of ids) colliders.remove(id); ids.length = 0; }
