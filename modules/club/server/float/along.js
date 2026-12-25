// Who dances along with which regular. The server only keeps it, checks that the two stand together, and forgets it when that is over; the regulars
// themselves need no server at all (shared/crowd.js).
import { ALONG, REACH, crowdOf, newPlace, placeOf } from '../../shared/crowd.js';
import { ALONG_KEY, ALONG_WAY } from '../../shared/ids.js';

const SLACK = 2;                         // metres a regular may have stepped aside, and a report may be late
const LOOK_EVERY = 500;                  // ms between two looks at whether they still stand together

export class Along {
  /** powers(now): [power of the Drop of this cycle, of the one before]. */
  constructor(k, room, powers) { this.k = k; this.room = room; this.powers = powers; this.with = new Map(); this.place = newPlace(); this.looked = 0; }      // with: user id -> who

  together(player, who, now, slack = SLACK) {
    const p = placeOf(who, now, ...this.powers(now), crowdOf(this.room.players.size), false, this.place);
    return ALONG.has(p.act) && Math.hypot(p.x - player.x, p.z - player.z) <= REACH + slack && Math.abs(p.y - player.y) < 2;
  }

  /** who: number of the regular, -1 to stop. */
  ask(player, who, now) {
    if (who < 0) { this.end(player); return {}; }
    if (who >= crowdOf(this.room.players.size)) this.k.fail('They have made room for somebody. Dance with one of the others.');
    if (!this.together(player, who, now)) this.k.fail('Go up to somebody who is dancing, then try again.');
    this.with.set(player.id, who);
    player.extra({ [ALONG_KEY]: who, [ALONG_WAY]: Math.round(player.yaw * 100) / 100 });
    return {};
  }
  end(player) { if (this.with.delete(player.id)) player.extra({ [ALONG_KEY]: null, [ALONG_WAY]: null }); }
  forget(id) { this.with.delete(id); }

  /** A browser that never says "stop" does not go on dancing for the others. */
  tick(now) {
    if (!this.with.size || now - this.looked < LOOK_EVERY) return;
    this.looked = now;
    for (const [id, who] of [...this.with]) {
      const player = this.room.players.get(id);
      if (!player) this.with.delete(id); else if (who >= crowdOf(this.room.players.size) || (!this.together(player, who, now, SLACK + 1) && this.place.act !== 'hush')) this.end(player);
    }
  }
}
