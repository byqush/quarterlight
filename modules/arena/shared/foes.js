// The machines Amalgam sends into the yard. Owner: W15.3. The ids and r, h, hp are read by everybody (aim, bars, builders); numbers may be tuned, ids are frozen.
// r, h: the body in metres. speed m/s. worth: coins in the take of whoever is standing when it breaks. Every one is grey enamel with ONE lit part.
//
// What a machine is doing stands in its public state as act: { n, at, until }, server times. n is
//   hit, spit, charge, slam, sweep   the sign before the blow; the blow lands at `until`
//   spent                            it has struck and cannot do anything for a moment
//   stun                             somebody has struck it out of its step
//   wait                             it stands behind the shutter
// No act: it walks, looks for people, and waits for its turn.

export const FOES = {
  meter: { id: 'meter', title: 'Meter', r: 0.45, h: 1.7, hp: 34, speed: 4.4, worth: 1, blurb: 'Walks up and hits. There are always more.' },
  till: { id: 'till', title: 'Till', r: 0.55, h: 1.3, hp: 42, speed: 3.2, worth: 2, blurb: 'Keeps its distance and spits tokens.' },
  clamp: { id: 'clamp', title: 'Clamp', r: 0.7, h: 0.8, hp: 58, speed: 5.2, worth: 2, blurb: 'Lines up, then charges. Step aside.' },
  stamp: { id: 'stamp', title: 'Stamp', r: 0.6, h: 1.2, hp: 46, speed: 5.5, worth: 3, flies: 4.2, blurb: 'Hangs over you and comes straight down.' },
  turnstile: { id: 'turnstile', title: 'Turnstile', r: 0.85, h: 2.1, hp: 130, speed: 2.6, worth: 4, blurb: 'Nothing gets through from the front. Go round it.' },
};
export const FOE_IDS = Object.keys(FOES);

/** Half the angle, in degrees, in which a turnstile is closed. It is open while it is spent or stunned. */
export const CLOSED = 72;

/** The Pit: how many waves, after which ones the plate is lit, which ones belong to a boss, and where somebody may begin who has cleared the wave before it. pay: coins for every wave one has stood through, whatever becomes of the take. */
export const WAVES = { most: 10, pay: 4, plate: [3, 6, 9], boss: { 5: 'magnet', 10: 'press' }, late: 6 };
