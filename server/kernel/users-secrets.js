// Everything about secrets and signs of a person: passwords, recovery codes, slowing down guesses, and what a browser calls itself.
// Nothing here keeps or logs a secret. users.js decides who may do what with it.
import { createHash, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 32;
const FORGIVE_MS = 900000;

export const sha = text => createHash('sha256').update(text).digest('hex');

/** Slows down guessing: after `free` failures every further try has to wait, twice as long each time. */
export class Brake {
  constructor(now, free, maxSeconds) { this.now = now; this.free = free; this.max = maxSeconds; this.map = new Map(); }
  /** Seconds until the next try is allowed. */
  wait(key) {
    const e = this.map.get(key);
    if (!e || e.n < this.free) return 0;
    const pause = Math.min(this.max, 2 ** (e.n - this.free)) * 1000;
    return Math.max(0, Math.ceil((e.at + pause - this.now()) / 1000));
  }
  /** Counts a try before its result is known, so many tries at the same moment do not slip through. */
  hit(key) {
    const now = this.now(), e = this.map.get(key);
    if (this.map.size > 2000) for (const [k, v] of this.map) if (now - v.at > FORGIVE_MS) this.map.delete(k);
    this.map.delete(key);
    this.map.set(key, { n: (e && now - e.at < FORGIVE_MS ? e.n : 0) + 1, at: now });
    if (this.map.size > 20000) this.map.delete(this.map.keys().next().value);
  }
  undo(key) { const e = this.map.get(key); if (e && --e.n <= 0) this.map.delete(key); }
  clear(key) { this.map.delete(key); }
}

/** Who counts as one guesser. A line with IPv6 has more addresses than anybody can try, and all of them begin with the same four groups. */
export function addressOf(ip) {
  const text = String(ip ?? '');
  if (!/^[23][0-9a-f]{3}:/i.test(text)) return text;                  // IPv4, this computer, and the home network, where every device has one of its own
  const [head, tail] = text.split('::'), groups = head.split(':'), end = tail ? tail.split(':') : [];
  if (tail !== undefined) while (groups.length + end.length < 8) groups.push('0');
  return [...groups, ...end].slice(0, 4).join(':');
}

// ── passwords ─────────────────────────────────────────────────────────────
export async function hashPassword(password) {
  const salt = randomBytes(16), key = await scrypt(password, salt, KEY_BYTES, COST);
  return `scrypt$${COST.N}$${COST.r}$${COST.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function checkPassword(password, stored) {
  const [, N, r, p, salt, key] = stored.split('$'), want = Buffer.from(key, 'base64');
  const got = await scrypt(password, Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p, maxmem: COST.maxmem });
  return timingSafeEqual(got, want);
}
/** Checked when nobody has the name, so the answer takes equally long and does not tell which names exist. */
export const NOBODY = `scrypt$${COST.N}$${COST.r}$${COST.p}$${randomBytes(16).toString('base64')}$${randomBytes(KEY_BYTES).toString('base64')}`;

/** What somebody typed into a password field, as it is compared. */
export const typed = raw => (typeof raw === 'string' ? raw.normalize('NFC').slice(0, 200) : '');

// ── recovery codes ────────────────────────────────────────────────────────
// Written down by hand and typed back months later: no letter or digit that can be mistaken for another one (0 O, 1 I L, 2 Z, 5 S, 6 G, 8 B, U V).
const CODE_LETTERS = 'ACDEFGHJKMNPQRTVWXY3479', CODE_LENGTH = 16;
const CODE = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);

export const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');

/** The code as it was made, whatever case, spaces and dashes it was typed with, or null when this cannot be a code. */
export function readCode(raw) {
  const code = typeof raw === 'string' && raw.length <= 64 ? raw.toUpperCase().replace(/[\s\p{Pd}_.]+/gu, '') : '';
  return CODE.test(code) ? code : null;
}
/** Drawn from 23 to the power of 16 by the computer, not chosen by a person: like a session token it needs no slow hash. */
export const hashCode = (userId, code) => sha(`recovery:${userId}:${code}`);
export function sameHash(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// ── devices ───────────────────────────────────────────────────────────────
// Browsers that pretend to be others come first.
const BROWSERS = [[/\bEdg(?:e|A|iOS)?\//, 'Edge'], [/\b(?:OPR|Opera|OPT)\//, 'Opera'], [/\bSamsungBrowser\//, 'Samsung Internet'], [/\bVivaldi\//, 'Vivaldi'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'], [/\b(?:Headless)?(?:Chrome|CriOS|Chromium)\//, 'Chrome'], [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari']];
const SYSTEMS = [[/\biPhone\b/, 'iPhone'], [/\biPad\b/, 'iPad'], [/\bAndroid\b/, 'Android'], [/\bWindows\b/, 'Windows'], [/\bCrOS\b/, 'ChromeOS'], [/\bMac(?:intosh| OS X)\b/, 'Mac'], [/\bLinux\b/, 'Linux']];

/** "Edge on Windows" out of what a browser says about itself. Only these fixed words are kept, never the text it sent. */
export function deviceOf(agent) {
  const text = String(agent ?? '').slice(0, 600), find = list => list.find(([sign]) => sign.test(text))?.[1];
  const browser = find(BROWSERS), system = find(SYSTEMS);
  if (!browser && !system) return 'Unknown device';
  return system ? `${browser ?? 'A browser'} on ${system}` : browser;
}
