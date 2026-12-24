// Reads JavaScript just well enough for the static checks: what is code, what is a comment, what is text.

export const CODE = 0, COMMENT = 1, TEXT = 2;

const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%~^<>]|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|new|await|yield))$/;

/**
 * Returns { code, kind, lineOf(i) }. code has the same length as the source, with comments and the insides of strings,
 * templates and regular expressions blanked out; the quotes, backticks and ${ } stay. kind says for every character what it is.
 */
export function scan(source) {
  const n = source.length, kind = new Uint8Array(n), out = source.split('');
  const holes = [];                                 // brace depth of every open ${ in templates
  let i = 0, depth = 0, last = '';                  // last: the code just before i, to tell a regular expression from a division

  const blank = (from, to, k) => { for (let j = from; j < to; j++) { kind[j] = k; if (source[j] !== '\n') out[j] = ' '; } };
  const quoted = (from, end) => { let j = from; while (j < n && source[j] !== end && source[j] !== '\n') j += source[j] === '\\' ? 2 : 1; return Math.min(j, n); };
  const regex = from => { let j = from, set = false; for (; j < n && source[j] !== '\n'; j++) { const c = source[j]; if (c === '\\') j++; else if (c === '[') set = true; else if (c === ']') set = false; else if (c === '/' && !set) break; } return Math.min(j, n); };
  /** Reads template text from i up to the closing backtick or the next ${ */
  const template = () => {
    const from = i;
    while (i < n && source[i] !== '`' && !(source[i] === '$' && source[i + 1] === '{')) i += source[i] === '\\' ? 2 : 1;
    i = Math.min(i, n);
    blank(from, i, TEXT);
    if (source[i] === '$') { i += 2; holes.push(depth); last = '{'; } else { i++; last = '`'; }
  };

  while (i < n) {
    const c = source[i], d = source[i + 1];
    if (c === '/' && d === '/') { let j = source.indexOf('\n', i); if (j < 0) j = n; blank(i, j, COMMENT); i = j; continue; }
    if (c === '/' && d === '*') { let j = source.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; blank(i, j, COMMENT); i = j; continue; }
    if (c === '"' || c === '\'') { const j = quoted(i + 1, c); blank(i + 1, j, TEXT); i = j + 1; last = c; continue; }
    if (c === '`') { i++; template(); continue; }
    if (c === '/' && BEFORE_REGEX.test(last)) { const j = regex(i + 1); blank(i + 1, j, TEXT); i = j + 1; last = ')'; continue; }
    if (c === '{') depth++;
    if (c === '}') {
      if (holes.length && holes.at(-1) === depth) { holes.pop(); i++; template(); continue; }
      depth--;
    }
    if (!/\s/.test(c)) last = /[\w$]/.test(c) && /[\w$]$/.test(last) && kind[i - 1] === CODE && !/\s/.test(source[i - 1]) ? last + c : c;
    i++;
  }

  const starts = [0];
  for (let j = 0; j < n; j++) if (source[j] === '\n') starts.push(j + 1);
  const lineOf = at => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid - 1; } return lo + 1; };
  return { source, code: out.join(''), kind, lineOf, lines: source.endsWith('\n') ? starts.length - 1 : starts.length };
}

/** Every piece of text in the file as { at, text }: strings, and what stands between the holes of a template. Regular expressions are none. */
export function texts({ source, kind }) {
  const found = [];
  for (let i = 0; i < source.length; i++) {
    if (kind[i] !== TEXT) continue;
    const at = i, before = source[at - 1];
    // The end of a piece is its quote, or the ${ of a hole. Escaped quotes and line ends belong to the piece.
    while (i < source.length && kind[i] === TEXT) i++;
    if (before !== '/') found.push({ at, text: source.slice(at, i) });
  }
  return found;
}

const PAIR = { '(': ')', '[': ']', '{': '}' };

/** Index of the bracket that closes the one at `open`, or the end of the file. */
export function closing(code, open) {
  const stack = [];
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (PAIR[c]) stack.push(PAIR[c]);
    else if (c === stack.at(-1)) { stack.pop(); if (!stack.length) return i; }
  }
  return code.length;
}

/** The expression that starts at `from`, up to the ; or , or line end that finishes it. */
export function expression({ code, kind }, from) {
  let i = from, open = false;                       // open: an operator waits for its right side on the next line
  for (; i < code.length; i++) {
    const c = code[i];
    if (kind[i] !== CODE || c === ' ') continue;
    if (c === '\n') { if (open || /^\s*[+.?:&|]/.test(code.slice(i + 1, i + 200))) continue; break; }
    if (c === '`') { i = endOfTemplate(code, kind, i); open = false; continue; }
    if (PAIR[c]) { i = closing(code, i); open = false; continue; }
    if (c === ';' || c === ',' || c === ')' || c === ']' || c === '}') break;
    open = '=+?:&|('.includes(c);
  }
  return code.slice(from, i);
}

function endOfTemplate(code, kind, from) {
  for (let i = from + 1; i < code.length; i++) {
    if (kind[i] !== CODE) continue;
    if (code[i] === '`') return i;
    if (code[i] === '{') i = closing(code, i);
  }
  return code.length;
}

/** Bodies of all functions whose name starts with "generate": [{ from, to }]. Calls and imports are not bodies. */
export function generateBodies({ code }) {
  const found = [], re = /\bgenerate\w*\s*(?:[:=]\s*)?(?:async\s*)?(?:function\s*\w*\s*)?(\(|\w+\s*=>)/g;
  for (let m; (m = re.exec(code));) {
    let i = m.index + m[0].length;
    if (m[1] === '(') {
      i = closing(code, i - 1) + 1;
      const arrow = /^\s*=>/.exec(code.slice(i, i + 40));
      if (arrow) i += arrow[0].length;
      else if (!/^\s*\{/.test(code.slice(i, i + 40))) continue;
    }
    while (/\s/.test(code[i] ?? '')) i++;
    found.push({ from: i, to: code[i] === '{' ? closing(code, i) : code.indexOf('\n', i) < 0 ? code.length : code.indexOf('\n', i) });
  }
  return found;
}
