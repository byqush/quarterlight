// The browser side of the atmosphere squad. core.js holds what several parts need, every other import belongs to one worker.
import { createCore } from './core.js';
import { setupSky } from './sky/index.js';
import { setupPhoto } from './photo/index.js';
import { setupWeather } from './weather/index.js';
import { setupWater } from './water/index.js';
import { setupSpectacle } from './spectacle/index.js';
import { setupContact } from './contact/index.js';

const STYLES = ['core', 'sky', 'photo', 'spectacle'];

export default {
  setup(app) {
    for (const name of STYLES) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: app.url(`style/${name}.css`) }));
    const a = createCore(app), { parts } = a;
    parts.sky = setupSky(app, a);
    parts.photo = setupPhoto(app, a);
    parts.weather = setupWeather(app, a);
    parts.water = setupWater(app, a);
    parts.spectacle = setupSpectacle(app, a);
    parts.contact = setupContact(app, a);

    app.provide('atmos', {
      /** The skies to choose from: [{ id, title, line, env }] */
      skies: () => app.reg.kind('skies').all(),
      /** Puts the sky editor into an element. onChange(patch) comes with every change, patch is a part of an Env. Returns what takes it away again. */
      skyEditor: (el, env, onChange) => parts.sky.editor(el, env, onChange),
      /** Opens the editor for the world you are in, for whoever may change it. */
      paintSky: () => parts.sky.open(),
      /** Starts photo mode, or ends it. */
      photo: () => parts.photo.toggle(),
      /** What falls right now where the player stands: { kind, amount 0..1, roof 0..1 } */
      weather: () => parts.weather.here(),
      /** A ring on the water at a point, for boats and things that fall in. Does nothing where there is no water. */
      ripple: (x, z, strength) => parts.water.ripple(x, z, strength),
    });
  },
};
