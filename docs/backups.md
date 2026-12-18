# Backups and restore

## MongoDB

The `backup` service in `compose.prod.yaml` writes `./backups/hoi4dle-<UTC timestamp>.archive.gz` (`mongodump --archive --gzip`, authenticated) once a day, starting when the stack starts, and deletes archives older than `BACKUP_RETENTION_DAYS` (default 14). A run that fails leaves no file that looks valid. `docker compose ... logs backup` shows `backup ok: ...` or `backup FAILED`.

Create the directory before the first `up`: `mkdir -m 700 backups`.

### Restore

`--drop` replaces the existing collections with the ones in the archive.

```bash
docker compose --env-file .env.production -f compose.prod.yaml stop app
cat backups/hoi4dle-20260101-030000.archive.gz | docker compose --env-file .env.production -f compose.prod.yaml exec -T mongo \
  sh -c 'mongorestore --archive --gzip --drop -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin'
docker compose --env-file .env.production -f compose.prod.yaml start app
```

Test a restore on a scratch machine at least once; an untested backup is only a hope.

### Off-site copy

A copy on the same server does not survive losing the server. Copy `./backups` elsewhere, encrypted before it leaves the host, for example from cron:

```bash
age -r <recipient public key> -o - backups/hoi4dle-LATEST.archive.gz | rclone rcat remote:hoidle-backups/hoi4dle-LATEST.archive.gz.age
```

(`gpg --symmetric` or `restic`/`borg` repositories work the same way.) Keep the off-site retention to the same number of days, and keep the decryption key somewhere other than the server.

## Object storage (border images)

The images live in this app's bucket (`S3_BUCKET_NAME`) on the shared SeaweedFS, which this repository does not manage. The catalog in MongoDB references them by key, so back them up together with MongoDB. Two options:

- Copy the bucket with any S3 client using this app's access key (read-only is enough), then encrypt and ship it off-site like the MongoDB archives:

  ```bash
  rclone sync :s3,provider=Other,endpoint=http://seaweedfs:8333,access_key_id=...,secret_access_key=...:hoi4dle /srv/backups/hoi4dle-bucket
  ```

- Back up SeaweedFS's data directory as part of the host's own backup of that shared service.

The original images also live in the repository (`data/borders/`), and `npm run db:seed` uploads those that an entity is missing, so the seeded set can be rebuilt. Images uploaded later through the admin panel exist only in the bucket.
