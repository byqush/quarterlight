// The page about building in the handbook. An empty line starts a new paragraph, "- " a line of a list, [[action.id]] becomes the key of that action.
export const HELP = {
  id: 'build:help', title: 'Building', group: 'Building',
  body: '[[build.toggle]] starts building in a world where you may build, and ends it. The bar at the bottom holds nine things to put down. The number keys and the wheel choose one, [[panel.build.shelf]] opens the shelf with everything else.\n\n'
    + '- [[build.main]] places. Hold it and drag to draw a floor or a wall; turn the wheel while you drag to make it thick.\n- [[build.alt]] takes away, in the same way.\n- [[build.pick]] picks up whatever you look at.\n'
    + '- [[build.shape]] changes the shape, [[build.turn]] turns it, [[build.tip]] puts it on its head.\n- [[build.tool]] goes to the next tool.\n\n'
    + '[[build.undo]] takes back your last step, never the work of a friend. [[build.redo]] brings it back.\n\n'
    + 'A blueprint can be put down at once, or raised together: everybody who comes by pours in blocks, and the last one makes the whole building rise in light.',
};
