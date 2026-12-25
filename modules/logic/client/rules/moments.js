// The moments of a game: the countdown, a checkpoint, a wrong gate, a point, and the prize ticket at the end. What must be right is in the state (now.js);
// here it is made to be seen and heard.
import { names } from '../../shared/names.js';
import { TEAMS } from '../../shared/ports.js';
import { BULB, ROSE, TEAL } from './parts.js';
import { createLook } from './look.js';
import { clock, nth, points, said, seconds } from './now.js';

const COUNT_MS = 3000;
const GO_MS = 800;
const TICKET_MS = 9000;
const LEFT = {
  far: 'You went too far away, so the game ended for you.', fly: 'Flying is not allowed in this game.', changed: 'The game was changed. Start it again at the cabinet.',
  away: 'You walked away while you waited, so you are not in the next round. Join again at the cabinet.', closed: 'The cabinet was taken away.', stop: 'The round was called off.', other: null, quit: null,
};
const LOST = { time: ['TIME IS UP', 'The clock was faster. Once more?'], lives: ['NO LIVES LEFT', 'Try again, with new lives.'], stop: ['STOPPED', 'The game was ended early.'] };

/** The points of somebody, and where there is a goal, how far they came: 4 of 5 points. */
export const amount = d => (d.goal ? `${d.points ?? 0} of ${points(d.goal)}` : points(d.points ?? 0));
/** Whose result somebody reads who only looked on: the winners, and without any those with the most points. */
export const leads = ({ mode, teams, names = [], table = [] }) => (mode !== 'round' || teams ? [] : names.length ? names : table.filter(r => r.points > 0 && r.points === table[0].points).map(r => r.name));

/** The big sign over the world: what it says about a result. */
export function headline(d) {
  const who = names(d.names ?? []), good = { tone: 'bulb', sound: true };
  if (d.mode === 'run') {
    if (!d.won) { const [title, sub] = LOST[d.why] ?? LOST.stop; return { title, sub, tone: 'ash' }; }
    if (d.best && d.rank === 1 && d.of > 1) return { title: 'FASTEST OF ALL', sub: said(d.unit, d.value), ...good };
    if (d.best && Number.isFinite(d.before)) return { title: 'NEW BEST', sub: `${said(d.unit, d.value)}, ${d.unit === 'time' ? `${seconds(d.before - d.value)} faster` : `${d.value - d.before} more`}`, ...good };
    return { title: 'FINISH', sub: said(d.unit, d.value ?? d.ms), tone: 'ember' };
  }
  if (d.mode === 'together') return d.won || (d.watching && d.names?.length) ? { title: d.names?.length > 1 ? 'ALL HOME' : 'HOME', sub: `${who || 'Everybody'} in ${clock(d.ms)}`, ...good } : { title: 'NOT THIS TIME', sub: (LOST[d.why] ?? LOST.stop)[1], tone: 'ash' };
  if (d.tie) return { title: 'A TIE', sub: who ? `${who} share first place` : 'Nobody was better', tone: d.won ? 'bulb' : 'ash' };
  if (d.winner) return { title: `${d.winner.toUpperCase()} WINS`, sub: d.won ? 'Your team' : d.watching ? '' : 'Your team came second', tone: d.won ? 'bulb' : 'ash' };
  if (d.won) return { title: d.alone ? 'WELL DONE' : 'YOU WIN', sub: d.why === 'alone' ? 'The others have left' : d.unit === 'points' ? amount(d) : clock(d.ms), ...good };
  if (who) return { title: `${who.toUpperCase()} WINS`, sub: d.watching ? '' : `You came ${nth(d.place)}`, tone: 'ash' };
  return { title: 'TIME IS UP', sub: d.points ? amount(d) : 'No points this time', tone: 'ash' };
}

export function createMoments(app, now) {
  const { h } = app.ui;
  const look = createLook(app, now);
  let part = null, tear = 0, counted = 0, big = null, offMark = null, marked = '', late = false;      // late: joined a game that runs already, and its state is still on the way
  const here = (up = 1.6) => [app.player.x, app.player.y + up, app.player.z];
  const place = (id, up) => { const p = id && app.props.get(id); return p ? [p.x, p.y + up, p.z] : here(); };
  const sign = ({ title, sub, tone }, ms) => { const shell = app.tryUse('shell'); if (shell?.big) shell.big(title, sub, { tone, ms, sound: false }); else app.ui.banner(title, { sub, tone, ms }); };

  // ── three, two, one ─────────────────────────────────────────────────────
  /** Without the module shell: one number in the middle of the screen. */
  function number(text) {
    if (!text) { big?.remove(); big = null; return; }
    let box = null;
    big?.remove();
    big = app.ui.hud({ id: 'logic.count', slot: 'center', order: 20, mount(root) { root.append(box = h('strong.logic-count', { role: 'timer', 'aria-live': 'assertive' }, text)); } });
    box.classList.toggle('is-go', text === 'GO');
    app.audio.play(text === 'GO' ? 'count:go' : 'count:beep');
  }
  function countdown() {
    const { game, me } = now.mine, t0 = game?.phase === 'lobby' && me ? game.t0 : me?.state === 'count' ? me.t0 : 0, t = app.net.now();
    if (!t0 || t0 === counted || t0 - t > COUNT_MS || t0 < t) return;
    counted = t0;
    closeTicket();
    look();
    const shell = app.tryUse('shell');
    if (shell?.count) { shell.count(3, { until: t0 }); return; }
    const step = () => {
      const left = t0 - app.net.now(), still = now.mine.game?.t0 === t0 || now.mine.me?.t0 === t0;
      if (!still || left < -GO_MS) { number(null); return; }
      const n = Math.ceil(left / 1000);
      number(n > 0 ? String(n) : 'GO');
      setTimeout(step, n > 0 ? left - (n - 1) * 1000 + 5 : GO_MS + left + 5);
    };
    step();
  }
  setInterval(countdown, 80);

  // ── the next gate, on the compass and in the world ──────────────────────
  now.on(() => {
    if (late && now.mine.me) { late = false; if (now.mine.game.kind === 'together') look(); }
    const { me, game } = now.mine, id = me && (me.state === 'run' || me.state === 'ready') ? me.next[0] ?? '' : '', p = id && app.props.get(id);
    const label = !p ? '' : p.type === 'logic:finish' ? 'Finish' : p.type === 'logic:start' ? 'Start' : `Checkpoint ${Math.min(me.step + 1, game.of)}`, key = p ? `${id}:${label}` : '';
    if (key === marked) return;
    marked = key;
    offMark?.();
    offMark = p ? app.tryUse('shell')?.marker?.({ id: 'logic.next', at: () => { const q = app.props.get(id); return q ? [q.x, q.y + 2.2, q.z] : null; }, label, kind: 'goal' }) ?? null : null;
  });

  // ── the prize ticket ────────────────────────────────────────────────────
  function closeTicket() { clearTimeout(tear); part?.remove(); part = null; }
  function ticket(d) {
    closeTicket();
    const time = d.unit === 'time', me = now.myId, rows = d.rows ?? [], crew = d.mode === 'together' && d.won ? d.names ?? [] : d.watching ? leads(d) : [], versus = !d.alone && d.mode === 'round' && d.table?.length > 1;
    const stamp = d.won ? (d.tie ? 'SHARED' : d.best ? (d.rank === 1 && d.of > 1 ? 'FIRST PLACE' : 'NEW BEST') : d.mode === 'together' ? 'MADE IT' : 'WINNER') : '';
    const facts = [];
    if (Number.isFinite(d.before) && !d.best) facts.push(`Your best is ${said(d.beforeUnit ?? d.unit, d.before)}`);
    if (d.rank && d.of > 1) facts.push(`${nth(d.rank)} of ${d.of} on the list`);
    if (d.mode === 'together' && d.all) facts.push(`${points(d.all)} together`);
    const line = (key, name, value, mine) => h('li', { class: mine ? 'is-me' : '' }, h('span', null, key), h('b', null, name), h('em', null, value));
    const worth = r => ((r.u ?? (d.goal ? 'time' : d.unit)) === 'time' ? clock(r.s) : r.u ? points(r.s) : String(r.s));
    const table = versus
      ? d.table.map((r, i) => line(d.teams ? TEAMS[r.team]?.name.slice(0, 1) ?? '' : String(1 + d.table.filter(x => x.points > r.points).length), r.name, String(r.points), r.id === me))
      : rows.slice(0, 5).map((r, i) => line(String(i + 1), r.name, worth(r), r.ids ? r.ids.includes(me) : r.id === me));
    part = app.ui.hud({
      id: 'logic.ticket', slot: 'right', order: 20,
      mount(root) {
        root.append(h('div.logic-slot', null, h('article.logic-ticket', { role: 'status', class: d.won ? 'is-won' : '' },
          h('header', null, d.title),
          d.teams ? h('strong.logic-ticket-main', null, `${d.teams.a} : ${d.teams.b}`) : h(`strong.logic-ticket-main${d.goal && !time ? '.is-long' : ''}`, null, d.mode === 'round' && !time ? amount(d) : clock(d.value ?? d.ms)),
          crew.length > (d.watching ? 0 : 1) ? h('strong.logic-ticket-crew', null, names(crew)) : null,
          stamp ? h('i.logic-ticket-stamp', null, stamp) : null,
          facts.map(t => h('p', null, t)),
          table.length ? h('h4', null, versus ? 'THIS ROUND' : 'BEST LIST') : null,
          table.length ? h('ol', null, table) : h('p', null, 'The best list is still empty.'),
          h('footer', null, h('button.small.ghost', { type: 'button', onclick: closeTicket }, 'Tear it off')))));
      },
    });
    app.audio.play('logic:game-ticket');
    tear = setTimeout(closeTicket, TICKET_MS);
  }

  const kinds = {
    go(d) {
      closeTicket();
      late = !now.mine.me;
      if (now.mine.game?.kind === 'run' && d.at !== counted) { app.audio.play('count:go'); app.fx.label('GO', here(2), { color: TEAL, size: 0.6 }); }
      if (Number.isFinite(d.best) && now.mine.game?.kind === 'run') app.fx.label(`To beat: ${clock(d.best)}`, here(1.4), { ms: 1800, size: 0.3 });
    },
    split(d) {
      now.passed.add(d.gate);
      const at = place(d.gate, 2.2), fast = d.gap < 0, gap = Number.isFinite(d.gap) ? `${fast ? '-' : '+'}${seconds(d.gap)}` : clock(d.ms);
      app.audio.play('logic:game-gate', { rate: 1 + Math.min(8, d.step) * 0.05 });
      app.fx.burst('sparks', at, { color: BULB, count: 22 });
      app.fx.label(gap, here(1.9), { color: Number.isFinite(d.gap) ? (fast ? TEAL : ROSE) : BULB, ms: 1500, size: 0.46 });
    },
    missed(d) {
      app.audio.play('logic:game-miss');
      const text = d.why === 'order' ? 'That is not the next checkpoint. Follow the light.' : d.why === 'gates' ? `${d.left} ${d.left === 1 ? 'checkpoint is' : 'checkpoints are'} still missing. Follow the light.`
        : d.why === 'points' ? `You still need ${points(d.points)}.` : d.why === 'people' ? `It cannot begin yet: ${d.left} more ${d.left === 1 ? 'player is' : 'players are'} needed. Ask somebody to come.`
        : d.why === 'start' ? 'The game has not begun yet, so this does not count. It still waits for more players.' : 'Teams are fixed until the round is over.';
      app.ui.toast(text, { kind: 'warn' });
    },
    point(d) {
      const good = d.n > 0;
      app.audio.play(good ? 'logic:game-spark' : 'logic:game-miss', { rate: 1 + (d.total % 8) * 0.045 });
      const at = d.from ? place(d.from, 1.2) : here(2);
      app.fx.label(`${good ? '+' : ''}${d.n}`, at, { color: good ? BULB : ROSE, size: 0.5 });
      if (d.from) app.fx.burst('glow-motes', at, { color: good ? BULB : ROSE, count: 12 });
    },
    team(d) { app.audio.play('ui:tab'); app.ui.toast(`You are ${TEAMS[d.team].name}.`, { kind: 'good' }); },
    fall(d) { app.audio.play('fight:respawn'); if (Number.isFinite(d.lives)) app.fx.label(d.lives ? `${d.lives} ${d.lives === 1 ? 'life' : 'lives'} left` : 'No lives left', here(2), { color: ROSE }); },
    out() { app.audio.play('game:fail'); sign({ title: 'OUT', sub: 'You can watch the others', tone: 'rose' }, 2600); },
    home(d) { if (!d.left) return; app.audio.play('game:success'); app.ui.toast(`${d.name} is home. ${d.left} still to come.`, { kind: 'good' }); },         // the last one is on the big sign and on the ticket
    declined(d) { app.ui.toast(`${d.name} cannot come now.`); },
    wait(d) { app.audio.play('ui:tab'); app.ui.toast(d.over ? 'You are in the next round.' : 'The round has begun. You are in the next one.'); },
    left(d) { closeTicket(); if (LEFT[d.why]) { app.audio.play('ui:error'); app.ui.toast(LEFT[d.why], { kind: 'warn' }); } else app.audio.play('relay:click'); },
    result(d) {
      sign(headline(d), 4200);
      ticket(d);
      if (!d.won) { app.audio.play(d.watching ? 'crowd:cheer' : 'game:fail'); return; }
      app.audio.play(d.best ? 'game:levelup' : 'game:success');
      if (d.best || !d.alone) app.audio.play('crowd:cheer', { volume: 0.6 });
      const f = app.player, dx = -Math.sin(f.yaw) * 2.4, dz = -Math.cos(f.yaw) * 2.4;
      for (const s of [-1.6, 1.6]) app.fx.burst('confetti', [f.x + dx - dz * s * 0.4, f.y + 0.6, f.z + dz + dx * s * 0.4], { count: d.best ? 90 : 45 });
    },
  };
  app.net.on('logic.moment', d => { if (Object.hasOwn(kinds, d.kind)) kinds[d.kind](d); });
  app.bus.on('world:leave', () => { closeTicket(); number(null); offMark?.(); offMark = null; marked = ''; counted = 0; late = false; });
}
