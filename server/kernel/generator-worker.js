// The thread that runs world templates, so a large world never stops the game for the people already playing.
// It loads the same content as the server: blocks, every module's shared part, then every module's templates.
import { parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { Registries } from '../../shared/registry.js';
import blocks from '../../shared/blocks.js';
import { WorldBuilder } from './builder.js';

const reg = new Registries();
const problems = [];
blocks(reg);
// First everything shared, then the templates: a template may use props of any module.
for (const part of ['shared', 'worlds']) {
  for (const mod of workerData.modules) {
    if (!mod[part]) continue;
    reg.setOwner(mod.id);
    try { (await import(pathToFileURL(mod[part]).href)).default(reg); }
    catch (err) { problems.push(`${mod.id}: ${err.message}`); }      // the server reports the same module and switches it off
  }
}
reg.setOwner(null);

function generate({ template, seed, size, name }) {
  const def = reg.templates.get(template);
  if (!def) throw new Error(`there is no template "${template}"${problems.length ? ` (${problems.join('; ')})` : ''}`);
  const warnings = [], w = new WorldBuilder({ reg, size, seed, name, warn: text => warnings.push(text) });
  const t0 = performance.now();
  if (typeof def.generate(w)?.then === 'function') throw new Error('generate(w) must not be async');
  const chunks = [];
  w.eachChunk((cx, cy, cz, pairs) => {
    chunks.push({ cx, cy, cz, pairs, data: Uint8Array.from(deflateRawSync(pairs)) });      // copied: a Buffer may share a larger block of memory
  });
  return { chunks, props: w.props, spawn: w.spawnPoint(), marks: w.marks, warnings, ms: performance.now() - t0 };
}

parentPort.on('message', ({ id, job }) => {
  try {
    const result = generate(job);
    parentPort.postMessage({ id, result }, result.chunks.flatMap(c => [c.pairs.buffer, c.data.buffer]));
  } catch (err) {
    parentPort.postMessage({ id, error: { message: err.message, stack: err.stack } });
  }
});
parentPort.postMessage({ ready: true });
