// The people you travel with: who they are, where they are, and how they are doing in a fight. Owner: W18.1.
// The module social keeps the parties and draws no frames of its own; it leaves that to the shell (see its client/party.js).
import { HUD } from '../../shared/ids.js';

const ON_THE_WAY = 15000;          // ms after somebody has left this room in which nobody asks where they are: they stand between two worlds, and the server still says the old one
const TRIP = 40000;                // ms a party may need from "Following Mia" until the last one stands in the new world
const ROOMY = 4;                   // more people than this get flatter frames, so that the corner stays a corner

export function createParty(shell) {
  const { app } = shell, { h, icon } = app.ui, [slot, order] = HUD.party;
  const frames = new Map();        // user id -> frame
  const gone = new Map();          // user id -> when they went out of this room
  let party = null, timer = 0, trip = -Infinity;       // trip: when the leader last took us along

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
    if (m.travels) return 'on the way';
    if (performance.now() - (gone.get(m.id) ?? -Infinity) < ON_THE_WAY && (!m.world || m.world.id === app.store.get('world')?.id)) return 'on the way';
    if (!m.world) return 'somewhere private';
    return m.world.id === app.store.get('world')?.id ? 'another room of this world' : m.world.name;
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

  function left(id, now) {
    gone.set(id, now);
    clearTimeout(timer);
    timer = setTimeout(draw, ON_THE_WAY + 50);
  }
  app.net.on('social.party.move', d => { trip = d.off ? -Infinity : performance.now(); });
  app.bus.on('world:enter', () => {
    const now = performance.now(), together = now - trip < TRIP;       // we go one after the other: whoever is not here yet is still on the way
    gone.clear();
    if (together) for (const id of frames.keys()) if (!app.players.get(id)) left(id, now);
    if (party) draw();
  });
  app.bus.on('player:join', ({ player }) => { gone.delete(player?.id); if (party) draw(); });
  // The news comes just before the figure goes, so look again a moment later. And once more when nobody can still be on the way.
  app.bus.on('player:leave', ({ player }) => {
    if (!frames.has(player.id)) return;
    left(player.id, performance.now());
    queueMicrotask(draw);
  });
  app.bus.on('player:update', ({ player, patch }) => { const f = patch.extra && frames.get(player.id); if (f) health(f, player.id); });

  return { set(next) { party = next; draw(); } };
}
