// Places where one weighs less, or more. Owner: W03.3. Ids and data keys are frozen; sizes, looks and words may change.
const num = (key, label, min, max) => ({ key, label, type: 'number', min, max });

export const WEIGHT = [
  {
    id: 'motion:gravity', title: 'Gravity lamp', category: 'Movement', tags: ['gravity', 'float', 'space', 'weightless', 'moon', 'heavy'], size: [1, 1.6, 1], colliders: [{ c: [0, 0.35, 0], h: [0.4, 0.35, 0.4] }],
    data: { pull: 0.3, w: 12, h: 10, d: 12, show: true, color: '#d58bff' }, schema: { pull: 'num:0..2', w: 'num:2..96', h: 'num:2..96', d: 'num:2..96', show: 'bool', color: 'color' },
    fields: [num('pull', 'Weight (0 floats, 1 is normal, 2 is heavy)', 0, 2), num('w', 'Width', 2, 96), num('h', 'Height', 2, 96), num('d', 'Depth', 2, 96), { key: 'show', label: 'Show where it works', type: 'toggle' }, { key: 'color', label: 'Light', type: 'color' }],
  },
];

/** The room it works in stands upright around the lamp and does not turn with it. Below FLOAT nobody walks any more. */
export const FLOAT = 0.05;
export const boxOf = ({ x, y, z, data: d }) => ({ c: [x, y + d.h / 2, z], h: [d.w / 2, d.h / 2, d.d / 2] });
export const weightFields = {
  'motion:gravity': prop => ({ zones: [{ ...boxOf(prop), props: prop.data.pull < FLOAT ? { gravity: 0, mode: 'zero' } : { gravity: 24 * prop.data.pull } }] }),
};

/** Height of the raised hand above the feet: from there the coin line is measured, on both sides. */
export const HAND = 1.66;
/** The coin has bitten into something solid when a small box around it is not empty. space: shared/physics.js, class Space. */
export const holds = (space, at) => !space.fits(at[0], at[1] - 0.12, at[2], 0.24, 0.24);

export const WEIGHT_HELP = [
  {
    id: 'motion:line', title: 'The coin line', group: 'Moving',
    body: 'A coin on a string, the oldest trick in the arcade. Look at a balcony, a lamp post or a roof up to 32 metres away and hold [[motion.hook]]. The coin bites, and you swing.\n\n'
      + '- Let go of [[motion.hook]] at the highest point and you fly on. [[jump]] lets go too, with a little more height.\n- [[forward]] winds the line in. That is also how you get faster.\n'
      + '- [[left]] and [[right]] push the swing, [[crouch]] lets the line out again.\n- Hold [[jump]] after letting go and the awning opens.\n\n'
      + 'The coin holds on to blocks and things that stand still. It slips off lifts, platforms and people. In some games and worlds the coin line is switched off.\n\nA trackpad that cannot hold a button down? The page Keys shows the second key for the line, and you can choose another.',
  },
  {
    id: 'motion:weight', title: 'Gravity lamps', group: 'Building',
    body: 'A gravity lamp decides how much everybody weighs around it. You find it among the things of the build mode, under Movement.\n\n'
      + '- Weight 0: everybody floats. [[jump]] close to a wall pushes you off the way you look.\n- Weight 0.3: moon jumps.\n- Weight 2: every step is work, and falling is quick.\n\n'
      + 'Width, height and depth are the size of the room it fills, measured from the foot of the lamp upwards. The drifting specks of light show where that room is and which way it pulls. Switch them off when it should be a surprise.\n\n'
      + 'Where two rooms overlap, the smaller one decides.',
  },
];
