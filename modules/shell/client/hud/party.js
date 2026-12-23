// The people you travel with: who they are, where they are, and how they are doing in a fight. Owner: W18.1.
// The module social keeps the parties and draws no frames of its own; it leaves that to the shell (see its client/party.js).
import { HUD } from '../../shared/ids.js';

const ROOMY = 4;                   // more people than this get flatter frames, so that the corner stays a corner

export function createParty(shell) {
  const { app } = shell, { h, icon } = app.ui, [slot, order] = HUD.party;
  const frames = new Map();        // user id -> frame
  let party = null;

  const box = h('div.shell-party', { role: 'list', 'aria-label': 'Your party' });
  const part = app.ui.hud({ id: 'shell.party', slot, order, mount(el) { el.append(box); } });
  part.show(false);

  function build() {
    const f = { sign: h('span.shell-mate-sign'), lead: h('span.shell-mate-lead', { hidden: true, title: 'Leads the party' }, icon('crown')), name: h('b.truncate'), where: h('span.shell-mate-where.truncate'), bar: h('i') };
    f.meter = h('span.shell-mate-hp', { hidden: true }, f.bar);
    f.el = h('div.shell-mate', { role: 'listitem' }, f.sign, h('span.shell-mate-text', null, h('span.shell-mate-name', null, f.name, f.lead), f.where), f.meter);
    f.hp = null;
    return f;
  }

  function whereOf(m) {
    if (!m.online) return 'offline';
    if (app.players.get(m.id)) return '';
    if (!m.world) return 'somewhere private';
    return m.world.id === app.store.get('world')?.id ? 'another copy of this world' : m.world.name;
  }

  function health(f, id) {
    const hp = app.players.get(id)?.extra?.hp, value = Number.isFinite(hp) ? Math.max(0, Math.min(100, hp)) : null;
    if (value === f.hp) return;
    f.hp = value;
    f.meter.hidden = value === null;
    if (value === null) return;
    f.bar.style.transform = `scaleX(${value / 100})`;
    f.meter.classList.toggle('is-low', value <= 30);
  }

  function fill(f, m) {
    const where = whereOf(m);
    f.sign.textContent = m.initials || m.name.slice(0, 3).toUpperCase();
    f.el.style.setProperty('--mate', m.color);
    f.name.textContent = m.name;
    f.lead.hidden = m.id !== party.leader;
    f.where.textContent = where;
    f.where.hidden = !where;
    f.el.classList.toggle('is-off', !m.online);
    f.el.classList.toggle('is-away', m.online && !!where);
    health(f, m.id);
  }

  function draw() {
    const me = app.store.get('me')?.id, mates = party?.members.filter(m => m.id !== me) ?? [], ids = new Set(mates.map(m => m.id));
    for (const [id, f] of frames) if (!ids.has(id)) { f.el.remove(); frames.delete(id); }
    part.show(mates.length > 0);
    box.classList.toggle('is-many', mates.length > ROOMY);
    mates.forEach((m, i) => {
      let f = frames.get(m.id);
      if (!f) frames.set(m.id, f = build());
      fill(f, m);
      if (box.children[i] !== f.el) box.insertBefore(f.el, box.children[i] ?? null);
    });
  }

  for (const evt of ['player:join', 'world:enter']) app.bus.on(evt, () => { if (party) draw(); });
  // The news comes just before the figure goes, so look again a moment later.
  app.bus.on('player:leave', ({ player }) => { if (frames.has(player.id)) queueMicrotask(draw); });
  app.bus.on('player:update', ({ player, patch }) => { const f = patch.extra && frames.get(player.id); if (f) health(f, player.id); });

  return { set(next) { party = next; draw(); } };
}
