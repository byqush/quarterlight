// What people can do with their bodies. group: a ring of the wheel; loop: goes on until its owner moves; two: needs a second person who says yes.
// The first twelve moves are in the kernel, the others in client/emotes/moves.js, registered under the same id.
// ask: what the other person reads when somebody offers it.

const emote = (id, group, title, icon, ms, more = {}) => ({ id: `avatars:${id}`, group, title, icon, ms, loop: false, two: false, ...more });

export const GROUPS = [{ id: 'talk', title: 'Say it' }, { id: 'act', title: 'Act' }, { id: 'dance', title: 'Dance' }, { id: 'two', title: 'Together' }];

/** Two people stand this far apart, face to face, while they do something together. */
export const GAP = 1;
/** From how far away one may ask, how long the question stays, and how far the two may have drifted apart when the answer comes. */
export const ASK = { reach: 5, ms: 12000, slack: 7 };

export const EMOTES = [
  emote('wave', 'talk', 'Wave', 'hand', 2300),
  emote('come', 'talk', 'Come here', 'hand-helping', 2600),
  emote('point', 'talk', 'Point', 'pointer', 2000),
  emote('clap', 'talk', 'Clap', 'hands-folded', 2600, { loop: true }),
  emote('cheer', 'talk', 'Cheer', 'party-popper', 2700),
  emote('laugh', 'talk', 'Laugh', 'laugh', 2900),
  emote('shrug', 'talk', 'Shrug', 'circle-help', 1900),
  emote('think', 'talk', 'Think', 'lightbulb', 4000, { loop: true }),
  emote('bow', 'act', 'Bow', 'theater', 2600),
  emote('coin', 'act', 'Toss a coin', 'circle-dollar-sign', 3200),
  emote('flip', 'act', 'Backflip', 'rotate-ccw', 1900),
  emote('flex', 'act', 'Flex', 'biceps-flexed', 2800),
  emote('pushups', 'act', 'Push-ups', 'dumbbell', 1500, { loop: true }),
  emote('sit', 'act', 'Sit down', 'armchair', 4000, { loop: true }),
  emote('dance', 'dance', 'Two-step', 'footprints', 4000, { loop: true }),
  emote('dance2', 'dance', 'Marquee', 'sparkles', 8000, { loop: true }),
  emote('dance3', 'dance', 'Relay', 'cog', 8000, { loop: true }),
  emote('kickline', 'dance', 'Kick line', 'zap', 4000, { loop: true }),
  emote('conveyor', 'dance', 'Conveyor', 'audio-waveform', 8000, { loop: true }),
  emote('lamplighter', 'dance', 'Lamplighter', 'lamp', 8000, { loop: true }),
  emote('highfive', 'two', 'High five', 'hand', 2100, { two: true, ask: 'holds up a hand for a high five.' }),
  emote('handshake', 'two', 'Handshake', 'handshake', 3000, { two: true, ask: 'holds out a hand to shake.' }),
  emote('hug', 'two', 'Hug', 'heart-handshake', 3600, { two: true, ask: 'would like to give you a hug.' }),
  emote('swing', 'two', 'Swing dance', 'music', 8000, { two: true, loop: true, ask: 'asks you for this dance.' }),
];
