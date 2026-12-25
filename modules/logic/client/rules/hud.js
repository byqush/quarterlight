// The game in the corner of the screen: clock, gates, points or teams, lives, and the two keys that matter. Only there while one plays or looks on.
import { ORDER } from '../../../../shared/constants.js';
import { names } from '../../shared/names.js';
import { TEAMS } from '../../shared/ports.js';
import { cap } from '../caps.js';
import { clock, points } from './now.js';

const PIPS = 12;                         // with more gates than that a number is clearer than a row of lamps
const ROWS = 4;
const HURRY = 10000;                     // the last seconds of a round

export function createHud(app, tools, now) {
  const { h } = app.ui, el = {};
  let part = null, drawn = '', told = '', warned = 0;

  const free = () => !tools.placer.active && !tools.wiring?.on && !app.tryUse('build')?.active;
  const playing = () => !!now.mine.id && free();
  async function ask(kind, body) { try { await app.net.request(kind, body); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } }
  const again = () => { if (now.mine.id) { app.audio.play('ui:tab'); ask('logic.join', { id: now.mine.id }); } };
  const leave = () => ask('logic.quit', {});
  /** What R does in a game for all at once, as the words on its button. Empty: nothing. */
  function word({ game, me }) {
    if (!me || game.kind === 'run') return '';
    if (game.phase === 'over') return game.kind === 'round' && !game.waiting?.includes(me.id) ? 'Once more' : '';
    if (game.phase !== 'lobby' || me.set) return '';
    return !game.waits ? 'I am ready' : !game.alone ? '' : game.players.length === 1 ? 'Play alone' : 'Start now';
  }
  const mayAgain = () => { const { game, me } = now.mine; return !!me && playing() && (game.kind === 'run' ? me.state !== 'count' : !!word(now.mine)); };
  app.input.action('logic.game.again', { label: 'Ready, or start the run again', group: 'Games', keys: ['KeyR'], pad: 'RB', when: mayAgain }, { down: again });
  app.input.action('logic.game.leave', { label: 'Leave the game', group: 'Games', keys: ['Backspace'], when: playing }, { down: leave });

  function mount(root) {
    root.append(el.box = h('section.logic-game', { 'aria-label': 'The game' },
      el.title = h('header.logic-game-title'),
      el.clock = h('strong.logic-game-clock', { role: 'timer' }),
      el.note = h('p.logic-game-note'),
      el.body = h('div.logic-game-body'),
      el.keys = h('footer.logic-game-keys')));
    return () => { for (const k of Object.keys(el)) delete el[k]; };
  }

  const pips = (done, of) => (of > PIPS
    ? h('p.logic-game-count', null, `Checkpoint ${Math.min(done + 1, of)} of ${of}`)
    : h('div.logic-game-pips', { role: 'img', 'aria-label': `${done} of ${of} checkpoints` }, Array.from({ length: of }, (_, i) => h('i', { class: i < done ? 'is-done' : i === done ? 'is-next' : '' }))));
  const lives = n => h('div.logic-game-lives', { role: 'img', 'aria-label': `${n} ${n === 1 ? 'life' : 'lives'} left` }, Array.from({ length: Math.min(n, 9) }, () => h('i')));
  /** While somebody builds, the keys belong to the tools: then the button names none. */
  const key = (id, text, run) => h('button.ghost.small', { type: 'button', onclick: run }, free() ? cap(app, id) : null, text);

  function teams(game, me) {
    const most = Math.max(1, game.goal || Math.max(game.teams.a, game.teams.b));
    return h('div.logic-game-teams', null, ['a', 'b'].map(t => h('div', { class: `is-${t}${me?.team === t ? ' is-mine' : ''}`, style: { '--part': `${Math.min(100, game.teams[t] / most * 100)}%` } },
      h('span', null, TEAMS[t].name), h('b', null, String(game.teams[t])), h('i'))));
  }
  function standings(game, me) {
    const list = [...game.players].sort((a, b) => (b.points ?? 0) - (a.points ?? 0)), top = list.slice(0, ROWS);
    if (me && !top.includes(me)) top[ROWS - 1] = me;
    return h('ol.logic-game-rows', null, top.map(p => h('li', { class: `${p.id === me?.id ? 'is-me' : ''}${p.state === 'out' ? ' is-out' : ''}` }, h('span', null, p.name), h('b', null, String(p.points ?? 0)))));
  }

  /** The line under the clock: what to do now, in a few words. */
  function note({ game, me, watching }) {
    if (watching) return game.phase === 'over' ? 'The next round is yours' : 'You are watching. The next round is yours';
    if (game.phase === 'over') return game.waiting?.includes(me.id) ? 'You play in the next round' : '';
    if (game.phase === 'lobby' && game.asked?.length) return `${game.waits === 1 && game.players.length === 1 ? 'It takes two. ' : ''}Asking ${names(game.asked)}`;
    if (game.waits) return game.waits === 1 && game.players.length === 1 ? 'It takes two. Waiting for somebody' : `Waiting for ${game.waits} more`;
    if (game.phase === 'lobby') return me.set ? 'Waiting for the others' : game.players.length === 1 ? 'Waiting for company' : `${game.players.length} are in`;
    if (me.state === 'ready') return 'Run under the start line';
    if (me.state === 'count') return 'Get ready';
    if (me.state === 'out') return 'No lives left. You can watch';
    if (me.state === 'home') return 'You are home. Wait for the others';
    if (me.state !== 'run' || game.phase === 'over') return '';
    if (game.contested) return 'Tie. Nobody scores';
    if (game.of && me.step >= game.of && me.next.length) return 'Now the finish';
    if (game.kind === 'together') return game.goal ? `Collect ${game.goal} together` : game.players.length > 1 ? 'Everybody has to make it' : '';
    if (game.goal && game.kind === 'round') return `First to ${points(game.goal)}`;
    return '';
  }

  function draw() {
    const { mine } = now;
    if (!mine.id) { part?.remove(); part = null; drawn = ''; return; }
    part ??= app.ui.hud({ id: 'logic.game', slot: 'top-right', order: 10, mount });
    if (!el.box) return;
    const { game, me, watching } = mine, runs = game.kind === 'run';
    const shown = JSON.stringify([game.title, game.phase, game.kind, game.of, game.goal, game.teams, game.total, game.waits, game.alone, game.asked, game.waiting, game.contested, app.input.device, watching, me, !runs && game.players.map(p => [p.id, p.points, p.state, p.set]), app.input.glyph('logic.game.leave'), free()]);
    if (shown === drawn) return;
    drawn = shown;
    el.box.dataset.phase = watching ? 'watch' : game.phase;
    el.title.textContent = game.title;
    const text = note(mine);
    el.note.textContent = text;
    el.note.hidden = !text;
    const body = [], on = me?.state === 'run' || me?.state === 'done' || me?.state === 'home';
    if (game.of && on) body.push(pips(me.step, game.of));
    if (runs) { if (me.points || game.goal) body.push(h('p.logic-game-count', null, game.goal ? `${me.points ?? 0} of ${points(game.goal)}` : points(me.points ?? 0))); }
    else if (game.phase !== 'lobby') {
      if (game.teams) body.push(teams(game, me));
      else if (game.kind === 'round') body.push(standings(game, me));
      else if (game.goal || game.total) body.push(h('p.logic-game-count.is-big', null, game.goal ? `${game.total ?? 0} of ${game.goal}` : points(game.total ?? 0)));
    } else if (game.teams && me?.team) body.push(h(`p.logic-game-side.is-${me.team}`, null, `You are ${TEAMS[me.team].name}`));
    if (on && me.lives > 0) body.push(lives(me.lives));
    el.body.replaceChildren(...body);
    el.body.hidden = !body.length;
    const foot = [];
    if (runs && me && me.state !== 'count') foot.push(key('logic.game.again', 'Again', again));
    const more = word(mine);
    if (more) foot.push(key('logic.game.again', more, again));
    foot.push(key('logic.game.leave', 'Leave', leave));
    el.keys.replaceChildren(...foot);
    told = '';
  }

  /** The time to show now. Text is only written when it differs: ten times a second at most. */
  function time() {
    const { game, me, watching } = now.mine, t = app.net.now();
    if (game.waits) return ['WAITING', false];
    if (game.phase === 'lobby') return [clock(Math.max(0, game.t0 - t) + 999, 0), false];
    if (game.kind === 'run') {
      if (me.state === 'done') return [clock(me.ms), false];
      if (me.state === 'count') return [String(Math.max(0, Math.ceil((me.t0 - t) / 1000))), false];
      if (me.state !== 'run') return ['0:00.0', false];
      const ms = Math.max(0, t - me.t0), left = game.seconds * 1000 - ms;
      return [clock(ms, 1), game.seconds > 0 && left < HURRY, left];
    }
    if (game.phase === 'over') return [watching || !game.wins ? 'OVER' : game.wins.ids.length ? 'DONE' : 'OVER', false];
    if (me?.state === 'home') return [clock(me.ms), false];
    if (game.endsAt) { const left = Math.max(0, game.endsAt - t); return [left < HURRY ? clock(left, 1) : clock(left + 999, 0), left < HURRY, left]; }
    return [clock(t - game.t0, 1), false];
  }
  function tick() {
    if (!el.clock || !now.mine.id) return;
    if (device !== app.input.device || hands !== free()) { device = app.input.device; hands = free(); draw(); }
    const [text, hurry, left] = time();
    if (text !== told) { told = text; el.clock.textContent = text; }
    if (el.clock.classList.contains('is-hurry') !== !!hurry) el.clock.classList.toggle('is-hurry', !!hurry);
    const s = hurry && left > 0 ? Math.ceil(left / 1000) : 0;
    if (s && s !== warned && s <= 5) app.audio.play('logic:game-hurry');
    warned = s;
  }

  now.on(draw);
  let device = '', hands = true;
  app.engine.onUpdate(tick, ORDER.UI ?? ORDER.FX);
  return { again, leave };
}
