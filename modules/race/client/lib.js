// What every part in the browser gets, as `race`. index.js adds race.garage, race.drive, race.control, race.mile, race.kit and race.show: call them at run time,
// and with ?. where the thing can do without them. Owner: L14, frozen.
import { MSG, PROP, SLUG } from '../shared/ids.js';
import { Road } from '../shared/ribbon.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { builtTracks, isTrackPart, ribbonOf } from '../shared/defs/kit.js';

const STYLE_LIMIT = 4000;                    // ms; a slow style sheet must not hold up the whole platform
const EMPTY = { tracks: new Map(), road: null, problems: [] };

/** Loads client/style/<name>.css and waits until it applies. */
export function loadStyles(app, names) {
  return Promise.all(names.map(name => new Promise(done => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = app.url(`style/${name}.css`);
    link.onload = done;
    link.onerror = () => { app.log.error(`The style sheet ${name}.css could not be loaded`); done(); };
    setTimeout(done, STYLE_LIMIT);
    document.head.append(link);
  })));
}

export function createTools(app) {
  let layout = null;
  const race = {
    app, garage: {}, drive: {}, control: {}, mile: {}, kit: {}, show: {},
    /** Are we in The Chutes? */
    inChutes: () => { const w = app.store.get('world'); return !!w?.system && w.slug === SLUG; },
    /** Less movement is wanted: no shake, no widening of the picture, no rolling with the road. */
    calm: () => !!app.settings.get('camera.comfort') || app.ui.root.classList.contains('calm'),
    /** false: light stays steady. */
    flashes: () => app.settings.get('shell.flashes') !== false,
    now: () => app.net.now(),
    /** Asks the server; what it refuses is shown in its own words. Answers null then. */
    async ask(type, data = {}) { try { return await app.net.request(type, data); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); return null; } },

    /** The roads and tracks here: { tracks: Map id -> Track, road: Road or null, problems }. The same object until something changes. */
    layout() {
      if (layout) return layout;
      if (race.inChutes()) return layout = houseTracks();
      const props = app.props.all().filter(p => isTrackPart(p.type));
      if (!props.length) return layout = EMPTY;
      const ribbons = props.map(ribbonOf).filter(Boolean), { tracks, problems } = builtTracks(props);
      return layout = { tracks: new Map(tracks.map(t => [t.id, t])), road: ribbons.length ? new Road(ribbons) : null, problems };
    },
    track: id => race.layout().tracks.get(id) ?? null,
    /** The sign that starts a track here, or null on a road somebody built. */
    startOf: track => app.props.all(PROP.board).find(p => p.data.track === track.id) ?? null,

    /** What the server last said about my own run (RUN in shared/ids.js), or null. Emits 'race:run' { run, why, track } on app.bus. */
    run: null,
    /** The public states of the races in this room, see STATE in shared/ids.js. */
    races: () => Object.entries(app.store.get('state') ?? {}).filter(([key, v]) => key.startsWith('race.r.') && v).map(([, v]) => v),
    raceOf: id => app.store.get('state')?.[`race.r.${id}`] ?? null,
  };

  const forget = () => { layout = null; };
  app.bus.on('world:enter', forget, { order: -200 });
  app.bus.on('world:leave', () => { forget(); race.run = null; }, { order: 900 });
  for (const name of ['prop:add', 'prop:update', 'prop:remove']) app.bus.on(name, ({ prop }) => { if (isTrackPart(prop.type)) { forget(); queueMicrotask(forget); app.bus.emit('race:layout', {}); } }, { order: -100 });
  app.net.on(MSG.run, d => { race.run = d.race ? d : null; app.bus.emit('race:run', { run: race.run, why: d.why ?? '', track: d.track ?? '' }); });
  app.net.on(MSG.done, d => { race.run = null; app.bus.emit('race:done', d); app.bus.emit('race:run', { run: null, why: 'finish', track: d.track }); });
  return race;
}
