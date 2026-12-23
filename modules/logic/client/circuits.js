/** Models of the circuits (shared/defs/circuits.js). */
export function circuits(app, tools) {
  tools.gadgets.model('logic:gate', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#b98a45' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:delay', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#b98a45' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:clock', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#b98a45' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:counter', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#b98a45' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:memory', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#b98a45' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:dice', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#b98a45' }), [0, 0.3, 0])) });
}
