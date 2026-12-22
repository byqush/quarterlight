import { createApp } from './kernel/app.js';

window.QL_READY = false;                      // travel.js sets it once the first world is on screen
const app = await createApp();
await app.boot();
