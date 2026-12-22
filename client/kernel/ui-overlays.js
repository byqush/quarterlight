// F1: every key the platform listens to right now, taken from the input actions. F3: how fast this computer draws the world.
import { h } from './ui-dom.js';

const GRAPH = 120;             // frames shown in the little curve
const WALK = ['forward', 'left', 'back', 'right'];

export function createHelp(app, ui) {
  return ui.panel({
    id: 'help', title: 'How to play', icon: 'circle-help', size: 'lg', key: 'F1', menu: { label: 'Help and keys', order: 90, group: 'system' },
    mount(el) {
      const walk = WALK.map(id => app.input.glyph(id)).filter(Boolean);
      const groups = new Map([['Moving', [['Walk', walk], ['Look around', ['Mouse']]]], ['Playing', []]]);
      for (const a of app.input.actions()) {
        if (WALK.includes(a.id)) continue;
        const keys = app.input.glyph(a.id);
        if (!keys || a.hidden) continue;
        if (!groups.has(a.group)) groups.set(a.group, []);
        groups.get(a.group).push([a.label, [keys]]);
      }
      groups.get('Playing').push(['Menu, or one step back', ['Esc']]);
      el.append(
        h('p.help-lead', null, 'Walk up to anything and look at it: if it can be used, a sign tells you the key. If you get lost, the menu has a way home, and continuing is always free.'),
        h('div.help-groups', null, [...groups].filter(([, lines]) => lines.length).map(([title, lines]) => h('section', null, h('h3', null, title),
          lines.map(([label, keys]) => h('div.help-line', null, h('span', null, label), h('span', null, keys.map(k => h('kbd', null, k)))))))),
      );
    },
  });
}

export function createPerf(app, ui) {
  const times = new Float32Array(GRAPH);
  let at = 0, last = 0, shown = false, part = null, ctx = null, cells = null, box = null, nextText = 0;

  function mount(el) {
    const canvas = h('canvas', { width: GRAPH * 2, height: 72, 'aria-hidden': 'true' });
    cells = {};
    const line = (key, label) => h('div', null, h('span', null, label), cells[key] = h('span'));
    box = h('section');
    el.append(h('div.perf', { 'aria-label': 'Performance' }, canvas, line('fps', 'Frames per second'), line('frame', 'Frame, slowest 5%'), line('calls', 'Draw calls'), line('tris', 'Triangles'),
      line('memory', 'Meshes and textures'), line('ping', 'Server and back'), box));
    ctx = canvas.getContext('2d');
  }

  function text() {
    const s = app.engine.stats(), n = v => Math.round(v).toLocaleString('en-US');
    cells.fps.textContent = n(s.fps);
    cells.frame.textContent = `${s.frameMs.toFixed(1)} ms, ${s.p95.toFixed(1)} ms`;
    cells.calls.textContent = n(s.calls);
    cells.tris.textContent = n(s.triangles);
    cells.memory.textContent = `${n(s.geometries)}, ${n(s.textures)}`;
    cells.ping.textContent = app.net?.online ? `${n(app.net.ping)} ms` : 'offline';
    const costs = (s.owners ?? []).slice(0, 6);
    box.replaceChildren(...costs.map(c => h('div.is-owner', null, h('span', null, c.id), h('span', null, `${c.ms.toFixed(2)} ms`))));
  }

  function draw() {
    const { width: w, height: hgt } = ctx.canvas, y = ms => hgt - Math.min(ms, 40) / 40 * hgt;
    ctx.clearRect(0, 0, w, hgt);
    ctx.fillStyle = 'rgba(245, 236, 221, 0.25)';
    ctx.fillRect(0, y(16.7), w, 1);
    for (let i = 0; i < GRAPH; i++) {
      const ms = times[(at + i) % GRAPH];
      ctx.fillStyle = ms > 33.4 ? '#ff4f7b' : ms > 18.5 ? '#ffd27a' : '#38d6c4';
      ctx.fillRect(i * 2, y(ms), 2, hgt);
    }
  }

  return {
    toggle() {
      shown = !shown;
      if (shown) part = ui.hud({ id: 'ui.perf', slot: 'left', order: 100, mount });
      else { part.remove(); part = null; }
    },
    frame() {
      const now = performance.now();
      times[at] = now - last;
      at = (at + 1) % GRAPH;
      last = now;
      if (!shown) return;
      draw();
      if (now > nextText) { nextText = now + 300; text(); }
    },
  };
}
