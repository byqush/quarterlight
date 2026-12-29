// The handbook pages of this squad, how a page is found, and whether README.md and docs/GUIDE.md speak about things that exist.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { ROOT } from '../../../tools/lib-args.mjs';
import { bestPage } from '../client/handbook.js';
import { HELP } from '../shared/help.js';
import { KEEP, SECONDS_BEFORE, TAPE } from '../shared/ids.js';

const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const PAPERS = ['README.md', 'docs/GUIDE.md'];

test('every page is complete, plain text, and in our words', () => {
  assert.equal(new Set(HELP.map(p => p.id)).size, HELP.length);
  for (const p of HELP) {
    assert.match(p.id, /^ops:[a-z]+$/);
    assert.ok(p.title && p.group && p.body.length > 200, p.id);
    assert.doesNotMatch(p.body, /undefined|NaN|\[object/, p.id);
    assert.doesNotMatch(`${p.title} ${p.body}`, /<\w|\bLAN\b(?!\.bat)|localhost|\bbind\b|backup|\p{Extended_Pictographic}/iu, p.id);
    for (const part of p.body.split('\n\n')) assert.ok(part.trim(), `${p.id} has an empty paragraph`);
  }
});

test('the numbers in the pages are the real ones', () => {
  const body = id => HELP.find(p => p.id === id).body;
  assert.ok(body('ops:rewind').includes(`${TAPE.most} moments`));
  assert.ok(body('ops:copies').includes(`the ${KEEP.hand} newest you made by hand`));
  assert.ok(body('ops:room').includes(`${SECONDS_BEFORE} at least`));
});

/** The search of the handbook (client/kernel/ui-overlays.js) takes a page when every word is somewhere in it. It needs a browser, so this asks the same of the texts. */
test('the words a frightened host types first lead to a page', () => {
  const text = p => `${p.title} ${p.body} ${(p.words ?? []).join(' ')}`.toLowerCase();
  for (const word of ['backup', 'restore', 'save', 'undo', 'kick', 'ban', 'wifi', 'update', 'password', 'language model']) assert.ok(HELP.some(p => word.split(' ').every(w => text(p).includes(w))), word);
});

test('a page is found by its id, by the end of it, and by words', () => {
  const pages = [...HELP, { id: 'x:odd', title: 'Odd', group: 'X', body: () => null }];
  assert.equal(bestPage(pages, 'ops:copies').id, 'ops:copies');
  assert.equal(bestPage(pages, 'Rewind').id, 'ops:rewind');
  assert.equal(bestPage(pages, 'control room').id, 'ops:room');
  assert.equal(bestPage(pages, 'telephone camera').id, 'ops:friends');
  assert.equal(bestPage(pages, 'backup').id, 'ops:copies', 'a page may be about a word without using it');
  for (const nothing of ['', '   ', null, undefined, 'zeppelin', '...']) assert.equal(bestPage(pages, nothing), null);
  assert.equal(bestPage([], 'rewind'), null);
});

test('README and guide name only files, commands and links that exist', () => {
  const scripts = JSON.parse(read('package.json')).scripts;
  for (const paper of PAPERS) {
    const text = read(paper), folder = path.dirname(paper);
    for (const [, name] of text.matchAll(/npm (?:run )?(\w+)/g)) if (!['ci', 'install'].includes(name)) assert.ok(scripts[name], `${paper}: npm ${name}`);
    for (const [file] of text.matchAll(/tools\/[\w-]+\.mjs|START(?:-LAN)?\.bat/g)) assert.ok(fs.existsSync(path.join(ROOT, file)), `${paper}: ${file}`);
    for (const [, link] of text.matchAll(/\]\(([^)#]+)\)/g)) if (!link.startsWith('https:')) assert.ok(fs.existsSync(path.join(ROOT, folder, link)), `${paper}: ${link}`);
    for (const [, anchor] of text.matchAll(/\]\(#([\w-]+)\)/g)) assert.match(text.toLowerCase().replaceAll(' ', '-'), new RegExp(`^#+-${anchor}$`, 'm'), `${paper}: #${anchor}`);
  }
});
