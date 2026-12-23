// What an announcer says, as a plate under the top edge. The words were written by a player: they are only ever a text node.
const MOST = 3;                          // plates at once; the oldest makes room
const readingMs = text => Math.min(14000, Math.max(3500, 1800 + text.length * 75));

export function createSay(app) {
  const lines = [], waiting = [];
  let box = null, watch = null;

  function drop(line) {
    clearTimeout(line.timer);
    const i = lines.indexOf(line);
    if (i >= 0) lines.splice(i, 1);
    line.el.remove();
  }
  function clear() {
    waiting.length = 0;
    clearInterval(watch);
    watch = null;
    for (const line of [...lines]) drop(line);
  }
  function put(text) {
    if (!box) return;
    let line = lines.find(l => l.text === text);                 // said again: it stays, and nods
    if (line) clearTimeout(line.timer);
    else {
      const { h, icon } = app.ui;
      line = { text, timer: 0, el: h('div.logic-say', null, icon('megaphone', 20), h('p', null, text)) };
      lines.push(line);
      box.append(line.el);
      if (lines.length > MOST) drop(lines[0]);
    }
    line.timer = setTimeout(drop, readingMs(text), line);
  }
  /** Somebody who is still on the way hears it on arrival, not behind the curtain. */
  function hear({ text }) {
    if (typeof text !== 'string' || !text) return;
    if (!app.travel.busy && !waiting.length) { put(text); return; }
    waiting.push(text);
    if (waiting.length > MOST) waiting.shift();
    watch ??= setInterval(() => {
      if (app.travel.busy) return;
      clearInterval(watch);
      watch = null;
      for (const words of waiting.splice(0)) put(words);
    }, 200);
  }

  app.ui.hud({
    id: 'logic.say', slot: 'top', order: 12,
    mount(el) {
      box = app.ui.h('div.logic-says', { role: 'status', 'aria-live': 'polite' });
      el.append(box);
      return () => { clear(); box = null; };
    },
  });
  app.net.on('logic.say', hear);
  app.bus.on('world:leave', clear);
}
