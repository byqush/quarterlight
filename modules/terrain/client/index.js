// The browser side of the world engine module. Nothing is decided here: every import belongs to one worker.
import { sculpt } from '../shared/sculpt.js';
import { createGround } from './ground.js';
import { createFirstLight } from './first-light.js';

const STYLES = ['ground', 'first-light'], parts = [];

export default {
  setup(app) {
    for (const name of STYLES) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: app.url(`style/${name}.css`) }));
    if (sculpt) app.provide('terrain', { sculpt });
    parts.push(createGround(app), createFirstLight(app));
  },
  start() { for (const part of parts) part?.start?.(); },
};
