// A free place to stand beside a mark: whoever comes out of a fight does not end up inside somebody who stands there already.
const APART = 1.2;                         // metres between two people
const TURN = 2.4;                          // radians from one place to try to the next: they fill a disc evenly
const TRIES = 40;

/** Around m = { x, y, z }, nearest first, on the same floor and not behind a wall. away: ids of people who do not count, because they are moved themselves in a moment. */
export function freeSpot(room, { x, y, z }, away = new Set()) {
  const { space } = room, people = [...room.players.values()].filter(p => !away.has(p.id) && Math.abs(p.y - y) < 2.4);
  for (let i = 0; i < TRIES; i++) {
    const r = APART * 0.62 * Math.sqrt(i) + (i ? 0.5 : 0), px = x + Math.cos(i * TURN) * r, pz = z + Math.sin(i * TURN) * r;
    if (people.some(p => Math.hypot(p.x - px, p.z - pz) < APART)) continue;
    if (i && (!space.fits(px, y + 0.01, pz) || space.drop({ x: px, y: y + 0.01, z: pz, width: 0.6, height: 1.8 }, 0.6) >= 0.6 || space.cast(x, y + 1, z, 0.1, px - x, 0, pz - z) < 1)) continue;
    return { x: px, y, z: pz };
  }
  return { x, y, z };
}
