// "Ann goes into the Unfinished World. Come along?" The question for those who stand beside somebody who begins something. Owner: L13, frozen.
import { MSG } from '../shared/ids.js';

export function createRounds({ app }) {
  app.net.on(MSG.come, ({ id, by, title, seconds }) => {
    const come = () => { app.ui.closeAll(); app.net.request(MSG.along, { id }).catch(err => app.ui.toast(err.message, { kind: 'warn' })); };
    const head = `${by.name} goes into ${title}`, ask = app.tryUse('social')?.ask;
    if (ask) ask({ id: 'hunt.come', icon: 'door-open', title: head, text: 'It is better with two.', tone: 'rose', yes: 'Come along', no: 'Stay here', seconds, onYes: come });
    else app.ui.confirm(`${head}. Come along?`, { yes: 'Come along', no: 'Stay here' }).then(yes => { if (yes) come(); });
  });
}
