// What both block shaders share, so that the near and the far picture of a world agree about every window and every ledge (voxels-material.js, voxels-far.js).
// What stands behind DAY is only compiled for worlds with a day, see setDay() in voxels-material.js. In the city it is always dusk, and it pays for none of it.
//
// Rooms: a block that stands for a lit room behind glass follows the hour. By day it is a dark pane with a little sky in it, towards evening one window after the
// other lights up. Neon, lamps, screens and marquees do not care about the hour. uDay (engine-env.js) is exactly 0 from dusk to dawn, and then all windows look
// as in the city. The light such a block throws into the light volume is the same at every hour: outside the day drowns it, and inside it is the day that falls in.
//
// Ledges: the shadow map ends some way off, and beyond it everything lies in the sun. In a wall that has its back to the sun the tops and sides of all its steps
// would glow, a pixel or two wide: bright lines in the middle of the shade. So out there a point asks the blocks of the next few metres whether they stand in its sun.

/** Added to the glow mode in the look table (voxels-material.js) for blocks that are rooms. */
export const ROOM = 8;

/** Does a block stand for a room behind glass? A definition can say so with `room`. Otherwise it does when it has panes and is made of glass, which a paper screen is not. */
export const isRoom = def => def.room ?? (def.pattern === 'window' && def.sound === 'glass');

/** Needs uVolSd, uVolSize, cameraPosition and the uniforms of engine-glsl.js in front of it. */
export const VOXEL_FUNCS = /* glsl */`
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

#ifdef DAY
const vec3 PANE = vec3(0.020, 0.030, 0.069);           // glass with nothing behind it, the second colour of the block window-dark
const float MOMENT = 0.02;                                // how long one lamp takes to come on, as a share of the whole evening

// How far the lamp in the room behind a pane is on. All windows of a room go together, and every room has its own moment.
// The raster is the one that cuts the fewest windows in two in the towns of the house.
float lampBehind(vec3 cell) {
  float own = hash13(floor((cell + vec3(5.0, 1.0, 2.0)) / vec3(6.0, 4.0, 6.0)) + 17.0) * (1.0 - MOMENT);
  return 1.0 - smoothstep(own, own + MOMENT, uDay);
}

// The sky in a pane by day, in slanted streaks that glide along as one walks by, like those on clear glass. p: place on the wall in metres, n: its side, pixel: metres under one pixel.
vec3 skyInPane(vec2 p, vec3 v, vec3 n, float pixel) {
  vec3 r = reflect(-v, n);
  float s = fract((p.x + p.y * 0.8 + dot(cameraPosition, vec3(0.12, 0.1, 0.12))) * 0.31), soft = 0.012 + pixel * 0.4;
  float streak = smoothstep(0.0, soft, s) * (1.0 - smoothstep(0.2, 0.2 + soft, s)) + smoothstep(0.27 - soft, 0.27, s) * (1.0 - smoothstep(0.32, 0.32 + soft, s));
  vec3 sky = mix(mix(uFogColor, uFogSun, pow(max(dot(r, uSunDir), 0.0), 3.5)), uSkyLight, smoothstep(0.0, 0.7, r.y));
  return sky * mix(0.4, 1.0, smoothstep(-0.25, 0.25, r.y)) * (0.07 + 0.2 * mix(streak, 0.3, smoothstep(0.08, 0.3, pixel))) * smoothstep(0.0, 0.3, uDay);
}

// A window by day. Takes away the light behind it, as far as its lamp is out, and returns the sky that lies in it.
// unlit: the colour of this place without that light. glass: how much of it is pane and not frame. outside: 1 out in the open, 0 in a room, where the pane
// stays bright, because there it is the day that stands behind it.
vec3 windowByDay(inout vec3 albedo, inout float rough, inout float glow, vec3 unlit, float glass, float outside, vec3 cell, vec2 p, vec3 v, vec3 n, float pixel) {
  float lamp = 0.0;
  if (glow > 0.0) {
    lamp = lampBehind(cell);
    albedo = mix(albedo, unlit, outside * (1.0 - lamp));
    glow *= mix(1.0, lamp * (1.0 - 0.5 * uDay), outside);
  }
  float dark = glass * outside * (1.0 - lamp);
  rough = mix(rough, 0.12, dark);
  return dark > 0.0 ? skyInPane(p, v, n, pixel) * dark : vec3(0.0);
}

// 1 when nothing stands between a point and the sun. looks: how often to look, 5 reach twenty metres far and 3 nine.
float sunBeyond(vec3 p, int looks) {
  float shut = 0.0, t = looks > 3 ? 1.1 : 1.4;
  for (int i = 0; i < looks; i++) {
    vec3 q = p + uSunDir * t;
    if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, uVolSize))) break;
    shut = max(shut, textureLod(uVolSd, q.xzy / uVolSize.xzy, 0.0).r);
    t *= looks > 3 ? 2.1 : 2.5;
  }
  return 1.0 - smoothstep(0.35, 0.75, shut);
}
#endif
`;
