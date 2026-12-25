// The numbers of a cart, for the body in the browser, the check on the server and the pilot of the tests. Owner: W14.1. First values by L14.

export const DRIVE = {
  top: 27,                                   // metres per second on a level road
  boost: 37,                                 // while something pushes: a pad, a drift let go, a perfect start, a tow
  most: 44,                                  // downhill with a push; the server refuses what is clearly above
  size: { w: 1.5, h: 1.2, l: 2.2 },          // the body of a cart in metres; its point is the middle of the floor under it
  seat: [0, 0.42, 0.15],                     // the feet of the driver, relative to that point: right, up, back
  start: 280,                                // ms around GO in which the first push of the pedal makes a perfect start
};

/** How it feels. Metres, seconds, radians. */
export const FEEL = {
  engine: 21, brake: 36, reverse: 8,         // m/s2 forward and against the way one rolls; m/s backwards at most
  push: 32, fade: 10,                        // m/s2 while something pushes; and what is lost of the speed above the top afterwards
  roll: 1.4, drag: 0.32,                     // a foot off the pedal: m/s2, and the part of the speed per second
  gravity: 24, slope: 9,                     // m/s2 in the air; along a road it pulls less, or nobody would get around a loop
  turn: { slow: 2.7, fast: 1.42, at: 5 },    // radians per second with the wheel hard over: at a walk, at the top; below `at` m/s it fades to nothing
  wheel: 7, back: 10,                        // how quickly the wheel follows the hand, and how quickly it comes back
  grip: 8.5,                                 // how quickly the way one slides turns into the way one looks, per second
  assist: 1.7,                              // with the hands off the wheel the cart looks along the road, per second
  drift: { from: 9, least: 6, grip: 2.7, turn: 1.2, lean: 0.95, full: 1.7, pays: 0.22, short: 0.25, long: 0.85 },
  // drift: m/s to begin and to go on; radians per second in the middle and what the wheel adds to either side; seconds until the charge is full, the least charge that pays, seconds of push for the least and for all of it
  pad: 1.05, start: 1.1,                     // seconds of push
  tow: 0.9, towIn: 1.15, towFrom: 14, towLong: 13, towWide: 1.5,        // seconds in somebody's wake until it pays; m/s, metres behind, metres aside
  wall: 0.8,                                 // whoever touches a wall loses this part of the speed per second, so steering is always faster than holding the pedal
  wear: { more: 2, full: 0.8, back: 0.8 },   // and so much more of it when they go on leaning: seconds until it is all there, and until it is forgotten
  hang: 4.5,                                 // m/s: whoever is slower than this on the ceiling comes off it
  step: 0.55,                                // metres it climbs without a bump
};

export const DRIVE_HELP = [{
  id: 'race:drive', title: 'Driving a cart', group: 'Playing',
  body: 'Go up to a cart and press [[interact.use]]. [[forward]] is the pedal, [[back]] the brake, [[left]] and [[right]] the wheel.\n\n'
    + 'Hold [[race.drift]] in a bend and the back swings out. The sparks at the rear wheels turn from orange to gold to white while the drift saves up its push. Let go, and you get all of it. At full speed the wheel alone is too slow for a tight bend. A drift is not.\n\n'
    + 'Some pads lie beside the middle of the road. That is where the good line runs.\n\n'
    + 'More push: a lit pad on the road, a pedal pressed exactly on GO, and staying close behind somebody. Less: a wall. It takes your speed for as long as you lean on it.\n\n'
    + '[[race.back]] puts you back onto the road, [[race.leave]] gets you out, [[race.horn]] says hello. All carts drive alike, whatever they look like.\n\n'
    + 'If the loops turn your stomach, switch on "Calm camera" in the settings: no shaking, no rolling, no widening.',
}];
