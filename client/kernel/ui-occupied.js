// In the middle of what this player is, in one word. One answer for everybody who has something to say that can wait: a badge, an offer, a hint, a question
// nobody asked for. The kernel knows a journey, a panel, a scene, typing, lying on the floor, watching and building. A module adds its own once, in setup:
//   app.ui.occupies('race', () => app.ui.root.matches('.is-racing'))
import { isTyping } from './ui-dom.js';
import { filming } from './ui-feedback.js';

/** mode(): the store value "mode". anyOpen(): a panel, a dialog or a screen. */
export function createOccupied(app, root, { mode, anyOpen }) {
  const list = Object.entries({
    travel: () => mode() === 'title' || mode() === 'travel' || Boolean(app.travel?.busy),
    panel: anyOpen,
    scene: () => filming(root) || root.classList.contains('hidden-hud'),
    typing: () => isTyping(),
    down: () => app.player?.alive === false,
    watch: () => mode() === 'watch',
    build: () => mode() === 'build',
  }).map(([word, test]) => ({ word, test, owner: 'kernel' }));

  return {
    /** test() is asked whenever somebody wants to know, so it only looks and never works. */
    occupies(word, test) {
      const e = { word: String(word), test, owner: app.owner };
      list.push(e);
      return () => { const i = list.indexOf(e); if (i >= 0) list.splice(i, 1); };
    },
    /** The word of the first thing that is going on, or ''. but: words that do not count for whoever asks: occupied('build') is '' for somebody who only builds. */
    occupied(...but) {
      for (const e of [...list]) {
        if (but.includes(e.word)) continue;
        try { if (e.test()) return e.word; } catch (err) { list.splice(list.indexOf(e), 1); app._report?.(e.owner, err, `occupies "${e.word}"`); }
      }
      return '';
    },
  };
}
