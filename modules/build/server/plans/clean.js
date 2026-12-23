// A blueprint may come from anybody. What this server does not know, or what its maker could not have placed by hand, is left out.
import { cellNum } from '../../../../shared/cells.js';
import { check } from '../../../../shared/schema.js';
import { unpackClip } from '../../shared/clip.js';

export function createCleaner(k) {
  let numbers = null;                    // made when it is first needed: by then the blocks of all modules are registered
  const known = n => (numbers ??= new Set(k.reg.blocks.all().map(b => b.num))).has(n);
  const words = text => k.tryUse('accounts')?.clean?.(text) ?? { text, ok: true, reason: null };

  /** A title that others may read. */
  function title(text) {
    const r = words(text);
    if (!r.ok) k.fail(r.reason ?? 'This title cannot be used. Choose other words.');
    if (!r.text.trim()) k.fail('Give it a name first.');
    return r.text;
  }

  /** Words on signs inside a blueprint go through the same gate as words on signs that are placed one by one. */
  function sign(value, usual) {
    if (typeof value !== 'string' || value.length < 2) return value;
    const r = words(value);
    return r.ok ? r.text : usual;
  }
  function dataOf(def, data) {
    const usual = structuredClone(def.data ?? {});
    if (!def.schema) return usual;
    const r = check(def.schema, { ...usual, ...data });
    if (!r.ok) return usual;
    for (const key of Object.keys(r.value)) r.value[key] = sign(r.value[key], usual[key]);
    const again = check(def.schema, r.value);                    // stars instead of letters may have broken a rule
    return again.ok ? again.value : usual;
  }

  return {
    title,
    /** Packed clip -> clip that can be used here. strict: also looks at words and settings, for what a browser sends. */
    clip(packed, { strict = false } = {}) {
      const clip = unpackClip(packed);
      for (let i = 0; i < clip.cells.length; i++) if (clip.cells[i] && !known(cellNum(clip.cells[i]))) clip.cells[i] = 0;
      clip.props = clip.props.filter(p => { const def = k.reg.props.get(p.type); return def && !def.hidden; });
      if (strict) for (const p of clip.props) p.data = dataOf(k.reg.props.get(p.type), p.data);
      return clip;
    },
  };
}
