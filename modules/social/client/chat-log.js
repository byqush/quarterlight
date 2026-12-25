// The lines of the chat: the last few appear over the picture and fade, all of them are there while you type. Owner: W10.1.
//
// createLog(c, { onName, isMuted }) returns
//   el                  the element with the lines
//   add(line, { old })  shows a LINE of the server. old: it was said before you came, so it does not pop up
//   note(text, tone)    a line of our own, only for this player. tone: 'bad' for something that did not work
//   place(name)         a rule with the name of the world you are in now
//   open(on)            on: everything, scrollable. off: only what is fresh
//   scroll(pages)       up (negative) or down
//   without(ids)        takes away what these people said
//   sift()              hides what muted people said, and shows it again once the mute was taken back

const KEEP = 200;                    // lines in the history
const SHOWN = 6;                     // lines over the picture at once
const FRESH = 10000, LEAVE = 700;    // ms a line stays, and how long it takes to go; the second is also in chat.css
const HEX = /^#[0-9a-f]{6}$/i;

const clock = at => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function createLog(c, { onName, isMuted }) {
  const { app, kit } = c, { h, icon } = app.ui;
  const el = h('div.social-lines', { role: 'log', 'aria-label': 'What was said', 'aria-live': 'polite' });
  const known = new Set(), fresh = [];         // ids on the list; elements that are shown over the picture, oldest first
  let isOpen = false;

  function fade(row, ms) {
    clearTimeout(row.timer);
    row.timer = setTimeout(() => {
      row.classList.add('is-leaving');
      row.timer = setTimeout(() => hide(row), LEAVE);
    }, ms);
  }
  function hide(row) {
    clearTimeout(row.timer);
    row.classList.remove('is-fresh', 'is-leaving');
    const i = fresh.indexOf(row);
    if (i >= 0) fresh.splice(i, 1);
  }

  function put(row, old) {
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    el.append(row);
    while (el.childElementCount > KEEP) drop(el.firstElementChild);
    if (!old) {
      row.classList.add('is-fresh');
      fresh.push(row);
      while (fresh.length > SHOWN) hide(fresh[0]);
      fade(row, FRESH);
    }
    if (atEnd || !isOpen) el.scrollTop = el.scrollHeight;       // somebody who reads further up is left in peace
  }
  function drop(row) {
    hide(row);
    if (row.dataset.line) known.delete(row.dataset.line);
    row.remove();
  }

  const nameOf = who => h('button.social-who', { style: { '--tone': HEX.test(who.color) ? who.color : 'var(--paper)' }, onclick: () => onName(who.id), tabindex: '-1' }, who.name);
  const row = (kind, ...children) => h('p.social-line', { class: `is-${kind}` }, children);

  function add(line, { old = false } = {}) {
    if (known.has(line.id)) return;
    known.add(line.id);
    const { channel, kind, from, to } = line, mine = from?.id === kit.me();
    let out;
    if (!from) out = row('system', line.text);
    else {
      const mark = channel === 'party' ? h('b.social-mark', null, 'Party') : channel === 'row' ? h('b.social-mark', null, 'Row')
        : channel === 'whisper' ? h('b.social-mark', null, mine ? 'To' : 'From') : null;
      const who = channel === 'whisper' && mine ? nameOf(to) : nameOf(from);
      const said = kind === 'say' ? [': ', h('span.social-said', null, line.text)]
        : kind === 'coin' ? [channel === 'whisper' && mine ? ': you flip a coin, ' : ' flips a coin: ', icon('circle-dollar-sign', 15), h('b', null, ` ${line.text}`)]
          : [channel === 'whisper' ? ': ' : ' ', h('i.social-said', null, line.text)];
      out = row(kind, mark, mark ? ' ' : null, who, channel === 'whisper' && mine ? null : kit.office(from.role), kit.tag(from.row && !(mine && channel === 'whisper') ? from.row : null), said);
      out.dataset.by = from.id;
      if (isMuted(from.id)) { out.hidden = true; old = true; }
    }
    out.dataset.channel = channel;
    out.dataset.line = line.id;
    out.title = clock(line.at);
    put(out, old);
  }

  return {
    el, add,
    note(text, tone = 'info') { const out = row('note', text); out.dataset.tone = tone; put(out, false); },
    place(name) { put(h('p.social-place', null, h('span', null, name)), true); },
    open(on) {
      isOpen = on;
      el.scrollTop = el.scrollHeight;
    },
    scroll(pages) { el.scrollBy({ top: pages * el.clientHeight * 0.8 }); },
    without(ids) { for (const out of [...el.children]) if (ids.includes(out.dataset.by)) drop(out); },
    sift() {
      for (const out of el.children) {
        out.hidden = Boolean(out.dataset.by) && isMuted(out.dataset.by);
        if (out.hidden) hide(out);
      }
    },
  };
}
