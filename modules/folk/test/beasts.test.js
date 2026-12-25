// What the city says about cats has to be possible on the device in hand. Owner: L19.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY } from '../../../shared/constants.js';
import { HASTY, slowly } from '../client/life/beasts.js';

test('whoever scares a cat is told a way to come slowly that their device has', () => {
  assert.doesNotMatch(slowly('touch'), /\[\[|crouch/i, 'a phone has no button to crouch');
  assert.match(slowly('touch'), /stick only a little/);
  for (const device of ['keys', 'pad']) assert.match(slowly(device), /\[\[crouch\]\]/);
  assert.ok(BODY.walk * 0.5 < HASTY && BODY.walk > HASTY, 'half the stick is slow enough, all of it is not');
});
