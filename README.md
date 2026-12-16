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
EDGE_NETWORK=web docker compose -f compose.prod.yaml up -d --build
```

`EDGE_NETWORK` is the Docker network that Caddy and the shared SeaweedFS already use. The app joins it under the name `hoidle` and also listens on `127.0.0.1:3000` of the host. Nothing else is published outside the host.

Caddy on the host:

```
hoidle.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

Caddy on the same Docker network uses `reverse_proxy hoidle:3000`. The public `https://` origin has to be a redirect URI in the identity provider. `GET /api/health` returns `ok` and does not touch the database or storage.

In `.env.production`, `MONGODB_URI` is `mongodb://mongo:27017/hoi4dle` and `S3_ENDPOINT` is the shared gateway as seen from that network, for example `http://seaweedfs:8333`. Create a bucket and an access key used only by this app. If SeaweedFS is reachable on the host rather than by that name, point `S3_ENDPOINT` at `http://host.docker.internal:8333`.

Seed the catalog once from a checkout on the server, using addresses that the host can reach (the published MongoDB port and the SeaweedFS port on the host). Do not run the seed again after editing countries in the admin panel.

Generate new `DAILY_SEED_SECRET` and `AUTH_SECRET` values. Do not copy the local client secret or the local storage key.

## Accounts

Sign-in uses the authorization code flow with PKCE against the configured OpenID Connect issuer (`AUTH_SEKANKO_*` in `.env.example`). The issuer URL must match the provider's discovery document exactly and must be reachable from this server. For local development, run the identity provider on the issuer URL from `.env.example` and open Hoidle on an origin that provider already allows as a redirect target.

Sessions last 30 days and are stored on the server. The browser receives only an opaque session cookie. Signing out ends that user's sessions in this app and at the identity provider.

When the identity provider deletes an account, it POSTs a Security Event Token to `/api/auth/account-deleted`. Register that path on this app's public origin as the client's account-deletion notification address. Hoidle checks the signature, issuer, audience and event, refuses a token that carries a `nonce`, then deletes that player's profile, sessions and saved results. A repeated notice is accepted and changes nothing.

Admin access is a role assigned by the identity provider. Which role counts as admin is selected with `AUTH_ADMIN_ROLE`. Signed-in admins can open the admin panel from their profile to add, search, edit, and delete countries, replace a border image, and manage the columns shared by every mode. Hiding a column keeps its stored values. Restoring it requires the same key, the original type, and compatible options. A country added today can be guessed immediately, but it cannot be the daily answer until the next day in Europe/Warsaw.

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
