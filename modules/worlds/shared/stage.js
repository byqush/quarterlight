// The six worlds of the house. Templates are in server/stage/, what moves in them in server/stage.js and client/stage/.
// The order is the order of the "Built by the house" shelf.

export const STAGE = [
  { id: 'worlds:picture-house', slug: 'picture-house', name: 'The Picture House', blurb: 'A cinema at night. Walk up to the screen, and then keep walking.', tags: ['story', 'art'] },
  { id: 'worlds:round-the-clock', slug: 'round-the-clock', name: 'Once Round the Clock', blurb: 'A small round square where walking is what makes the time pass.', tags: ['calm', 'town'] },
  { id: 'worlds:model-room', slug: 'model-room', name: 'The Model Room', blurb: 'On the table stands a model of this very room. Somebody is standing in it.', tags: ['art', 'spooky'] },
  { id: 'worlds:desire-lines', slug: 'desire-lines', name: 'Desire Lines', blurb: 'White ground, no paths. Where people walk, flowers come up, and they stay.', tags: ['calm', 'build together'] },
  { id: 'worlds:night-bus', slug: 'night-bus', name: 'The Night Bus', blurb: 'Last bus, wet windows, a city that never repeats. Stay on as long as you like.', tags: ['calm', 'music'] },
  { id: 'worlds:light-library', slug: 'light-library', name: 'The Light Library', blurb: 'Every floor up, you weigh a little less. The best books are at the top.', tags: ['parkour', 'calm'] },
];
export const stageOf = template => STAGE.find(s => s.id === template) ?? null;

/** The common part of a showcase template: spread it and add version, size, env, rules and generate(w). */
export function stageTemplate(id) {
  const s = stageOf(id);
  return { id: s.id, title: s.name, blurb: s.blurb, hidden: true, system: { slug: s.slug, name: s.name, visibility: 'public' } };
}
