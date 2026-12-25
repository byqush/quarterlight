// Who has come and who has gone, in one line, while so few people are here that it is news. People of the house are no players and never named here.
// The line waits while one is in the middle of something that is no place for it, and is dropped when it is too old. Whoever has just come carries a mark on the
// compass for a minute; friends and the party have one there anyway.
const FEW = 5;                       // real people in this room, oneself included: from so many on nobody is announced
const AFTER = { came: 1.5, left: 12 };       // seconds: first one sees and hears them come, and a friend's "is online" is known by then; whoever only loads the page again has not left
const EVERY = 10, AGAIN = 300;       // seconds between two lines, and between two of the same kind about the same person, unless "has left" was the last word about somebody who is back
const STALE = 60, MARK = 60;         // seconds after which nobody has to hear it any more, and for which the mark stands
const LOOK = 0.5;                    // seconds between two looks
const HIDDEN_Y = -50000;             // metres: below this stands whoever is not shown on this screen

export function createNews(app) {
  const { bus, engine, ui, players } = app, said = new Map(), marks = new Map();       // said: kind and user id -> when. marks: user id -> { off, until }
  let waiting = [], last = -Infinity, looked = 0;
  const social = () => app.tryUse('social'), seen = id => { const p = players.get(id); return p && p.y > HIDDEN_Y ? p : null; };

  const when = (kind, id) => said.get(`${kind} ${id}`) ?? -Infinity;
  /** Has this been said of them a short while ago, and is it still the last word? */
  const old = (kind, id) => engine.time - when(kind, id) < AGAIN && !(kind === 'came' && when('left', id) > when('came', id));

  function hear(p, kind) {
    const back = waiting.length;
    waiting = waiting.filter(n => n.id !== p.id);
    if (waiting.length < back) return;                               // came and went, or went and came, before anybody had heard of it
    if (p.me || p.y <= HIDDEN_Y || players.all().length >= FEW || old(kind, p.id)) return;
    const news = { id: p.id, name: p.name, kind, at: engine.time };
    waiting.push(news);
    // The party travels together and is told so already.
    if (social()?.inParty?.()) app.net.request('social.party.get', {}).then(({ party }) => { if (party?.members.some(m => m.id === p.id)) waiting = waiting.filter(n => n !== news); }, () => {});
  }

  function tell({ id, name, kind }) {
    if (kind === 'came' && !seen(id)) return;
    last = engine.time;
    said.set(`${kind} ${id}`, last);
    const world = app.store.get('world')?.name ?? 'this world';
    if (kind === 'left') { unmark(id); ui.toast(`${name} has left ${world}.`, { icon: 'log-out' }); return; }
    const key = app.input.device === 'touch' ? '' : app.input.glyph('panel.social.people');
    ui.toast(`${name} has come to ${world}.${key ? ` ${key} shows who is here.` : ''}`, { icon: 'users', instead: `${name} has just arrived here.` });
    if (social()?.isFriend?.(id)) return;
    const off = app.tryUse('shell')?.marker?.({ id: `avatars.came:${id}`, at: () => seen(id), label: name, kind: 'friend', world: false });
    if (off) marks.set(id, { off, until: last + MARK });
  }
  function unmark(id) { marks.get(id)?.off(); marks.delete(id); }

  engine.onUpdate(() => {
    const now = engine.time;
    if ((!waiting.length && !marks.size) || now - looked < LOOK) return;
    looked = now;
    for (const [id, m] of marks) if (now > m.until) unmark(id);
    waiting = waiting.filter(n => now - n.at < STALE);
    const next = waiting.findIndex(n => now - n.at >= AFTER[n.kind]);
    if (next < 0 || now - last < EVERY || ui.root.classList.contains('has-banner') || ui.occupied('build')) return;
    tell(waiting.splice(next, 1)[0]);
  });
  bus.on('player:join', ({ player }) => hear(player, 'came'));
  bus.on('player:leave', ({ player }) => hear(player, 'left'));
  bus.on('world:leave', () => { waiting = []; for (const id of [...marks.keys()]) unmark(id); });
}
