// Tiny schema checker for everything that arrives from outside: network messages, HTTP bodies, saved settings.
//
//   check({ text: 'string:1..280', x: 'int:0..512', mode: ['paint', 'erase'], tags: { list: 'string:1..20', max: 8 },
//           pos: 'vec3', note: 'string:0..80?', data: 'json?' }, input)  ->  { ok: true, value } | { ok: false, error }
//
// Rules are strings  type[:min..max][?]  with the types:
//   string (length range, trimmed, control characters removed), text (like string but keeps line breaks),
//   int, num (value range), bool, id (short safe token), color (#rrggbb), vec3 ([x,y,z] finite numbers), json (any JSON value, size range in bytes)
// or an array of allowed literals, or { list: rule, max, min }, or { map: rule, max }, or a nested object schema.
// Unknown keys are dropped. A trailing ? makes the key optional; { opt: rule } does the same for non-string rules.

const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

function range(s) {
  if (!s) return [-Infinity, Infinity];
  const m = /^(-?[\d.]+)?\.\.(-?[\d.]+)?$/.exec(s);
  if (!m) throw new Error(`bad range "${s}"`);
  return [m[1] === undefined ? -Infinity : +m[1], m[2] === undefined ? Infinity : +m[2]];
}

const cache = new Map();
function parse(rule) {
  let p = cache.get(rule);
  if (!p) {
    const opt = rule.endsWith('?');
    const body = opt ? rule.slice(0, -1) : rule;
    const i = body.indexOf(':');
    const type = i < 0 ? body : body.slice(0, i);
    const [lo, hi] = range(i < 0 ? '' : body.slice(i + 1));
    p = { type, lo, hi, opt };
    cache.set(rule, p);
  }
  return p;
}

const DEEPEST = 32;            // levels of lists and objects inside a json value; a thousand times more would break JSON.stringify itself
/** True when a value is nested deeper than that. It never goes deeper itself, so nothing a stranger sends can exhaust the stack. */
function deeper(v, left) {
  if (v === null || typeof v !== 'object') return false;
  if (left === 0) return true;
  for (const x of Array.isArray(v) ? v : Object.values(v)) if (deeper(x, left - 1)) return true;
  return false;
}

class Bad extends Error {}
const bad = (path, msg) => { throw new Bad(`${path || 'value'} ${msg}`); };

function one(rule, v, path) {
  if (typeof rule === 'string') {
    const { type, lo, hi, opt } = parse(rule);
    if (v === undefined || v === null) { if (opt) return undefined; bad(path, 'is missing'); }
    switch (type) {
      case 'string': case 'text': {
        if (typeof v !== 'string') bad(path, 'must be text');
        let s = v.replace(CTRL, '');
        if (type === 'string') s = s.replace(/\s+/g, ' ');
        s = s.trim();
        if (s.length < lo) bad(path, lo === 1 ? 'must not be empty' : `must have at least ${lo} characters`);
        if (s.length > hi) bad(path, `must have at most ${hi} characters`);
        return s;
      }
      case 'int': case 'num': {
        if (typeof v !== 'number' || !Number.isFinite(v)) bad(path, 'must be a number');
        if (type === 'int' && !Number.isInteger(v)) bad(path, 'must be a whole number');
        if (v < lo || v > hi) bad(path, `must be between ${lo} and ${hi}`);
        return v;
      }
      case 'bool': if (typeof v !== 'boolean') bad(path, 'must be true or false'); return v;
      case 'id': if (typeof v !== 'string' || !/^[\w:.#-]{1,64}$/.test(v)) bad(path, 'is not a valid id'); return v;
      case 'color': if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) bad(path, 'must be a color like #ff8800'); return v.toLowerCase();
      case 'vec3':
        if (!Array.isArray(v) || v.length !== 3 || !v.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e5)) bad(path, 'must be [x, y, z]');
        return v.slice();
      case 'json': {
        if (deeper(v, DEEPEST)) bad(path, 'is nested too deeply');
        const s = JSON.stringify(v);
        if (s === undefined) bad(path, 'must be JSON');
        if (s.length > (hi === Infinity ? 16384 : hi)) bad(path, 'is too large');
        return JSON.parse(s, (k, x) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : x));
      }
      default: throw new Error(`unknown schema type "${type}"`);
    }
  }
  if (Array.isArray(rule)) {
    if (!rule.includes(v)) bad(path, `must be one of ${rule.join(', ')}`);
    return v;
  }
  if (rule && typeof rule === 'object') {
    if ('opt' in rule) return v === undefined || v === null ? undefined : one(rule.opt, v, path);
    if ('list' in rule) {
      if (!Array.isArray(v)) bad(path, 'must be a list');
      if (v.length > (rule.max ?? 256)) bad(path, `must have at most ${rule.max ?? 256} entries`);
      if (v.length < (rule.min ?? 0)) bad(path, `must have at least ${rule.min} entries`);
      return v.map((x, i) => one(rule.list, x, `${path}[${i}]`));
    }
    if ('map' in rule) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) bad(path, 'must be an object');
      const keys = Object.keys(v);
      if (keys.length > (rule.max ?? 64)) bad(path, 'has too many keys');
      const out = {};
      for (const k of keys) if (/^[\w:.-]{1,64}$/.test(k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') out[k] = one(rule.map, v[k], `${path}.${k}`);
      return out;
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) bad(path, 'must be an object');
    const out = {};
    for (const k of Object.keys(rule)) {
      const r = one(rule[k], v[k], path ? `${path}.${k}` : k);
      if (r !== undefined) out[k] = r;
    }
    return out;
  }
  throw new Error(`bad schema rule at ${path}`);
}

export function check(schema, input) {
  try { return { ok: true, value: one(schema ?? {}, input ?? {}, '') }; }
  catch (err) { if (err instanceof Bad) return { ok: false, error: err.message }; throw err; }
}

/** Like check but throws a plain Error with the message, for use inside handlers. */
export function must(schema, input) {
  const r = check(schema, input);
  if (!r.ok) throw Object.assign(new Error(r.error), { expose: true });
  return r.value;
}
