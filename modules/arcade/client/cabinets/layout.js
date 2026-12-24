// Where everything on a cabinet is, and how the camera has to stand so that the glass lies exactly under the picture of the game.
// Metres in the space of the prop: x across, y up, z towards the player. Pure numbers, no DOM and no three.js.
import { PROP } from '../../shared/ids.js';
import { CABINET, DOUBLE } from '../../shared/defs/cabinets.js';

export const LEAN = 0.24;                            // radians the glass leans back
const S = Math.sin(LEAN), K = Math.cos(LEAN);

/** glass: width and height; at: its middle; strip: the lit line above it, along the glass from its middle. */
const ONE = { ...CABINET, glass: [0.72, 0.54], at: [0, 1.285, 0.17], strip: { w: 0.48, h: 0.06, up: 0.315 } };
const TWO = { ...DOUBLE, glass: [0.76, 0.57], at: [0, 1.272, 0.171], strip: { w: 0.42, h: 0.0525, up: 0.317 } };
export const layoutOf = type => (type === PROP.double ? TWO : ONE);

/** A point on the plane of the glass: x across, up along it, out towards the player. In the space of the prop. */
export const onGlass = ({ at }, x, up, out = 0) => [at[0] + x, at[1] + up * K + out * S, at[2] - up * S + out * K];

export const FOV = 40;                               // degrees from top to bottom while one plays
const HALF = Math.tan(FOV * Math.PI / 360);

/** Where the glass shall be in the window, in CSS pixels: { x, y, w, h }. Fingers get room beside it, or below it when the phone stands upright. */
export function rectFor(vw, vh, touch, { glass: [gw, gh] }) {
  const shape = gw / gh;
  let w, h, cy = vh / 2;
  if (touch && vh > vw) { w = vw * 0.94; h = w / shape; cy = Math.max(h / 2 + 64, vh * 0.34); } else {
    h = Math.min(vh * (touch ? 0.83 : 0.72), (vw - (touch ? 340 : 40)) / shape);
    w = h * shape;
    cy = vh * (touch ? 0.525 : 0.49);
  }
  w = Math.round(w); h = Math.round(h);
  return { x: Math.round((vw - w) / 2), y: Math.round(cy - h / 2), w, h };
}

/** Puts the camera where the glass fills that rectangle. out: [x, y, z] of the eye and [x, y, z] of the point it looks at, in the space of the prop. */
export function eyeFor(layout, rect, vw, vh) {
  const perMetre = rect.w / layout.glass[0], away = vh / 2 / HALF / perMetre;
  const x = (vw / 2 - rect.x - rect.w / 2) / perMetre, up = (rect.y + rect.h / 2 - vh / 2) / perMetre;
  return { eye: onGlass(layout, x, up, away), look: onGlass(layout, x, up, 0), away };
}
