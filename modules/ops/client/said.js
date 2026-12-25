// What the host says to everybody, as a sign over the world with the name of who said it. The same words stand in the chat, where they stay.
import { MSG } from '../shared/ids.js';
import { span } from '../shared/words.js';

const LEAST_MS = 10000, WORD_MS = 400;  // so long it hangs: ten seconds, and a long sentence longer
const LOOK_MS = 500;                     // so often it asks whether a race, a round or a fight is over
const LATE_S = 60;                       // whoever reads it later than that reads how late
const SHOWN = 'ql.said';                 // when the last sentence was said that has hung to its end: F5 in the middle shows it again, F5 later does not
/** What a sign may hang over. Everything else, a race, a round, a fight, a scene, has to end first. */
const BESIDE = ['panel', 'typing', 'watch', 'build', 'drive'];

/** closing: see closing.js. Its seconds stand where the sign would hang, and nobody may miss them. */
export function createSaid({ app, closing }) {
  const { ui } = app, { h, icon } = ui, waiting = [];
  let timer = 0, takeDown = () => {}, newest = 0;            // newest: of when the last sentence is that came to this page
  try { newest = Number(sessionStorage.getItem(SHOWN)) || 0; } catch { /* then it may come twice */ }
  const shown = at => { try { sessionStorage.setItem(SHOWN, String(at)); } catch { /* as above */ } };

  function show({ by, text, at }) {
    const late = (app.net.now() - at) / 1000, who = `${by}, who runs this place${late < LATE_S ? '' : `, ${span(late)} ago`}`, ms = Math.max(LEAST_MS, text.split(' ').length * WORD_MS);
    // A sign makes room for whoever reads a page, so there it is a message beside the page.
    if (ui.anyOpen() || closing.at !== null) { ui.toast(`${who}: ${text}`, { icon: 'megaphone', ms }); shown(at); return; }
    ui.banner(({ layer, end }) => {
      const el = h('div.banner.ops-said', { role: 'status' }, h('i.bulbs.chase', { 'aria-hidden': 'true' }),
        h('div.banner-face', null, h('span.ops-said-who', null, icon('megaphone', 20), who), h('strong.ops-said-text', null, text)),
        h('i.bulbs.chase', { 'aria-hidden': 'true' }));
      layer.append(el);
      app.audio?.play('ui:notice');
      const leave = () => { shown(at); clearTimeout(hangs); takeDown = () => {}; el.classList.add('is-leaving'); setTimeout(() => { el.remove(); end(); }, 320); }, hangs = setTimeout(leave, ms);
      takeDown = leave;
      if (closing.at !== null) leave();                      // the seconds began while the sign stood in line
    });
  }
  function look() {
    if (ui.occupied(...BESIDE)) return;
    clearInterval(timer);
    timer = 0;
    for (const said of waiting.splice(0)) show(said);
  }

  app.net.on(MSG.said, d => {
    if (d.id === app.store.get('me')?.id) return;            // whoever said it reads in the control room how many heard it
    if (d.at <= newest) return;                              // told again after a break, for those who missed it
    newest = d.at;
    waiting.push(d);
    timer ||= setInterval(look, LOOK_MS);
    look();
  });
  app.net.on(MSG.closing, d => { if (d.at !== null) takeDown(); });       // the words stay in the chat
}
