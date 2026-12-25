#!/bin/sh
# First start: copy the primary. After that: keep following it.
set -e
if [ ! -s "$PGDATA/PG_VERSION" ]; then
  rm -rf "$PGDATA"/* 2>/dev/null || true
  until pg_basebackup -h "${PRIMARY_HOST:-db}" -p "${PRIMARY_PORT:-5432}" -U azi -D "$PGDATA" -R -X stream -c fast; do echo "waiting for the primary"; sleep 2; rm -rf "$PGDATA"/*; done
  chmod 0700 "$PGDATA"
fi
exec postgres -D "$PGDATA" -c hot_standby=on -c max_connections=200 "$@"
