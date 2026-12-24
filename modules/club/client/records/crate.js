// The crate: eight sleeves to leaf through. Whoever may build here chooses for everybody, everyone else for their own ears.
import { MSG } from '../../shared/ids.js';
import { TRACKS } from '../../shared/tracks.js';
import { sleeve } from './sleeves.js';

const WATCH_MS = 500;                           // somebody else may change the record while the crate is open
const LOUD_ENOUGH = 0.7;                        // where the volume goes when it was at nothing

export function createCrate(club) {
  const { app } = club, { ui } = app, { h } = ui, { music } = app.audio;
  const titleOf = id => TRACKS.find(t => t.id === id)?.title ?? app.reg.tracks.get(id)?.title ?? 'Something else';
  let mine = false;                             // a builder who wants to hear something alone

  const silent = () => app.audio.volume('music') <= 0 || app.audio.volume('master') <= 0;
  const mayChoose = () => { const w = app.store.get('world'); return !!w && !w.system && app.player.can('build'); };

  return ui.panel({
    id: 'club:records', title: 'Records', icon: 'disc-3', size: 'lg',
    mount(el) {
      let busy = null, told = '', gone = false, forAll = false;
      const now = music.now(), start = now.own && now.id ? now.id : now.world;
      mine = now.own && now.id !== '';            // whoever listens to something of their own goes on choosing for themselves

      const label = h('p.club-records-where'), title = h('strong.club-records-title'), disc = h('i.club-records-disc', { 'aria-hidden': 'true' });
      const note = h('p.club-records-note', { role: 'status' });
      const all = h('button', { onclick: () => { mine = false; told = ''; paint(); } }, 'Everybody here'), alone = h('button', { onclick: () => { mine = true; told = ''; paint(); } }, 'Only me');
      const scope = h('div.club-records-scope', null, h('span.label', null, 'I choose for'), h('div.seg', { role: 'group', 'aria-label': 'I choose for' }, all, alone));
      const quiet = h('div.club-records-quiet', { hidden: true }, ui.icon('volume-x', 20), h('span', null, 'Your music is turned all the way down.'), h('button.small', { onclick: louder }, 'Turn it up'));

      const cards = TRACKS.map((t, i) => {
        const art = sleeve(t), state = h('span.club-records-state');
        const card = h('button.club-records-sleeve', { style: { '--tone': t.color, '--i': i }, onclick: () => choose(t.id), 'data-autofocus': t.id === start },
          h('span.club-records-art', { 'aria-hidden': 'true' }, h('i.club-records-disc'), art), h('span.club-records-name', null, t.title), h('span.club-records-mood', null, h('span', null, t.mood), state));
        return { t, card, state };
      });
      const back = h('button', { onclick: usual });
      el.classList.add('club-records');
      el.append(h('div.club-records-deck', null, disc, h('div.club-records-now', null, label, title), scope), quiet, h('div.club-records-crate', { role: 'group', 'aria-label': 'Sleeves' }, cards.map(c => c.card)),
        h('div.club-records-foot', null, note, back));

      function louder() {
        for (const bus of ['music', 'master']) if (app.audio.volume(bus) <= 0) app.audio.volume(bus, LOUD_ENOUGH);
        paint();
        cards.find(c => c.card.getAttribute('aria-pressed') === 'true')?.card.focus();
      }

      async function choose(id) {
        if (busy !== null) return;
        app.audio.play('tape:click');
        if (!forAll) {
          music.play(id === music.now().world ? '' : id);
          told = '';
          paint();
          return;
        }
        busy = id;
        paint();
        try {
          await app.net.request(MSG.record, { track: id });
          if (music.now().own) music.play('');
          told = id ? `${titleOf(id)} is on. Everybody here hears it, today and tomorrow.` : 'The usual music of this place is back.';
        } catch (err) {
          told = '';
          ui.toast(err?.message ?? 'The record could not be changed. Try again.', { kind: 'warn' });
        } finally {
          busy = null;
          if (!gone) paint();
        }
      }
      function usual() {
        if (forAll) { choose(''); return; }
        app.audio.play('tape:click');
        music.play('');
        told = '';
        paint();
      }

      function words(own, world) {
        if (busy !== null) return 'One moment …';
        if (told) return told;
        if (own) return 'Only you hear this, until you leave this world.';
        if (forAll) return 'Take a sleeve: the record changes for everybody, and stays on.';
        return world.system ? 'This place chooses its own music. Take a sleeve to hear another one alone.' : mayChoose() ? 'Take a sleeve to hear it alone. Nobody else will notice.' : 'The builders of this world choose its music. Take a sleeve to hear another one alone.';
      }
      function paint() {
        const world = app.store.get('world') ?? {}, state = music.now(), own = state.own && state.id !== '', id = own ? state.id : state.world, can = mayChoose(), tone = TRACKS.find(t => t.id === id)?.color;
        forAll = can && !mine;
        scope.hidden = !can;
        all.setAttribute('aria-pressed', forAll); alone.setAttribute('aria-pressed', !forAll);
        set(label, own ? 'Only you hear' : `${world.name ?? 'This world'} plays`); set(title, titleOf(id)); set(note, words(own, world));
        if (tone) disc.style.setProperty('--tone', tone);
        quiet.hidden = !silent();
        for (const c of cards) {
          const on = c.t.id === id;
          c.card.setAttribute('aria-pressed', on);
          c.card.classList.toggle('is-waiting', busy === c.t.id);
          set(c.state, own && c.t.id === state.world ? 'Plays here' : '');
        }
        back.hidden = forAll ? !world.env?.music : !own;
        set(back, forAll ? 'Back to the usual music' : 'Back to the music of this world');
      }
      function set(node, text) { if (node.textContent !== text) node.textContent = text; }

      paint();
      const timer = setInterval(paint, WATCH_MS), off = app.bus.on('world:update', () => { told = ''; paint(); });
      return () => { gone = true; clearInterval(timer); off(); el.classList.remove('club-records'); };
    },
  });
}
