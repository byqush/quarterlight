/** Behaviour of the answers (shared/defs/answers.js). */
export function answers(k, { engine }) {
  const light = g => g.show({ on: g.on('light', g.data.start) });
  engine.gadget('logic:lamp', { setup: light, input: light, changed: light });
}
