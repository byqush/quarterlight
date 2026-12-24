// Names and numbers that several parts of the module share. Owner: L03, frozen.

/** Messages. C > S asks, S > C tells. */
export const MSG = {
  rope: 'motion.rope',         // C > S { at: [x, y, z] } the coin has caught there, { at: null } let go. Everybody sees it as players.get(id).extra.rope
  ring: 'motion.ring',         // C > S { id } I flew through this ring; S > C { id, user } so does everybody else see it
  deny: 'motion.deny',         // S > C { id, what: ['glide', 'hook'] or null }
  run: 'motion.run',           // S > C the course I am on, or null: { course, startedAt, gate, of, best, splits }
  done: 'motion.done',         // S > C { course, ms, medal, best, rank, before }
  ghost: 'motion.ghost',       // S > C { course, step, path } my own best run
  quit: 'motion.quit',         // C > S {} I give up this run
  board: 'motion.board',       // C > S { course } > { title, medals, mine, top: [{ rank, name, initials, ms }] }
};

/** The four flights of The Proving Stairs. The ids are saved in records and badges. */
export const COURSES = ['stairs', 'drop', 'wires', 'hollow'];
/** Best first. An event says '' when no medal was won. */
export const MEDALS = ['gold', 'silver', 'bronze'];

/** The coin line: how far the coin flies, and how much farther the server believes it (the body is reported a little late). */
export const ROPE = { reach: 32, slack: 4 };
/** Metres around a line in which its rider is found: 'rail' under the feet, 'wire' over the head (HANG below it). */
export const RIDE = { near: 1.6, hang: 2.05 };
export const RINGS = { extra: 14, ms: 1500, near: 6 };

/** Order in ui.hud, see docs/squads/L18.md. */
export const HUD = { run: { slot: 'top-right', order: 10 } };
