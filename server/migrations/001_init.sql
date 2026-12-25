-- One row per person. "rev" goes up by one with every diary change of that person; it orders changes for syncing.
CREATE TABLE users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username    text,
  name_key    text UNIQUE,             -- normalised name used for signing in
  pass_hash   text,
  profile     jsonb,
  rev         bigint NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
) WITH (fillfactor = 80);              -- leaves room for in-page updates of "rev"

CREATE TABLE identities (
  provider text NOT NULL, subject text NOT NULL,
  user_id  uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX identities_user ON identities (user_id);

CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY,        -- only the hash is stored, so a leaked table opens nothing
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

-- The diary: one JSON document per person per day, spread over 32 partitions by person.
-- Every query names the person, so it touches one partition, and a partition can later move to another server.
CREATE TABLE days (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  day     date NOT NULL,
  doc     jsonb NOT NULL CHECK (octet_length(doc::text) <= 65536),
  rev     bigint NOT NULL,
  PRIMARY KEY (user_id, day)
) PARTITION BY HASH (user_id);
DO $$ BEGIN
  FOR i IN 0..31 LOOP
    EXECUTE format('CREATE TABLE days_p%s PARTITION OF days FOR VALUES WITH (MODULUS 32, REMAINDER %s) WITH (fillfactor = 85)', lpad(i::text, 2, '0'), i);
  END LOOP;
END $$;
CREATE INDEX days_changes ON days (user_id, rev);

CREATE TABLE foods (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  id      text NOT NULL,
  doc     jsonb NOT NULL CHECK (octet_length(doc::text) <= 4096),
  PRIMARY KEY (user_id, id)
);

-- RFC 7386 merge: objects merge, null removes, everything else replaces.
-- Running inside one UPDATE, it lets two phones change the same day without losing either change.
CREATE FUNCTION merge_patch(target jsonb, patch jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN jsonb_typeof(patch) <> 'object' THEN patch ELSE coalesce((
    SELECT jsonb_object_agg(k, CASE WHEN NOT patch ? k THEN target -> k WHEN jsonb_typeof(patch -> k) = 'object' THEN merge_patch(target -> k, patch -> k) ELSE patch -> k END)
    FROM (SELECT jsonb_object_keys(CASE WHEN jsonb_typeof(target) = 'object' THEN target ELSE '{}'::jsonb END) AS k UNION SELECT jsonb_object_keys(patch)) AS keys
    WHERE NOT patch ? k OR jsonb_typeof(patch -> k) <> 'null'
  ), '{}'::jsonb) END
$$;
