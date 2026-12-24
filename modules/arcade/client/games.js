// How the games look and sound: one file each in client/games, loaded once. Frozen: ask the lead.
//
//   export function draw(g, s, view)      paints one picture of the state s into 320 x 240 units; g is scaled already and saved around the call
//   export const SOUNDS = { <event>: chip }   what the events of s.ev sound like, see chip.js. A key 'music' is not possible: the hall has its own
//
// view = { t, big, side, players, calm, flashes, fx }
//   t        seconds that go on also while the game stands still, for things that only decorate
//   big      true on the glass of whoever plays; false on a cabinet seen from the pavement, 160 x 120 real pixels: leave out what nobody can read there
//   side     0 or 1: which player is looking, -1 for a machine that plays by itself and for people who watch
//   players  [{ name, initials, color }], one or two, empty when nobody plays
//   calm     no shaking, no swaying.   flashes  false: no fast changes of light
//   fx       {} of one's own that lives as long as the run is shown: sparks, the picture of the last frame. Never put any of it into s
import { GAMES } from '../shared/games/index.js';
import { chip } from './chip.js';

const paint = new Map();

export async function loadPaint(app) {
  await Promise.all(GAMES.map(async ({ id }) => {
    try {
      const file = await import(`./games/${id}.js`);
      paint.set(id, { draw: file.draw, sounds: file.SOUNDS ?? {} });
      for (const [name, spec] of Object.entries(file.SOUNDS ?? {})) chip(app, `${id}-${name}`, spec);
    } catch (err) { app.log.error(`The game "${id}" cannot be drawn`, err); }
  }));
}

/** Paints a state of a game on a canvas of any size with the shape 4:3. */
export function show(ctx, gameId, s, view) {
  const { width: w, height: h } = ctx.canvas, p = paint.get(gameId);
  ctx.setTransform(w / 320, 0, 0, h / 240, 0, 0);
  ctx.globalAlpha = 1;
  if (!p) { ctx.fillStyle = '#080a15'; ctx.fillRect(0, 0, 320, 240); return; }
  ctx.save();
  p.draw(ctx, s, view);
  ctx.restore();
}

/** Plays what has just happened. at: a place in the world for machines heard from outside, null for one's own. */
export function sound(app, gameId, ev, { at = null, volume = 1 } = {}) {
  const p = paint.get(gameId);
  for (const [name, amount] of ev) if (p?.sounds[name]) {
    const by = p.sounds[name].by;
    app.audio.play(`arcade:${gameId}-${name}`, { volume, ...(at ? { at } : {}), ...(by && Number.isFinite(amount) ? { rate: by(amount) } : {}) });
  }
}
