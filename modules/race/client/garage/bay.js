// The turntable and its panel: put a part on, see it at once, pay for it or put it back. In the garage one looks at the turntable itself; on a narrow
// screen, or away from it, the panel brings a small stage of its own. Owner: W14.3.
//
// Two looks: `garage.mine.look` is what the server has saved, `tried` what stands on the turntable. Whatever of the tried look is owned is saved by itself.
import { MSG, PROP } from '../../shared/ids.js';
import { BODIES, GLOWS, HORNS, PAINTS, TRAILS, lookOf, missing, nameOf, shownLook } from '../../shared/defs/carts.js';
import { hornSound, sample } from './horns.js';

const SAVE = 350;                            // ms after the last change
const SPIN = 0.42, POP = 0.28;               // radians per second; seconds a new part takes to settle
const NARROW = 760;                          // pixels: below this the panel covers the world
const EYE = { back: 6.6, up: 2.5, look: 1.12, fov: 40 };
const THUMB = [104, 78];

export function createBay(race, garage) {
  const { app } = race, { ui } = app, { h, icon } = ui, { THREE } = app.engine;
  const panel = ui.panel({ id: 'race.garage', title: 'Your cart', icon: 'wrench', side: 'right', size: 'md', menu: { label: 'Your cart', order: 24, group: 'yours' }, when: () => race.inChutes() && !race.run, mount });
  let tried = null, redraw = null, timer = 0;          // tried: only while the panel is open

  const shown = () => tried ?? garage.mine.look, bayProp = () => app.props.all(PROP.bay)[0] ?? null;

  // ── the turntable in the garage ─────────────────────────────────────────
  /** Puts the shown cart onto a slowly turning thing, and changes it whenever the look has changed. */
  function dresser(platter, lift) {
    const holder = new THREE.Group();
    let model = null, key = '', pop = 0;
    holder.position.y = lift;
    platter.add(holder);
    return {
      step(dt) {
        const look = shown(), now = `${look.body}${look.paint}${look.trim}${look.glow}${look.number}`;
        if (now !== key) {
          const next = garage.model(look);
          model?.dispose();
          pop = key && !race.calm() ? POP : 0;
          model = next; key = now;
          holder.add(model.object);
        }
        platter.rotation.y += dt * SPIN * (race.calm() ? 0.5 : 1);
        if (pop > 0) pop = Math.max(0, pop - dt);
        const t = 1 - pop / POP, s = 1 - (1 - t) ** 2 * 0.1;
        holder.scale.setScalar(s);
        model.glow(pop / POP * 0.5);
      },
      stop() { model?.dispose(); model = null; key = ''; holder.removeFromParent(); },
    };
  }
  const show = view => { const { platter } = view.userData; platter.rotation.y = Math.PI - 0.7; view.userData.dresser = dresser(platter, 0.25); };
  const turn = (view, prop, dt) => view.userData.dresser?.step(dt);
  const gone = view => { view.userData.dresser?.stop(); view.userData.dresser = null; };

  /** The camera looks at the turntable from the front, moved aside by what the panel covers. */
  function lookAt(prop, el) {
    const fx = Math.sin(prop.yaw), fz = Math.cos(prop.yaw), at = new THREE.Vector3(), unseen = new Set();
    let look = 0;
    /** Whoever stands between the eye and the turntable, myself first of all, is not drawn for me as long as I look. */
    function clear() {
      for (const p of app.players.all()) {
        const inFront = (p.x - prop.x) * fx + (p.z - prop.z) * fz, aside = Math.abs((p.x - prop.x) * fz - (p.z - prop.z) * fx), way = p.me || (inFront > 1 && inFront < EYE.back + 1 && aside < 4 && Math.abs(p.y - prop.y) < 4);
        if (way && p.avatar) { p.avatar.visible(false); unseen.add(p); } else if (unseen.delete(p)) p.avatar?.visible(true);
      }
    }
    const off = app.camera.push('race.garage', {
      update(cam, dt) {
        if ((look -= dt) <= 0) { look = 0.15; clear(); }
        cam.fov = EYE.fov;
        const half = Math.tan(EYE.fov * Math.PI / 360) * EYE.back * cam.aspect, aside = half * Math.min(0.5, (el.closest('.panel')?.offsetWidth ?? 0) / innerWidth), x = prop.x + fz * aside, z = prop.z - fx * aside;
        cam.position.set(x + fx * EYE.back, prop.y + EYE.up, z + fz * EYE.back);
        cam.lookAt(at.set(x, prop.y + EYE.look, z));
      },
    }, { blend: 450, priority: 20 });
    return () => { off(); for (const p of unseen) if (p.me || p.distance < 200) p.avatar?.visible(true); unseen.clear(); };
  }
  /** The small stage inside the panel. */
  function stage(el) {
    const width = Math.min(520, Math.round(el.clientWidth || 340)), height = Math.round(Math.min(230, innerHeight * 0.3));
    let dress = null;
    const view = app.engine.preview({ width, height, build(scene, camera) {
      const platter = new THREE.Group(), kit = app.props.kit;
      platter.rotation.y = Math.PI - 0.7;
      platter.add(kit.cyl(1.5, 1.55, 0.1, kit.mat({ color: '#38324a', rough: 0.35 }), [0, -0.05, 0], 36));
      scene.add(platter);
      dress = dresser(platter, 0);
      camera.fov = 30; camera.position.set(0, 2.1, 6.1); camera.lookAt(0, 1.05, 0);
      return dt => dress.step(dt);
    } });
    view.canvas.setAttribute('role', 'img');
    view.canvas.setAttribute('aria-label', 'Your cart on a turntable');
    el.append(view.canvas);
    return () => { view.stop(); dress?.stop(); };
  }
  /** One picture of a body for its button. */
  function picture(body) {
    let model = null, drawn = 0, view = null;
    const end = () => { view?.stop(); model?.dispose(); model = null; };
    view = app.engine.preview({ width: THUMB[0], height: THUMB[1], build(scene, camera) {
      model = garage.model(shownLook(body));
      model.object.rotation.y = Math.PI - 0.75;
      scene.add(model.object);
      camera.fov = 24; camera.position.set(0, 1.9, 7.2); camera.lookAt(0, 1.1, 0);
      return () => { if (++drawn === 3) queueMicrotask(end); };
    } });
    view.canvas.setAttribute('aria-hidden', 'true');
    return { canvas: view.canvas, end };
  }

  // ── keeping it ──────────────────────────────────────────────────────────
  /** The tried look with what is not owned replaced by what one had. */
  function wearable(look) {
    const out = { ...look };
    for (const p of missing(look, garage.mine.owned)) out[p.kind] = garage.mine.look[p.kind];
    return out;
  }
  async function save(look) {
    clearTimeout(timer);
    timer = 0;
    const next = lookOf(wearable(look));
    if (JSON.stringify(next) === JSON.stringify(garage.mine.look)) return true;
    const d = await race.ask(MSG.look, { look: next });
    if (d) garage.take(d); else if (tried) { tried = { ...garage.mine.look }; redraw?.(); }       // the reason is on the screen already
    return !!d;
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (tried) save(tried); }, SAVE); };

  // ── the panel ───────────────────────────────────────────────────────────
  const price = part => (part.price === null ? h('span.race-bay-earn', null, icon('trophy', 14), 'To earn') : h('span.coins', { 'aria-label': `${part.price} coins` }, String(part.price)));

  function mount(el, data) {
    const offs = [], marks = [], prop = race.inChutes() ? bayProp() : null, inPlace = !!prop && innerWidth > NARROW && Math.hypot(app.player.x - prop.x, app.player.z - prop.z) < 40 && !race.drive.active;
    let buying = false, note = '';
    tried = { ...garage.mine.look };

    function set(patch, sound) {
      tried = lookOf({ ...tried, ...patch });
      note = '';
      if (sound) app.audio.play(sound);
      draw();
      later();
    }
    /** A button that is down while `on()` holds. */
    const pick = (tag, attrs, on, act, ...children) => { const b = h(tag, { type: 'button', ...attrs, onclick: act }, ...children); marks.push(() => b.setAttribute('aria-pressed', String(on()))); return b; };
    const section = (title, value, ...children) => { const now = h('span.race-bay-now'); marks.push(() => { now.textContent = value(); }); return h('section.race-bay-part', { 'aria-label': title }, h('h3', null, title, now), ...children); };
    const tagOf = (kind, part) => { const slot = h('span.race-bay-tag'); marks.push(() => { const mine = part.price === 0 || garage.mine.owned.includes(`${kind}:${part.id}`); if (slot.dataset.mine === String(mine)) return; slot.dataset.mine = mine; slot.replaceChildren(mine ? (part.price === 0 ? 'Free' : 'Yours') : price(part)); }); return slot; };

    const bodies = h('div.race-bay-bodies', null, BODIES.map(b => {
      const pic = picture(b.id);
      offs.push(pic.end);
      return pick('button.race-bay-body', {}, () => tried.body === b.id, () => set({ body: b.id }, 'race:garage-fit'), pic.canvas, h('span.race-bay-name', null, b.title), tagOf('body', b));
    }));
    const dots = (key, list) => h('div.race-bay-dots', { role: 'group' }, list.map(([hex, name]) => { const b = pick('button.race-bay-dot', { 'aria-label': name, title: name }, () => tried[key] === hex, () => set({ [key]: hex }, 'race:garage-spray')); b.style.setProperty('--lacquer', hex); return b; }));
    const chips = (key, list, act) => h('div.race-bay-chips', null, list.map(p => pick('button.chip', {}, () => tried[key] === p.id, () => { set({ [key]: p.id }); act(p.id); }, p.title, p.price === 0 ? null : tagOf(key, p))));

    const figure = h('output.race-bay-figure', { 'aria-live': 'polite' }), step = by => set({ number: (tried.number + by + 100) % 100 }, 'race:garage-spray');
    marks.push(() => { figure.textContent = tried.number; });
    const spin = (by, label, sign) => h('button.square', { type: 'button', 'aria-label': label, onclick: () => step(by) }, icon(sign, 18));
    const blurb = h('p.race-bay-blurb');
    marks.push(() => { blurb.textContent = BODIES.find(b => b.id === tried.body).blurb; });

    const platform = inPlace ? null : h('div.race-bay-stage'), foot = h('div.race-bay-foot', { 'aria-live': 'polite' });
    el.classList.add('race-bay');
    el.replaceChildren(...[platform, h('p.race-bay-law', null, h('strong', null, 'All carts drive exactly alike.'), ' What you choose here is how you look.'),
      section('Shape', () => BODIES.find(b => b.id === tried.body).title, bodies, blurb),
      section('Paint', () => nameOf(PAINTS, tried.paint), dots('paint', PAINTS)), section('Trim', () => nameOf(PAINTS, tried.trim), dots('trim', PAINTS)), section('Lamps', () => nameOf(GLOWS, tried.glow), dots('glow', GLOWS)),
      h('section.race-bay-part.is-line', { 'aria-label': 'Number' }, h('h3', null, 'Number'), h('div.race-bay-number', null, spin(-10, 'Ten less', 'chevrons-left'), spin(-1, 'One less', 'minus'), figure, spin(1, 'One more', 'plus'), spin(10, 'Ten more', 'chevrons-right'))),
      section('Trail', () => TRAILS.find(t => t.id === tried.trail).title, chips('trail', TRAILS, puff)), section('Horn', () => HORNS.find(t => t.id === tried.horn).title, chips('horn', HORNS, id => app.audio.play(hornSound(id)))),
      foot].filter(Boolean));

    /** Shows a trail where the cart stands. In the small stage there is no room for it. */
    function puff(id) {
      if (!inPlace || id === 'none') return;
      for (let i = 0; i < 26; i++) {
        const a = i * 0.24, t = setTimeout(() => sample(app, id, [prop.x + Math.sin(a) * 1.5, prop.y + 0.7, prop.z + Math.cos(a) * 1.5], [Math.sin(a), 0.5, Math.cos(a)]), i * 45);
        offs.push(() => clearTimeout(t));
      }
    }

    // ── what it costs, what comes next ──
    async function buy(part) {
      if (buying) return;
      buying = true;
      draw();
      const d = await race.ask(MSG.buy, { part: part.id });
      buying = false;
      if (d) {
        garage.mine.owned = d.owned;
        note = `${part.title} is yours, for good.`;
        app.audio.play('race:garage-bought');
        if (inPlace) app.fx.burst('confetti', [prop.x, prop.y + 1.6, prop.z], { count: 40 });
        if (tried) save(tried); else save({ ...garage.mine.look, [part.kind]: part.id.split(':')[1] });       // the panel was closed meanwhile: bought is bought, so it goes on
      }
      redraw?.();
    }
    async function drive() {
      await save(tried);
      ui.closeAll();
      if (race.drive.active || !prop) return;
      try { await app.props.use(prop.id, { drive: true }); } catch (err) { ui.toast(err.message, { kind: 'warn' }); }
    }
    function drawFoot() {
      const lacking = missing(tried, garage.mine.owned), coins = app.store.get('coins', 0), focus = foot.contains(document.activeElement);
      if (lacking.length) {
        foot.replaceChildren(h('p.race-bay-note', null, 'Only tried on. It goes back when you leave.'), ...lacking.map(part => {
          const short = part.price === null ? 0 : part.price - coins;
          return h('div.race-bay-offer', null, h('div.grow', null, h('strong', null, part.title), part.price === null ? h('p', null, part.earn) : short > 0 ? h('p', null, `You need ${short} more ${short === 1 ? 'coin' : 'coins'}. Finishing a race in The Chutes pays some.`) : null),
            part.price === null ? icon('trophy', 20) : h('button.primary', { type: 'button', disabled: buying || short > 0, onclick: () => buy(part) }, 'Buy for ', h('span.coins', { 'aria-label': `${part.price} coins` }, String(part.price))));
        }), h('button.wide', { type: 'button', onclick: () => set(Object.fromEntries(lacking.map(p => [p.kind, garage.mine.look[p.kind]])), 'race:garage-fit') }, icon('undo-2', 18), 'Put it back'));
      } else {
        const next = race.drive.active ? 'Back to the wheel' : 'Take it for a drive';
        foot.replaceChildren(...[h('p.race-bay-note.is-good', null, icon('check', 18), note || 'All of this is yours, and saved.'), race.drive.active || (prop && Math.hypot(app.player.x - prop.x, app.player.z - prop.z) < 7) ? h('button.primary.big.wide', { type: 'button', onclick: drive }, icon('play', 18), next) : null].filter(Boolean));
      }
      if (focus && !foot.contains(document.activeElement)) foot.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    }
    function draw() { for (const mark of marks) mark(); drawFoot(); }

    redraw = draw;
    if (platform) offs.push(stage(platform)); else offs.push(lookAt(prop, el));
    offs.push(app.store.on('coins', drawFoot));
    draw();
    const chosen = bodies.querySelector('[aria-pressed=true]');
    if (chosen) chosen.dataset.autofocus = '';                                       // keys and gamepad begin at the cart one has
    garage.load();                                                                   // from the menu nobody has asked yet what was earned since
    if (data?.body) set({ body: data.body }, 'race:garage-fit');
    return () => {
      for (const off of offs) off();
      const last = tried, lost = missing(last, garage.mine.owned);
      redraw = null; tried = null;
      save(last);
      if (lost.length) ui.toast(`Back on the shelf: ${lost.map(p => p.title).join(', ')}. ${lost.map(p => (p.price === null ? p.earn : `${p.title} costs ${p.price} coins.`)).join(' ')}`, { icon: 'undo-2', ms: 5000 });
    };
  }

  return {
    show, turn, gone,
    /** The server told us something new about our cart. */
    changed() { redraw?.(); },
    /** data.body: try this shape on at once. */
    open(data) { panel.open(data ?? {}); },
  };
}
