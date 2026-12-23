/** Models of the games (shared/defs/games.js). */
export function rules(app, tools) {
  tools.gadgets.model('logic:game', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#ff7a3d' }), [0, 0.3, 0])) });
  tools.gadgets.model('logic:pickup', { build: (kit, data) => kit.group(kit.box(0.6, 0.6, 0.6, kit.mat({ color: '#ff7a3d' }), [0, 0.3, 0])) });
}
