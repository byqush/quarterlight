import { createEngine } from './engine.js';
import { createWho } from './who.js';
import { createKits } from './kits.js';
import { circuits } from './circuits.js';
import { wiring } from './wiring.js';
import { triggers } from './triggers.js';
import { answers } from './answers.js';
import { movers } from './movers.js';
import { rules } from './rules.js';

let engine = null;

export default {
  setup(k) {
    engine = createEngine(k);
    /** What every part gets: the engine, questions about people, the ready kits, and the rules of games once they exist. */
    const tools = { engine, who: createWho(k), kits: createKits(k), rules: null };
    tools.rules = rules(k, tools);
    circuits(k, tools);
    wiring(k, tools);
    triggers(k, tools);
    answers(k, tools);
    movers(k, tools);
    k.provide('logic', { gadget: engine.gadget, fire: engine.fire, feed: engine.feed, busy: tools.rules.busy });
  },
  start() { engine.start(); },
};
