// What is painted on people without a name, dot by dot on the graphics chip, so that it costs no triangles: the face, what is sewn on a coat, the laces of a hat, the darker
// underside, and the soft spot on the ground. All places are metres in the body as it stands upright and looks along -Z (bodies.js), before a joint is turned.
export const RADIUS = 0.46;                   // of the spot under the feet: the same as under a player (modules/atmos/client/contact)

/** How a coat is cut, by number: open over a shirt with a collar, a pullover with two stripes, a jacket that hangs open, dungarees with a bib. */
export const CUTS = { collar: 0, stripes: 1, open: 2, bib: 3 };

// vAt: the place on the body.   vKind: joint, what it is made of, how the coat is cut, how far down it reaches.   vBag: what goes with it, and 1 for a satchel, 2 for a pack.
const declare = /* glsl */`
varying vec3 vAt, vTrim, vShirt;
varying vec4 vKind, vBag;
#define SPOT (vKind.x > 10.5)
float inside(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
float strip(float v, float a, float b, float w) { return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }
float oval(vec2 p, vec2 r, float w) { return inside((length(p / r) - 1.0) * min(r.x, r.y), w); }

vec3 face(vec3 skin, vec3 p, float w) {
  float side = p.x < 0.0 ? -1.0 : 1.0;
  vec2 cheek = vec2(abs(p.x) - 0.108, p.y - 1.522), eye = vec2(abs(p.x) - 0.066, p.y - 1.574);
  vec3 c = mix(skin, skin * vec3(1.12, 0.5, 0.42), 0.62 * exp(-dot(cheek, cheek) * 900.0));
  c = mix(c, skin * vec3(1.05, 0.7, 0.62), 0.5 * exp(-dot(p.xy - vec2(0.0, 1.532), p.xy - vec2(0.0, 1.532)) * 2600.0));
  c = mix(c, vec3(0.02, 0.011, 0.01), oval(eye - vec2(0.0, 0.004), vec2(0.0275, 0.0335), w) * step(-0.004, eye.y));                    // the lashes above
  c = mix(c, vec3(0.022, 0.011, 0.008), oval(eye, vec2(0.0225, 0.0305), w));
  c = mix(c, vec3(0.16, 0.07, 0.03), oval(eye + vec2(0.0, 0.011), vec2(0.0135, 0.0125), w * 2.0));
  c = mix(c, vec3(0.95), oval(vec2(p.x - side * 0.066 + 0.007, eye.y - 0.012), vec2(0.0075, 0.0085), w));                              // the light in both comes from the same side
  float brow = eye.y - 0.057 + eye.x * eye.x * 5.0 + eye.x * 0.1;
  c = mix(c, vec3(0.035, 0.02, 0.016), inside(abs(brow) - 0.0058, w) * inside(abs(eye.x) - 0.031, w));
  float smile = p.y - 1.482 - p.x * p.x * 9.0;
  return mix(c, skin * vec3(0.36, 0.13, 0.12), inside(abs(smile) - 0.0042, w) * inside(abs(p.x) - 0.034, w));
}

vec3 cloth(vec3 coat, vec3 p, float joint, float w) {
  float x = abs(p.x), style = floor(vKind.z + 0.5), front = step(p.z, 0.0), low = vKind.w;
  vec3 c = coat;
  if (joint > 4.5 && joint < 8.5) {                                       // a sleeve
    if (style > 2.5) c = vShirt;
    if (style > 0.5 && style < 1.5) c = mix(c, vTrim, strip(p.y, 1.13, 1.165, w));
    c = mix(c, style > 2.5 ? c * 0.7 : vTrim, inside(p.y - 0.848, w));
  } else if (joint > 4.5) {                                               // the skirt of a coat
    c = mix(c, vTrim, inside(p.y - low - 0.028, w));
    if (style < 0.5 || style > 1.5 && style < 2.5) c = mix(c, coat * 0.45, front * inside(x - 0.005, w));
  } else if (style < 0.5) {
    float open = x - (p.y - 1.17) * 0.46;
    c = mix(c, vTrim, front * inside(open - 0.024, w) * step(1.17, p.y));
    c = mix(c, vShirt, front * inside(open, w) * step(1.17, p.y));
    c = mix(c, coat * 0.45, front * inside(x - 0.005, w) * step(p.y, 1.165));
    for (float y = 0.86; y < 1.15; y += 0.115) c = mix(c, vTrim, front * oval(vec2(p.x - 0.028, p.y - y), vec2(0.0135), w));
  } else if (style < 1.5) c = mix(c, vTrim, max(strip(p.y, 1.13, 1.165, w), strip(p.y, 1.05, 1.085, w)));
  else if (style < 2.5) {
    float open = x - 0.045 - max(0.0, p.y - 1.05) * 0.16;
    c = mix(c, vTrim, front * inside(open - 0.017, w)); c = mix(c, vShirt, front * inside(open, w));
  } else {
    float bib = max(p.y - 1.2, x - 0.125), strap = max(abs(x - 0.105) - 0.021, 1.2 - p.y);
    c = mix(vShirt, coat, max(max(inside(p.y - 1.0, w), front * inside(bib, w)), inside(strap, w)));
    c = mix(c, vTrim, front * max(oval(vec2(x - 0.105, p.y - 1.185), vec2(0.014), w), inside(max(abs(p.y - 1.075) - 0.004, x - 0.06), w)));
  }
  float strap = joint > 0.5 ? 0.0 : vBag.w > 1.5 ? inside(max(abs(x - 0.115) - 0.02, 1.0 - p.y), w) * front : vBag.w > 0.5 ? inside(abs((p.y - 1.08) * 0.62 + p.x * 0.78) - 0.021, w) : 0.0;
  return mix(c, vBag.rgb * 0.6, strap);
}

vec3 painted(vec3 c) {
  vec3 p = vAt;
  float joint = floor(vKind.x + 0.5), kind = floor(vKind.y + 0.5), w = max(length(fwidth(p)) * 0.5, 0.0006);
  if (kind < 0.5) { if (joint > 8.5 && p.z < -0.05 && abs(p.x) < 0.165) c = face(c, p, w); }
  else if (kind < 1.5) {
    c = cloth(c, p, joint, w);
    c *= joint < 4.5 ? mix(0.74, 1.0, smoothstep(0.78, 1.1, p.y)) : joint < 8.5 ? mix(0.8, 1.0, smoothstep(0.17, 0.25, abs(p.x))) : mix(0.72, 1.0, smoothstep(vKind.w, vKind.w + 0.3, p.y));
  } else if (kind < 2.5) c = mix(c, c * 1.5 + 0.02, strip(p.y, 0.075, 0.118, w)) * mix(1.0, 0.55, smoothstep(0.55, 0.86, p.y));        // turned up at the end, dark under the coat
  else if (kind < 3.5) c *= 0.9 + 0.22 * sin(atan(p.x, p.z - 0.02) * 17.0 + sin(p.y * 23.0) * 0.8) * smoothstep(0.02, 0.09, length(p.xz)) * 0.6;      // strands
  else if (kind < 4.5) { if (joint > 8.5 && p.y > 1.66) c = mix(c, vTrim, strip(p.y, 1.685, 1.722, w) * step(0.13, length(p.xz))); else if (joint < 0.5) c *= mix(0.78, 1.0, smoothstep(0.95, 1.2, p.y)); }      // the band of a hat
  else if (kind < 5.5) c = mix(c, vec3(0.62, 0.55, 0.45), inside(p.y - 0.024, w));                                                      // soles
  else if (kind > 6.5 && kind < 7.5) c *= (0.93 + 0.1 * sin(atan(p.x, p.z) * 26.0)) * mix(0.78, 1.0, smoothstep(1.665, 1.675, p.y));    // a knitted cap with its edge turned up
  return c * mix(0.76, 1.0, smoothstep(-0.75, 0.1, normalize(vNormal3).y));
}`;

const main = /* glsl */`
  if (SPOT) {
    float r = min(dot(vAt.xz, vAt.xz) / ${(RADIUS * RADIUS).toFixed(4)}, 1.0), soft = (1.0 - r) * (1.0 - r);
    if (soft < 0.004) discard;
    gl_FragColor = vec4(qlFog(vec3(0.012, 0.008, 0.02), vWorld, cameraPosition), soft * 0.68 * vHere);
    return;
  }
  base.rgb = painted(base.rgb);`;

export const PAINT = { declare, main };
