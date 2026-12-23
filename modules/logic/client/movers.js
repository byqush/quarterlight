/** Models of the movers (shared/defs/movers.js). */
export function movers(app, tools) {
  tools.gadgets.model('logic:lift', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#38d6c4' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:platform', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#38d6c4' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:spinner', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#38d6c4' }), [0, 0.3, 0])) });
}
