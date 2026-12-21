#!/bin/sh
# Runs once, on an EMPTY data volume (official mongo image: /docker-entrypoint-initdb.d).
# Creates the least-privilege user the app connects as: readWrite on hoi4dle only, defined in hoi4dle,
# so MONGODB_URI uses authSource=hoi4dle. The root user (MONGO_INITDB_ROOT_*) stays for backup and migration.
set -eu
mongosh --quiet hoi4dle --eval '
  db.createUser({
    user: process.env.MONGO_APP_USERNAME,
    pwd: process.env.MONGO_APP_PASSWORD,
    roles: [{ role: "readWrite", db: "hoi4dle" }],
  })'
