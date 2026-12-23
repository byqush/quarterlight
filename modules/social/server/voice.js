// Introduces browsers to each other so that people standing close can talk. Sound never passes through the server. Owner: W10.5.
//
// 'social.voice.on' switches voice on or off for this room, everybody sees it as extra.voice. 'social.voice.signal' passes one message on, unread, between
// two people of the same room who both have voice on, stand near each other and are not blocked. On its own the server sends
//   social.voice.signal { from, data: { k: 'end' } }   this connection must end, for example because one of the two has blocked the other
//   social.voice.off    { reason }                     voice was switched off for you
import { NEAR } from '../shared/messages.js';

const ON = 'social.voice';               // in player.data
const REACH = NEAR.voice * 2;            // metres. Browsers let go a little later than voices fade, and learn each other's address: nobody farther away gets it

export function createVoice(s) {
  const { k } = s;
  const speaks = p => Boolean(p?.data[ON]);

  function set(player, on) {
    player.data[ON] = on;
    player.extra({ voice: on ? true : null });
  }

  s.on('social.voice.on', (ctx, { on }) => {
    if (on) s.mayTalk(ctx.user.id);
    set(ctx.player, on);
    return {};
  });

  s.on('social.voice.signal', (ctx, { to, data }) => {
    const me = ctx.player, other = ctx.room.players.get(to);
    if (!speaks(me)) k.fail('Switch voice on first.');
    // One sentence for every reason, so that nobody can find out who has blocked them.
    if (other === me || !speaks(other) || s.blocked(me.id, to) || Math.hypot(other.x - me.x, other.y - me.y, other.z - me.z) > REACH) k.fail('There is no voice between you two right now.');
    s.tell(to, 'social.voice.signal', { from: me.id, data });
    return {};
  });

  k.bus.on('accounts:block', ({ userId, otherId, on }) => {
    const a = k.rooms.playerOf(userId), b = k.rooms.playerOf(otherId);
    if (!on || !speaks(a) || !speaks(b) || a.room !== b.room) return;
    s.tell(userId, 'social.voice.signal', { from: otherId, data: { k: 'end' } });
    s.tell(otherId, 'social.voice.signal', { from: userId, data: { k: 'end' } });
  });

  // Without the mark everybody else's browser hangs up, whatever the muted one does.
  k.bus.on('accounts:punished', ({ userId }) => {
    const p = k.rooms.playerOf(userId);
    if (!speaks(p) || !k.tryUse('accounts')?.muted?.(userId)) return;
    set(p, false);
    s.tell(userId, 'social.voice.off', { reason: 'You are muted for now, so voice was switched off.' });
  });

  return {};
}
