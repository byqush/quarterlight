// Phones, tablets and small windows: the touch dock, a stick to be found, room for two thumbs, and an offer to use the whole screen. Owner: W18.5.
import { createDock } from './dock.js';
import { createStick } from './stick.js';

const OFFER_AFTER = 20000, OFFER_FOR = 15000;                       // ms: first the city, then the question
const READ = 3000;                                                 // so long it has to hang there to count as asked: a door or the first block may take it away before
const LOOK_AGAIN = 2000, QUIET = 4000;                              // ms between two looks for a good moment, and of silence before it
const SAID = '[data-hud="shell.objective"]:not([hidden]) > .is-full, .shell-hint, .shell-cap, .shell-slip, .social-ask, .toast';      // whatever is being read already
const SINKS = new Set(['fly', 'swim', 'zero', 'climb']);            // in these the kernel shows its third button, Down

/** Full screen is a wish that is remembered. Browsers grant it only to a finger, so on a new visit the first touch fulfils it. */
function createWide(shell) {
  const { app, device, memory } = shell, { ui, settings } = app, { h, icon } = ui, page = document.documentElement, SETTING = 'shell.fullscreen';
  const inside = () => document.fullscreenElement !== null || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  let part = null, timer = 0, since = 0, leaving = false;

  async function enter() {
    if (inside()) return;
    try { await page.requestFullscreen({ navigationUI: 'hide' }); } catch (err) {
      app.log.warn('No full screen:', err.message);
      settings.set(SETTING, false);
      ui.toast('This browser keeps its bars. You can go on playing like this.', { kind: 'warn' });
    }
  }

  const later = ms => { clearTimeout(timer); timer = setTimeout(offer, ms); };
  function close() {
    clearTimeout(timer);
    if (part && performance.now() - since > READ) memory.set('wide', true);
    part?.remove();
    part = null;
    shell.asking = false;
  }

  /** Not before somebody has walked: the first look belongs to the city. And then in a pause, with the thumbs at rest and nothing else to read. */
  function goodMoment() {
    const { tour } = shell, { move } = app.input, walked = tour ? tour.state !== 'on' || tour.done.includes('walk') : !!memory.get('stick');
    return walked && !move.x && !move.z && app.store.get('mode') === 'play' && !ui.occupied() && !app.interact.current() && shell.floor.free(QUIET) && !ui.root.querySelector(SAID);
  }

  function offer() {
    if (part || device.kind !== 'touch' || inside() || settings.get(SETTING) || memory.get('wide')) return;
    if (!goodMoment()) { later(LOOK_AGAIN); return; }
    shell.asking = true;
    since = performance.now();
    const answer = yes => { memory.set('wide', true); close(); if (yes) settings.set(SETTING, true); };
    part = ui.hud({
      id: 'shell.wide', slot: 'bottom', order: -10,
      mount(el) {
        el.append(h('div.shell-wide', { role: 'group', 'aria-label': 'Full screen' }, icon('maximize', 22), h('p', null, 'More room for the world?'),
          h('button.primary', { tabindex: '-1', onclick: () => answer(true) }, 'Full screen'), h('button.ghost', { tabindex: '-1', onclick: () => answer(false) }, 'Not now')));
      },
    });
    timer = setTimeout(close, OFFER_FOR);
  }

  return {
    setup() {
      settings.define(SETTING, { label: 'Full screen', group: 'Interface', type: 'toggle', default: false, help: 'Hides the bars of the browser. Switch it off here and they are back.' });
      settings.on(SETTING, on => { if (on) enter(); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
      addEventListener('pagehide', () => { leaving = true; });
      document.addEventListener('fullscreenchange', () => { if (!leaving && !document.fullscreenElement) settings.set(SETTING, false); });    // swiped away: that is an answer too
    },
    start() {
      addEventListener('pointerup', e => { if (e.pointerType === 'touch' && settings.get(SETTING)) enter(); }, { capture: true, once: true });
      app.bus.on('world:enter', () => later(OFFER_AFTER));                 // whoever leaves before it was asked is asked in the next world
      app.bus.on('world:leave', close);
      app.bus.on('build:mode', ({ active }) => { if (active && part) close(); });
      device.on(() => { if (device.kind !== 'touch') close(); else if (!part) later(OFFER_AFTER); });
    },
  };
}

export function create(shell) {
  const { app } = shell, dock = createDock(shell), stick = createStick(shell);
  const wide = navigator.maxTouchPoints > 0 && document.fullscreenEnabled ? createWide(shell) : null;
  wide?.setup();

  return {
    start() {
      dock.start();
      stick.start();
      wide?.start();
      app.bus.on('player:mode', ({ mode }) => app.ui.root.classList.toggle('shell-sinks', SINKS.has(mode)));
    },
  };
}
