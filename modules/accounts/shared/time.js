// Times in words, the same on both sides.

const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const some = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** 7200000 -> "2 hours". Rounded the way people speak. */
export function span(ms) {
  if (ms < 1.5 * MINUTE) return 'a minute';
  if (ms < 55 * MINUTE) return some(Math.round(ms / MINUTE), 'minute');
  if (ms < 1.5 * HOUR) return 'an hour';
  if (ms < 22 * HOUR) return some(Math.round(ms / HOUR), 'hour');
  if (ms < 1.5 * DAY) return 'a day';
  if (ms < 60 * DAY) return some(Math.round(ms / DAY), 'day');
  if (ms < 700 * DAY) return some(Math.round(ms / DAY / 30.4), 'month');
  return some(Math.round(ms / DAY / 365), 'year');
}

/** "just now", "2 hours ago". */
export const ago = (at, now) => (now - at < 45000 ? 'just now' : `${span(now - at)} ago`);

/** The end of a mute or ban: "for 2 more hours", or "until somebody lifts it" for 0. */
export const left = (until, now) => (until ? `for ${span(Math.max(0, until - now)).replace(/^(an?) /, 'another ').replace(/^(\d+) /, '$1 more ')}` : 'until somebody lifts it');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 1766361600000 -> "December 2025", for "here since". */
export const month = at => { const d = new Date(at); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
