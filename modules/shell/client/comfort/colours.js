// Colours everybody can tell apart. The interface gets another set of colour tokens (style/comfort.css, #ui[data-colours]); the picture of the
// world goes through one matrix that moves what the eye cannot see into what it can. Grey stays grey, so night stays night.

/** What each kind of eye makes of linear light (Machado, Oliveira, Fernandes 2009, full strength). Rows for red, green and blue. */
export const EYES = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
// Where the lost part of the colour goes, as rows: difference between red and green into light and blue, difference between blue and yellow into red and green.
const MOVE = { redgreen: [0, 0, 0, 0.4, 1, 0, 0.5, 0, 1], blueyellow: [1, 0, 0.7, 0, 1, 0.45, 0, 0, 0] };
const SEEN = { redgreen: ['protan', 'deutan'], blueyellow: ['tritan'] };

/** The one matrix for a choice of the setting: colour + MOVE * (colour - colour as it is seen). Rows for red, green, blue. */
export function correction(kind) {
  const eyes = SEEN[kind].map(id => EYES[id]), move = MOVE[kind], lost = [];
  for (let i = 0; i < 9; i++) lost.push((i % 4 === 0 ? 1 : 0) - eyes.reduce((sum, m) => sum + m[i], 0) / eyes.length);
  return lost.map((_, i) => {
    const r = Math.floor(i / 3), c = i % 3;
    return (r === c ? 1 : 0) + move[r * 3] * lost[c] + move[r * 3 + 1] * lost[3 + c] + move[r * 3 + 2] * lost[6 + c];
  });
}

const FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tInput;
uniform mat3 uMix;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  gl_FragColor = vec4(sqrt(max(uMix * (c * c), 0.0)), 1.0);      // squaring is close enough to linear light and nearly free
}`;

const ORDER_AFTER_TONE = 250;      // client/kernel/engine-post.js: the picture has display colours by now, edges are smoothed afterwards

export function createColours({ app }) {
  const { h } = app.ui, { Matrix3 } = app.engine.THREE, mix = { value: new Matrix3() };
  let material = null, off = null;

  function render(ctx) {
    material ??= ctx.material({ tInput: { value: null }, uMix: mix }, FRAG);
    ctx.apply(material);
  }

  function choose(kind) {
    if (kind === 'normal') {
      delete app.ui.root.dataset.colours;
      off?.();                     // nothing is left in the frame, not even a question
      off = null;
      material?.dispose();
      material = null;
      return;
    }
    app.ui.root.dataset.colours = kind;
    mix.value.set(...correction(kind));
    off ??= app.engine.pass({ id: 'shell.colours', order: ORDER_AFTER_TONE, render });
  }

  /** The five colours at their work, each with the shape it always comes with. */
  function sample(el) {
    const mark = (token, shape, text) => h('span.shell-swatch', null, h('i', { class: `is-${shape}`, style: { '--tone': `var(--${token})` } }), text);
    el.append(h('div.shell-swatches', null, mark('ember', 'diamond', 'Goal'), mark('teal', 'disc', 'Friend'), mark('rose', 'cross', 'Danger'), mark('bulb', 'door', 'Door'), mark('sky', 'square', 'Message')));
  }

  app.settings.define('shell.colours', {
    label: 'Colours', group: 'Comfort', type: 'choice', default: 'normal', sample, help: 'Changes signs, marks and the picture itself, so that colours you mix up become different in brightness too.',
    options: [{ value: 'normal', label: 'Normal' }, { value: 'redgreen', label: 'Red and green look alike' }, { value: 'blueyellow', label: 'Blue and yellow look alike' }],
  });
  app.settings.define('shell.flashes', {
    label: 'Flashing light', group: 'Comfort', type: 'toggle', default: true, help: 'Turn it off to keep every light steady.',
  });

  return { start() { app.settings.on('shell.colours', choose, true); } };
}
