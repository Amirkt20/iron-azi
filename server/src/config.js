// Everything that differs between machines comes from the environment, so one image runs anywhere.
const env = process.env;
const str = (k, d = '') => (env[k] === undefined || env[k] === '' ? d : env[k]);
const num = (k, d) => { const v = Number(str(k, NaN)); return Number.isFinite(v) ? v : d; };
const on = (k, d = false) => (str(k) === '' ? d : /^(1|true|yes|on)$/i.test(env[k]));
const need = k => { const v = str(k); if (!v) throw new Error(`Set the environment variable ${k} (see infra/.env.example)`); return v; };

export function loadConfig() {
  const publicUrl = str('PUBLIC_URL', 'http://localhost:8080').replace(/\/$/, '');
  return {
    host: str('HOST', '0.0.0.0'), port: num('PORT', 3000), opsPort: num('OPS_PORT', 9090), publicUrl,
    databaseUrl: need('DATABASE_URL'), replicaUrl: str('DATABASE_REPLICA_URL'), dbPool: num('DB_POOL', 10),
    redisUrl: need('REDIS_URL'),
    serveWeb: on('SERVE_WEB'),               // true: this process also hands out the page (small single-server set-ups)
    trustProxy: str('TRUST_PROXY', 'loopback,uniquelocal'), // networks of the proxies in front; only they may say who the client is
    maxAtOnce: num('MAX_AT_ONCE', 300),      // more requests than this at the same moment are turned away at once, so the rest stay fast
    drainMs: num('DRAIN_MS', 0),             // how long to stay up, marked "not ready", before closing
    cookieSecure: publicUrl.startsWith('https://'), sessionDays: num('SESSION_DAYS', 60),
    google: { id: str('GOOGLE_CLIENT_ID'), secret: str('GOOGLE_CLIENT_SECRET'), authUrl: str('GOOGLE_AUTH_URL', 'https://accounts.google.com/o/oauth2/v2/auth'), tokenUrl: str('GOOGLE_TOKEN_URL', 'https://oauth2.googleapis.com/token'), issuers: str('GOOGLE_ISSUERS', 'https://accounts.google.com,accounts.google.com').split(',') },
    claude: { key: str('ANTHROPIC_API_KEY'), baseURL: str('ANTHROPIC_BASE_URL') || undefined, model: str('CLAUDE_MODEL', 'claude-sonnet-5-6'), effort: str('CLAUDE_EFFORT', 'medium') },
    ai: { perUserDaily: num('AI_PER_USER_DAILY', 40), totalDaily: num('AI_TOTAL_DAILY', 2000), queueMax: num('AI_QUEUE_MAX', 500), concurrency: num('WORKER_CONCURRENCY', 4), tries: 3, reclaimMs: num('WORKER_RECLAIM_MS', 90000), photoMax: 4 * 1024 * 1024 },
    s3: { bucket: str('S3_BUCKET'), region: str('S3_REGION', 'eu-central-1'), endpoint: str('S3_ENDPOINT') || undefined, pathStyle: on('S3_PATH_STYLE') },
    logLevel: str('LOG_LEVEL', 'info'),
  };
}
