// A new password for a name whose password and recovery code are both gone: the way back in for whoever runs this place.
//   node tools/password.mjs [--data data]
//
// Only at this computer and only while Quarterlight is stopped. It asks for the name, says what will happen, and changes nothing before a typed Y.
// This is no hole in the wall: whoever can start it can read and change the file with the worlds anyway. So nobody is let in quietly either:
// the person reads about it at the next visit, and the log of the Front desk keeps a line (modules/accounts/server/forgotten.js does the work).
import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, isMain, main } from './lib-args.mjs';
import { checkNode, checkParts, checkWorlds, databaseOf, lastOneSaved, otherLauncher, plain } from './lib-launch.mjs';
import { createAsk, say, yes } from './lib-start.mjs';

const SPEC = { data: ['folder', path.join(ROOT, 'data'), 'where the worlds are kept'] };
const MOST_NAMES = 20;
const ROLE = { admin: ' (runs this place)', mod: ' (moderator)' };
const SOFT = 'bdfgklmnprstvz', OPEN = 'aeiou';

const stop = (...lines) => { throw new Error(lines.map(l => `  ${l}`).join('\n')); };
const any = letters => letters[randomInt(letters.length)];
/** Four groups like "dalu", read off a screen and typed once. About 49 bits: far more than anybody can try at a sign-in that slows down. */
export const freshPassword = () => Array.from({ length: 4 }, () => any(SOFT) + any(OPEN) + any(SOFT) + any(OPEN)).join('-');

const fold = name => name.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, ' ').trim();

/** Names with a password, or a sentence why there is nothing to do. */
async function names(dataDir, deps) {
  for (const check of [checkNode(), checkParts(ROOT)]) if (check.state === 'bad') stop(check.text, check.fix);
  if (otherLauncher(dataDir)) stop('Quarterlight is running. Close its window first, then type this again.');
  if (!await lastOneSaved(dataDir, deps.say)) stop('The last session does not come to an end. Restart the computer, then try again. Your worlds are saved.');
  if (!fs.existsSync(databaseOf(dataDir))) stop(`There are no worlds in ${dataDir} yet, so nobody has a password.`);
  const worlds = checkWorlds(dataDir, await import('../modules/ops/server/copies.js'));
  if (worlds.state !== 'good') stop(worlds.text, worlds.fix);
  const { accountsOf } = await import('../modules/accounts/server/forgotten.js'), list = accountsOf(dataDir);
  if (!list.length) stop('Nobody here has a password. A guest comes back in the browser they played in.');
  return list;
}

/** Asks, and carries it out. Answers true when somebody has a new password. */
export async function renew(dataDir, given = {}) {
  const deps = { say, ...given }, list = await names(dataDir, deps);
  const keyboard = given.ask ? { ask: given.ask, end() {} } : createAsk();
  try {
    const more = list.length - MOST_NAMES;
    deps.say('', 'A NEW PASSWORD', '', `Names with a password here: ${list.slice(0, MOST_NAMES).map(p => plain(p.name) + (ROLE[p.role] ?? '')).join(', ')}${more > 0 ? ` and ${more} more` : ''}.`);
    let who = null;
    while (!who) {
      const typed = fold(await keyboard.ask('Who has forgotten theirs? Type the name and press Enter. Only Enter stops here.'));
      if (!typed) { deps.say('Nothing was changed.'); return false; }
      who = list.find(p => fold(p.name) === typed);
      if (!who) deps.say('', 'No name with a password is written like that.');
    }
    const name = plain(who.name);
    deps.say('', `${name} gets a new password, and you read it here. Every browser of ${name} is signed out, and a printed recovery code ends.`, `Worlds, coins and friends stay. ${name} is told at the next visit.`);
    if (!yes(await keyboard.ask('Type Y and press Enter to do it. Only Enter changes nothing.'))) { deps.say('Nothing was changed.'); return false; }
    const [{ newPassword }, users] = await Promise.all([import('../modules/accounts/server/forgotten.js'), import('../server/kernel/users.js')]);
    const password = freshPassword(), done = await newPassword(dataDir, who.name, password, users);
    if (!done.ok) stop(plain(done.text));
    deps.say('', `The new password of ${plain(done.name)}:   ${password}`, '', 'Write it down now. It is shown only this once.',
      'Then start Quarterlight and sign in with it. In the menu, under You and your account, Sign-in, you choose one of your own and print a recovery code.', '');
    return true;
  } finally { keyboard.end(); }
}

if (isMain(import.meta.url)) {
  await main('Gives somebody who has forgotten their password a new one. It asks for the name. Only while Quarterlight is stopped.\n\n  node tools/password.mjs [options]', SPEC,
    async opts => { await renew(path.resolve(opts.data)); return 0; }, { words: false });
}
