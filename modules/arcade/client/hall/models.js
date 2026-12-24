// What decorates the hall: Ida's labels, rings of bulbs, round settees, a cupboard that does not close. All of it is melted into the one picture that
// doors and signs share (core.batch), so a hundred labels cost no more than one. Owner: W16.5.
import { DECO } from '../../shared/defs/hall.js';

const TONES = {
  tape: { back: '#1b1e2e', ink: '#f5ecdd', edge: null, tall: 0.19 },          // white capitals pressed into dark tape
  paper: { back: '#efe5d3', ink: '#1d2136', edge: null, tall: 0.22 },
  brass: { back: '#8a652f', ink: '#fff0cf', edge: '#c89b4a', tall: 0.24 },
};
const LETTER = 0.074, ONE_LINE = 27;                   // metres a letter takes at that height, and letters in a line

const WOOD = '#4a2f22', BRASS = '#c89b4a', IRON = '#17151f';

function label(p, { text, tone }) {
  if (!text) return;
  const { back, ink, edge, tall } = TONES[tone] ?? TONES.tape, two = text.length > ONE_LINE && text.includes(' '), longest = two ? Math.ceil(text.length / 2) + 3 : text.length;
  const w = longest * LETTER * (tall / 0.19) + 0.16, h = tall * (two ? 1.85 : 1);
  if (edge) p.box(w + 0.06, h + 0.06, 0.02, edge, [0, h / 2, 0.012], { finish: 'metal' });
  p.box(w, h, 0.03, back, [0, h / 2, 0.018], { finish: 'gloss' });
  p.words(text, w - 0.08, h * 0.94, [0, h / 2, 0.036], { font: 'barlow', color: ink, limit: two ? ONE_LINE : 99 });
}

function lustre(p) {
  const ring = (r, y, n, size) => {
    p.tube(Array.from({ length: 25 }, (_, i) => [Math.sin(i / 24 * Math.PI * 2) * r, y, Math.cos(i / 24 * Math.PI * 2) * r]), 0.045, BRASS, { finish: 'metal', seg: 48 });
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.cyl(0.03, 0.045, 0.07, BRASS, [Math.sin(a) * r, y + 0.07, Math.cos(a) * r], { finish: 'metal', seg: 6 }); p.bulb(size, '#ffd9a0', [Math.sin(a) * r, y + 0.16, Math.cos(a) * r], 2.2); }
  };
  ring(1.6, 0, 20, 0.085); ring(0.95, 0.62, 12, 0.075);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); p.tube([[x * 1.6, 0, z * 1.6], [x * 0.95, 0.62, z * 0.95], [0, 2, 0]], 0.018, BRASS, { finish: 'metal', seg: 6 }); }
  p.cyl(0.03, 0.03, 2.4, BRASS, [0, 3, 0], { finish: 'metal', seg: 6 });
  p.lathe([[0.02, -0.32], [0.12, -0.2], [0.2, 0], [0.1, 0.18], [0.04, 0.3]], BRASS, [0, 0.62, 0], { finish: 'metal' });
}

function settee(p, { color }) {
  p.cyl(1.02, 1.08, 0.16, WOOD, [0, 0.08, 0], { finish: 'gloss', seg: 28 });
  p.lathe([[0.4, 0.16], [1.0, 0.16], [1.1, 0.26], [1.1, 0.4], [1.02, 0.48], [0.42, 0.5]], color, [0, 0, 0], { seg: 28, finish: 'leaf' });
  p.lathe([[0.5, 0.48], [0.46, 0.8], [0.38, 1.06], [0.3, 1.14], [0.02, 1.16]], color, [0, 0, 0], { seg: 24, finish: 'leaf' });
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; p.ball(0.024, BRASS, [Math.sin(a) * 0.455, 0.82, Math.cos(a) * 0.455], { finish: 'metal', detail: [6, 4] }); }
  p.cyl(0.2, 0.26, 0.1, BRASS, [0, 1.2, 0], { finish: 'metal', seg: 18 });
  p.cyl(0.05, 0.08, 0.2, BRASS, [0, 1.33, 0], { finish: 'metal', seg: 10 });
  p.ball(0.17, '#ffd9a0', [0, 1.55, 0], { finish: { glow: 1.3 } });
}

/** The front looks towards +Z. The leaf hangs on the left and stands open by half. */
function broom(p) {
  for (const x of [-0.5, 0.5]) p.box(0.07, 2.04, 0.09, WOOD, [x, 1.02, 0.02]);
  p.box(1.07, 0.08, 0.09, WOOD, [0, 2.04, 0.02]);
  p.within({ at: [-0.46, 0, 0.06], rot: [0, -0.92, 0] }, () => {
    p.box(0.9, 1.94, 0.05, '#6b3b2c', [0.45, 0.99, 0], { bevel: 0.01 });
    for (const y of [0.55, 1.4]) p.box(0.66, 0.6, 0.02, '#7d4835', [0.45, y, 0.03], { bevel: 0.01 });
    p.ball(0.04, BRASS, [0.82, 1.0, 0.07], { finish: 'metal' }); p.ball(0.04, BRASS, [0.82, 1.0, -0.07], { finish: 'metal' });
  });
  p.within({ at: [0.2, 0, -0.55], rot: [0.14, 0, 0.08] }, () => { p.cyl(0.016, 0.016, 1.5, '#b98f5c', [0, 0.95, 0], { seg: 6 }); p.box(0.34, 0.2, 0.1, '#c9a24e', [0, 0.14, 0], { bevel: 0.02 }); p.box(0.3, 0.05, 0.11, '#7a2440', [0, 0.24, 0]); });
  p.cyl(0.16, 0.12, 0.26, '#8b9099', [-0.2, 0.13, -0.6], { finish: 'metal', seg: 14 });
}

const DRAW = { [DECO.label]: label, [DECO.lustre]: lustre, [DECO.settee]: settee, [DECO.broom]: broom };

export function defineModels(arcade) {
  const { app } = arcade;
  for (const [type, draw] of Object.entries(DRAW)) {
    app.props.model(type, {
      build(kit, data, prop) {
        const batch = app.use('core.batch'), parts = () => { const p = batch.parts(kit); draw(p, data); return p; };
        return prop ? batch.put(prop, parts, `${type}|${JSON.stringify(data)}`) : parts().build();
      },
      dispose: (view, prop) => app.tryUse('core.batch')?.drop(prop.id),
      ...(type === DECO.settee ? { use: prop => app.use('core.seats').sit(prop) } : {}),
    });
  }
}
