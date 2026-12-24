import { shutChute } from './nerve/world.js';
import { repairShop } from './memory/world.js';
import { unfinished } from './craft/world.js';
import { answer } from './finale/world.js';

export default function (reg) { reg.templates.addAll([shutChute, repairShop, unfinished, answer]); }
