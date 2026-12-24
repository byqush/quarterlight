// Measures frames: time between them, time in JavaScript and, where the browser allows it, time of the graphics chip.
import { GAP } from './engine-quality.js';

const KEEP = 120;                 // frames in the statistics

/** Times all drawing between begin() and end(). ms is null until the browser has answered, and for ever where it cannot measure. */
export function createGpuTimer(gl) {
  let ext = null, free = [], waiting = [], active = null, ms = null, fresh = false;
  const reset = () => { ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); free = []; waiting = []; active = null; ms = null; };
  reset();

  function collect() {
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) { for (const q of waiting) free.push(q); waiting = []; return; }
    while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = waiting.shift();
      ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      fresh = true;
      free.push(q);
    }
  }

  return {
    reset,
    begin() {
      if (!ext) return;
      if (waiting.length) collect();
      if (waiting.length > 5) return;                        // results are late: do not pile up more
      active = free.pop() ?? gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, active);
    },
    end() {
      if (!active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      waiting.push(active);
      active = null;
    },
    /** The newest measurement, once; null when there is none since the last call. */
    take() { if (!fresh) return null; fresh = false; return ms; },
  };
}

export function createStats() {
  const spans = new Float32Array(KEEP), sorted = new Float32Array(KEEP);
  let n = 0, at = 0, cpu = 0, gpu = null, calls = 0, triangles = 0;
  const ease = (old, v) => (old === null || old === 0 ? v : old + (v - old) * 0.08);

  return {
    push(interval, cpuMs, gpuMs) {
      if (interval <= GAP) { spans[at] = interval; at = (at + 1) % KEEP; n = Math.min(n + 1, KEEP); }
      cpu = ease(cpu, cpuMs);
      if (gpuMs !== null) gpu = ease(gpu, gpuMs);
    },
    drawn(info) { calls = info.render.calls; triangles = info.render.triangles; },
    read(info) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += sorted[i] = spans[i];
      const list = sorted.subarray(0, n).sort(), mean = n ? sum / n : 0;
      return {
        fps: mean ? 1000 / mean : 0, frameMs: mean, p95: n ? list[Math.min(n - 1, Math.floor(n * 0.95))] : 0,
        calls, triangles, geometries: info.memory.geometries, textures: info.memory.textures, cpuMs: cpu, gpuMs: gpu,
      };
    },
  };
}
