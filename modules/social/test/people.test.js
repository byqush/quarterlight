// On which page the People panel opens. No browser: a panel of plain objects is enough for this.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPeople } from '../client/people.js';

const node = () => ({ dataset: {}, children: [], classList: { add() {} }, append() {}, replaceChildren() {}, contains: () => false });

test('People opens on the party, on whoever is here, or on the friends, and remembers a page as long as that stays the same', () => {
  const before = [globalThis.document, globalThis.sessionStorage], kept = new Map();
  globalThis.document = { activeElement: null, body: {} };
  globalThis.sessionStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, v) => kept.set(key, String(v)) };
  try {
    let usual = 'here', shown = null;
    const make = () => {
      let off = null, def = null;
      const app = { ui: { h: node, icon: node, panel: d => { def = d; return { open(data) { off = def.mount(node(), data); }, close() { off?.(); off = null; } }; } }, log: { error: (...a) => assert.fail(a.join(' ')) } };
      const people = createPeople(app, () => usual);
      ['friends', 'here', 'party'].forEach((id, order) => people.tab({ id, title: id, icon: 'users', order, mount() { shown = id; } }));
      const opens = page => { people.open(); if (page) people.open(page); const at = shown; people.close(); return at; };
      return { people, opens };
    };
    const { people, opens } = make();
    assert.equal(opens(), 'here', 'no friends yet');
    usual = 'party';
    assert.equal(opens(), 'party', 'in a party');
    usual = 'friends';
    assert.equal(opens(), 'friends');
    assert.equal(opens('here'), 'here');
    assert.equal(opens(), 'here', 'where it was left');
    assert.equal(make().opens(), 'here', 'also after the page was loaded again');
    people.badge('friends', 1);
    assert.equal(opens(), 'friends', 'something waits there');
    kept.set('social.people.tab', 'party');                          // as an older version wrote it
    assert.equal(make().opens(), 'friends');
  } finally { [globalThis.document, globalThis.sessionStorage] = before; }
});
