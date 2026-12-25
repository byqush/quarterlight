// The line that says what the keys do right now. It asks the tool in the hand, tool.hud(), and every entry is a button as well:
// on a touch screen the choices of the tool are made here, also with one thumb while the other one is drawing.

import { forGlass, isAction, signsFor } from './signs.js';

const MOST = 9, LONG = 6;
const LARGE = 1.2;                     // from this size of the text on there is room for what the hand does, and the handbook says the rest
const NEXT = { keys: ['build.tool'], text: 'Next tool' }, TOOLS = { keys: ['build.tool', 'build.toolBack'], text: 'Tools' };
// In the air two more keys count, and one of them is not the usual one: Ctrl steps aside for the shortcuts of building.
const FLYING = [{ keys: ['jump'], text: 'Up', press: false }, { keys: ['crouch'], text: 'Down', press: false }], WALKING = [];
/** What the numbers do in a tool that goes on with another material instead of giving way to Blocks. Only where there are number keys. */
function numbers(app, core, tool) {
  if (app.input.device !== 'keys' || app.settings.get('ui.textSize') > LARGE || tool.id === 'blocks' || !(tool.takes === 'block' || (!tool.takes && tool.keeps?.() === true))) return [];
  const from = app.input.glyph('build.slot1'), to = app.input.glyph('build.slot9');
  return from && to ? [{ keys: [`${from} to ${to}`], text: 'Material, twice for Blocks', press: false }] : [];
}
const NAMES = new Set(['turn', 'turnBack', 'tip', 'shape', 'shapeBack', 'copy', 'cut', 'paste', 'all', 'remove', 'up', 'down', 'left', 'right', 'further', 'closer', 'extra']);
const POINTER = new Set(['main', 'alt', 'pick']);
const EVENT = { shift: false, ctrl: false, alt: false, cancelled: false };

/** Presses an action the way its key would. down: true or false. Returns false for one that nobody here knows. */
export function pressAction(app, core, id, down) {
  const name = id.startsWith('build.') ? id.slice(6) : null;
  if (POINTER.has(name)) core.pointer({ ...EVENT, button: name, down });
  else if (NAMES.has(name)) core.key(name, down);
  else if (!down) return true;
  else if (name === 'next' || name === 'prev') core.wheel(name === 'next' ? 1 : -1, EVENT);
  else if (name === 'undo' || name === 'redo') core.history[name]();
  else if (name === 'tool' || name === 'toolBack') core.nextTool(name === 'tool' ? 1 : -1);
  else if (name === 'toggle') core.toggle();
  else if (/^slot[1-9]$/.test(name)) core.chooseSlot(Number(name[4]) - 1);
  else if (id === 'panel.build.shelf') app.bus.emit('build:shelf', {});
  else return imitate(app, id);
  return true;
}

/** An action of another module: its own key is pressed for it. */
function imitate(app, id) {
  return app.input.press(id);
}

/** Entries that go two ways: the wheel, or a pair of actions. Returns [less, more], what the left and the right half of the button do, or null. */
function bothWays(app, core, e) {
  const keys = e.keys ?? [], turn = (step, down) => { if (down) core.wheel(step, { ...EVENT, shift: keys.includes('Shift'), ctrl: keys.includes('Ctrl'), alt: keys.includes('Alt') }); };
  if (e.press || e.run) return null;
  if (keys.at(-1) === 'Wheel') return [down => turn(1, down), down => turn(-1, down)];
  const pair = keys.filter(isAction);
  return pair.length === 2 ? [down => pressAction(app, core, pair[1], down), down => pressAction(app, core, pair[0], down)] : null;
}

/**
 * The same line for fingers. They work on the picture itself, so what a tap does needs no button; what is left are the choices, and one short sentence
 * until somebody knows the tool (tool.glass, see client/thumbs/index.js). core.thumbs says what a finger is doing right now.
 */
function forFingers(core, tool, list) {
  const { thumbs } = core, glass = tool.glass ?? {}, of = e => e.press ?? (e.keys ?? []).find(isAction), word = text => ({ keys: [], text, press: false });
  if (!thumbs) return list;
  if (thumbs.held && !thumbs.begun) return [word(thumbs.how === 'draw' ? 'Drag to draw' : glass.confirm ? 'Drag it there' : 'Let go to do it here'), { keys: [], text: 'Cancel', run: () => thumbs.cancel() }];
  if (thumbs.held) return list.filter(e => of(e) && of(e) !== `build.${core.way}`);
  if (core.way === 'pick') return [word('Tap something, and you build with the same.'), { keys: [], text: 'Cancel', run: () => core.setWay('main') }];
  if (glass.turns) return [...thumbs.tells(tool), ...list.map(e => ({ ...e, text: forGlass(core, e.text) }))];          // a tap turns the view there
  if (glass.confirm) return [...thumbs.tells(tool), ...list.map(e => (of(e) === 'build.main' ? { ...e, go: true } : e))];
  return [...thumbs.tells(tool), ...list.filter(e => !['build.main', 'build.pick', 'panel.build.shelf'].includes(of(e)) && !(of(e) === 'build.alt' && thumbs.ways(tool)))];
}

export function createStrip(app, core) {
  // On a phone the tools are signs without words, so their line begins with the name of the one in the hand (place.css shows it only there).
  const { h } = app.ui, name = h('b.build-strip-name'), el = h('div.build-strip', { role: 'toolbar', 'aria-label': 'What the keys do' }, name), cells = [];
  let shown = '';

  // The buttons are made once and only change their words. So the one under a thumb stays the same button while its text changes.
  for (let i = 0; i < MOST; i++) {
    const keys = h('span.build-keys'), text = h('span'), cell = { run: null, held: null, pointer: null };
    const down = (more = true) => { if (cell.run === null || cell.held !== null) return; cell.held = Array.isArray(cell.run) ? cell.run[more ? 1 : 0] : cell.run; cell.held(true); };
    const up = () => { if (cell.held === null) return; const run = cell.held; cell.held = null; cell.pointer = null; run(false); };
    const right = e => { const r = e.currentTarget.getBoundingClientRect(); return e.clientX > r.left + r.width / 2; };
    cell.button = h('button.build-key', {
      hidden: true, tabindex: '-1',
      ontouchstart: e => { if (e.cancelable) e.preventDefault(); },          // no click after the tap: the key has worked by then, and what it opened lies under the finger and would be pressed
      onpointerdown(e) { if (e.button !== 0) return; e.preventDefault(); cell.pointer = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a finger that is gone already */ } down(right(e)); },
      onpointerup: e => { if (e.pointerId === cell.pointer) up(); }, onpointercancel: e => { if (e.pointerId === cell.pointer) up(); }, onlostpointercapture: e => { if (e.pointerId === cell.pointer) up(); },
      onclick(e) { e.currentTarget.blur(); if (e.detail === 0) { down(); up(); } },                  // pressed without a pointer: by a gamepad, a screen reader, a script
      oncontextmenu: e => e.preventDefault(),
    }, keys, text);
    Object.assign(cell, { keys, text, up });
    cells.push(cell);
    el.append(cell.button);
  }

  function entries() {
    const tool = core.tool();
    if (!tool) return [];
    let list = null;
    try { list = tool.hud?.(); } catch (err) { if (!tool.hudFailed) { tool.hudFailed = true; app.log.error(`hud() of the build tool "${tool.id}" failed`, err); } }
    if (!Array.isArray(list)) return [];
    if (app.input.device === 'pad') list = list.filter(e => !e.keys?.length || signsFor(app, e.keys).length);          // what no button of the gamepad does is not promised
    // How to reach the other tools is said as long as nothing is half done.
    if (core.glass) return forFingers(core, tool, list).slice(0, MOST);
    const air = app.player.mode === 'fly' ? FLYING : WALKING;
    if (!list.length || tool.hidden || core.work) return [...list.slice(0, MOST - air.length), ...air];
    // One line has to be enough. A tool that has much to say itself leaves the way to the others to the bar, where the same key stands beside its name.
    const keys = app.input.device === 'keys', way = keys && list.length > LONG ? [] : [keys && !air.length ? TOOLS : NEXT], more = air.length ? [...air, ...way] : [...numbers(app, core, tool), ...way];
    return [...list.slice(0, MOST - more.length), ...more];
  }

  return {
    el,
    /** Writes only what is different, so it may be called often. */
    refresh() {
      const list = entries(), now = `${core.tool()?.title}\n${list.map(e => `${signsFor(app, e.keys).join('+')}|${e.text}|${e.press ?? e.keys?.[0]}|${e.on ?? ''}`).join('\n')}`;
      if (now === shown) return;
      shown = now;
      name.textContent = core.tool()?.title ?? '';
      cells.forEach((cell, i) => {
        const e = list[i];
        cell.button.hidden = !e;
        if (!e) { cell.up(); cell.run = null; return; }
        const glyphs = signsFor(app, e.keys), press = e.press === false ? null : e.press ?? (e.keys ?? []).find(isAction) ?? null;       // press: false is only a word
        const both = bothWays(app, core, e);
        cell.run = e.run ? down => { if (down) e.run(); } : both ?? (press === null ? null : down => pressAction(app, core, press, down));
        cell.button.classList.toggle('is-word', cell.run === null);
        cell.button.classList.toggle('is-pair', both !== null);
        cell.button.classList.toggle('is-go', e.go === true);
        if (e.on === undefined) cell.button.removeAttribute('aria-pressed'); else cell.button.setAttribute('aria-pressed', String(e.on));          // one of several, and whether it is the one that counts
        cell.keys.replaceChildren(...glyphs.map(g => h('kbd', null, g)));
        cell.text.textContent = e.text;
      });
    },
    /** Lets go of everything, for when the bar goes away under a finger. */
    release() { for (const cell of cells) cell.up(); },
  };
}
