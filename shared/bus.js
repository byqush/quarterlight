// Event bus with isolated handlers: one failing listener never stops the others.

export class Bus {
  constructor(onError = (err, evt, owner) => console.error(`[bus] ${owner ?? '?'} failed on "${evt}"`, err)) {
    this.map = new Map();
    this.onError = onError;
    this.owner = null;       // set by the module loader while a module registers
  }
  on(evt, fn, { order = 0, owner = this.owner } = {}) {
    let list = this.map.get(evt);
    if (!list) this.map.set(evt, list = []);
    const rec = { fn, order, owner };
    list.push(rec);
    list.sort((a, b) => a.order - b.order);
    return () => { const i = list.indexOf(rec); if (i >= 0) list.splice(i, 1); };
  }
  once(evt, fn, opts) { const off = this.on(evt, (...a) => { off(); return fn(...a); }, opts); return off; }
  /** Promise for the next event. */
  next(evt, timeoutMs = 0) {
    return new Promise((res, rej) => {
      const off = this.once(evt, p => { clearTimeout(timer); res(p); });
      const timer = timeoutMs ? setTimeout(() => { off(); rej(new Error(`timeout waiting for "${evt}"`)); }, timeoutMs) : 0;
    });
  }
  emit(evt, payload) {
    const list = this.map.get(evt);
    if (!list || !list.length) return 0;
    for (const rec of list.slice()) {
      try {
        const r = rec.fn(payload);
        if (r && typeof r.catch === 'function') r.catch(err => this.onError(err, evt, rec.owner));
      } catch (err) { this.onError(err, evt, rec.owner); }
    }
    return list.length;
  }
  /** Forgets every listener of one owner. The lists stay the same arrays, because the functions returned by on() hold them. */
  dropOwner(owner) { for (const list of this.map.values()) for (let i = list.length - 1; i >= 0; i--) if (list[i].owner === owner) list.splice(i, 1); }
}
