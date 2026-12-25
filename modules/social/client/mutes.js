// "Mute for me": the words of one person are not shown to this player and their voice is not heard, until the player takes it back. Nobody else is told, and
// friendship, party and everything else go on. It is kept in this browser, like the list of voices one does not hear. Owner: L10.
//
// createMutes(c) returns
//   has(userId)       true while this person is muted here
//   list()            their ids
//   set(person, on)   person: { id, name }
//   watch(fn)         fn runs after every change. Returns Off
const MUTED = 'social.muted', MOST = 200;

export function createMutes({ app }) {
  const { settings, ui } = app;
  const list = () => { const ids = settings.get(MUTED); return Array.isArray(ids) ? ids : []; };
  const has = id => list().includes(id);

  function set({ id, name }, on) {
    const others = list().filter(x => x !== id);
    settings.set(MUTED, on ? [...others, id].slice(-MOST) : others);
    ui.toast(on ? `You no longer read or hear ${name}. They are not told.` : `${name} is not muted for you any more.`, { icon: on ? 'ear-off' : 'ear' });
  }

  ui.playerMenu({
    id: 'social.mute', group: 'more', order: 70, icon: 'ear-off',
    label: p => (has(p.id) ? 'Take the mute back' : 'Mute for me'), run: p => set(p, !has(p.id)),
  });

  return { has, list, set, watch: fn => settings.on(MUTED, fn) };
}
