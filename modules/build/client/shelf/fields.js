// One control for each kind of field a thing may describe (PropDef.fields). A field says how it wants to be shown, the schema of the thing
// says what the server will take; a value that the server would refuse is explained here and never sent.
import { check } from '../../../../shared/schema.js';

export const SWATCHES = ['#f5ecdd', '#ffd27a', '#ffb13d', '#ff7a3d', '#ff4f7b', '#d58bff', '#6aa8ff', '#38d6c4', '#8fd16a', '#a5532f', '#8d8799', '#0d1020'];
const SWATCH_NAMES = ['Cream', 'Pale yellow', 'Amber', 'Orange', 'Pink', 'Violet', 'Blue', 'Teal', 'Green', 'Brown', 'Grey', 'Night blue'];
const AREA = 60;                       // characters from which a text gets several lines
const SLIDER = 200;                    // more steps than this are typed, not pulled
let serial = 0;

const optionOf = o => (Array.isArray(o) ? { value: o[0], label: o[1] ?? o[0] } : o !== null && typeof o === 'object' ? { value: o.value, label: o.label ?? o.value } : { value: o, label: o });

/** What the schema of a field allows: { type, min, max }. Only simple rules have limits to show. */
export function limitsOf(rule) {
  const m = typeof rule === 'string' ? /^([a-z0-9]+)(?::(-?[\d.]+)?\.\.(-?[\d.]+)?)?\??$/.exec(rule) : null;
  return { type: m?.[1] ?? null, min: m?.[2] === undefined ? undefined : Number(m[2]), max: m?.[3] === undefined ? undefined : Number(m[3]) };
}

/** A sentence that says what is wrong with a value, or '' when the server will take it. */
export function problem(def, field, value) {
  const rule = def.schema?.[field.key];
  if (rule === undefined) return '';
  const r = check({ [field.key]: rule }, { [field.key]: value });
  return r.ok ? '' : `This ${r.error.slice(field.key.length + 1)}.`;
}

/** Which control a field gets. Kinds nobody has heard of yet are read off the value itself. */
export function kindOf(field, value, rule) {
  if (field.type === 'text' || field.type === 'textarea') return field.type === 'textarea' || limitsOf(rule).type === 'text' || (field.max ?? limitsOf(rule).max ?? 0) >= AREA ? 'area' : 'text';
  if (['number', 'range', 'color', 'choice', 'toggle', 'world'].includes(field.type)) return field.type === 'range' ? 'number' : field.type;
  if (field.options?.length) return 'choice';
  return typeof value === 'boolean' ? 'toggle' : typeof value === 'number' ? 'number' : typeof value === 'string' || value === undefined ? 'text' : null;
}

/** Steps of a slider: whole numbers where the server wants whole ones, otherwise fine enough for the hand. */
export function stepOf(field, { type, min, max }) {
  if (field.step) return field.step;
  if (type === 'int') return 1;
  const span = max - min;
  return span <= 2 ? 0.05 : span <= 20 ? 0.1 : 0.5;
}

/**
 * Builds the control. on(value) is called with every new value. Returns { el, set(value), say(problem), busy } or null for a field that cannot be shown.
 * busy: the player is in the middle of changing it, so news from outside must wait.
 */
export function createField(app, def, field, value, on) {
  const { h, icon } = app.ui, rule = def.schema?.[field.key], kind = kindOf(field, value, rule), id = `build-field-${++serial}`;
  if (!kind) return null;
  const error = h('p.field-error', { id: `${id}-error`, role: 'alert' }), label = h('label.field-label', { for: id }, field.label ?? field.key);
  const wrap = (...inside) => h('div.field', { data: { key: field.key } }, ...inside, error);
  const mark = el => ({ say(text) { error.textContent = text; el.setAttribute('aria-invalid', text !== ''); }, get busy() { return document.activeElement === el; } });

  if (kind === 'toggle') {
    const el = h('input', { id, type: 'checkbox', role: 'switch', checked: value === true, onchange: () => on(el.checked) });
    return { el: h('div.field.is-toggle', { data: { key: field.key } }, label, el), set(v) { el.checked = v === true; }, say() {}, busy: false };
  }

  if (kind === 'text' || kind === 'area') {
    const oneLine = limitsOf(rule).type === 'string';                      // the server makes one line of these, so the hand cannot make more either
    const max = field.max ?? limitsOf(rule).max, count = max >= AREA ? h('span.field-count.num') : null;
    const tell = () => { if (count) count.textContent = `${el.value.length} / ${max}`; };
    const el = h(kind === 'area' ? 'textarea' : 'input', { id, type: kind === 'area' ? null : 'text', maxlength: max, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': `${id}-error`, value: value ?? '', 
      onkeydown: e => { if (oneLine && e.key === 'Enter') e.preventDefault(); },
      oninput: () => { if (oneLine && el.value.includes('\n')) el.value = el.value.replace(/\s*\n\s*/g, ' '); tell(); on(el.value); } });
    tell();
    const m = mark(el);
    return { el: wrap(h('div.row.spread', null, label, count), el), set(v) { el.value = v ?? ''; tell(); }, say: m.say, get busy() { return m.busy; } };
  }

  if (kind === 'number') {
    const rules = limitsOf(rule), min = field.min ?? rules.min, max = field.max ?? rules.max, step = stepOf(field, { type: rules.type, min, max }), slides = field.type === 'range' || (max - min) / step <= SLIDER;
    const read = el => { if (Number.isFinite(el.valueAsNumber)) on(el.valueAsNumber); else m.say('A number belongs here.'); };
    const box = h('input.num', { id, type: 'number', min, max, step: rules.type === 'int' ? 1 : 'any', value, 'aria-describedby': `${id}-error`, oninput() { if (slide && Number.isFinite(box.valueAsNumber)) paint(box.valueAsNumber); read(box); } });
    const slide = slides && Number.isFinite(max - min) ? h('input', { type: 'range', min, max, step, value, 'aria-label': field.label ?? field.key, oninput() { box.value = slide.value; read(slide); } }) : null;
    const paint = v => { slide.value = v; slide.style.setProperty('--fill', `${(Math.min(max, Math.max(min, v)) - min) / (max - min) * 100}%`); }, m = mark(box);
    if (slide) paint(value ?? min);
    return { el: wrap(label, h('div.build-thing-number', { class: slide ? 'has-slide' : null }, slide, box)), set(v) { box.value = v ?? ''; if (slide) paint(v ?? min); }, say: m.say, get busy() { return m.busy || (slide !== null && document.activeElement === slide); } };
  }

  if (kind === 'color') {
    const own = h('input', { id, type: 'color', value: value ?? '#ffd27a', title: 'Any other colour', oninput: () => { light(own.value); on(own.value); } });
    const chips = SWATCHES.map((c, i) => h('button.build-thing-swatch', { style: { '--c': c }, title: SWATCH_NAMES[i], 'aria-label': SWATCH_NAMES[i], onclick: () => { own.value = c; light(c); on(c); } }));
    const light = v => chips.forEach((el, i) => el.setAttribute('aria-pressed', SWATCHES[i] === String(v).toLowerCase()));
    light(own.value);
    const m = mark(own);
    return { el: wrap(label, h('div.build-thing-colors', null, chips, own)), set(v) { if (v) { own.value = v; light(v); } }, say: m.say, get busy() { return m.busy; } };
  }

  if (kind === 'choice') {
    const options = (field.options ?? []).map(optionOf);
    if (options.length <= 4 && options.reduce((n, o) => n + String(o.label).length, 0) <= 34) {
      const buttons = options.map(o => h('button', { onclick: () => { light(o.value); on(o.value); } }, o.label)), light = v => buttons.forEach((el, i) => el.setAttribute('aria-pressed', options[i].value === v));
      light(value);
      return { el: h('div.field', { data: { key: field.key } }, h('span.field-label', { id }, field.label ?? field.key), h('div.seg', { role: 'group', 'aria-labelledby': id }, buttons), error), set: light, say(text) { error.textContent = text; }, busy: false };
    }
    const el = h('select', { id, onchange: () => on(options[el.selectedIndex].value) }, options.map(o => h('option', null, o.label)));
    const set = v => { el.selectedIndex = options.findIndex(o => o.value === v); }, m = mark(el);
    set(value);
    return { el: wrap(label, el), set, say: m.say, get busy() { return m.busy; } };
  }

  // ── a world ───────────────────────────────────────────────────────────
  const name = h('b'), note = h('span'), drop = h('button.ghost.square.small', { title: 'Leads nowhere', 'aria-label': 'Leads nowhere', onclick: () => { show(''); on(''); } }, icon('x', 16));
  const picks = typeof app.tryUse('worlds')?.pick === 'function';
  const typed = picks ? null : h('input', { id, type: 'text', maxlength: limitsOf(rule).max ?? 64, autocomplete: 'off', spellcheck: 'false', placeholder: 'Address of the world, for example overglass', oninput: () => { on(typed.value.trim()); look(typed.value.trim()); } });
  const choose = picks ? h('button.small', { async onclick() {
    let card = null;
    try { card = await app.use('worlds').pick({ title: 'Where does it lead?' }); } catch (err) { app.log.error('No world could be chosen', err); app.ui.toast('The list of worlds did not open. Try it again.', { kind: 'warn' }); }
    if (card?.id) { show(card.id); on(card.id, true); }                       // the form may be closed by now: this goes through at once
  } }, icon('map', 16), 'Choose') : null;
  let asked = 0;
  /** The name behind an address, asked from the server, so that nobody has to read ids. */
  async function look(ref) {
    const turn = ++asked;
    name.textContent = ref ? '…' : 'Nowhere yet';
    note.textContent = '';
    drop.hidden = !ref;
    if (!ref) return;
    let door = null;
    try { door = (await app.net.request('core.door', { world: ref })).door; } catch { /* the line below says so */ }
    if (turn !== asked) return;
    name.textContent = door?.name ?? 'No world is there';
    note.textContent = door?.by ? `by ${door.by}` : '';
  }
  function show(v) { if (typed) typed.value = v ?? ''; look(v ?? ''); }
  show(value);
  const title = picks ? h('span.field-label', { id }, field.label ?? field.key) : label;                   // a label for the button would take its own word from it
  choose?.setAttribute('aria-describedby', id);
  return { el: wrap(title, h('div.build-thing-world', null, h('div', null, name, note), drop, choose), typed), set: show, say(text) { error.textContent = text; }, get busy() { return typed !== null && document.activeElement === typed; } };
}
