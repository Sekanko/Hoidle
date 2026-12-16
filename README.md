# Hoidle

Daily Hearts of Iron IV guessing game (Classic and Borders modes) built with Next.js. The BFF lives in this app: Route Handlers under `src/app/api` talk to MongoDB and SeaweedFS (S3), and the daily answer never leaves the server.

## Local development

```bash
cp .env.example .env.local   # then set DAILY_SEED_SECRET (openssl rand -hex 32)
npm install
npm run db:up                # MongoDB on 127.0.0.1:27017, SeaweedFS S3 on 127.0.0.1:8334
npm run db:seed              # catalog from data/countries.csv + clue images from data/borders/
npm run dev
```

The seed is idempotent: re-running it updates names and attributes but never replaces an image an entity already has.

## Accounts

Signing in goes through [SekankoAuth](../../SekankoAuth) (OIDC, authorization code + PKCE). Playing as a guest works without it. For local development, run SekankoAuth with its `local` profile on `http://localhost:8080`: `LocalDataInitializer` creates the `hoi4dle` client (secret `hoi4dle-secret`) and the test user `sekanko` / `1234`. Open the app on `localhost:3000` or `127.0.0.1:3000`, the only registered redirect URIs.

The `AUTH_*` variables in `.env.example`:

- `AUTH_SECRET`: at least 32 characters (`openssl rand -base64 32`).
- `AUTH_SEKANKO_ISSUER`: must match the issuer SekankoAuth advertises exactly, and be reachable from the server.
- `AUTH_SEKANKO_ID` / `AUTH_SEKANKO_SECRET`: the OAuth client.
- `AUTH_ADMIN_ROLE`: the SekankoAuth role that grants admin access (default `ROLE_HOIDLE_ADMIN`).

Sessions live in MongoDB; signing out ends the user's sessions on every device and their SekankoAuth session.

## Profiles and country catalog

Click your name to open `/profile`. Signed-in guesses are recorded in `game_results` in MongoDB.
The first win per mode and Warsaw day fixes the attempt count. Winning either mode extends the
streak once per day; missing a whole day breaks it. Guest boards are local and are not imported.

Users with `AUTH_ADMIN_ROLE` can open `/admin` from their profile. Add, search, edit, or delete
countries, replace a border image, and manage the shared columns used by every mode. Hiding a
column keeps its values. To bring it back, add the same key with the original type and compatible
options. A country added today can be guessed immediately, but it cannot be a daily answer until
the next Warsaw day.

**Re-running `npm run db:seed` replaces column definitions and seeded countries' names and
attributes from the CSV.** It is not needed after editing the catalog.

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Integration tests run only against real services:

```bash
MONGODB_TEST_URI=mongodb://127.0.0.1:27017 S3_TEST_ENDPOINT=http://127.0.0.1:8334 npm test
```

They use throwaway databases (`hoi4dle-test-<pid>`, `hoi4dle-auth-test-<pid>` and `hoi4dle-results-test-<uuid>`, dropped afterwards) and a separate bucket (`hoi4dle-test-<pid>`).
