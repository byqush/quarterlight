// Questions that need an answer now. They lie above everything and answer with a promise.
import { eyeButton, h, trapTab } from './ui-dom.js';

const optionOf = o => (Array.isArray(o) ? { value: o[0], label: o[1] ?? o[0] } : o !== null && typeof o === 'object' ? { value: o.value, label: o.label ?? o.value } : { value: o, label: o });

/** Builds one form field. Returns the element and a function that reads its value. Also used by the settings panel. */
export function field(f, change = () => {}) {
  const id = `f-${Math.random().toString(36).slice(2, 9)}`;
  const label = (...more) => h('label.field-label', { for: id }, f.label, ...more);
  const box = (...content) => h('div.field', { data: { key: f.key } }, ...content);

  if (f.type === 'toggle') {
    const el = h('input', { id, type: 'checkbox', role: 'switch', checked: Boolean(f.value), onchange: () => change(el.checked) });
    return { el: h('div.field.is-toggle', { data: { key: f.key } }, label(), el), read: () => el.checked, input: el };
  }
  if (f.type === 'choice') {
    const options = (f.options ?? []).map(optionOf);
    let value = options.some(o => o.value === f.value) ? f.value : options[0]?.value;
    const brief = options.length <= 4 && options.reduce((n, o) => n + String(o.label).length, 0) <= 34;
    if (brief) {
      const buttons = options.map(o => h('button', { role: 'radio', 'aria-checked': o.value === value, tabindex: o.value === value ? '0' : '-1', onclick: () => pick(o.value) }, o.label));
      const pick = (v, focus = false) => {
        value = v;
        options.forEach((o, i) => { buttons[i].setAttribute('aria-checked', o.value === v); buttons[i].tabIndex = o.value === v ? 0 : -1; if (focus && o.value === v) buttons[i].focus(); });
        change(v);
      };
      const el = h('div.seg', { id, role: 'radiogroup', 'aria-label': f.label, onkeydown: e => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault(); e.stopPropagation();
        pick(options[(options.findIndex(o => o.value === value) + step + options.length) % options.length].value, true);
      } }, buttons);
      // The focus belongs on the option that is chosen: the others cannot be reached with Tab.
      return { el: box(h('span.field-label', { 'aria-hidden': 'true' }, f.label), el), read: () => value, get input() { return buttons.find(b => b.tabIndex === 0) ?? buttons[0]; }, control: el };
    }
    const el = h('select', { id, onchange: () => { value = options[el.selectedIndex].value; change(value); } }, options.map(o => h('option', { selected: o.value === value }, o.label)));
    return { el: box(label(), el), read: () => value, input: el, control: el };
  }
  if (f.type === 'color') {
    const el = h('input', { id, type: 'color', value: f.value ?? '#ffd27a', oninput: () => change(el.value) });
    return { el: box(label(), el), read: () => el.value, input: el };
  }
  if (f.type === 'number') {
    const el = h('input', { id, type: 'number', min: f.min, max: f.max, step: f.step ?? 'any', value: f.value ?? '', oninput: () => change(el.valueAsNumber) });
    return { el: box(label(), el), read: () => (Number.isFinite(el.valueAsNumber) ? el.valueAsNumber : null), input: el };
  }
  const el = f.type === 'textarea'
    ? h('textarea', { id, maxlength: f.max, value: f.value ?? '', oninput: () => { change(el.value); count(); } })
    : h('input', { id, type: f.type === 'password' ? 'password' : 'text', maxlength: f.max, placeholder: f.placeholder, autocomplete: f.autocomplete ?? 'off', spellcheck: 'false', value: f.value ?? '', oninput: () => { change(el.value); count(); } });
  const counter = f.max && f.type !== 'password' ? h('span.field-count.num', f.max < 60 ? { role: 'status' } : null) : null;       // a short field counts only when it takes no more
  const count = () => { if (counter) counter.textContent = f.max >= 60 ? `${el.value.length} / ${f.max}` : el.value.length >= f.max ? `${f.max} of ${f.max} letters` : ''; };
  count();
  return { el: box(h('div.row.spread', null, label(), counter), f.type === 'password' ? h('div.field-line', null, el, eyeButton(el, 20)) : el), read: () => el.value, input: el };
}

/** error: a sentence that stands under a field after the answer was refused, until something else is typed there. */
function complain(rec, error) {
  if (!error) return rec;
  const id = `e-${Math.random().toString(36).slice(2, 9)}`, note = h('p.field-error', { id, role: 'alert' }, error), { input } = rec;
  rec.wrong = true;
  rec.el.append(note);
  input?.setAttribute('aria-invalid', 'true');
  input?.setAttribute('aria-describedby', id);
  rec.el.addEventListener('input', () => { note.remove(); input?.removeAttribute('aria-invalid'); }, { once: true });
  return rec;
}

export function createDialogs(app, layer, changed) {
  const stack = [];

  /** Everything under the top dialog is out of reach, for a screen reader too, until the dialog is answered. */
  function seal() {
    for (const el of layer.parentElement?.children ?? []) if (el.matches('.is-hud, .is-screen, .is-panel')) el.inert = stack.length > 0;
    for (const back of layer.children) back.inert = back !== stack.at(-1)?.back;
  }

  function dialog(d) {
    return new Promise(resolve => {
      const fields = (d.fields ?? []).map(f => complain(Object.assign(field(f), { key: f.key }), f.error));
      const actions = d.actions?.length ? d.actions : [{ id: 'cancel', label: 'Cancel' }, { id: 'ok', label: 'OK', primary: true }];
      const main = actions.find(a => a.primary) ?? (fields.length ? actions.at(-1) : null);
      const from = document.activeElement, titleId = `dialog-${Date.now().toString(36)}-${stack.length}`, bodyId = `${titleId}-body`;
      let open = true;

      function finish(action) {
        if (!open) return;
        open = false;
        const values = action === null ? null : Object.fromEntries(fields.map(f => [f.key, f.read()]));
        stack.splice(stack.indexOf(me), 1);
        back.remove();
        seal();
        changed();
        if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true });
        else stack.at(-1)?.el.focus();
        app.bus.emit('dialog:close', { action });
        resolve(action === null ? null : { action, values });
      }

      const buttons = actions.map(a => h('button', { class: `${a.primary ? 'primary ' : ''}${a.danger ? 'danger' : ''}`, onclick: () => finish(a.id) }, a.label));
      const el = h('form.dialog', {
        role: d.body || fields.length ? 'dialog' : 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': titleId, 'aria-describedby': d.body ? bodyId : null, tabindex: '-1', novalidate: true,
        onsubmit: e => { e.preventDefault(); if (main) finish(main.id); },
        onkeydown: e => {
          if (e.key !== 'Enter' || e.isComposing || e.repeat) return;
          if (e.target.localName !== 'input' && !(e.target.localName === 'textarea' && (e.ctrlKey || e.metaKey))) return;      // in a text of several lines Enter is a new line
          e.preventDefault();
          if (main) finish(main.id);
        },
      },
      h('h2.dialog-title', { id: titleId }, d.title),
      d.body ? h('div.dialog-body', { id: bodyId }, typeof d.body === 'string' ? d.body.split('\n').map(line => h('p', null, line)) : d.body) : null,
      fields.length ? h('div.col.dialog-fields', null, fields.map(f => f.el)) : null,
      h('div.dialog-actions', null, buttons));
      const back = h('div.dialog-back', { ontouchstart: e => { if (e.target === back) e.preventDefault(); }, onpointerdown: e => { if (e.target === back) finish(null); } }, el);
      const me = { el, back, cancel: () => finish(null) };

      stack.push(me);
      layer.append(back);
      seal();
      changed();
      const safe = main?.danger ? actions.findIndex(a => !a.danger) : actions.indexOf(main);       // Enter must not destroy anything by habit
      const first = (fields.find(f => f.wrong) ?? fields[0])?.input ?? el.querySelector('.dialog-body [data-autofocus]') ?? buttons[safe] ?? buttons.at(-1);
      first?.focus();
      if (first?.localName === 'input' && ['text', 'password', 'number'].includes(first.type)) first.select();
      app.bus.emit('dialog:open', { title: String(d.title ?? '') });
    });
  }

  async function confirm(text, { yes = 'Yes', no = 'No', danger = false } = {}) {
    const [first, ...rest] = String(text).split('\n');
    const answer = await dialog({ title: first, body: rest.length ? rest.join('\n') : '', actions: [{ id: 'no', label: no }, { id: 'yes', label: yes, primary: true, danger }] });
    return answer?.action === 'yes';
  }

  return {
    dialog, confirm,
    any: () => stack.length > 0,
    roots: () => [stack.at(-1).el],
    cancelTop: () => stack.at(-1)?.cancel(),
    cancelAll() { while (stack.length) stack.at(-1).cancel(); },
    tab: e => trapTab(e, [stack.at(-1).el]),
  };
}
