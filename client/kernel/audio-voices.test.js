// In which order sounds are made, and that none is silent because nobody thought of it.
//   node tools/test.mjs client/kernel/audio-voices.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoices } from './audio-voices.js';

const wait = ms => new Promise(go => setTimeout(go, ms));
const until = async fn => { for (let i = 0; i < 400; i++) { if (fn()) return; await wait(5); } assert.ok(fn(), 'did not happen in time'); };

/** Just enough of a sound card to bake on: every buffer is a short tone. */
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
const buffer = (channels, length, sampleRate) => {
  const data = Array.from({ length: channels }, () => new Float32Array(length));
  return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: c => data[c], copyToChannel(from, c) { data[c].set(from); } };
};
const node = more => { const n = { gain: param(), connect: to => to, disconnect() {}, ...more }; return n; };
globalThis.OfflineAudioContext = class {
  constructor(channels, length, rate) { Object.assign(this, { channels, length, rate, destination: node() }); }
  createGain() { return node(); }
  async startRendering() { const b = buffer(this.channels, this.length, this.rate); b.getChannelData(0).fill(0.5); return b; }
};

/** Voices on that card. made: the ids in the order in which they were made, once per take. heard: how many sounds were started. */
function setup(defs) {
  const made = [], heard = [], table = new Map();
  const add = (id, more = {}) => table.set(id, { id, module: 'test', bus: 'sfx', seconds: 0.05, make() { made.push(id); }, ...more });
  for (const d of defs) add(...[d].flat());
  const app = { engine: { onUpdate() {} }, log: { error(...a) { throw new Error(a.join(' ')); }, warn() {} } };
  const voices = createVoices(app, { get: id => table.get(id) ?? null, all: () => [...table.values()] }, () => {});
  const ctx = { sampleRate: 8000, currentTime: 0, createBuffer: buffer, createGain: () => node(), createBufferSource: () => node({ playbackRate: param(), start() { heard.push(1); }, stop() {} }) };
  return { add, made, heard, voices, open: () => voices.open(ctx, { sfx: node(), ui: node(), ambience: node() }) };
}

test('what is heard on the way into the city is made first, then the others in their order; the ambience waits until it is needed', async () => {
  const t = setup(['a', ['wind', { bus: 'ambience' }], 'b', ['arrive', { soon: true }], ['murmur', { soon: true, bus: 'ambience' }], ['live', { seconds: undefined }]]);
  await t.open();
  assert.deepEqual(t.made, ['arrive', 'murmur', 'a', 'b']);
});

test('somebody clicks on the title while the modules are still bringing their sounds: those are made as well, and the urgent ones do not queue', async () => {
  const t = setup(['a', 'b', 'c']), done = t.open();
  await until(() => t.made.length === 1);
  t.add('late'); t.add('arrive', { soon: true });
  await done;
  assert.deepEqual(t.made, ['a', 'arrive', 'b', 'c', 'late']);
});

test('what is asked for before its turn is made at once and heard, and not made a second time', async () => {
  const t = setup(['a', 'b', 'c', ['wind', { bus: 'ambience' }]]), done = t.open();
  t.voices.play('c'); t.voices.play('wind');
  assert.deepEqual(t.made, ['c', 'wind'], 'in the same moment');
  await until(() => t.heard.length === 2);
  await done;
  assert.deepEqual(t.made, ['c', 'wind', 'a', 'b']);
  assert.equal(t.voices.stats().late, 0);
});

test('a sound with several takes is made in portions while nobody waits for it, and in one go when somebody does', async () => {
  const t = setup([['steps', { variants: 3 }], ['now', { variants: 3 }]]), done = t.open();
  await until(() => t.made.length > 0);
  assert.deepEqual(t.made, ['steps'], 'one take, then the page has its turn');
  t.voices.play('now');
  assert.deepEqual(t.made, ['steps', 'now', 'now', 'now']);
  await done;
  assert.equal(t.made.filter(id => id === 'steps').length, 3);
});
