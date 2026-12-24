// What every part of this module needs in the browser. Owner: L08.

const STYLE_LIMIT = 4000;                // ms; a slow style sheet must not hold up the platform

/** Loads style sheets from client/styles and waits until they apply. */
export function loadStyles(app, names) {
  return Promise.all(names.map(name => new Promise(done => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = app.url(`styles/${name}.css`);
    link.onload = done;
    link.onerror = () => { app.log.error(`The style sheet ${name}.css could not be loaded`); done(); };
    setTimeout(done, STYLE_LIMIT);
    document.head.append(link);
  })));
}

export function createKit(app) {
  /** Runs fn now that the line is up, and again every time it comes back. Ask the server for your state in here. */
  function whenOnline(fn) {
    const run = () => { Promise.resolve().then(fn).catch(err => app.log.warn('Asking the server again later:', err.message)); };
    app.bus.on('ready', run);
    app.bus.on('net:back', run);
  }
  return { whenOnline, me: () => app.store.get('me')?.id ?? null };
}
