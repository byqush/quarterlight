// A small crowd for a few seconds, looked at from both sides. The long version for people is soak.mjs. Owner: W08.5.
import assert from 'node:assert/strict';
import test from 'node:test';
import { assertPrivate } from './bots.mjs';
import { soak, summary } from './soak.mjs';

test('bots stay away from the server people play on', () => {
  for (const url of ['http://127.0.0.1:2525', 'http://192.168.1.20:9150', 'https://example.com', 'http://127.0.0.1:80']) assert.throws(() => assertPrivate(url), /private|reserved/, url);
  assertPrivate('http://127.0.0.1:9150');
});

test('a crowd that walks, builds, travels and loses its line leaves nothing behind', { timeout: 60000 }, async t => {
  const result = await soak({ seconds: 8, walkers: 6, builders: 5, travellers: 4, droppers: 5, only: ['core', 'net'] });
  t.diagnostic(`\n${summary(result)}`);
  assert.deepEqual(result.failures, []);
  const { report } = result;
  assert.equal(report.connected, 20);
  assert.ok(report.drops >= 5, `every dropper lost the line at least once, ${report.drops}`);
  assert.equal(report.returns, report.drops);
  assert.ok(report.trips >= 4, `every traveller went somewhere, ${report.trips}`);
  assert.ok(report.blocks.length > 0 && report.edits >= report.blocks.length);
  assert.ok(report.inPerClient < 60000, `${report.inPerClient} bytes a second to one bot`);
});
