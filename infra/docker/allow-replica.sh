#!/bin/sh
# Runs once, when the database is created: lets the read replica connect with the same password.
set -e
echo "host replication azi samenet scram-sha-256" >> "$PGDATA/pg_hba.conf"
