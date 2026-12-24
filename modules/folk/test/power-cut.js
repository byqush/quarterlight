// What a power cut would leave behind. A second connection to the file sees only what is safe on the disk, so asked in the very moment a payment is booked it
// says what the next start of the server would find: the note "done" must not be there yet, or the coins are lost for good.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** Runs fn. Answers what stood in the store of the module `folk` under scope and key whenever coins were booked meanwhile: one saved value each. */
export async function atEveryPayment(k, scope, key, fn) {
  const disk = new DatabaseSync(path.join(k.config.dataDir, 'quarterlight.db'), { readOnly: true }), { grant } = k.wallet, seen = [];
  k.wallet.grant = (...args) => {
    seen.push(JSON.parse(disk.prepare('SELECT value FROM kv WHERE module = ? AND scope = ? AND key = ?').get('folk', scope, key)?.value ?? 'null'));
    return grant(...args);
  };
  try { await fn(); } finally { k.wallet.grant = grant; disk.close(); }
  return seen;
}
