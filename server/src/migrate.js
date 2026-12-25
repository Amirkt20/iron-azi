// Applies migrations/*.sql once each. Safe to start from several places: one runs, the others wait and find nothing to do.
import fs from 'node:fs'; import pg from 'pg'; import { pathToFileURL } from 'node:url';
const dir = new URL('../migrations/', import.meta.url);
export async function migrate(url, say = console.log) {
  const c = new pg.Client({ connectionString: url }); await c.connect();
  try {
    await c.query('SELECT pg_advisory_lock(714001)');
    await c.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM migrations')).rows.map(r => r.name));
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
      if (done.has(f)) continue; await c.query('BEGIN');
      try { await c.query(fs.readFileSync(new URL(f, dir), 'utf8')); await c.query('INSERT INTO migrations (name) VALUES ($1)', [f]); await c.query('COMMIT'); say(`applied ${f}`); } catch (e) { await c.query('ROLLBACK'); throw e; }
    }
  } finally { await c.end(); }
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) migrate(process.env.DATABASE_URL).catch(e => { console.error(e.message); process.exit(1); });
