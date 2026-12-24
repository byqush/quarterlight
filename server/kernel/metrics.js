// Counters, gauges and timings of the running server. GET /metrics shows them, the bench reads them.

const SAMPLES = 512;                     // a timing keeps this many recent measurements for its percentiles

export function createMetrics() {
  const started = performance.now(), counters = new Map(), gauges = new Map(), timings = new Map();

  function record(name, ms) {
    let t = timings.get(name);
    if (!t) timings.set(name, t = { count: 0, total: 0, max: 0, recent: new Float32Array(SAMPLES) });
    t.recent[t.count % SAMPLES] = ms;
    t.count++; t.total += ms;
    if (ms > t.max) t.max = ms;
  }

  const round = v => Math.round(v * 1000) / 1000;
  function summary(t) {
    const recent = t.recent.slice(0, Math.min(t.count, SAMPLES)).sort(), at = p => round(recent[Math.floor((recent.length - 1) * p)]);
    return { count: t.count, avg: round(t.total / t.count), p50: at(0.5), p95: at(0.95), max: round(t.max) };
  }

  return {
    count(name, n = 1) { counters.set(name, (counters.get(name) ?? 0) + n); },
    gauge(name, v) { gauges.set(name, v); },
    /** Measures fn in milliseconds and returns its result. A promise is measured until it settles. */
    time(name, fn) {
      const t0 = performance.now(), done = () => record(name, performance.now() - t0);
      let result;
      try { result = fn(); } catch (err) { done(); throw err; }
      if (typeof result?.then === 'function') return result.finally(done);
      done();
      return result;
    },
    /** Everything measured so far, as plain numbers. */
    snapshot() {
      const memory = process.memoryUsage();
      return {
        uptime: Math.round((performance.now() - started) / 1000),
        memory: { rss: memory.rss, heap: memory.heapUsed },
        counters: Object.fromEntries(counters), gauges: Object.fromEntries(gauges),
        timings: Object.fromEntries([...timings].map(([name, t]) => [name, summary(t)])),
      };
    },
  };
}
