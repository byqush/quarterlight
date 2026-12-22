import { createRing } from './ring.js';

export default {
  setup(k) {
    const ring = createRing(k);
    k.bus.on('room:open', ({ room }) => ring.dress(room));
    k.bus.on('world:create', ({ world }) => ring.changed(world));
    k.bus.on('world:update', ({ world, patch }) => { if ('visibility' in patch || 'glow' in patch) ring.changed(world); });
    k.bus.on('world:remove', () => ring.changed());
  },
};
