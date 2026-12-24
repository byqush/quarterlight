// LET GO, once per Drop and in front of everything: the letters lose their hold as well. Owner: W17.3.

const STAYS = 2600, STAYS_CALM = 1800;                   // ms
// where each letter drifts, in its own widths, and how far it turns, degrees
const DRIFT = [[-1.7, -1.5, -24], [-0.7, 1.3, 15], [-0.25, -2.1, -9], [0.5, 1.7, 19], [1.5, -1.2, 27]];

export function createWords(app) {
  const { ui } = app;
  let el = null, timer = 0;

  function clear() { clearTimeout(timer); el?.remove(); el = null; }
  return {
    letGo(calm) {
      clear();
      const letter = (c, i) => { const [x, y, r] = DRIFT[i]; return ui.h('span', { style: `--x:${x}em;--y:${y}em;--r:${r}deg` }, c); };
      el = ui.h('div.club-float-words', { 'aria-hidden': 'true' }, ui.h('div.club-float-word', {}, [...'LET'].map(letter)), ui.h('div.club-float-word', {}, [...'GO'].map((c, i) => letter(c, i + 3))));
      if (calm) el.classList.add('is-still');
      ui.root.append(el);
      timer = setTimeout(clear, calm ? STAYS_CALM : STAYS);
    },
    clear,
  };
}
