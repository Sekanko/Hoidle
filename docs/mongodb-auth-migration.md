# Enabling MongoDB authentication on a running deployment

`MONGO_INITDB_ROOT_USERNAME` and `MONGO_INITDB_ROOT_PASSWORD` are applied by the official image **only when the data volume is empty**. A deployment that already holds data would start with `--auth` and no users, and the app would be locked out. Create the user first, while MongoDB still accepts unauthenticated connections.

Fresh installs need none of this: set the variables in `.env.production` and run `up`.

## Steps

1. Take a backup before touching anything (the old compose file has no backup service):

   ```bash
   docker exec hoidle-mongo-1 mongodump --archive --gzip --db hoi4dle > hoi4dle-pre-auth.archive.gz
   ```

   (`hoidle-mongo-1` is the default container name; check `docker ps`.)

2. Choose credentials and put them in `.env.production`:

   ```
   MONGO_ROOT_USERNAME=hoidle
   MONGO_ROOT_PASSWORD=<openssl rand -hex 24>
   MONGO_APP_USERNAME=hoidle_app
   MONGO_APP_PASSWORD=<openssl rand -hex 24, different from the root password>
   MONGODB_URI=mongodb://hoidle_app:<app password>@mongo:27017/hoi4dle?authSource=hoi4dle
   AUTH_URL=https://<public origin>
   ```

3. Create the root user in the **running, still unauthenticated** container (use the container name from `docker ps`; `hoidle-mongo-1` by default):

   ```bash
   set -a; . ./.env.production; set +a
   docker exec -i hoidle-mongo-1 mongosh --quiet admin --eval "
     db.createUser({ user: '$MONGO_ROOT_USERNAME', pwd: '$MONGO_ROOT_PASSWORD', roles: [{ role: 'root', db: 'admin' }] })"
   ```

   It prints `{ ok: 1 }`. The user lives in the data volume, so it survives the redeploy.

   Then create the app user, which can only read and write the `hoi4dle` database (the app needs nothing more). Run this too on a deployment that already has the root user but connects the app as root:

   ```bash
   docker exec -i hoidle-mongo-1 mongosh --quiet -u "$MONGO_ROOT_USERNAME" -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin hoi4dle --eval "
     db.createUser({ user: '$MONGO_APP_USERNAME', pwd: '$MONGO_APP_PASSWORD', roles: [{ role: 'readWrite', db: 'hoi4dle' }] })"
   ```

   (On a database that still has no users, drop the `-u`, `-p` and `--authenticationDatabase` options.) Then point `MONGODB_URI` at the app user as in step 2 and redeploy.

4. Redeploy with the new compose file (adds `--auth`, drops the host port, adds the backup service):

   ```bash
   mkdir -m 700 -p backups
   docker compose --env-file .env.production -f compose.prod.yaml up -d --build
   ```

5. Verify:

   ```bash
   # Unauthenticated access is refused (expect "requires authentication" / Unauthorized):
   docker compose --env-file .env.production -f compose.prod.yaml exec mongo \
     mongosh --quiet hoi4dle --eval "db.entities.countDocuments()"
   # Authenticated access works (expect the number of countries):
   docker compose --env-file .env.production -f compose.prod.yaml exec mongo \
     sh -c 'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin hoi4dle --eval "db.entities.countDocuments()"'
   # The port is gone from the host (expect no output):
   ss -ltn | grep 27017
   # The app is healthy and serves data:
   curl -fsS http://127.0.0.1:3000/api/health && docker compose --env-file .env.production -f compose.prod.yaml logs --tail 20 app backup
   ```

   Open the site, play a guess, and sign in once.

## If the app cannot connect after the redeploy

Check the `MONGODB_URI` user, password and `?authSource=hoi4dle` (the app user is defined in the `hoi4dle` database; the root user lives in `admin`). A password with special characters must be percent-encoded in the URI, which is why a hex password is recommended. To roll back, restore the old compose file and the backup from step 1; the user created in step 3 is harmless without `--auth`.
