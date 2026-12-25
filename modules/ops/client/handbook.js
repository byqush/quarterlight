// Finding the right page of the handbook: ops.help('rewind') opens the page about the tape, whoever wrote it.

const wordsOf = text => String(text ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * The page that says most about a topic, or null. topic: the id of a page ('ops:rewind'), its last part ('rewind'), or a few words.
 * An id counts most, then a title and the search words of the page (words: ['backup']), then how often it speaks of it. Every word has to be there somewhere.
 */
export function bestPage(pages, topic) {
  const wanted = String(topic ?? '').trim().toLowerCase(), words = wordsOf(wanted);
  if (!words.length) return null;
  const exact = pages.find(p => p.id.toLowerCase() === wanted) ?? pages.find(p => p.id.toLowerCase().endsWith(`:${wanted}`));
  if (exact) return exact;
  let best = null, most = 0;
  for (const page of pages) {
    const id = wordsOf(page.id), title = wordsOf([page.title, ...page.words ?? []].join(' ')), body = wordsOf(typeof page.body === 'string' ? page.body : '');
    let points = 0;
    for (const word of words) {
      const own = (id.includes(word) ? 60 : 0) + (title.some(t => t.startsWith(word)) ? 40 : 0) + Math.min(10, body.filter(b => b.startsWith(word)).length);
      if (!own) { points = 0; break; }
      points += own;
    }
    if (points > most) { most = points; best = page; }
  }
  return best;
}

/** create(ops) -> { api?, start? }. ops: see index.js. */
export function create({ app }) {
  return {
    api: {
      /** Opens the handbook at the page about a topic. When nothing fits it opens where the reader left it. */
      help(topic) { app.ui.help(bestPage(app.reg.kind('help').all(), topic)?.id); },
    },
  };
}
