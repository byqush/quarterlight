// The page of First Light in the handbook.
import { FIRST_LIGHT } from './ids.js';

export const HELP = [
  {
    id: 'terrain:first-light', title: 'First Light', group: 'Worlds',
    body: `A dark city with nine streets of lamps. They are not broken, they are asleep.\n\n- You carry ${FIRST_LIGHT.sparks} sparks. [[terrain.spark]] sets one down where you point, up to ${FIRST_LIGHT.reach} metres away.\n- A sleeping lamp within ${FIRST_LIGHT.catch} metres wakes up and passes the light on to the next one.\n- When a whole street is awake, its sparks come back to you.\n- Some streets have a gap the light cannot jump. It needs another spark on the far side.\n- With empty hands [[terrain.spark]] calls the oldest spark back, from wherever it is.\n\n`
      + 'The ninth street wakes the great clock, and with it the whole city. Everybody who woke a lamp gets 80 coins for it, once a day.\n\n'
      + 'You can do this alone or with friends: everybody sees the same lamps. The city is not saved. At the clock you can let it sleep, and once everybody has left it goes dark by itself.',
  },
];
