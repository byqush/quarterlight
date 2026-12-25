// W07.2: who may come, who builds, who is not welcome. The People tab, and rows of people for other tabs.
import { addressFor } from './address.js';

export const ACCESS = [
  { id: 'private', title: 'Private', icon: 'lock', line: 'You, your builders, and whoever you invite.' },
  { id: 'unlisted', title: 'Unlisted', icon: 'link', line: 'Whoever has the address. It is shown nowhere.' },
  { id: 'public', title: 'Public', icon: 'globe', line: 'Everybody. It stands in the atlas and over the city.' },
];

/** One person in a list: initials, name, a line, buttons. */
export function person(s, p, { line, tone, actions = [] } = {}) {
  const { h } = s;
  return h('div.item.worlds-keep-person', { data: { user: p.userId } },
    h('span.initials', { style: { '--tone': /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : null }, 'aria-hidden': 'true' }, p.initials || '???'),
    h('div.item-main', null, h('div.item-title.truncate', null, p.name), h('div.item-sub', null, p.online ? h('span.dot.on', { 'aria-hidden': 'true' }) : null, line ?? (p.online ? ' Online' : 'Not here right now'))),
    actions.length ? h('div.worlds-keep-acts', null, actions.map(a => h('button.small', { class: a.kind ?? 'ghost', title: a.help, style: tone ? { '--tone': tone } : null, onclick: e => a.run(e.currentTarget) }, a.label))) : null);
}

/** Copies a text and says so. */
export async function copy({ app, c }, text) {
  if (await c.copy(text)) app.ui.toast('Copied.', { kind: 'good', icon: 'copy' });
  else app.ui.toast(`Your browser does not let me copy. It is: ${text}`, { kind: 'warn', ms: 9000 });
}

const names = list => (list.length > 4 ? `${list.slice(0, 3).join(', ')} and ${list.length - 3} others` : list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);

const MOST_AT_ONCE = 100;                        // names in one message, see 'home' in shared/messages.js
/** Sends people home, and says when somebody can come back all the same. */
async function sendHome(s, people) {
  const { app, c, ui } = s, coded = people.filter(p => p.code).map(p => p.name), one = people.length === 1;
  for (let i = 0; i < people.length; i += MOST_AT_ONCE) await c.ask('home', { world: s.d.card.id, who: people.slice(i, i + MOST_AT_ONCE).map(p => p.userId) });
  app.audio.play('door:close');
  ui.toast(`${names(people.map(p => p.name))} ${one ? 'is' : 'are'} on the way home.${coded.length ? ` ${one ? 'They have' : `${names(coded)} ${coded.length > 1 ? 'have' : 'has'}`} a code that still lets them in. You can withdraw it under Invitations.` : ''}`, coded.length ? { kind: 'warn', icon: 'ticket', ms: 9000 } : { kind: 'good' });
  if (s.open()) await s.load();
}

/**
 * The door is closed, and somebody it is closed to still stands inside. A guest who was called looks just like a stranger from here, so the owner is asked, by name.
 * who(p): only about people this says yes to.
 */
export async function whoStays(s, who = () => true) {
  const { card, may } = s.d;
  if (!may.manage) return;
  const left = (await s.c.ask('keep', { world: card.id })).here.filter(p => p.shut && who(p)), one = left.length === 1;
  if (!left.length) return;
  const them = names(left.map(p => p.name));
  if (await s.ui.confirm(`${them} ${one ? 'is' : 'are'} still in ${card.name}. Send them home?\nThe door is closed, but whoever is inside stays, and sees and hears what happens there. ${one ? 'You can also send them later' : 'You can also send them one by one'}, under Visiting right now.`, { yes: 'Send them home', no: 'Let them stay' })) await sendHome(s, left);
}

/** Opens or closes the doors. The first time a world opens to everybody, the coin is offered. */
async function setAccess(s, id) {
  const { app, c, ui, d } = s, { card, may } = d;
  if (id === 'public' && !card.lit && may.manage) {
    const answer = await ui.dialog({
      title: `Open ${card.name} to everybody?`,
      body: 'Drop a coin in and its marquee ignites over the city for everyone to see. Or open the doors quietly: it stands in the atlas, but dark, and you can light it any time.',
      actions: [{ id: 'cancel', label: 'Not yet' }, { id: 'dark', label: 'Open without light' }, { id: 'coin', label: 'Drop a coin in', primary: true }],
    });
    if (!answer || answer.action === 'cancel') return;
    if (answer.action === 'coin') {
      await c.parts.ignite.ignite(card.id);
      if (s.open()) await s.load();
      return;
    }
  }
  await s.patch({ visibility: id });
  app.audio.play(id === 'private' ? 'door:close' : 'door:open');
  if (id === 'private') {
    if (s.open()) s.draw();                       // the door is seen to be closed while the question stands there
    await whoStays(s);
  }
  if (s.open()) await s.load();                  // whoever is in there now has other buttons, whichever way the door went
}

export function peopleTab(s, el) {
  const { app, ui, h, icon, d } = s, { card, may } = d, me = app.store.get('me')?.id;
  const { manage } = may, by = role => d.members.filter(m => m.role === role);
  const role = (p, next, done) => button => s.try(async () => {
    await s.ask('role', { who: p.userId, role: next });
    d.here = d.here.filter(x => x.userId !== p.userId);
    app.audio.play('relay:click');
    if (done) ui.toast(done, { kind: 'good' });
    s.draw();
  }, button);
  const remove = p => async button => {
    let home = false;
    if (!await s.try(async () => { ({ home = false } = await s.ask('role', { who: p.userId, role: 'visitor' })); }, button)) return;
    app.audio.play(home ? 'door:close' : 'relay:click');
    if (home) ui.toast(`${p.name} is no longer a builder and is back in the city.`, { kind: 'good' });
    await s.try(() => whoStays(s, x => x.userId === p.userId));
    if (s.open()) await s.load();
  };
  const ban = p => async button => {
    if (await ui.confirm(`Ban ${p.name} from ${card.name}?\nThey leave at once and cannot come back until you let them.`, { yes: 'Ban', no: 'Cancel', danger: true })) role(p, 'banned', `${p.name} cannot come here any more.`)(button);
  };

  // ── who may come ──
  if (!d.world.system) {
    const group = h('div.worlds-keep-access', { role: 'radiogroup', 'aria-label': 'Who may come' }, ACCESS.map(a => h('button', {
      role: 'radio', 'aria-checked': card.visibility === a.id, disabled: !may.settings, onclick: e => {
        if (card.visibility === a.id) return;
        s.try(() => setAccess(s, a.id), e.currentTarget).then(() => { if (s.open()) s.draw(); });
      },
    }, icon(a.icon, 22), h('span', null, h('b', null, a.title), h('span', null, a.line)))));
    const parts = [h('h3', null, 'Who may come'), group];
    if (card.visibility === 'public' && !card.lit && manage) {
      parts.push(h('div.worlds-keep-note.row.spread', null, h('span', null, 'Its marquee is still dark.'), h('button.small', { onclick: e => s.try(async () => { await s.c.parts.ignite.ignite(card.id); if (s.open()) await s.load(); }, e.currentTarget) }, 'Drop a coin in')));
    }
    if (card.visibility !== 'private') {
      const { url: address, note } = addressFor(card.slug, d.door, location);
      parts.push(h('div.field', null, h('label.field-label', { for: 'worlds-keep-address' }, 'Its address'),
        h('div.row.gap-s', null, h('input', { id: 'worlds-keep-address', type: 'text', readonly: true, value: address, 'aria-describedby': note ? 'worlds-keep-reach' : null, onfocus: e => e.target.select(), onclick: e => e.target.select() }), h('button.square', { 'aria-label': 'Copy the address', title: 'Copy the address', onclick: () => copy(s, address) }, icon('copy'))),
        note ? h('p.field-help', { id: 'worlds-keep-reach' }, note) : null));
    }
    el.append(h('section', null, parts));
  }

  // ── builders ──
  const handOver = p => async () => {
    const answer = await ui.dialog({
      title: `Hand ${card.name} to ${p.name}?`, body: `It belongs to ${p.name} then, with everything in it. You stay as a builder, and only ${p.name} can give it back.`,
      fields: [{ key: 'name', label: `Type the name of the world: ${card.name}`, type: 'text', max: 60 }], actions: [{ id: 'cancel', label: 'Keep it' }, { id: 'give', label: 'Hand it over', primary: true, danger: true }],
    });
    if (answer?.action !== 'give') return;
    if (answer.values.name.trim().toLowerCase() !== card.name.toLowerCase()) { ui.toast('That was not the name. Nothing has changed.', { kind: 'warn' }); return; }
    if (await s.try(() => s.ask('role', { who: p.userId, role: 'owner' }))) { ui.toast(`${card.name} belongs to ${p.name} now.`, { kind: 'good', icon: 'crown' }); await s.fresh(); await s.load(); }
  };
  const builders = [...by('owner'), ...by('editor')].map(p => person(s, p, {
    line: p.role === 'owner' ? ` ${p.userId === me ? 'You, the owner' : 'The owner'}` : p.userId === me ? ' You' : undefined,
    actions: manage && p.role === 'editor' ? [
      { label: 'Hand over', help: `Give the whole world to ${p.name}`, run: handOver(p) }, { label: 'Remove', help: 'No longer a builder', run: remove(p) }] : [],
  }));
  const section = h('section', null, h('h3', null, 'Builders'), builders.length ? h('div.list', null, builders) : h('p.sub', null, 'Nobody but the house.'));
  if (manage) {
    const name = h('input', { type: 'text', maxlength: 20, placeholder: 'Name of a player', 'aria-label': 'Name of a player', autocomplete: 'off', spellcheck: 'false', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); add.click(); } } });
    const add = h('button', { onclick: () => {
      const who = name.value.trim();
      if (!who) { name.focus(); return; }
      s.try(async () => { await s.ask('role', { who, role: 'editor' }); ui.toast(`${who} can build here now.`, { kind: 'good', icon: 'hammer' }); await s.load(); }, add);
    } }, 'Make builder');
    section.append(h('div.row.gap-s.worlds-keep-add', null, name, add));
    if (d.rules.build === 'none') section.append(h('p.worlds-keep-note', null, 'Nobody can build at the moment. That is set under Rules.'));
  }
  el.append(section);

  // ── who is here, who is not welcome ──
  if (d.here.length) {
    el.append(h('section', null, h('h3', null, 'Visiting right now'), h('div.list', null, d.here.map(p => person(s, p, {
      line: p.code ? ' Here, with a code' : ' Here', actions: manage ? [{ label: 'Make builder', run: role(p, 'editor', `${p.name} can build here now.`) },
        ...(p.shut ? [{ label: 'Send home', help: 'Back to the city. The door is closed behind them', run: b => s.try(() => sendHome(s, [p]), b) }] : []), { label: 'Ban', kind: 'danger', run: ban(p) }] : [],
    })))));
  }
  const banned = by('banned');
  if (banned.length && manage) {
    el.append(h('section', null, h('h3', null, 'Not welcome'), h('div.list', null, banned.map(p => person(s, p, { line: 'Banned', actions: [{ label: 'Let back in', run: role(p, 'visitor') }] })))));
  }
}
