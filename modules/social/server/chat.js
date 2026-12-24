// Chat: who said what to whom. Owner: W10.1.
//
// createChat(s) returns
//   system(target, text)   a line without a speaker. target: a room object, a user id, or 'all'
//
// Every line is a LINE as described in docs/squads/L10.md. The server alone decides who gets it: people in the same room, the party,
// the Row, or the two who whisper, and never anybody who blocked the speaker or was blocked by them.
import { randomInt } from 'node:crypto';

const KEEP = 30;                         // lines remembered per room, party and Row
const LONGEST_NAME = 20;
const LOOKS_AFTER = new Set(['mod', 'admin']);       // roles that others see beside the name
const LONGEST_SYSTEM = 600;

const HELP = [
  'The sign in front of the line says who hears you: this world, your party, your Row, or a whisper. Choose it there.',
  '/p text: to your party',
  '/r text: to your Row',
  '/w name text: only to that person',
  '/me text: says what you are doing',
  '/coin: flips a coin that nobody can cheat',
].join('\n');

export function createChat(s) {
  const { k } = s;
  // What was said, by place: a room object, 'party:<id>' or 'row:<id>'. Each entry is { line, by, ears }; ears is who could hear it, null for a room.
  const memory = new Map();

  function remember(place, line, ears = null) {
    let list = memory.get(place);
    if (!list) memory.set(place, list = []);
    list.push({ line, by: line.from?.id ?? null, ears: ears && new Set(ears) });
    if (list.length > KEEP) list.shift();
  }

  function lineOf(channel, kind, from, text) {
    return { id: k.uid('l'), channel, kind, from, text, at: k.now() };
  }
  /** role is there only for whoever looks after the place: the browser draws a mark for it that no name and no tag can imitate. */
  function speaker(user) {
    return { id: user.id, name: user.name, color: user.color, row: s.rows.of(user.id) ?? null, ...(LOOKS_AFTER.has(user.role) && { role: user.role }) };
  }

  // ── who hears it ────────────────────────────────────────────────────────
  /**
   * Where a line of this channel goes: { place, ears }. Throws a sentence when the speaker has no such company.
   * group: the party or the Row the line was written for. When it is another one by now, the line goes nowhere.
   */
  function company(channel, ctx, group) {
    const me = ctx.user.id;
    if (channel === 'party') {
      const party = s.party.of(me) ?? k.fail('You are not in a party. Walk up to somebody and invite them.');
      if (group && group !== party.id) k.fail('You wrote that for another party. Choose again who hears it.');
      return { place: `party:${party.id}`, ears: party.members };
    }
    if (channel === 'row') {
      const row = s.rows.of(me) ?? k.fail('You are not in a Row yet. You can start one in the People panel, on the page Row.');
      if (group && group !== row.id) k.fail('You wrote that for another Row. Choose again who hears it.');
      return { place: `row:${row.id}`, ears: s.rows.members(row.id).map(m => m.id) };
    }
    if (!ctx.room) k.fail('You are between two worlds right now. Say it again in a moment.');
    return { place: ctx.room, ears: ctx.room.players.keys() };
  }

  function speak(ctx, channel, kind, text, group) {
    const { place, ears } = company(channel, ctx, group), me = ctx.user.id;
    const heard = [...ears].filter(id => id === me || !s.blocked(me, id)), line = lineOf(channel, kind, speaker(ctx.user), text);
    remember(place, line, channel === 'here' ? null : heard);
    s.tellMany(heard, 'social.line', line);
  }

  function whisper(ctx, to, kind, text) {
    const me = ctx.user.id, name = s.nameOf(to);
    s.mayReach(me, to);
    // Somebody who takes no whispers looks exactly like somebody who blocked you: nobody is told which of the two it is.
    if (k.tryUse('accounts')?.allows?.(to, 'whisper', me) === false) k.fail(`${name} cannot be reached.`);
    if (!k.users.isOnline(to)) k.fail(`${name} is not online right now. A letter would wait for them.`);
    const line = { ...lineOf('whisper', kind, speaker(ctx.user), text), to: { id: to, name } };
    s.tellMany([me, to], 'social.line', line);
  }

  // ── commands ────────────────────────────────────────────────────────────
  /** Splits 'Ann Lee come here' into the person and the text. Names may contain spaces, so the longest name that exists wins. */
  function addressee(rest) {
    if (!rest) k.fail('Whisper to whom? Write /w, the name, then your text.');
    const words = rest.split(' ');
    for (let n = words.length; n > 0; n--) {
      const name = words.slice(0, n).join(' ');
      if (name.length > LONGEST_NAME) continue;
      const user = k.users.byName(name);
      if (user) return { user, text: words.slice(n).join(' ') };
    }
    return k.fail('Nobody has that name. Write /w, the name, then your text.');
  }

  /** What somebody typed, as { channel, to, kind, text }, or { help: true }. */
  function understand({ channel, to, text }) {
    const plain = { channel, to, kind: 'say', text };
    if (text[0] !== '/') return plain;
    const [, word, rest] = /^\/(\S*) ?(.*)$/s.exec(text);
    switch (word.toLowerCase()) {
      case 'p': return { channel: 'party', kind: 'say', text: rest };
      case 'r': return { channel: 'row', kind: 'say', text: rest };
      case 'w': { const { user, text: said } = addressee(rest); return { channel: 'whisper', to: user.id, kind: 'say', text: said }; }
      case 'me': return { ...plain, kind: 'me', text: rest };
      case 'coin': return { ...plain, kind: 'coin', text: randomInt(2) ? 'heads' : 'tails' };
      case 'help': return { help: true };
      default: return k.fail(`There is no command "/${word.slice(0, 16)}". Write /help to see what there is.`);
    }
  }

  s.on('social.say', (ctx, d) => {
    const said = understand(d), me = ctx.user.id;
    if (said.help) { s.tell(me, 'social.line', lineOf('here', 'system', null, HELP)); return {}; }
    s.mayTalk(me);
    const text = said.kind === 'coin' ? said.text : s.clean(said.text).trim();
    if (!text) k.fail(said.kind === 'me' ? 'What are you doing? Write it after /me.' : d.text[0] === '/' ? 'Your text is missing. Write it after the command, for example /p hello.' : 'There is nothing to read in that.');
    if (said.channel === 'whisper') whisper(ctx, said.to ?? k.fail('Whisper to whom? Write /w, the name, then your text.'), said.kind, text);
    else speak(ctx, said.channel, said.kind, text, said.channel === d.channel ? d.to : null);
    return {};
  });

  // ── what was said before ────────────────────────────────────────────────
  s.on('social.history', ctx => {
    const me = ctx.user.id, party = s.party.of(me), row = s.rows.of(me), lines = [];
    for (const place of [ctx.room, party && `party:${party.id}`, row && `row:${row.id}`]) {
      for (const { line, by, ears } of memory.get(place) ?? []) {
        if ((!ears || ears.has(me)) && (!by || by === me || !s.blocked(me, by))) lines.push(line);
      }
    }
    return { lines: lines.sort((a, b) => a.at - b.at) };
  });

  k.bus.on('room:close', ({ room }) => { memory.delete(room); });
  k.bus.on('social:party', ({ id, members }) => { if (!members?.length) memory.delete(`party:${id}`); });
  k.bus.on('social:row', ({ rowId, joined }) => { if (!joined && !s.rows.members(rowId).length) memory.delete(`row:${rowId}`); });

  function system(target, text) {
    const line = lineOf('here', 'system', null, String(text ?? '').slice(0, LONGEST_SYSTEM));
    if (!line.text) return;
    if (target === 'all') k.net.toAll('social.line', line);
    else if (typeof target === 'string') s.tell(target, 'social.line', line);
    else if (target?.players) { remember(target, line); target.send('social.line', line); }
  }

  return { system };
}
