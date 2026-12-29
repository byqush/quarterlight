// Puts the browser side together: creates every part in a fixed order, loads the modules, signs in, connects and walks into a world.
// A part that cannot start is named on screen in plain words, so nobody ever stares at a black page.
import { Bus } from '../../shared/bus.js';
import { Registries } from '../../shared/registry.js';
import { NAME, roleAtLeast } from '../../shared/constants.js';
import { buildBlockInfo } from '../../shared/voxel.js';

const HOME = 'overglass';
const REST = 700;                 // ms the button of the last screen takes no press: the screen comes unasked, and what was meant for the game must not answer it
const BASE = new URL('../..', import.meta.url).pathname;                  // '/v/<version>/', see server/kernel/http-files.js
const PARTS = [
  // name, file, create function, and whether the game can run without it. The names of the files are written out because the server reads them here.
  ['store', () => import('./store.js'), 'createStore'], ['settings', () => import('./settings.js'), 'createSettings'], ['http', () => import('./http.js'), 'createHttp'],
  ['net', () => import('./net.js'), 'createNet'], ['engine', () => import('./engine.js'), 'createEngine'], ['audio', () => import('./audio.js'), 'createAudio', 'optional'],
  ['ui', () => import('./ui.js'), 'createUi'], ['input', () => import('./input.js'), 'createInput'], ['physics', () => import('./physics.js'), 'createPhysics'],
  ['voxels', () => import('./voxels.js'), 'createVoxels'], ['fx', () => import('./fx.js'), 'createFx', 'optional'], ['camera', () => import('./camera.js'), 'createCamera'],
  ['player', () => import('./player.js'), 'createPlayer'], ['interact', () => import('./interact.js'), 'createInteract'], ['avatars', () => import('./avatars.js'), 'createAvatars'],
  ['players', () => import('./players.js'), 'createPlayers'], ['ents', () => import('./ents.js'), 'createEnts'], ['props', () => import('./props.js'), 'createProps'],
  ['travel', () => import('./travel.js'), 'createTravel'], ['title', () => import('./title.js'), 'createTitle'], ['modules', () => import('./modules.js'), 'createModules'],
];

/** Reads the address parameters for tools and tests, see docs/SEAMS.md. */
export function readParams(search) {
  const q = new URLSearchParams(search);
  const at = (q.get('at') ?? '').split(',').map(Number), quality = q.get('q');
  return {
    auto: q.get('auto')?.trim() || null,
    world: q.get('world')?.trim() || null,
    at: at.length >= 3 && at.every(Number.isFinite) ? { x: at[0], y: at[1], z: at[2], yaw: at[3] ?? null, pitch: at[4] ?? null } : null,
    quality: /^[0-3]$/.test(quality ?? '') ? Number(quality) : null,
    hud: q.get('hud') !== '0',
    mute: q.has('mute') && q.get('mute') !== '0',
    still: q.has('still') && q.get('still') !== '0',
  };
}

function createLog(id = null) {
  const tag = id ? `[${id}]` : '[kernel]';
  return {
    info: (...a) => console.info(tag, ...a), warn: (...a) => console.warn(tag, ...a),
    error: (...a) => console.error(tag, ...a), debug: (...a) => console.debug(tag, ...a),
    child: name => createLog(name),
  };
}

/** Takes any call and any property and does nothing, so the game plays on when an ornament like sound is broken. */
function silent() {
  const nothing = new Proxy(function nothing() {}, {
    get: (_, key) => (key === 'then' || typeof key === 'symbol' ? undefined : key === 'volume' ? () => 0 : key === 'ready' ? false : key === 'ctx' ? null : nothing),
    apply: () => nothing, set: () => true,
  });
  return nothing;
}

/** Nothing behind the last screen hears, sees or says anything any more. The page can only be loaded anew. */
function silence() {
  const { app } = window;
  document.getElementById('ui')?.setAttribute('inert', '');
  if (!app || app._halted) return;
  app._halted = true;                                         // input.js and audio.js look at it
  app.audio?.ctx?.close?.().catch(() => {});
}
/**
 * Hears every key before the rest of the page, because it was there first. On the last screen the keys belong to its button, wherever the focus is after a click beside it:
 * the browser presses the button that has the focus, and here that is made up for. A key that was held before is no answer.
 */
function lastKeys(e) {
  if (!window.app?._halted) return;
  e.stopImmediatePropagation();
  const button = document.querySelector('#ql-halt button');
  if (e.repeat) e.preventDefault();
  else if (e.type === 'keydown' && (e.key === 'Enter' || e.key === ' ') && button && document.activeElement !== button) { e.preventDefault(); button.focus(); button.click(); }
}

/** The last resort: a screen made without any other part, because those may be what is broken. label null: there is nothing to press, and the text says what helps. */
function halt(title, text, label = 'Try again', run = () => location.reload()) {
  if (document.getElementById('ql-halt')) return;
  silence();
  const el = (tag, css, content) => { const e = document.createElement(tag); e.style.cssText = css; if (content) e.textContent = content; return e; };
  const box = el('div', 'position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.25rem;padding:2rem;'
    + 'background:#0d1020;color:#f5ecdd;text-align:center;font:500 1.1rem/1.5 Barlow,"Segoe UI",sans-serif');
  box.id = 'ql-halt';
  box.setAttribute('role', 'alert');
  const button = el('button', 'margin-top:.75rem;padding:.8rem 1.8rem;border:0;border-radius:3px;background:#ff7a3d;color:#0d1020;font:700 1.05rem Barlow,"Segoe UI",sans-serif;cursor:pointer', label);
  const shown = performance.now();
  button.onclick = () => { if (performance.now() - shown > REST) run(); };
  box.append(el('div', 'width:4rem;height:4px;background:#ffd27a'), el('h1', 'margin:0;max-width:22ch;font:400 2rem/1.15 Bungee,Impact,sans-serif;color:#ffd27a', title),
    el('p', 'margin:0;max-width:34rem;white-space:pre-line', text), ...(label ? [button] : []));
  document.exitPointerLock?.();
  document.body.append(box);
  if (label) button.focus();
}

/** Firefox builds one program at a time while the page stands still. With nine hundred files coming in beside that, its title stood two seconds later. */
const TITLE_FIRST = /Firefox\//.test(navigator.userAgent);
/** From here on the files of the modules may come, see page() in server/kernel/http-files.js. */
function nameFiles() {
  const rest = document.getElementById('modules');
  if (rest) document.head.append(rest.content);
}

/** Notes when a step of the start began, for tools/bench.mjs --why. */
const mark = name => performance.mark(`ql:${name}`);

export async function createApp() {
  mark('loading the kernel');
  for (const type of ['keydown', 'keyup']) window.addEventListener(type, lastKeys, true);
  const services = new Map(), told = new Set(), broken = [];
  const app = window.app = {
    id: 'kernel', owner: null, params: readParams(location.search), log: createLog(), reg: new Registries(),
    _base: BASE,
    url: path => `${BASE}client/${String(path).replace(/^\/+/, '')}`,
    provide(name, api) {
      if (services.has(name)) throw new Error(`The service "${name}" is already provided.`);
      services.set(name, api);
    },
    tryUse: name => services.get(name) ?? null,
    use(name) {
      const api = services.get(name);
      if (!api) throw new Error(`Nobody provides the service "${name}". Is its module in "requires" and running?`);
      return api;
    },
    _halt: halt, _halted: false, _early: [],
    /** One line per distinct mistake: a failing frame handler would otherwise write sixty a second. */
    _report(owner, err, where = '') {
      const id = owner ?? 'kernel', text = `${where ? `${where}: ` : ''}${err?.message ?? err}`, key = `${id}|${text}`;
      if (told.has(key) || told.size > 500) return;
      told.add(key);
      console.error(`[${id}] ${where || 'error'}`, err);
      tellServer(app, { module: id, where: String(where).slice(0, 200), message: String(err?.message ?? err).slice(0, 400), stack: String(err?.stack ?? '').slice(0, 1600) });
    },
  };
  app.bus = new Bus((err, evt, owner) => app._report(owner, err, `event "${evt}"`));
  window.addEventListener('error', ev => { if (ev.error) app._report(ownerOf(ev.error, ev.filename), ev.error, 'page'); });
  window.addEventListener('unhandledrejection', ev => app._report(ownerOf(ev.reason), ev.reason, 'promise'));

  const fill = import('../../shared/blocks.js');
  const files = await Promise.allSettled(PARTS.map(([, load]) => load()));
  try { (await fill).default(app.reg); } catch (err) { broken.push(['blocks.js', err]); }

  if (!TITLE_FIRST || app.params.auto) nameFiles();
  mark('building the kernel');
  PARTS.forEach(([name, , create, optional], i) => {
    if (name === 'title' && app.params.auto) optional = true;
    if (broken.length) return;                                // later parts may lean on the missing one and would only repeat its failure
    try {
      if (files[i].status === 'rejected') throw files[i].reason;
      app[name] = files[i].value[create](app);
      if (!app[name]) throw new Error(`${create} returned nothing`);
    } catch (err) {
      app._report('kernel', err, `${name}.js`);
      if (optional) app[name] = silent(); else broken.push([`${name}.js`, err]);
    }
  });
  app.boot = () => boot(app, broken);
  return app;
}

/** Finds the module whose file an error comes from, by its address in the stack. */
const ownerOf = (err, file = '') => /\/modules\/([\w-]+)\//.exec(`${file} ${err?.stack ?? ''}`)?.[1] ?? 'kernel';

/** Best effort: a mistake while reporting a mistake must stay quiet. Those from before the connection wait for it. */
function tellServer(app, entry) {
  if (app._early === null) return;
  if (app.net?.online) app.net.request('client.error', entry).catch(err => { if (!err.offline) app._early = null; });      // this server does not collect them
  else app._early.push(entry);
}

async function signIn(app, boot) {
  const { auto } = app.params;
  if (!auto) return app.title._run(boot);
  // Any page can send a browser here. Whoever is signed in stays who they are: a new name would take a guest away for good.
  if (boot.me) return undefined;
  const { me } = await app.http.post('/api/guest', { name: auto, another: true });
  app.store.set('me', me);
  return undefined;
}

async function boot(app, broken) {
  if (broken.length) {
    halt(`${NAME.toUpperCase()} COULD NOT START`, `A part of the game is missing or broken.\n${broken.map(([file, err]) => `${file}: ${err?.message ?? err}`).join('\n')}`);
    return;
  }
  let step;
  const next = name => { step = name; mark(name); };
  try {
    next('reaching the server');
    const hello = await app.http.get('/api/boot');
    if (hello.me) app.store.set('me', hello.me);
    next('starting the picture');
    await app.engine._start();
    if (app.params.quality !== null) app.engine.quality.set(app.params.quality);
    // The title needs nothing of the modules, so it does not wait for them: they come while somebody reads it and types a name.
    const signedIn = app.params.auto ? null : signIn(app, hello);
    signedIn?.catch(() => {});                                // the await below hears of it; until then it must not count as nobody's mistake
    if (TITLE_FIRST && signedIn) { next('lighting the title'); await Promise.race([app.title._lit(), signedIn]); nameFiles(); }
    next('loading the modules');
    await app.modules._load(hello.modules);
    app.blockInfo = buildBlockInfo(app.reg);
    app.voxels._setInfo(app.blockInfo);
    next('starting the modules');
    await app.modules._setup();
    await app.modules._start();
    const { _settings: panel } = app.ui;
    if (panel.isOpen) { panel.close(); panel.open(); }        // opened over the title already: now those of the modules are in it as well
    next('signing in');
    await (signedIn ?? signIn(app, hello));
    next('connecting');
    await app.net._connect();
    for (const entry of app._early?.splice(0) ?? []) tellServer(app, entry);
    next('travelling');
    await arrive(app);
    app.bus.emit('ready', {});
    tellHouse(app);
  } catch (err) {
    app.log.error(`Stopped while ${step}`, err);
    halt('THE LIGHTS DID NOT COME ON', `${err?.message ?? err}\n(It happened while ${step}.)`);
  }
}

/** A part that did not start leaves an empty hall. Those who look after the place hear which one it is; to everybody else it would say nothing. */
function tellHouse(app) {
  if (!roleAtLeast(app.store.get('me')?.role, 'mod')) return;
  const names = app.modules.all().filter(m => m.failed).map(m => `"${m.title}"`), n = names.length;
  if (!n) return;
  const list = n > 3 ? `${names.slice(0, 2).join(', ')} and ${n - 2} more parts` : new Intl.ListFormat('en').format(names);
  app.ui.toast(`${list} did not start on this page. The window of the server says more.`);
}

/** Into the world of the address, to the spot where this player was last, or into the city. A door that has closed meanwhile leads to the city, and one sentence says so. */
async function arrive(app) {
  const { auto, world: linked, at: spot } = app.params;
  const { world, name, at, yaw, pitch, instance } = (auto ? null : app.title._goal()) ?? { world: linked ?? HOME, at: spot && [spot.x, spot.y, spot.z], yaw: spot?.yaw, pitch: spot?.pitch };
  try { await app.travel.to(world, { at, yaw, pitch, instance }); } catch (err) {
    if (world === HOME) throw err;
    await app.travel.home();
    const door = name ?? 'The world of your link', closed = /does not exist/.test(err.message) ? `${door} is gone. You are in the city now.` : `${door} did not open, so you are in the city now. ${err.message}`;
    app.ui.toast(closed, { kind: 'warn', instead: err.message });
  }
  if (!linked || auto) return;
  // The link has done its work. Left in the address, it would win over the place where somebody presses F5.
  const rest = new URLSearchParams(location.search);
  for (const key of ['world', 'at']) rest.delete(key);
  history.replaceState(null, '', location.pathname + (rest.size ? `?${rest}` : ''));
}
