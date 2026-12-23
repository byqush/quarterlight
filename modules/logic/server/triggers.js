/** Behaviour of the triggers (shared/defs/triggers.js). */
export function triggers(k, { engine, who }) {
  engine.gadget('logic:button', {
    use(g, player) {
      if (g.now < (g.state.until ?? 0)) return {};
      g.state.until = g.now + g.data.rest * 1000;
      g.show({ n: (g.pub.n ?? 0) + 1 });
      g.out('pressed', 1, player);
      return {};
    },
  });
  engine.gadget('logic:plate', {
    tick(g) {
      let count = 0, first = null;
      for (const p of g.room.players.values()) if (who.standsOn(p, g.prop, 1.6, 1.6, 0.08) && who.passes(g.room, p, g.data.who)) { count++; first ??= p; }
      const on = count >= g.data.people;
      if (on === g.state.on) return;
      g.state.on = on;
      g.show({ on });
      g.out('on', on, first);
      if (on) g.out('stepped', 1, first); else g.out('left');
    },
  });
}
