// When and where lightning strikes. Owner: W02.2. Pure: the same world and the same server time give the same strikes on every screen.
import { hash, rng } from '../../../shared/rng.js';

// Time is cut into slots, and every slot holds exactly one strike somewhere in its first part. So any moment can be asked for on its own,
// and two strikes that follow each other are always SLOT - LOOSE to SLOT + LOOSE apart: 6 to 20 seconds.
const SLOT = 13000, LOOSE = 7000;
const NEAREST = 220, FURTHEST = 2600;            // metres
const HIGH = 2 ** 32;

function strikeIn(worldId, slot) {
  const r = rng(hash('storm', String(worldId), slot % HIGH | 0, Math.floor(slot / HIGH)));
  const at = slot * SLOT + Math.floor(r() * LOOSE), angle = r() * Math.PI * 2;
  const far = r() ** 1.35;                         // most storms stand around you, few right above
  const distance = NEAREST + (FURTHEST - NEAREST) * far;
  return { at, angle, distance, power: Math.min(1, (1 - 0.72 * far) * (0.8 + 0.25 * r())), seed: Math.floor(r() * HIGH) };
}

/** All strikes of a world with from <= at < to, in server ms: [{ at, angle, distance, power, seed }]. angle in radians around the viewer, distance in metres, power 0..1. */
export function strikes(worldId, from, to) {
  const list = [];
  if (!Number.isFinite(from) || !Number.isFinite(to)) return list;
  for (let slot = Math.floor(from / SLOT); slot * SLOT < to; slot++) {
    const s = strikeIn(worldId, slot);
    if (s.at >= from && s.at < to) list.push(s);
  }
  return list;
}

/** The first strike at or after a moment. */
export function nextStrike(worldId, from) {
  const slot = Math.floor(from / SLOT), s = strikeIn(worldId, slot);
  return s.at >= from ? s : strikeIn(worldId, slot + 1);
}
