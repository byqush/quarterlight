// The three lamps of the Lot: who stands near turns them, who holds them gets a point a second for each. Owner: W15.4. Knows nothing of rooms, so it can be tested alone.
import { LAMP } from '../../shared/defs/rings.js';

const HIGH = 3;                            // metres above or below the foot of a lamp in which somebody counts
const FULL = 100;

export class Lamps {
  /** places: [{ x, y, z }]. v: -100 is all ember, 100 is all teal. side: who holds it, null while nobody does. */
  constructor(places) { this.list = places.map(({ x, y, z }) => ({ x, y, z, v: 0, side: null, run: 0, both: false })); }

  /** people: [{ x, y, z, side }] who stand on their feet. Returns the points of this step as [ember, teal]; turned(lamp, side) hears when one changes hands. */
  step(dt, people, turned) {
    const points = [0, 0];
    this.list.forEach((l, i) => {
      let ember = 0, teal = 0;
      for (const p of people) if (Math.abs(p.y - l.y) <= HIGH && Math.hypot(p.x - l.x, p.z - l.z) <= LAMP.r) { if (p.side === 'ember') ember++; else teal++; }
      l.both = ember > 0 && teal > 0;
      const n = teal - ember, home = l.side === 'teal' ? FULL : l.side === 'ember' ? -FULL : 0;
      if (n) l.v = clamp(l.v + Math.sign(n) * (Math.abs(n) > 1 ? LAMP.more : LAMP.one) * dt);
      else if (!l.both && l.v !== home) { const step = LAMP.back * dt; l.v = Math.abs(home - l.v) <= step ? home : l.v + Math.sign(home - l.v) * step; }       // left alone, it goes back to whoever holds it
      if (l.side === 'teal' && l.v <= 0 || l.side === 'ember' && l.v >= 0) { l.side = null; l.run = 0; }
      const full = l.v >= FULL ? 'teal' : l.v <= -FULL ? 'ember' : null;
      if (full && full !== l.side) { l.side = full; l.run = 0; turned?.(i, full); }
      if (!l.side) return;
      l.run += dt;
      while (l.run >= 1) { l.run -= 1; points[l.side === 'ember' ? 0 : 1]++; }
    });
    return points;
  }
  /** For the browsers, in steps of 5 so that not every tick is news. */
  show() { return this.list.map(l => ({ v: Math.round(l.v / 5) * 5, side: l.side, both: l.both })); }
}
const clamp = v => Math.max(-FULL, Math.min(FULL, v));
