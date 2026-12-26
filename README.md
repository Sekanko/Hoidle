# Hoidle

Daily Hearts of Iron IV guessing game with Classic and Borders modes. The Next.js app is the backend for the browser: it keeps the daily answer on the server and stores signed-in progress in MongoDB. Border images live in S3-compatible object storage.

Playing does not require an account. Sign-in is optional and uses an external OpenID Connect provider.

## Local development

Requires Node.js, npm, and Docker.

```bash
cp .env.example .env.local
npm install
npm run db:up
npm run db:seed
npm run dev
```

Generate `DAILY_SEED_SECRET` and `AUTH_SECRET` before the first run (`openssl rand -hex 32`). Put them only in `.env.local`. Changing `DAILY_SEED_SECRET` changes every daily answer, including today's.

`npm run db:up` starts local MongoDB and object storage. `npm run db:seed` loads the country catalog from `data/countries.csv` and border images from `data/borders/`. The seed is idempotent for images: a later run does not replace an image an entity already has.

**Re-running `npm run db:seed` does replace column definitions and the names and attributes of seeded countries.** Skip it after those have been edited in the admin panel.

The values in `.env.example` are for a machine that is not exposed to a network. Do not reuse them in any shared or production environment, and do not commit `.env.local`.

## Production

The server runs Caddy in front of this app and one SeaweedFS instance for every application. This repository ships the app and its own MongoDB. It does not ship Caddy or SeaweedFS.

```bash
cp .env.production.example .env.production   # then set the secrets and the real issuer
mkdir -m 700 backups
EDGE_NETWORK=web docker compose --env-file .env.production -f compose.prod.yaml up -d --build
```

Pass `--env-file .env.production` to every `docker compose -f compose.prod.yaml` command: Compose reads the `${...}` values (MongoDB credentials, `EDGE_NETWORK`) from it, and `env_file` alone only feeds the containers.

**Updating an existing deployment** (no MongoDB credentials, or the app still connecting as root): follow [docs/mongodb-auth-migration.md](docs/mongodb-auth-migration.md) before redeploying. The credentials in `compose.prod.yaml` and `docker/mongo/init-app-user.sh` only take effect on an empty data volume. To add the app user to a running database (root credentials and `MONGO_APP_*` in `.env.production`):

```bash
set -a; . ./.env.production; set +a
docker compose --env-file .env.production -f compose.prod.yaml exec -T mongo \
  mongosh --quiet -u "$MONGO_ROOT_USERNAME" -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin hoi4dle --eval "
    db.createUser({ user: '$MONGO_APP_USERNAME', pwd: '$MONGO_APP_PASSWORD', roles: [{ role: 'readWrite', db: 'hoi4dle' }] })"
```

`EDGE_NETWORK` is the Docker network that Caddy and the shared SeaweedFS already use. The app joins it under the name `hoidle` and also listens on `127.0.0.1:3000` of the host. Nothing else is published outside the host.

Caddy on the host:

```
hoidle.example.com {
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy 127.0.0.1:3000
}
```

The app sets the other security headers itself (see `next.config.ts`); HSTS belongs here, at the TLS terminator. Caddy replaces any client-supplied `X-Forwarded-For`, and the app's rate limiter relies on that header's first hop, so keep Caddy as the only way in. The limiter trusts the first `X-Forwarded-For` hop as the client address; that is correct only when Caddy is the only entry point (a client that can reach port 3000 directly could forge the header). IPv6 clients are counted per /64 prefix, and IPv4-mapped IPv6 addresses as IPv4. Set `AUTH_URL` in `.env.production` to the public `https://` origin.

Caddy on the same Docker network uses `reverse_proxy hoidle:3000`. The public `https://` origin has to be a redirect URI in the identity provider. `GET /api/health` returns `ok` and does not touch the database or storage.

In `.env.production`, `MONGODB_URI` is `mongodb://<user>:<password>@mongo:27017/hoi4dle?authSource=hoi4dle` (the user and password are `MONGO_APP_USERNAME` and `MONGO_APP_PASSWORD`: a user with `readWrite` on `hoi4dle` only, not root) and `S3_ENDPOINT` is the shared gateway as seen from that network, for example `http://seaweedfs:8333`. Create a bucket and an access key used only by this app. If SeaweedFS is reachable on the host rather than by that name, point `S3_ENDPOINT` at `http://host.docker.internal:8333`.

MongoDB is not published on the host. To seed the catalog once from a checkout on the server, temporarily publish it on the loopback with the overlay file, run the seed with `MONGODB_URI` including the app credentials and `authSource=hoi4dle` and the SeaweedFS address the host can reach, then redeploy without the overlay:

```bash
docker compose --env-file .env.production -f compose.prod.yaml -f compose.seed.yaml up -d mongo
npm run db:seed          # with MONGODB_URI=mongodb://user:password@127.0.0.1:27017/hoi4dle?authSource=hoi4dle
docker compose --env-file .env.production -f compose.prod.yaml up -d mongo
```

Do not run the seed again after editing countries in the admin panel.

Backups, restore and off-site copies are described in [docs/backups.md](docs/backups.md).

Generate new `DAILY_SEED_SECRET` and `AUTH_SECRET` values. Do not copy the local client secret or the local storage key.

## Accounts

Sign-in uses the authorization code flow with PKCE against the configured OpenID Connect issuer (`AUTH_SEKANKO_*` in `.env.example`). The issuer URL must match the provider's discovery document exactly and must be reachable from this server. For local development, run the identity provider on the issuer URL from `.env.example` and open Hoidle on an origin that provider already allows as a redirect target.

Sessions last 30 days and are stored on the server. The browser receives only an opaque session cookie. Signing out ends that user's sessions in this app and at the identity provider.

When the identity provider deletes an account, it POSTs a Security Event Token to `/api/auth/account-deleted`. Register that path on this app's public origin as the client's account-deletion notification address. Hoidle checks the signature, issuer, audience and event, refuses a token that carries a `nonce`, then deletes that player's profile, sessions and saved results. A repeated notice is accepted and changes nothing.

Admin access is a role assigned by the identity provider. Which role counts as admin is selected with `AUTH_ADMIN_ROLE`. Signed-in admins can open the admin panel from their profile to add, search, edit, and delete countries, replace a border image, and manage the columns shared by every mode. Deleting a column also deletes its value in every country and cannot be undone, except by restoring a backup. A country added today can be guessed once maintenance ends, but it cannot be the daily answer until the next day in Europe/Warsaw.

### Maintenance

The catalog is read-only while the game is live. **Start maintenance** in the admin panel pauses the game for everyone, admins included: both modes show a notice, and the guess and clue endpoints answer `503`. Only then can countries, border images and columns be changed.

- A new column can get a starting value, which is saved to every country without one. It is optional: without it the countries stay unset. Editing the column can set one later, without changing existing values. The table button next to a column does the same and edits single countries.
- A new country starts without values.
- Countries with unset values are marked in the list, which can be filtered by any or one unset column.
- **End maintenance** is refused while an active country lacks a value for a visible column; the message names the gaps.

Any catalog edit clears the boards players saved earlier that day, because the columns or the daily answer may have changed. Recorded wins and streaks stay. Running `npm run db:seed` does not go through maintenance.

### Turning a mode off

**Game modes** in the admin panel turns a single mode off or on at once, also while the game is live. The home page shows a turned-off mode as unavailable, its page shows a notice, and its guesses and clue image answer `503`. Boards, wins and the catalog are not changed.

## Browser storage

Hoidle does not use analytics or third-party cookies. Guests get no cookies.

Auth.js sets the cookies below. On HTTPS the names gain a `__Secure-` prefix, except the CSRF cookie, which uses `__Host-`. All of them are `HttpOnly`, `SameSite=Lax`, and `Secure` on HTTPS. JavaScript on the page cannot read them.

| Cookie | When it is set | Purpose |
| --- | --- | --- |
| `authjs.session-token` | While signed in, for 30 days | Identifies the server-side session |
| `authjs.callback-url` | During sign-in | Remembers where to return |
| `authjs.csrf-token` | During sign-in | CSRF protection for the sign-in request |
| `authjs.pkce.code_verifier` | During sign-in, at most 15 minutes | PKCE code verifier |
| `authjs.state` | During sign-in, at most 15 minutes | OAuth state |
| `authjs.nonce` | During sign-in | OpenID Connect nonce |

The sign-in cookies are removed when the flow finishes.

On the first visit a dialog asks the player to accept these necessary cookies. That choice is stored in `localStorage` under `hoidle:cookie-consent` and is not itself a cookie. The page stays behind the dialog until it is accepted.

The current puzzle board is kept in `localStorage`, not in a cookie. Guests use `hoidle:classic` and `hoidle:borders`. A signed-in player uses a separate key per mode that includes their account id, so a guest board and an account board do not overwrite each other. Guest boards stay on that browser and are not copied to an account. Clearing site data removes them.

## Profiles

The signed-in name in the header links to the profile. Wins are stored per account, mode, and Warsaw day. The first win of a mode on a given day fixes that mode's attempt count. A win in either mode extends the streak once that day. Missing a full Warsaw day resets the current streak. The longest streak is kept.

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Integration tests run only when real local services are provided:

```bash
MONGODB_TEST_URI=mongodb://127.0.0.1:27017 S3_TEST_ENDPOINT=http://127.0.0.1:8334 npm test
```

Those tests create temporary databases and a temporary bucket, then delete them.
