// What nobody is pulled out of. A party that moves on, and a guest who has just been let in, ask here before they take somebody along.
// Whether somebody is in the middle of something that counts at its end is known only to the module it belongs to: `busy(userId)` of its service says so.
const WORDS = { race: 'race', combat: 'fight', arcade: 'game', logic: 'game' };       // service -> "You stay in your ..."

/** The word for it, or null. */
export function busyWith(k, userId) {
  if (k.rooms.ofUser(userId)?.members) return 'round';
  for (const [service, word] of Object.entries(WORDS)) if (k.tryUse(service)?.busy?.(userId) === true) return word;
  return null;
}
