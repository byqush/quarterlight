// The gate: stands before every handler of every module and turns back what somebody does not want to receive. Owner: W09.5.
//
// Only messages in the table below are looked at; for all others the hook is one lookup in a Map. Whoever is turned back always reads the same
// sentence, so nobody can tell a block from a privacy setting. Modules that are not there simply never send their messages.
//
// Left out on purpose, because their handlers ask `accounts` themselves and have ONE sentence for every reason ("too far away", "voice is off", "blocked").
// A second sentence from here would give the block away: social.voice.signal, avatars.ask.

const LONGEST_NAME = 20;

export function createGate(a, allows) {
  const { k } = a;

  /**
   * Who a chat line is whispered to, or null. Commands count more than the channel, exactly as in modules/social/server/chat.js:
   * "/w Ann Lee come here" is a whisper from every channel (the longest name that exists wins), "/p hello" is none, even in the channel for whispers.
   */
  function whisperedTo({ channel, to, text }) {
    if (text[0] !== '/') return channel === 'whisper' ? to : null;
    const [, word, rest] = /^\/(\S*) ?(.*)$/s.exec(text);
    if (/^(me|coin)$/i.test(word)) return channel === 'whisper' ? to : null;
    if (word.toLowerCase() !== 'w') return null;
    const words = rest.split(' ');
    for (let n = Math.min(words.length, LONGEST_NAME); n > 0; n--) {
      const name = words.slice(0, n).join(' ');
      if (!name || name.length > LONGEST_NAME) continue;
      const user = k.users.byName(name);
      if (user) return user.id;
    }
    return null;
  }

  // message -> which setting decides (a key of PRIVACY), and whom it is for
  const table = new Map([
    ['social.say', { what: 'whisper', to: whisperedTo }],
    ['social.letter.send', { what: 'whisper', to: d => d.to }],
    ['social.party.invite', { what: 'invite', to: d => d.to }],
    ['social.row.invite', { what: 'invite', to: d => d.to }],
    ['social.call', { what: 'invite', to: d => d.id }],
    ['worlds.call', { what: 'invite', to: d => d.userId }],
    ['economy.trade', { what: 'trade', to: d => d.user }],
    ['hunt.give', { what: 'trade', to: d => d.to }],
  ]);

  k.net.use((ctx, type, data) => {
    const rule = table.get(type);
    if (!rule) return;
    const to = rule.to(data);
    if (!to || to === ctx.user.id) return;                   // the handler has its own words for that
    const person = k.users.get(to);
    if (person && !allows(to, rule.what, ctx.user.id)) k.fail(`${person.name} cannot be reached.`);
  });

  return { types: [...table.keys()] };
}
