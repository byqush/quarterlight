// Every message of this module in one place: what a browser may ask, how often, and what the server tells it unasked.
// Server: ask('accounts.card', (ctx, data) => ...) takes schema, role and rate from here. Browser: app.net.request('accounts.card', { id }).

/** What somebody may report, in the words of the report form. */
export const REPORT_REASONS = [
  { id: 'unkind', label: 'Unkind words or insults' },
  { id: 'hate', label: 'Hate against a group of people' },
  { id: 'threat', label: 'Threats, or asking for private things' },
  { id: 'spoil', label: 'Breaking what others build, on purpose' },
  { id: 'look', label: 'A picture, sign or world that should not be here' },
  { id: 'other', label: 'Something else' },
];

/** What staff can do about somebody. minutes 0 means until it is lifted. */
export const MEASURES = {
  warn: { label: 'Warn', past: 'warned', timed: false },
  mute: { label: 'Mute', past: 'muted', timed: true },
  kick: { label: 'Send out', past: 'sent out', timed: false },
  ban: { label: 'Ban', past: 'banned', timed: true },
};

/** Who may do something to you. 'friends' needs the social module; without it nobody counts as a friend. */
export const PRIVACY = {
  whisper: { label: 'Who may whisper to you', start: 'everyone' },
  invite: { label: 'Who may invite you', start: 'everyone' },
  trade: { label: 'Who may offer you a trade', start: 'everyone' },
  where: { label: 'Who may see where you are', start: 'everyone' },
};
export const CIRCLES = [{ value: 'everyone', label: 'Everyone' }, { value: 'friends', label: 'Friends' }, { value: 'nobody', label: 'Nobody' }];

export const MAX_PINS = 3;
export const REASON = { min: 3, max: 200 };
export const REPORT_TEXT = 500;

const circle = { opt: CIRCLES.map(c => c.value) };

export const ASK = {
  // cards (W09.2)
  'accounts.card': { schema: { id: 'id' }, rate: [40, 10] },
  // badges (W09.3)
  'accounts.badges': { schema: {}, rate: [10, 10] },
  'accounts.pins': { schema: { ids: { list: 'id', max: MAX_PINS } }, rate: [20, 10] },
  // safety (W09.4)
  'accounts.report': { schema: { kind: ['user', 'world'], id: 'id', reason: REPORT_REASONS.map(r => r.id), text: `text:0..${REPORT_TEXT}?` }, rate: [5, 60] },
  'accounts.readers': { schema: { kind: ['user', 'world'], id: 'id' }, rate: [20, 10] },          // before the form opens: could anybody read this report?
  'accounts.host': { schema: {}, rate: [5, 10] },                                                // the card "You look after this place now" was read
  'accounts.way': { schema: { kind: ['password', 'code', 'own'], missed: 'bool?' }, rate: [5, 10] },   // the question about the way back was answered, whatever the answer; missed = its card ran out unanswered
  'accounts.last': { schema: {}, role: 'admin', rate: [10, 10] },                                // before an admin leaves for good: would nobody run this place then?
  'accounts.earth': { schema: { on: 'bool' }, rate: [30, 10] },                                  // a tool that moves earth is in the hand (Earth, Ground): what it moves are no blocks somebody has placed
  'accounts.desk': { schema: { state: { opt: ['open', 'done'] } }, role: 'mod', rate: [30, 10] },
  'accounts.find': { schema: { text: 'string:0..40' }, role: 'mod', rate: [30, 10] },
  'accounts.person': { schema: { id: 'id' }, role: 'mod', rate: [30, 10] },
  'accounts.punish': {
    schema: { id: 'id', kind: Object.keys(MEASURES), minutes: 'int:0..5256000?', reason: `string:${REASON.min}..${REASON.max}`, report: 'int:1..?', address: 'bool?' },
    role: 'mod', rate: [20, 60],
  },
  'accounts.lift': { schema: { id: 'int:1..' }, role: 'mod', rate: [20, 60] },
  'accounts.settle': { schema: { report: 'int:1..', outcome: ['acted', 'nothing'], note: `string:0..${REASON.max}?` }, role: 'mod', rate: [60, 60] },
  'accounts.hide': { schema: { world: 'id', reason: `string:${REASON.min}..${REASON.max}`, report: 'int:1..?' }, role: 'mod', rate: [20, 60] },
  'accounts.log': { schema: { before: 'int:1..?' }, role: 'mod', rate: [30, 10] },
  'accounts.role': { schema: { id: 'id', role: ['user', 'mod', 'admin'] }, role: 'admin', rate: [20, 60] },
  // blocking and privacy (W09.5)
  'accounts.privacy': { schema: { patch: { opt: { whisper: circle, invite: circle, trade: circle, where: circle } } }, rate: [30, 10] },
  'accounts.block': { schema: { id: 'id', on: 'bool' }, rate: [30, 60] },
  'accounts.blocks': { schema: {}, rate: [20, 10] },
};

/** Server to browser. */
export const TELL = {
  badge: 'accounts.badge',         // { def, at, count, away }          a badge was earned, away = while its owner was not here, and not just coming in; def is complete, also for secret ones
  progress: 'accounts.progress',   // { progress: { key: n } }          counters of badges, only what changed
  muted: 'accounts.muted',         // { id, until, reason } or { until: null, reason: null } when it is over; until 0 = until it is lifted
  warned: 'accounts.warned',       // { id, reason, at }                the browser shows each id once
  news: 'accounts.news',           // { open, added }                   to staff: how many reports are waiting, never counting those about themselves; added = the same, but one says more now
  host: 'accounts.host',           // { now }                           you look after this place; now = it began this very moment. Comes until it was read
  way: 'accounts.way',             // { kind, world }                   time to ask once about the way back: 'password' to a guest with a lit world, 'code' to an account without a recovery code, 'own' after a new password from the computer of the server
  blocked: 'accounts.blocked',     // { ids }                           your own list, after signing in and after every change
};
