/** Models of the triggers (shared/defs/triggers.js). */
export function triggers(app, tools) {
  tools.gadgets.model('logic:button', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#ff4f7b' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:lever', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#ff4f7b' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:plate', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#ff4f7b' }), [0, 0.3, 0])) });
}
