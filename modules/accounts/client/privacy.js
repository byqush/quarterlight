// The tab "Privacy": who may reach you, and the people you have blocked. Blocking itself is in the menu of every player. Owner: W09.5.
import { roleAtLeast } from '../../../shared/constants.js';
import { CIRCLES, PRIVACY, TELL } from '../shared/messages.js';
import { createBlocked } from './blocked.js';

const SAVED_MS = 1800;
/** What a block does to somebody who looks after the place. Every page that offers a block says it in these words. */
export const STAFF_STAYS = 'Looks after this place, so only whispers and letters are stopped.';

// What a setting really does, one honest line for each choice. needs: without one of these modules the setting would do nothing, so it is not shown.
const LINES = {
  whisper: {
    icon: 'message-circle', needs: ['social'],
    everyone: 'Anybody here can whisper to you. Letters come from friends, your Row and people you wrote to.',
    friends: 'Only friends can whisper to you or write you letters.',
    nobody: 'No whispers and no letters. You still read what is said around you, in your party and in your Row.',
  },
  invite: {
    icon: 'mail-open', needs: ['social', 'worlds', 'avatars'],
    everyone: 'Anybody can invite you to a party, a Row, a world or a dance.',
    friends: 'Only friends can invite you to a party, a Row, a world or a dance.',
    nobody: 'Nobody can invite you. You can still invite others.',
  },
  trade: {
    icon: 'arrow-left-right', needs: ['economy'],
    everyone: 'Anybody can offer you a trade. Nothing changes hands until you agree.',
    friends: 'Only friends can offer you a trade.',
    nobody: 'Nobody can offer you a trade. You can still offer one yourself.',
  },
  where: {
    icon: 'map-pin', needs: null,
    everyone: 'While you are in a public world, your card shows which one.',
    friends: 'Friends see it on your card. Your party and your Row see it too.',
    nobody: 'Nobody sees it, not even friends. Your own party can still travel to you.',
  },
};

export function createPrivacy(a) {
  const { app, parts } = a, { ui } = app, { h, icon } = ui, figures = createBlocked(app);
  let blocked = new Set(), known = false;

  // ── blocking ──────────────────────────────────────────────────────────
  function take(ids) { known = true; blocked = new Set(ids); figures.set(ids); }
  app.net.on(TELL.blocked, ({ ids }) => take(ids));
  // The server sends the list when somebody comes online. A second tab that takes over is not "coming online", so it asks.
  app.bus.on('world:enter', () => {
    if (!known) app.net.request('accounts.blocks').then(({ ids }) => take(ids), err => app.log.warn('The list of blocked people did not arrive:', err));
  });

  const isBlocked = userId => blocked.has(userId);
  /** Resolves when the server has saved it, rejects with a sentence. */
  const block = (userId, on = true) => app.net.request('accounts.block', { id: userId, on });

  const works = p => roleAtLeast(p.role, 'mod');
  const what = p => (works(p)
    ? `${p.name} looks after this place, so you go on seeing each other. Only whispers and letters between you stop.\n${p.name} is not told.`
    : `${p.name} disappears from your screen. Neither of you hears the other any more: no chat, no whispers, no invitations.\n${p.name} is not told. To undo it, open the menu, then You, then Privacy.`);

  async function ask(p) {
    if (isBlocked(p.id)) {
      await block(p.id, false);
      ui.toast(`${p.name} is no longer blocked.`, { icon: 'user-round-check', kind: 'good' });
      return;
    }
    if (!await ui.confirm(`Block ${p.name}?\n${what(p)}`, { yes: 'Block', no: 'Cancel', danger: true })) return;
    await block(p.id, true);
    ui.toast(works(p) ? `${p.name} can no longer whisper to you.` : `${p.name} is gone from your screen and your chat.`, { icon: 'ban' });
  }
  ui.playerMenu({ id: 'accounts.block', label: p => (isBlocked(p.id) ? 'Unblock' : 'Block'), icon: 'ban', group: 'more', order: 80, run: ask });

  // ── the four settings ─────────────────────────────────────────────────
  const running = id => { const m = app.modules.get(id); return !!m && !m.failed; };

  /** One question with its three answers. Saved as soon as it is pressed; when that fails, the old answer is back. */
  function setting(key, start) {
    const line = LINES[key], id = `accounts-privacy-${key}`, say = h('p.accounts-privacy-say', { id: `${id}-say` });
    const saved = h('span.accounts-privacy-saved', { role: 'status' });
    // Without the social module nobody has friends, so the choice would mean "nobody" under another name.
    const circles = CIRCLES.filter(c => c.value !== 'friends' || running('social') || start === 'friends');
    const buttons = circles.map(c => h('button', { data: { value: c.value }, onclick: () => choose(c.value) }, c.label));
    let now = start, busy = false, timer = 0;

    function draw(value) {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.value === value));
      say.textContent = value === 'friends' && !running('social') ? 'Friends are switched off right now, so nobody can.' : line[value];
    }
    async function save(value) {
      await app.net.request('accounts.privacy', { patch: { [key]: value } });
      // The page of the friends has a switch for the same thing. The two must never contradict each other.
      if (key === 'where' && running('social')) await app.net.request('social.share', { on: value !== 'nobody' });
    }
    async function choose(value) {
      if (busy || value === now) return;
      const before = now;
      busy = true;
      now = value;
      draw(value);
      clearTimeout(timer);
      saved.replaceChildren();
      try {
        await save(value);
        saved.replaceChildren(icon('check', 15), 'Saved');
        timer = setTimeout(() => saved.replaceChildren(), SAVED_MS);
      } catch (err) {
        now = before;
        draw(before);
        ui.toast(`${err.message} Nothing was changed.`, { kind: 'bad' });
        if (key === 'where') app.net.request('accounts.privacy', { patch: { [key]: before } }).catch(() => {});      // only the second half may have failed
      } finally { busy = false; }
    }
    draw(start);
    return h('div.accounts-privacy-row', { role: 'group', 'aria-labelledby': id, 'aria-describedby': `${id}-say` },
      h('span.accounts-privacy-icon', { 'aria-hidden': 'true' }, icon(line.icon, 20)),
      h('div.accounts-privacy-text', null, h('div.accounts-privacy-head', null, h('strong', { id }, PRIVACY[key].label), saved), say),
      h('div.seg.accounts-privacy-seg', null, buttons));
  }

  // ── blocked people ────────────────────────────────────────────────────
  /** Somebody who was unblocked stays in the list until the page is opened again, so a slip of the finger is undone with one press. */
  function blockedRow(p) {
    const button = h('button.small', { onclick: () => parts.attempt(button, async () => {
      const on = !isBlocked(p.id);
      await block(p.id, on);
      draw(on);
    }) });
    const row = parts.person(p, { sub: works(p) ? STAFF_STAYS : null, end: button });
    function draw(on) {
      row.classList.toggle('is-back', !on);
      button.replaceChildren(on ? 'Unblock' : 'Block again');
      button.setAttribute('aria-label', `${on ? 'Unblock' : 'Block'} ${p.name}`);
    }
    draw(true);
    return row;
  }
  const nobody = () => h('p.accounts-privacy-none', null, icon('user-round-check', 20),
    h('span', null, 'Nobody. If somebody spoils your evening, ', ...(app.input.device === 'touch' ? ['tap Use'] : ['press ', h('kbd', null, app.input.glyph('interact.use'))]), ' beside them, then choose More and Block.'));

  a.panel.tab({
    id: 'privacy', label: 'Privacy', icon: 'shield', order: 30,
    mount(el) {
      parts.fill(el, () => Promise.all([app.net.request('accounts.privacy'), app.net.request('accounts.blocks')]), ([{ privacy }, { people }]) => [
        parts.section('Who may reach you', 'Saved as soon as you press. It counts in every world.',
          h('div.accounts-privacy-rows', null, Object.keys(PRIVACY).filter(key => !LINES[key].needs || LINES[key].needs.some(running)).map(key => setting(key, privacy[key])))),
        parts.section('Blocked people', people.length ? 'You do not see or hear them, and they cannot reach you. They are not told.' : null,
          people.length ? h('div.list.accounts-privacy-list', null, people.map(blockedRow)) : nobody()),
      ]);
    },
  });
  return { isBlocked, block, ask };
}
