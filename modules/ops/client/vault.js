// The tab Copies of the control room, and the way to the tape of a world (rewind.js). Owner: W20.2.
import { KEEP, MSG, SECONDS_BEFORE } from '../shared/ids.js';
import { bytes, span } from '../shared/words.js';
import { act, local, many, when } from './lib.js';
import { createRewind } from './rewind.js';

// Why a copy exists, in the order in which the list explains itself.
const KINDS = {
  hourly: { icon: 'clock', name: 'Made by itself' },
  daily: { icon: 'calendar-days', name: 'First one of its day' },
  hand: { icon: 'hand', name: 'Made by hand' },
  before: { icon: 'undo-2', name: 'Kept so that you can come forward again' },
};
const LOOK_MS = 10000, BUSY_MS = 1000;
const LOW = 2e9;                         // bytes: less room than this is worth a word
const LONG_AGO = 26 * 3600000;

/** The question before everything goes back. It has to name what people would miss, and whom they would meet again. */
export const backQuestion = (time, people) => `Take everything back to ${time}?\nWhatever happened since then is gone for everybody: worlds, blocks, coins, friends, letters, and accounts made after it.\n`
  + 'The Front desk forgets it too: whoever was banned or muted since then is free again, whoever was a moderator then is one again, and the log ends at that moment.\n'
  + 'Passwords stay as they are now, and whoever was signed out stays signed out. Only when the file with the worlds is damaged, or somebody has laid an older copy in by hand, may those of that time count again. Accounts deleted since then are back.\n'
  + `How it is now is kept as a copy first, so you can come forward again. Everybody${Number.isInteger(people) && people > 1 ? ` (${people} people are here)` : ''} is warned ${SECONDS_BEFORE} seconds before, and the server stops for a moment.`;

/** create(ops) -> { api?, start? }. ops: see index.js. */
export function create(ops) {
  const { app, api } = ops, { ui, net } = app, { h, icon } = ui;

  function mount(el) {
    let gone = false, timer = 0, state = null, shown = '';
    const label = h('input', { id: 'ops-copies-label', type: 'text', maxlength: 60, placeholder: 'Before the big party', autocomplete: 'off', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); keep.click(); } } });
    const keep = h('button.primary', { onclick: () => act(app, keep, async () => {
      app.audio.play('tape:click');
      timer = again(BUSY_MS);
      draw(await net.request(MSG.keep, { label: label.value.trim() }, { timeout: 180000 }), true);
      label.value = '';
      ui.toast('Everything is copied, and the copy is whole.', { kind: 'good', icon: 'archive' });
    }) }, icon('archive', 18), 'Make a copy now');
    const facts = h('div.ops-copies-facts'), notes = h('div.ops-copies-notes', { role: 'status' }), list = h('div.list.ops-copies-list'), title = h('h3', { tabindex: '-1' }, 'The copies');
    el.append(facts, notes,
      h('section.ops-copies-make', null, h('label.field-label', { for: 'ops-copies-label' }, 'A name for it, if you like'), h('div.row.gap-s', null, label, keep),
        h('p.field-help', null, `All worlds, people, coins and letters, as they are now. People go on playing meanwhile. The ${KEEP.hand} newest made by hand are kept.`)),
      h('section', null, title, list));

    const fact = (name, value, word, tone) => h('div.ops-copies-fact', { class: tone && `is-${tone}` }, h('span', null, name), h('b.num', null, value), word && h('small', null, word));

    function draw(next, fresh = false) {
      if (gone) return;
      state = next;
      const newest = state.copies.find(c => !c.damaged), now = net.now(), age = newest ? now - newest.at : 0, low = state.free !== null && state.free < LOW;
      facts.replaceChildren(
        fact('Newest copy', newest ? age < 60000 ? 'just now' : `${span(age / 1000)} ago` : 'none yet', newest ? (age < LONG_AGO ? 'You can go back to that moment.' : 'Nothing has changed since, or no copy could be made.') : 'Make one now, or wait a few minutes.', newest ? (age < LONG_AGO ? 'good' : 'warn') : 'warn'),
        fact('Next one', state.busy ? 'right now' : state.next < 60000 ? 'in a moment' : `in ${span(state.next / 1000)}`, 'By itself, if something changed.'),
        fact('Room on the disk', state.free === null ? 'unknown' : bytes(state.free), low ? 'That is little. Without room no copy is made.' : 'Enough for many copies.', low ? 'bad' : 'good'));

      const said = [];
      if (state.last && !state.last.ok) said.push(h('p.ops-note.is-bad', null, h('b', null, `${when(local(app, state.last.at))[0].toUpperCase()}${when(local(app, state.last.at)).slice(1)}: `), state.last.text));
      if (!state.launcher) said.push(h('p.ops-note.is-warn', null, 'Quarterlight was not started with ', h('b', null, 'START.bat'), '. Copies are made all the same, but it can only go back to one when it was: close it and start it with START.bat.'));
      const text = said.map(p => p.textContent).join('\n');
      if (text !== shown || !notes.childElementCount) { notes.replaceChildren(...said); shown = text; }
      notes.hidden = !said.length;

      // The list is only built anew when it is another one, so that nobody loses the button they are about to press.
      const key = JSON.stringify([state.copies, state.launcher, Math.floor(now / 86400000)]);
      if (fresh || list.dataset.key !== key) {
        const at = document.activeElement?.closest?.('[data-file]')?.dataset.file;
        list.dataset.key = key;
        list.replaceChildren(...(state.copies.length ? state.copies.map(row) : [h('div.empty', null, icon('archive'), h('p', null, 'There is no copy yet. The first one is made by itself a few minutes after the start.'))]));
        if (at) (list.querySelector(`[data-file="${CSS.escape(at)}"] button`) ?? title).focus();
      }
    }

    function row(c) {
      const kind = c.damaged ? { icon: 'archive-x', name: 'Nobody can go back to it' } : KINDS[c.kind] ?? KINDS.hand, time = when(local(app, c.at)), inside = [c.worlds !== null && many(c.worlds, 'world'), c.people !== null && many(c.people, 'person', 'people'), bytes(c.bytes)].filter(Boolean).join(', ');
      return h('div.item', { data: { file: c.file, kind: c.kind } }, h('span.ops-copies-kind', { title: kind.name }, icon(kind.icon, 20)),
        h('div.item-main', null, h('div.item-title', null, time[0].toUpperCase() + time.slice(1), c.label && h('span.ops-copies-label', null, c.label)), h('div.item-sub', null, `${kind.name}. ${inside}`)),
        c.damaged ? h('span.ops-copies-damaged', null, icon('triangle-alert', 16), 'Damaged') : h('button.small', { disabled: !state.launcher, title: state.launcher ? null : 'Only when Quarterlight was started with START.bat', onclick: e => back(c, time, e.currentTarget) }, 'Go back to it'),
        h('button.small.ghost.square', { 'aria-label': `Delete the copy of ${time}`, title: 'Delete', onclick: e => drop(c, time, e.currentTarget) }, icon('trash-2', 17)));
    }

    async function drop(c, time, button) {
      const rest = state.copies.filter(x => x !== c && !x.damaged).length, last = c.damaged ? 'There is no whole copy beside it.' : 'It is the only one. Without it there is nothing to go back to.';
      if (!await ui.confirm(`Delete the copy of ${time}?\n${rest ? `${many(rest, 'whole copy', 'whole copies')} will be left.` : last} A deleted copy cannot be brought back.`, { yes: 'Delete it', no: 'Keep it', danger: true })) return;
      act(app, button, async () => { draw(await net.request(MSG.drop, { file: c.file })); title.focus(); });
    }
    async function back(c, time, button) {
      if (!await ui.confirm(backQuestion(time, app.store.get('online')), { yes: 'Go back', no: 'Stay here', danger: true })) return;
      const going = await act(app, button, async () => { await net.request(MSG.back, { file: c.file, seconds: SECONDS_BEFORE }, { timeout: 60000 }); app.audio.play('tape:click'); });
      if (!going && !gone) look();                           // the server may just have found out that this copy is damaged
    }

    async function look() {
      try { draw(await net.request(MSG.vault, {})); } catch (err) {
        if (!gone && !state) facts.replaceChildren(h('p.ops-note.is-bad', null, err.message));
      }
      if (!gone) timer = again(state?.busy ? BUSY_MS : LOOK_MS);
    }
    const again = ms => { clearTimeout(timer); return setTimeout(look, ms); };
    el.classList.add('ops-copies');
    look().then(() => { if (!gone && state) el.append(h('p.ops-note.ops-copies-where', null, 'They lie in ', h('b.ops-copies-path', null, state.folder), '. Put one on another disk now and then: a copy beside the original does not help when the computer breaks. Inside are also the locked passwords of everybody, so give a copy to nobody. That is why it cannot be downloaded here.')); });
    return () => { gone = true; clearTimeout(timer); };
  }

  api.tab({ id: 'ops.copies', title: 'Copies', icon: 'archive', order: 60, mount });
  return { api: createRewind(ops) };
}
