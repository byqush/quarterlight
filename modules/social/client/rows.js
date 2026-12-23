// Rows: what the server says about mine, invitations, and what can be done with another person's. The page is in rows-page.js,
// the editor in banner-editor.js, the cloth in the world in banner-cloth.js. Owner: W10.4.
//
// createRows(c) returns
//   mine()            my Row as the server described it last, or null
//   has(userId)       true for somebody in my Row
//   members()         the people of my Row, each a person with rank and place
import { TIME } from '../shared/messages.js';
import { drawBanner } from './banner-draw.js';
import { createCloth } from './banner-cloth.js';
import { createRowPage } from './rows-page.js';

/** Short brass, a little out of tune, like a band on a street corner. notes: [seconds, Hz, length, volume]. */
const brass = notes => (ctx, out, at) => {
  for (const [t, f, length, volume] of notes) {
    const gain = ctx.createGain(), low = ctx.createBiquadFilter(), start = at + t, end = start + length;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(f * 1.4, start);
    low.frequency.linearRampToValueAtTime(f * 5, start + 0.05);
    low.frequency.exponentialRampToValueAtTime(f * 1.6, end);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0005, end);
    gain.gain.linearRampToValueAtTime(0, end + 0.01);
    low.connect(gain).connect(out);
    for (const cents of [-6, 5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = cents;
      osc.connect(low);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  }
};
const D4 = 293.66, FS4 = 369.99, A4 = 440, D5 = 587.33;

export function createRows(c) {
  const { app, kit } = c, { net, ui } = app, watchers = new Set(), cards = new Map();
  let row = null, ids = new Set(), yours = [];

  app.audio.define('social:row-found', { bus: 'ui', volume: 0.6, seconds: 2.2, make: brass([[0, D4, 0.26, 0.3], [0.16, FS4, 0.26, 0.3], [0.32, A4, 0.3, 0.32], [0.52, D5, 1.4, 0.34], [0.52, A4, 1.3, 0.18], [0.52, D4, 1.4, 0.2]]) });
  app.audio.define('social:row-join', { bus: 'ui', volume: 0.5, seconds: 1.3, make: brass([[0, A4, 0.24, 0.28], [0.15, D5, 0.9, 0.3], [0.15, FS4, 0.8, 0.16]]) });

  // ── what the server says ────────────────────────────────────────────────
  function tell() {
    app.bus.emit('social:row', { row });
    for (const fn of [...watchers]) fn();
  }
  function apply(d) {
    if (!d || !('row' in d)) return;
    row = d.row;
    if (d.yours) yours = d.yours;
    ids = new Set(row?.members.map(m => m.id));
    tell();
  }
  const load = async () => apply(await net.request('social.row.get'));
  /** Asks the server for something. Answers that describe the Row are taken over at once. */
  async function request(verb, data) {
    const d = await net.request(`social.row.${verb}`, data);
    if (d && 'row' in d) apply(d);
    return d;
  }
  net.on('social.row', apply);
  net.on('social.row.places', ({ places }) => {
    if (!row) return;
    for (const m of row.members) if (places[m.id]) { m.place = places[m.id]; m.online = m.place.state !== 'offline'; }
    tell();
  });
  kit.whenOnline(load);

  // ── invitations ─────────────────────────────────────────────────────────
  net.on('social.row.invited', d => {
    const n = d.size === 1 ? 'One person stands' : `${d.size} people stand`;
    const close = c.ask({
      id: `row:${d.row.id}`, face: drawBanner(ui.h('canvas.social-row-card', { 'aria-hidden': 'true' }), d.row.look, 192),
      title: `${d.from.name} asks you into ${d.row.name}`, text: d.row.motto ? `“${d.row.motto}” ${n} in this Row.` : `${n} in this Row.`,
      tone: 'teal', yes: 'Join the Row', no: 'No thanks', seconds: TIME.invite / 1000 - 2, sound: 'social:row-join',
      async onYes() {
        cards.delete(d.row.id);
        await request('answer', { row: d.row.id, yes: true });
        welcome('You stand in this Row now', 'social:row-join');
      },
      onNo() { cards.delete(d.row.id); return request('answer', { row: d.row.id, yes: false }); },
      onGone() { cards.delete(d.row.id); },
    });
    cards.set(d.row.id, close);
  });
  function welcome(sub, sound) {
    if (!row) return;
    app.audio.play(sound);
    ui.banner(row.name, { sub, tone: 'bulb', ms: 4200 });
  }
  /** Somebody with a Row has no use for other invitations any more. */
  watchers.add(() => { if (row) { for (const close of cards.values()) close(); cards.clear(); } });

  // ── other people ────────────────────────────────────────────────────────
  const mayInvite = () => row !== null && row.rank !== 'member';
  async function invite(id, name) {
    await request('invite', { to: id });
    ui.toast(`${name} has been asked into ${row?.name ?? 'your Row'}.`, { kind: 'good', icon: 'flag' });
  }
  const theirs = p => p.extra?.row ?? null;
  ui.playerMenu({
    id: 'social.row', icon: 'flag', order: 50,
    when: p => Boolean(theirs(p)) || mayInvite(),
    label: p => (!theirs(p) ? 'Invite into your Row' : theirs(p).id === row?.id ? 'Your Row' : `Look at their Row, ${theirs(p).tag}`),
    run: p => (theirs(p) ? read(theirs(p).id) : invite(p.id, p.name)),
  });

  /** The public face of a Row: banner, name, motto, who leads it. */
  async function read(rowId) {
    if (!rowId) { ui.toast('No Row has claimed this banner yet.'); return; }
    if (rowId === row?.id) { c.people.open('row'); return; }
    const { row: r } = await net.request('social.row.get', { id: rowId }), { h } = ui;
    const people = r.size === 1 ? 'One person' : `${r.size} people`;
    await ui.dialog({
      title: 'A Row',
      body: h('div.social-row-public', null, drawBanner(h('canvas', { role: 'img', 'aria-label': `The banner of ${r.name}` }), r.look, 420),
        h('div', null, h('strong.social-row-name', null, r.name), kit.tag(r), r.motto ? h('p.social-row-motto', null, r.motto) : null,
          h('p', null, `${people}${r.captain ? `, led by ${r.captain.name}` : ''}. Founded ${kit.ago(r.created)}.`))),
      actions: [{ id: 'ok', label: 'Close', primary: true }],
    });
  }

  createCloth(app, prop => read(prop.data.row));
  createRowPage(c, {
    get: () => row, yours: () => yours, load, request, invite, mayInvite, welcome,
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },
  });

  return { mine: () => row, has: id => ids.has(id), members: () => row?.members ?? [] };
}
