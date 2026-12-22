// Turns a template into a world, in one worker thread with a queue. The thread starts with the first job and goes away when it has been idle.
import { Worker } from 'node:worker_threads';

const JOB_LIMIT_MS = 60000;              // a template that runs longer than this hangs
const IDLE_MS = 60000;

/** files: () => [{ id, shared, worlds }], asked when the thread starts. */
export function createGenerator({ log, files }) {
  const queue = [];                      // waiting jobs, the first one is running: { job, resolve, reject }
  let worker = null, ready = false, busy = false, timer = 0, nextId = 1, closed = false;

  function start() {
    ready = false;
    const line = worker = new Worker(new URL('./generator-worker.js', import.meta.url), { workerData: { modules: files() }, execArgv: ['--disable-warning=ExperimentalWarning'] });
    line.on('message', m => { if (line === worker) receive(m); });
    line.on('error', err => { if (line === worker) broke(err); });
    line.on('exit', code => { if (line === worker) broke(new Error(`the generator thread ended with code ${code}`)); });
  }
  function stop() {
    const line = worker;
    worker = null; ready = false; busy = false;
    clearTimeout(timer);
    return line?.terminate();
  }

  function next() {
    clearTimeout(timer);
    if (closed || busy) return;
    if (!queue.length) {
      worker?.unref();                   // an idle thread must not keep the process alive, a working one must
      timer = setTimeout(stop, IDLE_MS);
      timer.unref();
      return;
    }
    if (!worker) start();
    worker.ref();
    if (!ready) return;
    const first = queue[0];
    busy = true;
    first.id = nextId++;
    timer = setTimeout(() => broke(new Error(`template "${first.job.template}" did not finish within ${JOB_LIMIT_MS / 1000} s`)), JOB_LIMIT_MS);
    worker.postMessage({ id: first.id, job: first.job });
  }
  function receive(m) {
    if (m.ready) { ready = true; next(); return; }
    if (!busy || m.id !== queue[0]?.id) return;
    busy = false;
    const { job, resolve, reject } = queue.shift();
    if (m.error) reject(Object.assign(new Error(`template "${job.template}": ${m.error.message}`), { stack: m.error.stack }));
    else {
      for (const text of m.result.warnings) log.warn(`template "${job.template}": ${text}`);
      log.debug(`template "${job.template}" took ${Math.round(m.result.ms)} ms`);
      resolve(m.result);
    }
    next();
  }
  /** The thread died or hangs. Only the job it was working on is lost. */
  function broke(err) {
    stop();
    queue.shift()?.reject(err);
    next();
  }

  return {
    /** size in chunks. Resolves with { chunks: [{ cx, cy, cz, pairs, data }], props, spawn, marks }; data is pairs, deflated. */
    generate: ({ template, seed, size, name }) => new Promise((resolve, reject) => {
      if (closed) { reject(new Error('the server is stopping')); return; }
      queue.push({ job: { template, seed, size, name }, resolve, reject });
      next();
    }),
    async close() {
      closed = true;
      const line = stop();
      for (const { reject } of queue.splice(0)) reject(new Error('the server is stopping'));
      await line;
    },
  };
}
