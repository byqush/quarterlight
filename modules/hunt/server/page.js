// PAGE: everything a player may know about their own Hunt, as the browser gets it. Nothing in it helps to solve what is not solved. Owner: L13, frozen.
//
//   { started,                                         false: they have found nothing yet, the journal is an empty book
//     next: { text, go, trial, people },               the one next thing. go: null or { world: slug, mark?, label } for "Take me there". people: somebody who is here could help
//     quarters: [{ id, at, place, from, line }],       from: { id, name } for the fourth
//     holds: true,                                     still has the quarter that can only be given away
//     given: { to: { id, name }, line, at } or null,
//     trials: [{ id, title, riddle, hints: [text], missing, solved }],        missing: a sentence when it cannot be played on this server
//     traces: [{ id, kind, title, place, text, trial, at }],                   only what was found, oldest first
//     of: 12,                                          how many traces there are
//     finale: { place, world, line, at, tape: { id, kind, title, place, text } } or null }       tape: her last one, to be played again
import { TRIALS, quarterOf } from '../shared/ids.js';
import { LAST } from './traces/book.js';

export function createPage(hunt) {
  const { k, engine } = hunt;

  function trialOf(userId, id, got) {
    const t = hunt.trials.get(id), q = quarterOf(id);
    if (!t) return { id, title: q.title, riddle: '', hints: [], missing: 'This trial is not on this server.', solved: got.has(id) };
    return { id, title: q.title, riddle: t.riddle, hints: got.has(id) ? [] : t.hints?.(userId) ?? [], missing: t.missing?.() ?? null, solved: got.has(id) };
  }

  return function page(userId) {
    const s = engine.state(userId), got = new Set(s.quarters.map(q => q.id));
    let next = { text: '', go: null, trial: null };
    const trials = s.started ? TRIALS.map(id => trialOf(userId, id, got)) : [];
    try { next = hunt.next(userId, s, trials) ?? next; } catch (err) { k.log.error('The next step could not be found:', err); }
    return {
      started: s.started, next, quarters: s.quarters, holds: !s.given, given: s.given, trials, finale: s.finale && { ...s.finale, tape: LAST }, of: hunt.book.all().length,
      traces: s.traces.map(({ id, at }) => { const t = hunt.book.get(id); return t && { id, at, kind: t.kind, title: t.title, place: t.place, text: t.text, trial: t.trial ?? null }; }).filter(Boolean),
    };
  };
}
