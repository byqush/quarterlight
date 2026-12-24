// Pages for the handbook: { id: 'terrain:...', title, group, body }. An empty line starts a new paragraph, "- " a line of a list,
// [[action.id]] becomes the key of that action. Say only what is true, and take numbers from the code.
import { SCULPT } from './ids.js';

export const HELP = [
  {
    id: 'terrain:ground', title: 'Shaping the ground', group: 'Building',
    body: 'Two tools in the build bar change the land. [[build.tool]] takes you to them. Hold [[build.main]] and move: the ground follows the ring, and one stroke is one step for [[build.undo]], however long it was.\n\n'
      + '"Earth" raises, lowers, smooths and flattens. "Ground" gives the land its face:\n\n'
      + '- Paint: the ground takes the colour of the block in your hand. [[build.alt]] picks up the ground you look at and paints with that.\n'
      + '- Roughen: level land rises and falls. The longer you hold, the wilder.\n'
      + '- Erode: rain cuts gullies into a slope and leaves the soil at its foot. It needs a slope to run down.\n\n'
      + `[[build.extra]] goes to the next way. The sign beside the tool shows how to change its size, up to ${SCULPT.radius * 2 + 1} blocks across. [[build.alt]] in the middle of a stroke takes the stroke back.\n\n`
      + 'What was built stays: walls, floors and trees made of blocks are not ground. Bushes, stones and planted trees ride along with the land, lamps and benches keep the ground they stand on. A hole beside a pond fills with water.',
  },
  {
    id: 'terrain:country', title: 'Long Country', group: 'Worlds',
    body: 'The largest of the landscapes in the world maker. The sea lies in the west, the snow in the north, the desert in the south-east, a moor and a forest between them. Every seed draws another one.\n\n'
      + '- You arrive on a lookout. Four trails begin there: to the great tree and on to the lighthouse, to the stone ring, to the snow and into the desert.\n'
      + '- Rivers always lead to the sea. When you are lost, follow the water.\n'
      + '- Two lanterns on a lawn in front of a hillside mean a cave. The far end is worth the walk.\n'
      + '- The lighthouse is open. The stair winds up inside.',
  },
];
