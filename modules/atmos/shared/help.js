// Pages for the handbook. An empty line starts a new paragraph, "- " a line of a list, [[action.id]] becomes the key of that action.

const GROUP = 'Sky and pictures';

export const HELP = [
  {
    id: 'atmos:photo', title: 'Taking pictures', group: GROUP,
    body: 'Press [[atmos.photo]]. The world goes on, but your eye leaves your body and flies where you want it. Your body stays where it is. If somebody pushes or hits you, you are back in it at once.\n\n'
      + '- Choose a lens, and what should be sharp.\n- Turn the clock: the hour changes for your picture only.\n- Choose a film.\n- Take yourself out of the picture, or write the names in.\n\n'
      + 'Choose something in the picture to make it sharp. A line beside the controls says what takes the picture and what puts the controls away; [[atmos.photo]] brings you back.\n\n'
      + 'The picture is saved on your own computer, in the folder for downloads. It is sent nowhere.',
  },
  {
    id: 'atmos:sky', title: 'Painting a sky', group: GROUP,
    body: 'In a world of your own, choose Paint the sky in the menu. Start with one of the skies and change what you like: the hour, the colours, the weather, the wind. You see it at once, the others when you keep it.\n\n'
      + 'A sky can stand still or run through a whole day.',
  },
  {
    id: 'atmos:weather', title: 'Weather', group: GROUP,
    body: 'Rain, storm, snow, fog, sand and embers. Rain and snow stop under a roof, so build one. Streets get wet in seconds and take a while to dry.\n\n'
      + 'Lightning and fireworks can be turned down: switch off Flashing light in the settings under Comfort. A bolt becomes a slow, faint glow, and the thunder stays.',
  },
  {
    id: 'atmos:water', title: 'Water', group: GROUP,
    body: 'Dig a hole and fill it, and the water finds its own shore: foam along the edge, rings around whoever swims, light that dances on the bottom.\n\n'
      + 'Jump in. [[crouch]] takes you down, [[jump]] takes you up. Below the surface the city sounds far away, and so does the rain.',
  },
  {
    id: 'atmos:fireworks', title: 'Fireworks', group: GROUP,
    body: 'A battery of rockets stands on the shelf of things in the build bar. Put it into the open, light it with [[interact.use]] and step back. Everybody in the world sees the same sky. It needs a pause before it can be lit again.\n\n'
      + 'With a wire, a button or a finish line can light it.\n\n'
      + 'Some moments belong to everybody: when a new marquee is lit or somebody earns a quarter, every sky in every world answers.',
  },
];
