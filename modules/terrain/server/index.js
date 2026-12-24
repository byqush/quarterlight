// The server side of the world engine module. Nothing is decided here: every import belongs to one worker.
import { sculpt } from '../shared/sculpt.js';
import { createFirstLight } from './first-light.js';

export default {
  setup(k) {
    if (sculpt) k.provide('terrain', { sculpt });
    createFirstLight(k);
  },
};
