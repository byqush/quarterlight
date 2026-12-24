// Somebody whose line broke stands there as an echo until they are back or the time is up. Owner: W08.2.
//
// createEcho(s) -> { until(userId) -> server time in ms, or 0 when the person is here }
import { EXTRA } from '../shared/messages.js';

export function createEcho({ k }) {
  k.bus.on('room:lost', ({ player, until }) => player.extra({ [EXTRA.lost]: until }));
  k.bus.on('room:back', ({ player }) => player.extra({ [EXTRA.lost]: null }));
  return { until: userId => k.rooms.playerOf(userId)?._extra[EXTRA.lost] ?? 0 };
}
