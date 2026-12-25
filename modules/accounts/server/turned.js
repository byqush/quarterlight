// Going back to an earlier copy of everything takes the log of staff back as well, and with it every line written since. The database cannot know that:
// it is the copy. So a number stands in two places, in the database and in a small file beside it, and grows with every start and every copy.
// When the file is ahead of the database, somebody has turned the clock back, by the control room or by hand, and the log says so in its first new line.
import fs from 'node:fs';
import path from 'node:path';

const KEY = 'accounts-clock', FILE = `${KEY}.json`;        // { n, begun: [[number, server time]], by: { id, name } | null }
const MOST = 400;                         // numbers whose beginning is remembered: more than there are copies
const PATIENCE_MS = 15 * 60000;           // whoever pressed the button is named only when the lights went out this soon

const two = n => String(n).padStart(2, '0');
/** "23 December, 21:40" */
const spoken = at => { const d = new Date(at); return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}, ${two(d.getHours())}:${two(d.getMinutes())}`; };

export function createTurned(a) {
  const { k, data } = a, file = path.join(k.config.dataDir, FILE);
  let wish = null;                        // who asked for an earlier copy, and when

  function read() {
    try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); return Number.isInteger(v?.n) && Array.isArray(v.begun) ? v : null; } catch { return null; }
  }
  function save(v) {
    fs.writeFileSync(`${file}.new`, JSON.stringify(v));
    fs.renameSync(`${file}.new`, file);
  }
  /** The database first: a power cut between the two must not look like a turn back. */
  function step(known) {
    const n = Math.max(known?.n ?? 0, k.store.get('global', KEY, 0)) + 1;
    k.store.set('global', KEY, n);
    save({ n, begun: [...(known?.begun ?? []), [n, k.now()]].slice(-MOST), by: null });
  }
  /** Nobody's evening ends because this file cannot be written: then a turn back goes unnoticed, as it did before. */
  const carefully = fn => { try { fn(); } catch (err) { k.log.warn('The clock of the log could not be kept:', err.message); } };

  function look() {
    const known = read(), here = k.store.get('global', KEY, 0);
    if (known && known.n > here && k.db.get("SELECT 1 FROM users WHERE role <> 'guest' LIMIT 1")) {
      const [, since] = here ? known.begun.find(([n]) => n > here) ?? [] : [];                // the state of this database ended when the next number began
      data.log.note(known.by, 'back', null, `Everything is as it was ${since ? `on ${spoken(since)}` : 'when that copy was made'}. What was written here after that is gone, and so are the mutes and bans given since.`);
    }
    step(known);
  }
  k.bus.on('server:ready', () => carefully(look));
  k.bus.on('ops:copied', () => carefully(() => step(read())));

  // The launcher does the work after the end of this server, so whoever asked has to be written down before it.
  a.heard.watch('ops.back', ctx => { if (ctx.user.role === 'admin') wish = { id: ctx.user.id, name: ctx.user.name, at: k.now() }; });
  a.heard.watch('ops.stay', ctx => { if (ctx.user.role === 'admin') wish = null; });
  k.bus.on('server:stop', () => {
    if (!wish || k.now() - wish.at > PATIENCE_MS) return;
    carefully(() => { const known = read(); if (known) save({ ...known, by: { id: wish.id, name: wish.name } }); });
  });
}
