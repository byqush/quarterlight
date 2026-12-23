/** Behaviour of the circuits (shared/defs/circuits.js). */
export function circuits(k, { engine }) {
  engine.gadget('logic:gate', {
    setup: g => decide(g),
    input: g => decide(g),
    changed: g => decide(g),
  });
  engine.gadget('logic:memory', {
    setup(g) { g.state.on ??= g.data.start; tell(g, null); },
    input(g, port, value, player) { g.state.on = port === 'flip' ? !g.state.on : port === 'on'; tell(g, player); },
  });
}

function decide(g) {
  const { on, of } = g.wires('in'), { rule } = g.data;
  const yes = rule === 'all' ? of > 0 && on === of : rule === 'any' ? on > 0 : rule === 'one' ? on === 1 : on === 0;
  g.show({ on: yes });
  g.out('out', yes);
}

function tell(g, player) {
  g.show({ on: g.state.on });
  g.out('state', g.state.on, player);
}
