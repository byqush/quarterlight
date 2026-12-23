// Six places for whole looks: body, face, hair and the clothes that go with them.
import { OUTFITS, OUTFIT_NAME } from '../../shared/mirror.js';

const list = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** room: see createRoom in index.js. */
export function createOutfits(app, parts, room) {
  const { h, icon } = app.ui, el = h('div.avatars-mirror-plain'), box = h('div.avatars-mirror-outfits'), me = () => app.store.get('me')?.name ?? '';
  let outfits = null, busy = false, gone = false;
  el.append(h('div.avatars-mirror-sections', null, h('p.sub', null, 'Keep a whole look, clothes included, and change into it with one click. What you sold in the meantime is left out.'), box));

  /** Runs one request; while it runs the cards do not answer. */
  async function ask(work) {
    if (busy) return;
    busy = true;
    box.classList.add('is-busy');
    try { await work(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); }
    busy = false;
    box.classList.remove('is-busy');
    if (!gone) draw();
  }

  async function load() {
    try { ({ outfits } = await app.net.request('avatars.outfits', {})); if (!gone) draw(); } catch (err) {
      if (!gone) box.replaceChildren(h('div.empty', null, icon('unplug'), h('p', null, err.message), h('button', { onclick: load }, 'Try again')));
    }
  }

  async function save(slot) {
    const old = outfits[slot], answer = await app.ui.dialog({
      title: old ? `Replace "${old.name}"?` : 'Keep this look', body: old ? 'The look on the turntable takes its place.' : 'Give it a name you will know again.',
      fields: [{ key: 'name', label: 'Name', type: 'text', max: OUTFIT_NAME, value: old?.name ?? '', placeholder: `Outfit ${slot + 1}` }],
      actions: [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: old ? 'Replace it' : 'Keep it', primary: true }],
    });
    if (answer?.action !== 'ok' || gone) return;
    const tried = room.tried();
    await ask(async () => {
      await room.send();                                                       // the server saves what is really worn
      ({ outfits } = await app.net.request('avatars.outfit.save', { slot, name: answer.values.name }));
      app.audio.play('avatars:mirror-cloth');
      if (tried.length) app.ui.toast(`Kept without ${list(tried)}: only tried on, not yours yet.`);
    });
    focusOn(slot);
  }

  const wear = slot => ask(async () => {
    const answer = await app.net.request('avatars.outfit.wear', { slot });
    outfits = answer.outfits;
    room.adopt(answer.avatar);
    if (answer.missing.length) app.ui.toast(`Left out, because you no longer own it: ${list(answer.missing)}.`, { kind: 'warn' });
  }).then(() => focusOn(slot));

  async function drop(slot) {
    if (!await app.ui.confirm(`Forget "${outfits[slot].name}"?\nYour clothes stay in the closet.`, { yes: 'Forget it', no: 'Keep it', danger: true }) || gone) return;
    await ask(async () => { ({ outfits } = await app.net.request('avatars.outfit.drop', { slot })); });
    focusOn(slot);
  }
  const focusOn = slot => { if (!gone) box.children[slot]?.querySelector('button')?.focus(); };

  function card(o, slot) {
    if (!o) return h('button.avatars-mirror-outfit.is-empty', { onclick: () => save(slot) }, icon('plus', 28), h('strong', null, 'Keep this look'), h('span.sub', null, `Place ${slot + 1} is free`));
    const img = h('img', { alt: '', draggable: 'false' });
    parts.portraits.portrait(o.look, 256, { name: me() }).then(url => { img.src = url; img.classList.add('is-ready'); }, () => {});
    return h('div.avatars-mirror-outfit', null,
      h('div.avatars-mirror-face', null, img),
      h('strong.truncate', { title: o.name }, o.name),
      o.missing.length ? h('span.avatars-mirror-missing', null, `Without ${list(o.missing)}: no longer yours`) : null,
      h('div.row.gap-s', null, h('button.primary.small.grow', { onclick: () => wear(slot) }, 'Put on'),
        h('button.small.square', { 'aria-label': `Replace ${o.name} with the look on the turntable`, title: 'Replace', onclick: () => save(slot) }, icon('save', 16)),
        h('button.small.square', { 'aria-label': `Forget ${o.name}`, title: 'Forget', onclick: () => drop(slot) }, icon('trash-2', 16))));
  }
  function draw() { box.replaceChildren(...Array.from({ length: OUTFITS }, (_, i) => card(outfits?.[i] ?? null, i))); }

  box.append(h('p.sub', null, 'Opening the drawers ...'));
  load();
  return { el, update() {}, items() { if (!busy) load(); }, view: () => 'full', back: () => false, off() { gone = true; el.remove(); } };
}
