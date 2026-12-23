import { lampMat, lightOf } from './gadgets.js';

/** Models of the answers (shared/defs/answers.js). */
export function answers(app, { gadgets }) {
  gadgets.model('logic:lamp', {
    build(kit, data) {
      const glass = lampMat(kit, data.color, 0.1), body = kit.group(kit.cyl(0.24, 0.26, 0.2, kit.mat({ color: '#23252f' }), [0, 0.1, 0]), kit.ball(0.22, glass, [0, 0.42, 0]));
      body.userData.glass = glass;
      return body;
    },
    show(body, prop, { on }) {
      body.userData.glass.glowPower = on ? 2.4 : 0.1;
      if (prop) app.voxels.emitter(`logic.lamp:${prop.id}`, on ? [prop.x, prop.y + 0.5, prop.z] : null, on ? lightOf(prop.data.color, prop.data.power) : undefined);
    },
    dispose(body, prop) { app.voxels.emitter(`logic.lamp:${prop.id}`, null); },
  });
}
