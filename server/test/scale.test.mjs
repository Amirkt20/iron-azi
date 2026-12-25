// The parts that only matter with many machines: partitions, a read replica that lags behind, and photos in S3.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import pg from 'pg';
import { postgres, redisServer, fakeClaude, program, person, freePort, until, wait } from './services.mjs'; import { migrate } from '../src/migrate.js';
const ends = []; after(async () => { for (const f of ends.reverse()) await f(); }); const keep = (x, f = 'stop') => { ends.push(() => x[f]()); return x; };
const start = async (f, env) => keep(await program(f, env, { port: await freePort(), ops: await freePort() })), day = new Date().toISOString().slice(0, 10), pass = 'a good long pass 123';

test('a replica answers reads, never with old data for the writer, and keeps answering when the primary is gone', { skip: process.env.TEST_DATABASE_URL && 'needs local PostgreSQL programs' }, async () => {
  const db = keep(await postgres({ replica: true, settings: ['recovery_min_apply_delay=1500ms', 'wal_receiver_status_interval=1s'] })), redis = keep(await redisServer()); await migrate(db.url, () => {}); await wait(2500);
  const a = await start('api.js', { DATABASE_URL: db.url, DATABASE_REPLICA_URL: db.replicaUrl, REDIS_URL: redis.url }), p = person(a.url); assert.equal((await p.post('/api/auth/register', { username: 'replica user', password: pass })).status, 201);
  const { rev } = (await p.patch(`/api/days/${day}`, { w: 80 })).body, now = (await p.get(`/api/days?min=${rev}`)).body; assert.equal(now.days[0]?.w, 80, 'own change is visible at once although the replica is 1.5 s behind');
  await wait(2600); const two = (await p.patch(`/api/days/${day}`, { w: 81 })).body.rev; assert.equal((await p.get('/api/days')).body.days[0].w, 80, 'without "min" the replica answered, with its older copy'); assert.equal((await p.get(`/api/days?min=${two}`)).body.days[0].w, 81);
  await wait(2600); const c = new pg.Client({ connectionString: db.url }); c.on('error', () => {}); await c.connect(); const pid = (await c.query("SELECT current_setting('data_directory') AS d")).rows[0].d; const { execFileSync } = await import('node:child_process'); try { execFileSync('pkill', ['-INT', '-f', `postgres -D ${pid} `]); } catch { /* it takes our own connection down with it */ } await c.end().catch(() => {});
  await wait(800); assert.equal((await p.get('/api/days')).body.days[0].w, 81, 'reading goes on without the primary'); assert.equal((await p.patch(`/api/days/${day}`, { w: 82 })).status, 503, 'writing says so instead of losing the entry');
});

test('a person\'s queries touch one of the 32 partitions', async () => {
  const db = keep(await postgres()); await migrate(db.url, () => {}); const c = new pg.Client({ connectionString: db.url }); await c.connect(); ends.push(() => c.end());
  await c.query("INSERT INTO users (id, rev) SELECT gen_random_uuid(), 100 FROM generate_series(1, 3000)"); await c.query("INSERT INTO days (user_id, day, doc, rev) SELECT id, date '2026-01-01' + n, jsonb_build_object('date', n), n + 1 FROM users, generate_series(0, 29) n"); await c.query('ANALYZE');
  const id = (await c.query('SELECT id FROM users LIMIT 1')).rows[0].id, plan = JSON.stringify((await c.query('EXPLAIN (FORMAT JSON) SELECT doc FROM days WHERE user_id = $1 AND rev > $2', [id, 28])).rows[0]); assert.equal(new Set(plan.match(/days_p\d\d(?!_)/g)).size, 1, plan); assert.match(plan, /Index/);
  const n = (await c.query('SELECT tableoid::regclass AS t, count(*)::int AS n FROM days GROUP BY 1')).rows.map(r => r.n); assert.equal(n.length, 32); assert.ok(Math.max(...n) / Math.min(...n) < 2, 'the partitions fill evenly');
});

test('photos pass through an S3 bucket and are erased', { skip: !process.env.TEST_S3_ENDPOINT && 'set TEST_S3_ENDPOINT to an S3-compatible server' }, async () => {
  const { S3Client, CreateBucketCommand, ListObjectsV2Command } = await import('@aws-sdk/client-s3'), endpoint = process.env.TEST_S3_ENDPOINT, keys = { AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || 'test', AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || 'test' }; Object.assign(process.env, keys);
  const s3 = new S3Client({ region: 'eu-central-1', endpoint, forcePathStyle: true }), Bucket = 'azi-' + Date.now(); await s3.send(new CreateBucketCommand({ Bucket, CreateBucketConfiguration: { LocationConstraint: 'eu-central-1' } }));
  const db = keep(await postgres()), redis = keep(await redisServer()), claude = keep(await fakeClaude()); await migrate(db.url, () => {}); const env = { DATABASE_URL: db.url, REDIS_URL: redis.url, ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: claude.url, S3_BUCKET: Bucket, S3_ENDPOINT: endpoint, S3_PATH_STYLE: '1', ...keys }, a = await start('api.js', env), p = person(a.url); await p.post('/api/auth/register', { username: 's3 user', password: pass });
  const f = new FormData(); f.append('hint', ''); f.append('photo', new Blob([Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200000, 5)])]), 'm.jpg'); const { job } = (await p.post('/api/ai/photo', f)).body, list = async () => (await s3.send(new ListObjectsV2Command({ Bucket }))).KeyCount; assert.equal(await list(), 1, 'waiting in the bucket'); assert.equal((await p.get(`/api/ai/jobs/${job}`)).body.state, 'waiting');
  await start('worker.js', env); await until(async () => (await p.get(`/api/ai/jobs/${job}`)).body.state === 'done'); assert.equal(Buffer.from(claude.seen[0].body.messages[0].content[0].source.data, 'base64').length, 200004); await until(async () => (await list()) === 0);
});
