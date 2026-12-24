// The machine below the Glass, loose change, the coinway, the hatch, the lever and Underglass. Owner: W12.5.
import { createChange } from './below/change.js';
import { createCoinway } from './below/coinway.js';
import { createThings } from './below/things.js';
import { createMachine } from './machine.js';

export function create(hub) {
  createMachine(hub);
  createCoinway(hub);
  createThings(hub, createChange(hub));
  return {};
}
