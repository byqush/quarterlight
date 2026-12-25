// Behaviour of the answers (shared/defs/answers.js): light, sound and words.
//
// What they show (room state of the gadget):
//   lamp                  { on }
//   lamps of the shelf    { off: true } while a wire keeps them dark, otherwise nothing (shared/defs/lamps.js)
//   chime, confetti       { n: how often }          a browser that was already here rings when the number changes, a newcomer hears nothing
//   announcer             { n: how often }          the words travel as logic.say { text }, only to those who are meant
//   number screen         { v: number }

const MOST = 999999999;                  // the largest number a screen shows
const GAP = { chime: 100, confetti: 250, announcer: 1000 };       // milliseconds between two of them, whatever the wires say

export function answers(k, { engine }) {
  // ── lamp ────────────────────────────────────────────────────────────────
  const light = g => { const on = g.on('light', g.data.start); if (on !== g.pub.on) g.show({ on }); };
  engine.gadget('logic:lamp', { setup: light, input: light, changed: light });
  // The lamps of the shelf are lit by themselves. Most of them never see a wire, and of those nobody has to be told anything.
  const shine = g => { const off = !g.on('light', true); if (off !== !!g.pub.off) g.show({ off: off || null }); };
  for (const { id, lamp } of k.reg.kind('gadgets').all()) if (lamp) engine.gadget(id, { setup: shine, input: shine });

  // ── once, for everybody nearby ──────────────────────────────────────────
  const last = new WeakMap();            // gadget -> when it last did something
  const once = gap => ({
    setup(g) { g.show({ n: 0 }); },
    input(g) {
      if (g.now - (last.get(g) ?? -Infinity) < gap) return;
      last.set(g, g.now);
      g.show({ n: g.pub.n + 1 });
    },
  });
  engine.gadget('logic:chime', once(GAP.chime));
  engine.gadget('logic:confetti', once(GAP.confetti));

  // ── announcer ───────────────────────────────────────────────────────────
  const told = new WeakMap();            // gadget -> Map listener -> when it was last spoken to
  engine.gadget('logic:announcer', {
    setup(g) { g.show({ n: 0 }); },
    input(g, port, value, player) {
      const words = g.data.text.trim();
      if (!words) return;
      const one = g.data.to === 'one' && player, listener = one ? player.id : '';        // a clock is nobody: then it speaks to all
      let heard = told.get(g);
      if (!heard) told.set(g, heard = new Map());
      if (g.now - (heard.get(listener) ?? -Infinity) < GAP.announcer) return;
      for (const [id, at] of heard) if (g.now - at > GAP.announcer) heard.delete(id);
      heard.set(listener, g.now);

      const said = words.replaceAll('{name}', player?.name ?? 'Somebody'), clean = k.tryUse('accounts')?.clean?.(said) ?? { ok: true, text: said };
      if (!clean.ok) {
        if (player && k.worlds.can(player.user, g.room.world, 'build', { room: g.room })) player.send('notice', { text: `The announcer keeps quiet. ${clean.reason}`, kind: 'warn' });
        return;
      }
      g.show({ n: g.pub.n + 1 });
      if (one) player.send('logic.say', { text: clean.text }); else g.room.send('logic.say', { text: clean.text });
    },
  });

  // ── number screen ───────────────────────────────────────────────────────
  function write(g, value) {
    const v = Math.max(-MOST, Math.min(MOST, Math.round((Number(value) || 0) * 100) / 100));
    g.state.v = v;
    if (v !== g.pub.v) g.show({ v });
  }
  engine.gadget('logic:screen', {
    setup(g) { write(g, g.state.v ?? 0); },
    input(g, port, value) {
      if (port === 'show') { write(g, value); return; }
      if (g.inputs.show) g.inputs.show.value = 0;                // pulses go on counting from here
      write(g, 0);
    },
  });
}
