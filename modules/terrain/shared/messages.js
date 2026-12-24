// Schemas of the messages in ids.js. The server checks every one of them; what they mean is decided there, never in the browser.
import { MSG } from './ids.js';

const cell = { x: 'int:0..511', y: 'int:0..191', z: 'int:0..511' };
export const SCHEMA = { [MSG.set]: cell, [MSG.take]: cell, [MSG.sleep]: {} };
