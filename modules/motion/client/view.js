// What camera and controls add around the kernel: the ground is felt in the hands, and each way of playing is told once what it can do.
// The camera itself is client/kernel/camera.js, the gamepad input-pad.js, the thumbs player-touch.js. Owner: W03.4.
import { ORDER } from '../../../shared/constants.js';
import { sticks } from './view/sticks.js';

const FELT = 6;                  // metres per second below which a landing is just a step
const HARD = 22;                 // and from where on it cannot get harder

/** Speed of a landing to [strong, weak, ms], or null when nobody would feel it. */
export function landing(speed) {
  if (!(speed > FELT)) return null;
  const k = Math.min(1, (speed - FELT) / (HARD - FELT));
  return [0.15 + 0.75 * k, 0.3 + 0.3 * k, Math.round(70 + 130 * k)];
}

export function view(app, motion) {
  // The camera eats feel.thud when it nods, so this looks at it just before.
  app.engine.onUpdate(() => {
    const { thud } = app.player.feel;
    if (thud <= FELT) return;
    const shake = landing(thud);
    motion.rumble(shake[0], shake[1], shake[2]);
  }, ORDER.CAMERA - 10);
  // On a phone held upright a hint would lie across the wing: as long as it carries somebody, hints stand below (style/course.css).
  app.bus.on('player:mode', ({ mode }) => app.ui.root.classList.toggle('motion-glides', mode === 'glide'));
  sticks(app, motion);
}
