// The pages about building in the handbook. An empty line starts a new paragraph, "- " a line of a list, [[action.id]] becomes the key of that action.
const group = 'Building';

export const HELP = [
  {
    id: 'build:help', title: 'Your first house', group,
    body: '[[build.toggle]] starts building in a world where you may build, and ends it. The bar at the bottom holds nine things to put down: [[build.prev]] and [[build.next]] go through them, [[panel.build.shelf]] opens the shelf with everything else. Choose something there once more, or click into the world, and you build on. Every slot remembers its own shape and turn.\n\n'
      + '- [[build.main]] places a block. Hold it and look somewhere else to draw a floor or a wall in the plane you started on.\n'
      + '- [[build.alt]] takes away, in the same way. A boulder, a bench or a bush goes with one click.\n'
      + '- While you draw, [[build.prev]] and [[build.next]] make it higher and lower, or thicker and thinner, and [[build.extra]] chooses between full, hollow and only the edges. A house is one hollow box: draw its floor, make it higher, make it hollow, let go. Then take two blocks out of the wall for a door.\n'
      + '- Changed your mind while drawing? Press the other one of these two, and nothing of the drawing stays.\n'
      + '- [[build.pick]] puts a block or thing like the one you look at into your hand.\n'
      + '- [[build.shape]] changes the shape, [[build.turn]] turns it, [[build.tip]] turns it upside down. Steps rise away from you, panels lie against the wall you point at.\n\n'
      + '[[build.undo]] takes back your last step and [[build.redo]] brings it back, also after the page was loaded anew. The line above the bar always says what the keys do right now.\n\n'
      + 'Without a mouse, [[build.bare.main]] places, [[build.bare.alt]] takes away and [[build.bare.pick]] picks up. Hold them to draw, just like the buttons of a mouse. [[build.bare.prev]] and [[build.bare.next]] make it higher and lower.\n\n'
      + 'With a gamepad, hold the left shoulder button for a second set of buttons: [[build.pad.shelf]] opens the shelf, [[build.pad.tool]] takes the next tool, [[build.pad.undo]] takes back, [[build.pad.redo]] brings back. [[build.pad.smaller]] and [[build.pad.larger]] change the size of the brush, of the earth and of a thing in your hand; hold them for more.\n\n'
      + 'With fingers, tap where the block shall be. For a wall or a floor, hold a finger still until the ring around it is full, then drag; with the other thumb you look around meanwhile, or make it higher and hollow. "Take away" beside "Place" turns it round. For a window, take a block out of the wall, choose glass, go back to "Place" and tap the hole. Shapes, materials and all tools lie behind the large buttons at the bottom, and "Take back" is always at the top.\n\n'
      + 'No block is set where somebody stands: room is left for them. Whoever is shut in on all sides holds [[jump]] and climbs out on top, or you open a way for them. Step aside and do the same once more, and the missing blocks come too. What you move stays where it is until there is room for all of it.',
  },
  {
    id: 'build:tools', title: 'All the tools', group,
    body: '[[build.tool]] goes to the next tool, [[build.toolBack]] to the one before. A number takes that block for the tool in your hand, the same number once more goes back to Blocks. All tools work alike: [[build.main]] does it, [[build.alt]] does the opposite, [[build.turn]] turns. Where something has a size, the line above the bar or the plate beside the view says how to change it.\n\n'
      + '- Blocks: one by one, or whole walls, floors and boxes.\n'
      + '- Brush: hold and paint. [[build.extra]] chooses between adding, carving, painting and replacing, [[build.shape]] between ball, cube and disc. The plate beside it makes it larger.\n'
      + '- Select: click two corners. [[build.prev]] and [[build.next]] lift and lower the second one. Afterwards, pull the arrows on its sides to make it larger or smaller. [[build.extra]] opens the list of what can be done with it: move, turn, mirror, fill, replace, hollow out, stack. With a gamepad, up and down on the D-pad go through that list.\n'
      + '- Symmetry: set a mirror into the world, and everything you build appears on its other side too. [[build.turn]] changes between one mirror, two mirrors, and four copies round a centre.\n'
      + '- Things: lamps, benches, signs, doors. Click one that stands there to move, turn, size or change it. With [[build.extra]] things keep to half metres. Fences, hedges and lamps come in rows: hold the button and look along. Fences and shelves also join the one that stands there, straight on or around the corner. Turn one a little and the row becomes a curve.\n'
      + '- Blueprints: whole buildings, ready to put down.\n'
      + '- Earth: raises, lowers, smooths and flattens the ground.\n'
      + '- Ground: paints and roughens the ground, or lets rain wear it down.\n'
      + '- Wires: connects machines, so that a button opens a door.\n\n'
      + '[[build.copy]] copies what is selected, [[build.cut]] cuts it out and [[build.paste]] hangs it at your crosshair until you put it down. At a wall you can push it in: the line above the bar says how. The first corner of a selection is the block you click: click the ground and the ground comes along.',
  },
  {
    id: 'build:plans', title: 'Blueprints and Raisings', group,
    body: 'A blueprint is a building you can carry from world to world. Some are there already, under "Ready-made". To make one, select something you have built and choose "Keep as blueprint". It stays yours alone until you switch on "Everybody may use it".\n\n'
      + '"Put it down" hangs it in front of you: turn it, move it up or down, push it away or pull it nearer, press [[build.main]], and it stands. With a keyboard, the line above the bar says how to keep it in your hand for another one. Where it turns red, the marquee is in the way.\n\n'
      + '"Raise it together" sets it into the world as a ghost of light. Everybody who comes by can hold [[interact.use]] near it and pour in blocks, even people who may not build there. Blocks placed by hand count as well. A red frame on the ground means that somebody stands where blocks belong. The last few that are missing are framed in yellow.\n\n'
      + 'With the last block the whole building rises in light, layer by layer, and a cornerstone keeps the names of all who helped. A Raising stands until it is done, or until the one who started it, or the owner of the world, calls it off. If the one who started it may no longer build there, it rests: then only somebody who may build can go on with it.\n\n'
      + 'Nobody can set a cornerstone by hand. If you take one away, [[build.undo]] brings it back with all its names, as long as you stay in that world.',
  },
  {
    id: 'build:friends', title: 'Building with friends', group,
    body: 'The owner of a world decides who builds in it. In a friend\'s world, press [[build.toggle]] while they are there, and you can ask them to let you build. While friends build beside you, a frame in their colour shows what they look at, with their name and the tool in their hand.\n\n'
      + '[[build.undo]] takes back your own steps, never the work of a friend. If somebody has built over your blocks since, those stay as they are, and you are told whose they are. A thing comes back with everything that was set on it.\n\n'
      + 'When your connection breaks, you cannot build until it is back. Then you go on with the same tool, and everything can still be taken back.\n\n'
      + 'Sometimes a place lends you a block for your visit. Its slot has a teal corner, and what you had there comes back when you leave.\n\n'
      + 'A very large step by a visitor is built or taken back in portions. That can take a minute, and [[build.undo]] ends one that is still being built. Something that is moved leaves its old place only when all of it has arrived.',
  },
];
