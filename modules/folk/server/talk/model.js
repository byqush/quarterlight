// A language model on this very computer may improvise small talk. Off until an admin switches it on in the control room. Rules it cannot leave:
//   it is asked only at ADDRESS, never anywhere else; nothing about any player is sent, not even a name; while it is off no request is made at all;
//   its answer is one short line that has passed the filter below, or it is thrown away and the written book speaks. A person waits WAIT ms at most.
import { MSG } from '../../shared/ids.js';
import { cut } from '../lines/index.js';

const ADDRESS = 'http://127.0.0.1:11434';
const WAIT = 3500, LIST_WAIT = 2500;           // ms, together with the way to the browser less than four seconds
const REST = 30000;                            // after a failure nobody has to wait again for this long
const LARGEST = 64 * 1024;                     // bytes of an answer

const SUBJECTS = ['the light this evening', 'the wet streets', 'your work today', 'something small you saw on the way', 'the tram', 'a sound of the city', 'what makes a good evening', 'the shop windows'];

/** Ida, the Hunt, prices of secrets, addresses, itself: nothing of that is for a machine to talk about. */
const NEVER = [/\bida\b/i, /\barkwright/i, /\bquarters?\b/i, /\bhunt\b/i, /\bclues?\b/i, /\bpasswords?\b/i, /\bunderglass\b/i, /https?:|www\.|\.com\b/i, /\b(ai|assistant|language model|chatbot|prompt)\b/i, /\p{Extended_Pictographic}/u, /[{}<>[\]`|\\*_#]/];

/** One clean line of at most 160 letters, or null. */
export function tidy(raw, clean = null) {
  let text = String(raw ?? '').replace(/<think>[\s\S]*?<\/think>/gi, ' ').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, '').trim();
  if (text.length < 8 || NEVER.some(rule => rule.test(text))) return null;
  text = cut(text.replace(/[—–]/g, ','));
  if (clean) { const r = clean(text); if (!r?.ok || r.text !== text) return null; }
  return text;
}

export function createModel(folk) {
  const { k } = folk;
  let settings = { on: false, name: '', ...k.store.get('global', 'model', {}) }, restUntil = 0, busy = false;

  async function call(path, body, ms) {
    const res = await fetch(ADDRESS + path, { method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(ms), ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    if (!res.ok) { res.body?.cancel().catch(() => {}); throw new Error(`it answered ${res.status}`); }
    let size = 0, text = '';
    const read = new TextDecoder();
    for await (const part of res.body) { size += part.length; if (size > LARGEST) throw new Error('its answer was too long'); text += read.decode(part, { stream: true }); }
    return JSON.parse(text);
  }

  /** { on, name, models, error } for the admin. Asks the model program only when the switch is on. */
  async function status() {
    const out = { on: settings.on, name: settings.name, models: [], error: '' };
    if (!settings.on) return out;
    try {
      const list = (await call('/api/tags', null, LIST_WAIT)).models;
      out.models = (Array.isArray(list) ? list : []).map(m => String(m?.name ?? '')).filter(n => n && n.length <= 60).slice(0, 40);
      if (!out.models.length) out.error = 'Ollama is running, but it has no model yet. Load one there first, for example a small one of 2 to 4 GB.';
      else if (!out.models.includes(settings.name)) { settings.name = out.name = out.models[0]; k.store.set('global', 'model', settings); }
      restUntil = 0;
    } catch { out.error = 'Nothing answers at 127.0.0.1:11434. Start Ollama on this computer, then look again. Until then everybody speaks from the book.'; }
    return out;
  }

  folk.on('model', async (ctx, { on, name }) => {
    if (on !== undefined || name !== undefined) {
      settings = { on: on ?? settings.on, name: name ?? settings.name };
      k.store.set('global', 'model', settings);
      k.log.info(`The local language model for small talk is ${settings.on ? 'on' : 'off'}, by ${ctx.user.name}`);
    }
    return status();
  }, { role: 'admin', rate: [12, 10] });

  /** One improvised line of small talk, or null: then the book speaks. p: { name, trade, voice, want } */
  async function line(p, word) {
    if (!settings.on || !settings.name || busy || !p.voice || k.now() < restUntil) return null;
    busy = true;
    try {
      const prompt = `You are ${p.name}, ${p.trade}, in Overglass, an invented city where it is always dusk. How you speak: ${p.voice} What you want in life: ${p.want}\n`
        + `Somebody you know (${word.toLowerCase()}) stops beside you. Say one or two short sentences to them about ${SUBJECTS[Math.floor(Math.random() * SUBJECTS.length)]}. At most 140 letters. Only the spoken words: no quotation marks, no names, no stage directions, no invented news.`;
      const answer = await call('/api/generate', { model: settings.name, prompt, stream: false, options: { num_predict: 80, temperature: 0.8 } }, WAIT);
      return settings.on ? tidy(answer.response, k.tryUse('accounts')?.clean) : null;
    } catch (err) {
      restUntil = k.now() + REST;
      k.log.debug(`${MSG.model}: no line, the book speaks`, err.message);
      return null;
    } finally { busy = false; }
  }

  return { line, status, get on() { return settings.on; } };
}
