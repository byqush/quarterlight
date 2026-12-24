// Ground that is given away before the first house is built, so that every part of the city has its own place. Frozen. All areas are [x0, z0, x1, z1] in cells, both ends included.
//
//   SIGN    the great sign between two towers, seen from the arrival pad just left of the coin (sign.js)
//   WAY_UP  the house on the corner of the ring street and the south avenue through which one gets onto the roofs (roofs.js). It looks to the north, at the Glass
//   CANAL   the bed of the west avenue from the ring street to the edge of the city (canal.js). The quays beside it, |z - 191.5| < 12, belong to it as well
//
// Air above the ring street (44 to 57 m from the middle): the tram has everything up to G + 5 all around, and up to G + 18 in the west, from 112 over 180 to 292 degrees.
// The coinway may cross that street only between 30 and 100 degrees, at G + 7 or higher.
export const PLOTS = {
  SIGN: [112, 224, 127, 290],
  WAY_UP: [205, 254, 214, 269],
  CANAL: [2, 186, 131, 197],
};
