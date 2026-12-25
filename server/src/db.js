// PostgreSQL. Writes go to the primary; the diary can be read from a replica.
import pg from 'pg';
pg.types.setTypeParser(20, Number);   // bigint counters stay far below 2^53
pg.types.setTypeParser(1082, s => s); // dates stay 'YYYY-MM-DD', free of time zones

export function openDb({ databaseUrl, replicaUrl, dbPool }, log) {
  const pool = (connectionString, application_name) => {
    const p = new pg.Pool({ connectionString, application_name, max: dbPool, idleTimeoutMillis: 30000, connectionTimeoutMillis: 4000, query_timeout: 8000 });
    p.on('error', e => log.warn({ err: e.message, pool: application_name }, 'idle database connection lost')); return p;
  };
  const primary = pool(databaseUrl, 'iron-azi'), replica = replicaUrl ? pool(replicaUrl, 'iron-azi-read') : null;
  return {
    primary, replica,
    q: (text, values) => primary.query(text, values),
    async close() { await Promise.allSettled([primary.end(), replica?.end()]); },
  };
}
