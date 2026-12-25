// Names that travel or are saved, and the messages that several parts use. Frozen: ask L13. What only one part sends stands in shared/defs/<part>.js.

/** The four quarters, in the order of the panes of the window: top left, top right, bottom left, bottom right. The fourth can only be given. */
export const QUARTERS = [
  { id: 'nerve', title: 'Nerve', color: '#ff7a3d', tone: 'ember', icon: 'heart-pulse' },
  { id: 'memory', title: 'Memory', color: '#ffd27a', tone: 'bulb', icon: 'cassette-tape' },
  { id: 'craft', title: 'Craft', color: '#38d6c4', tone: 'teal', icon: 'hammer' },
  { id: 'fourth', title: 'The fourth quarter', color: '#ff4f7b', tone: 'rose', icon: 'hand-heart' },
];
export const TRIALS = ['nerve', 'memory', 'craft'];
export const quarterOf = id => QUARTERS.find(q => q.id === id) ?? null;

export const CITY = 'overglass';
export const SLUG = { shop: 'repair-shop', unfinished: 'unfinished', chute: 'shut-chute' };

/** Things several parts put down or look for. Worlds are built with these names, so they never change. A part may add more of its own. */
export const PROP = {
  label: 'hunt:label',                 // Ida's label tape { text, color, size }, on a wall. Everybody uses it
  board: 'hunt:board',                 // the High Board (W13.1)
  hatch: 'hunt:hatch',                 // the shut chute in The Chutes (W13.2)
  machine: 'hunt:machine',             // the answering machine: a tape { trace } (W13.5)
  note: 'hunt:note',                   // a note on paper { trace } (W13.5)
  plaque: 'hunt:plaque',               // the plaque with four slots under the coin (W13.5)
};

/** Marks of Overglass that belong to this squad, and those we ask others for: then a fallback is used while they are missing. */
export const MARK = { board: 'board', plaque: 'coin-plaque', shop: 'repair-door', front: 'repair-front', first: 'ida-first', chute: 'hunt-chute' };

/** Client to server unless it says otherwise. Every request is answered, errors are sentences. */
export const MSG = {
  page: 'hunt.page',                   // {} -> PAGE, see server/page.js
  news: 'hunt.news',                   // server to player: { kind: 'clue' | 'quarter' | 'given' | 'finale' | 'page', page, ... }, see server/engine.js
  come: 'hunt.come',                   // server to those standing near: { id, by: { id, name }, title, seconds } somebody goes into a round
  along: 'hunt.along',                 // { id } come along -> {}
  trace: 'hunt.trace',                 // { id } looks at a trace that is not a thing with E -> { id, title, kind, text }
  give: 'hunt.give',                   // { to, line } hold out your quarter -> { id, seconds }. In the table of modules/accounts/server/gate.js
  back: 'hunt.give.back',              // {} take the hand back before the other one has answered -> {}
  offer: 'hunt.offer',                 // server to the other: { id, from: { id, name, color }, line, seconds }, or { id, gone: true }
  answer: 'hunt.answer',               // { id, yes } -> {}
  handover: 'hunt.handover',           // server to both: { from: { id, name }, to: { id, name }, line, at } or, to the giver only, { refused: true, to }
  finale: 'hunt.finale',               // { name, line } the answer to the question -> { world }
};

export const LINE = 80;                // longest engraving
export const SCHEMA = {
  page: {}, back: {},
  along: { id: 'id' },
  trace: { id: 'id' },
  give: { to: 'id', line: `string:0..${LINE}?` },
  answer: { id: 'id', yes: 'bool' },
  finale: { name: 'string:2..40', line: `string:0..${LINE}?` },
};
