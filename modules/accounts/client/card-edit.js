// The tab "Your card": name, initials, colour and a few words, beside the card as it will look. Owner: W09.2.
// Every changed field is saved by itself, so a refusal stands exactly where it belongs and the other changes are kept.
import { LIMITS } from '../../../shared/constants.js';
import { createCardView } from './card-view.js';

/** The colours the server gives to new people, so everybody can have any of them. */
const COLOURS = [['#ff7a3d', 'Ember'], ['#ffd27a', 'Bulb'], ['#ff4f7b', 'Rose'], ['#38d6c4', 'Teal'], ['#6aa8ff', 'Sky'], ['#b98cff', 'Violet'], ['#8fd65c', 'Leaf'], ['#ff9ec4', 'Blossom'], ['#f2a541', 'Amber'], ['#5fd0ff', 'Ice']];
const ORDER = ['name', 'initials', 'color', 'bio'];
const SETTLE = 450;                                  // ms after the last letter until a figure that follows the name is made anew

const plain = { name: v => v.replace(/\s+/g, ' ').trim(), initials: v => v.toUpperCase(), color: v => v.toLowerCase(), bio: v => v.trim() };

/** look(): opens your card as others see it. */
export function createCardTab(a, { look }) {
  const { app, parts } = a, { ui } = app, { h, icon } = ui;
  const draft = {};                                  // only what differs from the saved card. It lives here, so it survives other tabs and closing the panel
  let known = null;                                  // badges and the like, from the last answer of the server

  const me = () => app.store.get('me');
  const value = key => draft[key] ?? me()[key] ?? '';
  const dirty = () => ORDER.filter(key => key in draft);

  function mount(el) {
    const fields = {}, errors = {};
    let closed = false, saving = false, timer = 0, figureName = plain.name(value('name')) || me().name;

    // ── the preview ───────────────────────────────────────────────────────
    function card() {
      const { id, role, created, avatar } = me();
      return {
        id, role, since: created, badges: known?.badges, row: known?.row ?? null, quarters: known?.quarters ?? null, online: true,
        name: plain.name(value('name')) || me().name, initials: value('initials') || '???', color: value('color'), bio: value('bio'),
        avatar: avatar?.kind || avatar?.from ? avatar : { from: figureName },
      };
    }
    const view = createCardView(a, card(), { small: true, greet: false });
    function follow() {
      const name = plain.name(value('name'));
      if (!me().avatar && name.length > 1 && name !== figureName) { clearTimeout(timer); timer = setTimeout(() => { figureName = name; view.show(card()); }, SETTLE); }
      view.show(card());
    }

    // ── the fields ────────────────────────────────────────────────────────
    function wrong(key, text) {
      errors[key].textContent = text ?? '';
      if (key === 'color') return;
      if (text) fields[key].setAttribute('aria-invalid', 'true'); else fields[key].removeAttribute('aria-invalid');
    }
    function change(key, next) {
      if (plain[key](next) === me()[key]) delete draft[key]; else draft[key] = next;
      wrong(key, '');
      follow();
      tell();
    }
    function field(key, label, control, help) {
      const id = `accounts-edit-${key}`;
      fields[key] = control;
      control.id = id;
      control.setAttribute('aria-describedby', `${id}-error${help ? ` ${id}-help` : ''}`);
      errors[key] = h('p.field-error', { id: `${id}-error`, role: 'alert' });
      return h('div.field', { class: `accounts-edit-${key}` }, h('label.field-label', { for: id }, label), control, errors[key], help ? h('p.field-help', { id: `${id}-help` }, help) : null);
    }
    const name = h('input', { type: 'text', maxlength: LIMITS.name, autocomplete: 'off', spellcheck: 'false', value: value('name'), oninput: () => change('name', name.value) });
    const initials = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', value: value('initials'), oninput: e => {
      if (e.isComposing) return;
      const next = [...initials.value.toUpperCase()].slice(0, 3).join('');
      if (next !== initials.value) { const at = initials.selectionStart; initials.value = next; initials.setSelectionRange(at, at); }
      change('initials', next);
    } });
    const left = h('span.accounts-edit-left.num'), bio = h('textarea', { maxlength: LIMITS.blurb, rows: 4, placeholder: 'What do you build? What should people ask you about?', value: value('bio'), oninput: () => change('bio', bio.value) });
    const own = h('input', { type: 'color', value: value('color'), 'aria-label': 'Another colour', title: 'Another colour', oninput: () => change('color', own.value) });
    const swatches = COLOURS.map(([hex, title]) => h('button.accounts-edit-swatch', { style: { '--tone': hex }, title, 'aria-label': title, data: { hex }, onclick: () => { own.value = hex; change('color', hex); } }));
    errors.color = h('p.field-error', { role: 'alert' });
    fields.color = own;

    const follows = h('p.field-help', { id: 'accounts-edit-follows' }, 'You have not chosen a look yet. Until you do, your name decides how you look.');
    const avatars = app.tryUse('avatars');
    const wardrobe = avatars?.wardrobe ? h('button', { onclick: () => avatars.wardrobe() }, icon('shirt', 18), 'Change your look') : null;

    // ── saving ────────────────────────────────────────────────────────────
    const status = h('p.accounts-edit-status', { role: 'status' });
    const undo = h('button.ghost', { onclick: () => { const back = parts.home(undo); for (const key of dirty()) { delete draft[key]; wrong(key, ''); } write(); back(); } }, 'Undo');
    const save = h('button.primary', { type: 'submit' }, 'Save');
    const show = h('button.ghost.accounts-edit-show', { onclick: look }, icon('id-card', 18), 'See your card');

    /** What the foot says: saved, not saved, or a problem that belongs to no field. */
    function tell(text = null) {
      const n = dirty().length;
      status.textContent = text ?? (n ? 'Not saved yet.' : '');
      status.classList.toggle('is-bad', !!text);
      save.disabled = saving || !n;
      undo.hidden = !n;
      show.hidden = n > 0;
      left.textContent = `${[...value('bio')].length} / ${LIMITS.blurb}`;
      follows.hidden = !!me().avatar;
      for (const s of swatches) s.setAttribute('aria-pressed', String(s.dataset.hex === value('color').toLowerCase()));
    }
    /** Puts the saved values into every field that has no change of its own. */
    function write() {
      for (const key of ORDER) if (fields[key].value !== value(key)) fields[key].value = value(key);
      follow();
      tell();
    }

    async function submit() {
      if (saving || !dirty().length) return;
      const back = parts.home(save);
      saving = true;
      tell();
      let bad = null, problem = null, stars = false, done = 0;
      for (const key of dirty()) {
        const sent = draft[key];
        try {
          const { me: next } = await app.net.request('me.update', { [key]: plain[key](sent) });
          done++;
          if (key === 'bio' && next.bio !== plain.bio(sent) && next.bio.includes('*')) stars = true;
          if (draft[key] === sent) delete draft[key];
          if (!closed) wrong(key, '');
        } catch (err) {
          if (err.offline || !app.net.online) { problem = err.message; break; }
          bad ??= key;
          if (closed) ui.toast(err.message, { kind: 'bad' }); else wrong(key, err.message);
        }
      }
      saving = false;
      if (done && !bad && !problem) ui.toast(stars ? 'Saved. Rude words are shown as stars.' : 'Saved. Everybody sees your new card.', { kind: 'good', icon: 'id-card' });
      if (closed) return;
      write();
      if (problem) tell(problem);
      else if (bad) { tell(done ? 'Have another look above. The rest is saved.' : 'Not saved. Have another look above.'); fields[bad].focus(); }
      back();
    }

    el.append(h('form.accounts-edit', { onsubmit: e => { e.preventDefault(); submit(); }, novalidate: true },
      h('div.accounts-edit-fields', null,
        h('div', null, h('h3', null, 'Your card'), h('p.sub', null, 'This is what people see when they look at you.')),
        h('div.accounts-edit-pair', null, field('name', 'Name', name), field('initials', 'Initials', initials)),
        h('p.field-help', null, 'The three initials stand on the score boards.'), follows,
        h('div.field', { role: 'group', 'aria-label': 'Your colour' }, h('span.field-label', null, 'Your colour'), h('div.accounts-edit-colours', null, swatches, own), errors.color),
        h('div.accounts-edit-words', null, field('bio', 'About you', bio), left),
        wardrobe ? h('div', null, wardrobe) : null),
      h('div.accounts-edit-preview', null, view.el),
      h('div.foot', null, status, show, undo, save)));
    write();

    const off = app.store.on('me', () => { if (!saving) write(); else follow(); });
    app.net.request('accounts.card', { id: me().id }).then(({ card: c }) => { known = c; if (!closed) follow(); }, err => app.log.debug('The preview goes without badges:', err.message));
    return () => { closed = true; clearTimeout(timer); off(); view.dispose(); };
  }

  a.panel.tab({ id: 'card', label: 'Your card', icon: 'id-card', order: 10, mount });
}
