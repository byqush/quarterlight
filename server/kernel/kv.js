// store: small saved JSON values, private to each module. Scopes: 'global', 'user:<id>', 'world:<id>'.

const SCOPE = /^(global|(user|world):[\w-]{1,64})$/;

export function createStore(kernel) {
  const { db } = kernel;
  db.migrate([
    `CREATE TABLE kv (module TEXT NOT NULL, scope TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
      PRIMARY KEY (module, scope, key)) STRICT, WITHOUT ROWID`,
    'CREATE INDEX kv_scope ON kv (scope)',
  ]);
  // Notes about a world end with the world.
  kernel.bus.on('world:remove', ({ world }) => db.run('DELETE FROM kv WHERE scope = ?', `world:${world.id}`), { order: 1000 });

  function place(scope, key) {
    if (!SCOPE.test(scope)) throw new Error(`store: scope must be "global", "user:<id>" or "world:<id>", got "${scope}"`);
    if (typeof key !== 'string' || !key || key.length > 200) throw new Error('store: key must be a text of 1 to 200 characters');
  }
  function pack(value) {
    const text = JSON.stringify(value);
    if (text === undefined) throw new Error('store: the value cannot be saved as JSON');
    return text;
  }

  const forModule = module => ({
    get(scope, key, fallback) {
      place(scope, key);
      const row = db.get('SELECT value FROM kv WHERE module = ? AND scope = ? AND key = ?', module, scope, key);
      return row ? JSON.parse(row.value) : fallback;
    },
    set(scope, key, value) {
      place(scope, key);
      db.run('INSERT INTO kv VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value', module, scope, key, pack(value));
    },
    del(scope, key) {
      place(scope, key);
      db.run('DELETE FROM kv WHERE module = ? AND scope = ? AND key = ?', module, scope, key);
    },
    all(scope) {
      place(scope, '*');
      const rows = db.all('SELECT key, value FROM kv WHERE module = ? AND scope = ? ORDER BY key', module, scope);
      return Object.fromEntries(rows.map(r => [r.key, JSON.parse(r.value)]));
    },
    claim(scope, key, value) {
      place(scope, key);
      return db.run('INSERT INTO kv VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', module, scope, key, pack(value)).changes === 1;
    },
  });
  return { ...forModule('kernel'), _for: forModule };
}
