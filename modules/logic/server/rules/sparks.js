// Which sparks lie there, and for whom. Browsers see { off: true } when a spark is gone for everybody, or { got: [user ids] } when each
// person has their own. In a run every runner has their own, whatever the settings say.

const own = (g, game) => g.data.each || game?.kind === 'run';

export const lies = (g, userId) => !g.pub.off && !g.pub.got?.includes(userId);

/** The spark lies there again: for one person, or for everybody. */
export function again(g, userId = null) {
  if (!g.pub.off && !g.pub.got) return;
  if (!userId || !g.pub.got) { if (!userId) g.show({ off: null, got: null }); return; }
  if (!g.pub.got.includes(userId)) return;
  const got = g.pub.got.filter(id => id !== userId);
  g.show({ got: got.length ? got : null });
}

export function take(g, player, game) {
  const mine = own(g, game);
  if (mine) g.show({ got: [...(g.pub.got ?? []), player.id] }); else g.show({ off: true });
  g.takes = (g.takes ?? 0) + 1;
  const turn = g.takes;
  if (g.data.back > 0) g.after(g.data.back * 1000, () => { if (mine) again(g, player.id); else if (g.takes === turn) again(g); });
}

/** Has everybody in this game taken what there was to take here? */
export const spent = (g, game) => (own(g, game) ? [...game.players.values()].every(P => P.state !== 'run' || g.pub.got?.includes(P.id)) : !!g.pub.off);
