// The six worlds of the house, one file per world. They run without a kernel: in the generator thread, in the sketch thread and in tests.
import pictureHouse from './picture-house.js';
import roundTheClock from './round-the-clock.js';
import modelRoom from './model-room.js';
import desireLines from './desire-lines.js';
import nightBus from './night-bus.js';
import lightLibrary from './light-library.js';

export const STAGE_TEMPLATES = [pictureHouse, roundTheClock, modelRoom, desireLines, nightBus, lightLibrary];
