// The one HTTP server: JSON API, sign-in, static files. No page of another site can change anything through it or read its answers, and nothing outside
// the public folders can be read.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { hostname, networkInterfaces } from 'node:os';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { extname, join, sep } from 'node:path';
import { NAME, PROTOCOL, ROLES, VERSION, roleAtLeast } from '../../shared/constants.js';
import { check } from '../../shared/schema.js';
import { createFiles } from './http-files.js';

const BODY_LIMIT = 64 * 1024;
const DEFAULT_RATE = [300, 60];
const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.glsl': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)',
};

const TEXT = /^(?:text\/|application\/json|image\/svg)/, WORTH_BYTES = 1400;        // below that it fits into one packet anyway
const FOR_GOOD = 'public, max-age=31536000, immutable';                            // only for addresses with a version, see http-files.js
const pack = promisify(gzip);

const plainAddress = a => String(a ?? '').replace(/^::ffff:/, '').replace(/%.*$/, '');
const ownAddresses = () => Object.values(networkInterfaces()).flat().map(i => plainAddress(i.address));
/** Somebody who sits at the computer this server runs on: loopback, or one of its own addresses. */
export const isThisComputer = ip => LOOPBACK.has(plainAddress(ip)) || ownAddresses().includes(plainAddress(ip));

/** Many tunnels and proxies add one of these. Whoever comes through such a one does not sit here, although the connection begins on this computer.
 *  One that adds none of them still looks like this computer, see SECURITY.md. */
const PASSED_ON = ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'x-real-ip', 'cf-connecting-ip'];
const addressOf = req => (PASSED_ON.some(h => req.headers[h]) ? 'a proxy' : plainAddress(req.socket.remoteAddress));

/** One segment of a file path: plain names only. This refuses dotfiles, "..", backslashes, streams, short names and trailing dots of Windows. */
const SEGMENT = /^[A-Za-z0-9_@](?:[A-Za-z0-9_.@+-]*[A-Za-z0-9_@+-])?$/;
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i;
const safeSegment = s => SEGMENT.test(s) && !DEVICE.test(s) && s.toLowerCase() !== 'server';

/** Token buckets: `count` calls at once, refilled over `seconds`. */
class Limiter {
  constructor(now, count, seconds) { this.now = now; this.count = count; this.perMs = count / (seconds * 1000); this.map = new Map(); }
  take(key) {
    const t = this.now(), e = this.map.get(key) ?? { left: this.count, at: t };
    e.left = Math.min(this.count, e.left + (t - e.at) * this.perMs);
    e.at = t;
    if (this.map.size > 5000) for (const [k, v] of this.map) if (v.left + (t - v.at) * this.perMs >= this.count) this.map.delete(k);
    this.map.set(key, e);
    if (e.left < 1) return false;
    e.left--;
    return true;
  }
}

/** Query texts become numbers and booleans where the schema asks for them. */
function typedQuery(schema, query) {
  const out = { ...query };
  for (const [key, rule] of Object.entries(schema)) {
    if (typeof rule !== 'string' || !(key in out)) continue;
    if (/^(int|num)\b/.test(rule) && out[key].trim() !== '') out[key] = Number(out[key]);
    else if (/^bool\b/.test(rule) && /^(true|false)$/.test(out[key])) out[key] = out[key] === 'true';
  }
  return out;
}

export function createHttp(kernel) {
  const { config, log, metrics, users, fail } = kernel, root = config.root;
  const packages = Object.keys(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies ?? {}).filter(name => name !== 'ws');
  const vendor = new Set(packages);

  // ── who may talk to us ──────────────────────────────────────────────────
  let hostNames = new Set(LOOPBACK), hostNamesAt = 0;
  function knownHosts() {
    if (LOOPBACK.has(config.host) || kernel.now() - hostNamesAt < 10000) return hostNames;
    const name = hostname().toLowerCase();              // addresses change when a laptop joins another network, so look again now and then
    hostNames = new Set([...LOOPBACK, name, `${name}.local`, ...ownAddresses()]);
    hostNamesAt = kernel.now();
    return hostNames;
  }
  /** Another site can point its own domain at this computer (DNS rebinding); the Host header gives that away. */
  function hostAllowed(req) {
    const m = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::\d{1,5})?$/i.exec(req.headers.host ?? '');
    return !!m && knownHosts().has(m[1].toLowerCase().replace(/^\[|\]$/g, ''));
  }
  /** Browsers name the page a request comes from. Towards an address in the network, over plain http, a picture or a blind fetch of another site may name
   *  nothing: it is let through, without the cookie and with an answer that page cannot read. Tools without a browser name nothing either. */
  function originAllowed(req) {
    const { origin, host } = req.headers, site = req.headers['sec-fetch-site'];
    if (origin !== undefined) return origin.toLowerCase() === `http://${host}`.toLowerCase();
    return site === undefined || site === 'same-origin' || site === 'none';
  }

  // ── answers ─────────────────────────────────────────────────────────────
  function send(req, res, status, body, headers = {}) {
    if (res.headersSent || res.destroyed) return;
    res.writeHead(status, { ...headers, 'Content-Length': Buffer.byteLength(body) });
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  const json = (req, res, status, value) =>
    send(req, res, status, JSON.stringify(value ?? {}), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });

  function readBody(req) {
    return new Promise((done, stop) => {
      const type = req.headers['content-type'] ?? '';
      const tooLarge = () => { req.resume(); stop(Object.assign(new Error('That is too large to send.'), { expose: true, status: 413, hangUp: true })); };
      if (Number(req.headers['content-length']) > BODY_LIMIT) return tooLarge();
      const parts = [];
      let size = 0;
      req.on('data', part => {
        size += part.length;
        if (size > BODY_LIMIT) { req.removeAllListeners('data'); tooLarge(); } else parts.push(part);
      });
      req.on('error', stop);
      req.on('end', () => {
        if (!size) return done({});
        if (!/^application\/json\b/i.test(type)) return stop(Object.assign(new Error('Send JSON with the content type application/json.'), { expose: true, status: 415 }));
        try { done(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { stop(Object.assign(new Error('That is not valid JSON.'), { expose: true, status: 400 })); }
      });
    });
  }

  // ── routes ──────────────────────────────────────────────────────────────
  const routes = [];
  function add(method, path, opts, fn) {
    const { role = null, schema = null, rate = DEFAULT_RATE } = opts ?? {};
    if (!['GET', 'POST', 'DELETE'].includes(method)) throw new Error(`http.route: method must be GET, POST or DELETE, got "${method}"`);
    if (role !== null && !ROLES.includes(role)) throw new Error(`http.route ${path}: unknown role "${role}"`);
    if (routes.some(r => r.method === method && r.path === path)) throw new Error(`http.route: ${method} ${path} exists already`);
    const parts = path.split('/').slice(1);
    // Routes with fixed words win over routes with parameters.
    routes.push({ method, path, parts, fixed: parts.filter(p => p[0] !== ':').length, role, schema, fn, owner: kernel.owner, limiter: new Limiter(kernel.now, ...rate) });
    routes.sort((a, b) => b.fixed - a.fixed);
  }
  function match(route, parts) {
    if (route.parts.length !== parts.length) return null;
    const params = {};
    for (let i = 0; i < parts.length; i++) {
      const want = route.parts[i];
      if (want[0] === ':') { if (!parts[i]) return null; params[want.slice(1)] = parts[i]; } else if (want !== parts[i]) return null;
    }
    return params;
  }

  async function answer(req, res, route, params, search) {
    const session = users._fromRequest(req), user = session?.user ?? null, ip = addressOf(req);
    if (!kernel.modules._active(route.owner)) fail('This part of Quarterlight is switched off right now.', 503);
    // Open routes count per address: a new session must not bring a new allowance.
    if (!route.limiter.take(route.role && user ? user.id : ip)) { res.setHeader('Retry-After', '5'); fail('That was a little too fast. Wait a moment and try again.', 429); }
    if (route.role && !user) fail('Please sign in first.', 401);
    if (route.role && !roleAtLeast(user.role, route.role)) fail('You are not allowed to do that.', 403);

    let query = Object.fromEntries(new URLSearchParams(search)), body = {};
    const read = req.method === 'GET' || req.method === 'HEAD';
    const given = read ? typedQuery(route.schema ?? {}, query) : await readBody(req), result = check(route.schema ?? {}, given);
    if (!result.ok) fail(`${result.error[0].toUpperCase()}${result.error.slice(1)}.`);
    if (!read) body = result.value; else if (route.schema) query = result.value;
    let value;
    try { value = await route.fn({ user, session: session?.sessionId ?? null, params, query, body, req, res, ip }); } catch (err) {
      if (!err?.expose) { kernel.modules._fail(route.owner, err, `${route.method} ${route.path}`); err = Object.assign(new Error('failed'), { reported: true }); }
      throw err;
    }
    if (!res.headersSent && !res.writableEnded) json(req, res, 200, value);
  }

  // ── files ───────────────────────────────────────────────────────────────
  /** Maps a decoded path to [folder it must stay in, path inside it, long cache], or null when it is not public. */
  function publicFile(parts) {
    if (!parts.every(safeSegment)) return null;
    const [area, ...rest] = parts;
    if (area === 'client' && rest.length) return [join(root, 'client'), rest, false];
    if (area === 'shared' && rest.length) return [join(root, 'shared'), rest, false];
    if (area === 'modules' && rest.length > 2 && (rest[1] === 'client' || rest[1] === 'shared')) return [join(config.modulesDir, rest[0], rest[1]), rest.slice(2), false];
    if (area === 'vendor') {
      const cut = rest[0]?.[0] === '@' ? 2 : 1, name = rest.slice(0, cut).join('/');
      if (rest.length > cut && vendor.has(name)) return [join(root, 'node_modules', name), rest.slice(cut), true];
    }
    return null;
  }

  // Guests get text files compressed, each packed once per version. This computer itself gains nothing from it.
  const packed = new Map();              // address -> { tag, body: Promise<Buffer> }
  function packedFile(path, tag, data) {
    let p = packed.get(path);
    if (p?.tag !== tag) {
      packed.set(path, p = { tag, body: pack(data, { level: 7 }) });
      p.body.catch(() => packed.delete(path));
    }
    return p.body;
  }
  const wantsPacked = (req, type, size) => size >= WORTH_BYTES && TEXT.test(type) && !LOOPBACK.has(plainAddress(req.socket.remoteAddress))
    && /\bgzip\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))/.test(req.headers['accept-encoding'] ?? '');

  const files = createFiles({ publicFile, modules: () => kernel.modules._boot() });

  /** The page may contain one inline script: the import map. Its exact text is allowed through its hash. */
  function mapHash(html) {
    const maps = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, attrs]) => /\btype\s*=\s*["']?importmap/i.test(attrs));
    return maps.map(([, , text]) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`).join(' ');
  }
  const policy = (host, scripts = '') => [
    "default-src 'self'", `script-src 'self'${scripts && ` ${scripts}`}`, "worker-src 'self' blob:", "style-src 'self'", "style-src-attr 'unsafe-inline'", "img-src 'self' data: blob:",
    "font-src 'self'", "media-src 'self' blob:", `connect-src 'self' ws://${host}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');

  /** Sends a file, packed for guests, or only the word that the browser has it already. */
  async function sendFile(req, res, { path, type, tag, cache, size, load }) {
    const small = wantsPacked(req, type, size), etag = `"${tag}${small ? '-gz' : ''}"`;
    const headers = { ETag: etag, 'Cache-Control': cache, 'Content-Type': type, ...(TEXT.test(type) && { Vary: 'Accept-Encoding' }) };
    const known = String(req.headers['if-none-match'] ?? '').split(',').some(t => t.trim().replace(/^W\//, '') === etag);
    if (known) { res.writeHead(304, headers); res.end(); return; }
    let data = await load();
    if (small) { data = await packedFile(path, tag, data); headers['Content-Encoding'] = 'gzip'; }
    send(req, res, 200, data, headers);
  }
  const typeOf = path => MIME[extname(path).toLowerCase()] ?? 'application/octet-stream';

  async function servePage(req, res) {
    const html = await files.page() ?? fail('That does not exist here.', 404);
    res.setHeader('Content-Security-Policy', policy(req.headers.host, mapHash(html)));
    const tag = createHash('sha256').update(html).digest('hex').slice(0, 16);
    return sendFile(req, res, { path: '/', type: MIME['.html'], tag, cache: 'no-cache', size: Buffer.byteLength(html), load: () => Buffer.from(html) });
  }

  async function serveFile(req, res, parts) {
    if (parts.length === 1 && parts[0] === '') return servePage(req, res);
    const versioned = parts[0] === 'v' && parts.length > 2;
    if (versioned) {
      const [, version, ...rest] = parts, path = `/${rest.join('/')}`, file = files.find(version, path);
      if (file) return sendFile(req, res, { path, type: typeOf(path), tag: file.sum.slice(0, 16), cache: FOR_GOOD, size: file.data.length, load: () => file.data });
      parts = rest;                      // a page from before an update, or a file no version knows: it gets what is there now, and may not keep it unasked
    }
    const [folder, inside, longCache] = publicFile(parts) ?? fail('That does not exist here.', 404);
    const missing = err => { if (['ENOENT', 'ENOTDIR', 'ENAMETOOLONG', 'EISDIR'].includes(err.code)) fail('That does not exist here.', 404); throw err; };
    const asked = join(folder, ...inside);
    const [base, file, info] = await Promise.all([realpath(folder), realpath(asked), stat(asked)]).catch(missing);
    if (!info.isFile() || !file.startsWith(base + sep)) fail('That does not exist here.', 404);
    const tag = `${info.size.toString(36)}-${Math.floor(info.mtimeMs * 1000).toString(36)}`;
    return sendFile(req, res, { path: file, type: typeOf(file), tag, cache: longCache && !versioned ? 'public, max-age=604800' : 'no-cache', size: info.size, load: () => readFile(file) });
  }

  // ── one request ─────────────────────────────────────────────────────────
  async function handle(req, res) {
    for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
    if (!hostAllowed(req)) return send(req, res, 403, 'This server does not answer to that name.', { 'Content-Type': 'text/plain; charset=utf-8' });
    res.setHeader('Content-Security-Policy', policy(req.headers.host));

    const [rawPath, search = ''] = req.url.split(/\?(.*)/s, 2);
    let path;
    try { path = decodeURIComponent(rawPath); } catch { fail('There is nothing at that address.'); }
    if (path[0] !== '/') fail('There is nothing at that address.');
    const parts = path.split('/').slice(1), read = req.method === 'GET' || req.method === 'HEAD';
    if ((!read || parts[0] === 'api') && !originAllowed(req)) fail('This request came from another site and was refused.', 403);

    const wanted = req.method === 'HEAD' ? 'GET' : req.method, allowed = new Set();
    for (const route of routes) {
      const params = match(route, parts);
      if (!params) continue;
      if (route.method === wanted) return metrics.time('http.api', () => answer(req, res, route, params, search));
      allowed.add(route.method);
    }
    if (allowed.size || !read) { res.setHeader('Allow', [...allowed].join(', ') || 'GET, HEAD'); fail('That does not work this way.', allowed.size ? 405 : 404); }
    if (parts[0] === 'api') fail('That does not exist here.', 404);
    return metrics.time('http.file', () => serveFile(req, res, parts));
  }

  function refuse(req, res, err) {
    if (err.code === 'ECONNRESET' || req.destroyed && !req.complete) return;       // the browser went away
    if (err.hangUp) res.setHeader('Connection', 'close');
    if (err.expose) return json(req, res, err.status ?? 400, { ...err.more, error: err.message });          // more: what a page needs to offer a way on, see users.js
    metrics.count('http.errors');
    if (!err.reported) log.error(`${req.method} ${req.url.split('?')[0]}:`, err);
    if (res.headersSent) res.destroy(); else json(req, res, 500, { error: 'The server stumbled over that. Try again in a moment.' });
  }

  const server = createServer({ requestTimeout: 30000, headersTimeout: 15000, maxHeaderSize: 16384 }, (req, res) => {
    metrics.count('http.requests');
    handle(req, res).catch(err => refuse(req, res, err)).catch(err => { log.error('http:', err); res.destroy(); });
  });
  server.on('clientError', (err, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });

  // ── the kernel's own routes ─────────────────────────────────────────────
  const welcome = (c, user, opts) => { users._startSession(c.req, c.res, user, opts); return { me: users._me(user) }; };
  const signIn = (path, rate, schema, find) => add('POST', path, { rate, schema }, async c => welcome(c, await find(c)));
  const NAME_RULE = 'string:0..200', PASSWORD_RULE = 'json:0..1000';     // json keeps every space of a password; users.js checks both and explains itself

  add('GET', '/api/boot', {}, c => {
    if (c.user) users._renewSession(c.req, c.res);
    const back = c.user ? null : users._wentBack();
    return { server: { name: NAME, version: VERSION, protocol: PROTOCOL }, me: c.user && users._me(c.user), modules: kernel.modules._boot(), ...(back && { back }) };
  });
  /** A guest who types their own name means themselves. A new person of that name would leave the old one behind for good, with coins, things and worlds: nobody signs in without a password. */
  const isMyName = c => !!c.user?.guest && users._isNameOf(c.user, c.body.name);
  add('POST', '/api/guest', { rate: [240, 60], schema: { name: NAME_RULE, another: 'bool?' } }, async c => {
    if (c.body.another || !isMyName(c)) return welcome(c, users._guest(c.body.name, c.ip, c.body.another));
    users._renewSession(c.req, c.res);             // the session stays: with a new one, an answer that gets lost on the way would lock the guest out for good
    return { me: users._me(c.user) };
  });
  signIn('/api/signup', [30, 60], { name: NAME_RULE, password: PASSWORD_RULE }, c => (isMyName(c) ? users._claim(c.user, c.body.password, c.ip) : users._signup(c.body.name, c.body.password, c.ip)));
  add('POST', '/api/login', { rate: [60, 60], schema: { name: NAME_RULE, password: PASSWORD_RULE } }, async c => {
    const { user, recovered } = await users._enter(c.body.name, c.body.password, c.ip);
    return welcome(c, user, { recovered });
  });
  signIn('/api/claim', [30, 60], { password: PASSWORD_RULE }, c => users._claim(c.user ?? fail('Please sign in first.', 401), c.body.password, c.ip));
  add('POST', '/api/logout', {}, c => { users._endSession(c.req, c.res); return { me: null }; });

  // The own account. users.js checks passwords, with the same brakes as signing in.
  const own = (method, path, schema, fn) => add(method, path, { role: 'guest', rate: [60, 60], schema }, fn);
  own('GET', '/api/account', null, c => users._account(c.user, c.session));
  own('POST', '/api/account/password', { current: `${PASSWORD_RULE}?`, next: PASSWORD_RULE }, async c => {
    await users._changePassword(c.user, c.session, c.body.current, c.body.next, c.ip);
    return users._account(c.user, c.session);
  });
  own('POST', '/api/account/recovery', { password: PASSWORD_RULE }, async c => ({ code: await users._printCode(c.user, c.session, c.body.password, c.ip) }));
  own('POST', '/api/account/signout', { id: 'id?', others: 'bool?' }, c => {
    users._endDevice(c.user, c.session, c.body);
    return users._account(c.user, c.session);
  });
  own('POST', '/api/account/delete', { name: NAME_RULE, password: `${PASSWORD_RULE}?` }, async c => {
    await users._leaveForGood(c.user, c.session, c.body, c.ip);
    users._endSession(c.req, c.res);                 // the session is gone already, this takes the cookie back
    return { me: null };
  });

  add('GET', '/healthz', {}, () => ({ ok: true, name: NAME, version: VERSION }));
  add('GET', '/metrics', {}, c => {
    if (!LOOPBACK.has(c.ip) && c.user?.role !== 'admin') fail('You are not allowed to do that.', 403);
    return { ...metrics.snapshot(), online: users.online().length, modules: kernel.modules.list() };
  });

  return {
    route(method, path, opts, fn) {
      if (!/^\/api\/[\w:/.-]+$/.test(path)) throw new Error(`http.route: the path must start with "/api/", got "${path}"`);
      add(method, path, opts, fn);
    },
    _server: server,
    _allowed: req => hostAllowed(req) && originAllowed(req),
    _listen: () => new Promise((done, stop) => {
      const failed = err => stop(err.code === 'EADDRINUSE'
        ? new Error(`Port ${config.port} is already in use. Quarterlight may already be running; otherwise choose another one with --port.`) : err);
      server.once('error', failed);
      server.listen(config.port, config.host, () => {
        server.off('error', failed);
        server.on('error', err => log.error('http:', err));
        config.port = server.address().port;
        void files.page().catch(err => log.error('the page:', err));      // reads all files once, so the first visitor does not wait for that
        done();
      });
    }),
    _close: () => new Promise(done => {
      if (!server.listening) return done();
      server.close(() => done());
      server.closeAllConnections();
    }),
  };
}
