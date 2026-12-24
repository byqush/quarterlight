// Small helpers for texts, on both sides. Frozen while the workers build: ask the lead.

/** 1536 -> "1.5 kB", 48000000 -> "46 MB". */
export function bytes(n) {
  if (!Number.isFinite(n)) return '?';
  let unit = 0;
  while (n >= 1000 && unit < 4) { n /= 1024; unit++; }
  return `${n < 10 && unit ? n.toFixed(1) : Math.round(n)} ${['bytes', 'kB', 'MB', 'GB', 'TB'][unit]}`;
}

/** 95 -> "1 min", 7300 -> "2 h", in seconds. */
export function span(s) {
  if (s < 60) return `${Math.max(0, Math.round(s))} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 172800) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} days`;
}

/** The address a friend types in. */
export const addressOf = (ip, port) => `http://${ip}${port === 80 ? '' : `:${port}`}/`;
