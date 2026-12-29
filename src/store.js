// Where the sets and labels are kept: one SQLite database inside a Durable Object, which needs nothing made before
// the first deploy.
import { DurableObject } from 'cloudflare:workers';

// Each entry runs once, in order. Never change one that has been deployed: add another.
const MIGRATIONS = [`
-- A group of labels that belong together: hand tools, fasteners, plumbing.
CREATE TABLE sets (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  position   INTEGER NOT NULL,             -- order on the first page
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE labels (
  id         TEXT PRIMARY KEY,
  set_id     TEXT NOT NULL REFERENCES sets(id) ON DELETE CASCADE,
  name       TEXT NOT NULL DEFAULT '',     -- empty: a label to write on
  icon       TEXT NOT NULL,                -- a name in public/icons.js
  block      TEXT NOT NULL,                -- color of the block behind the icon, and of the words
  ground     TEXT NOT NULL,                -- color of the label itself, and of the icon
  pattern    TEXT NOT NULL,                -- a name in PATTERNS, public/labels.js
  position   INTEGER NOT NULL,             -- order in its set
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX labels_set ON labels(set_id, position);

-- Single facts, such as whether the starter sets were put in.
CREATE TABLE facts (name TEXT PRIMARY KEY, value TEXT NOT NULL);
`, `
-- A label's own address for its QR code. Empty: the template in the settings is used (the fact 'qr-template').
ALTER TABLE labels ADD COLUMN link TEXT NOT NULL DEFAULT '';
`, `
-- The address the QR codes of a set's labels are made from. Empty: the one for the whole collection is used.
ALTER TABLE sets ADD COLUMN qr_template TEXT NOT NULL DEFAULT '';
`];

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const { sql } = ctx.storage;
    sql.exec('CREATE TABLE IF NOT EXISTS migrations (id INTEGER PRIMARY KEY)');
    const done = sql.exec('SELECT COUNT(*) AS n FROM migrations').one().n;
    for (let i = done; i < MIGRATIONS.length; i++) {
      ctx.storage.transactionSync(() => { sql.exec(MIGRATIONS[i]); sql.exec('INSERT INTO migrations (id) VALUES (?)', i + 1); });
    }
  }

  // Runs [sql, params] pairs as one transaction and answers with the rows of each.
  query(statements) {
    return this.ctx.storage.transactionSync(() => statements.map(([sql, params]) => this.ctx.storage.sql.exec(sql, ...params).toArray()));
  }
}

// The same prepare, bind, first, all, run and batch that D1 has, so the Worker reads like any other.
export function database(env) {
  const store = env.STORE.get(env.STORE.idFromName('main'));
  const statement = (sql, params = []) => ({
    sql, params,
    bind: (...values) => statement(sql, values),
    all: async () => ({ results: (await store.query([[sql, params]]))[0] }),
    first: async () => (await store.query([[sql, params]]))[0][0] ?? null,
    run: async () => { await store.query([[sql, params]]); },
  });
  return {
    prepare: (sql) => statement(sql),
    batch: async (list) => (await store.query(list.map((s) => [s.sql, s.params]))).map((results) => ({ results })),
  };
}
